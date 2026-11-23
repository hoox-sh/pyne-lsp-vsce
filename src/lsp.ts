// Copyright (C) 2024-2026 jango_blockchained
//
// This file is part of pynescript.
//
// pynescript is free software: you can redistribute it and/or modify
// it under the terms of the GNU Affero General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// pynescript is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU Affero General Public License for more details.
//
// You should have received a copy of the GNU Affero General Public License
// along with pynescript.  If not, see <https://www.gnu.org/licenses/>.
//
// SPDX-License-Identifier: AGPL-3.0-or-later

import * as fs from 'fs';
import {
  Hover,
  MarkdownString,
  type MarkedString,
  type Uri,
  commands,
  window,
  workspace,
} from 'vscode';
import {
  LanguageClient,
  LanguageClientOptions,
  ServerOptions,
  State,
  Trace,
  TransportKind,
  vsdiag,
} from 'vscode-languageclient/node';
import { COMMANDS } from './commands';
import { cfg, expandWorkspaceVars, serverSettings, settingOn } from './config';
import { filterDiagnostics } from './diagnostics';
import {
  allowDocumentFormat,
  legendFromCapabilities,
  serverPreservesComments,
} from './format-guard';
import { prepareHoverCard } from './hover-card';
import { commandOnPath, handleMissingServer, installLanguageServer, pythonCanImportLangserver } from './install';
import { log, logDebug, logError, logSection, logWarn, lspTraceChannel, setStatus } from './log';
import { state } from './state';

/** Default `docker run` when lsp.command is docker and lsp.args is empty. */
const DEFAULT_DOCKER_ARGS = ['run', '-i', '--rm', 'ghcr.io/hoox-sh/pyne/lsp:0.6.31'];

/**
 * Resolve how to spawn the language server.
 * Returns command + args for stdio transport.
 *
 * Discovery (in order):
 *  1. pynescript.lsp.command if set and not "auto"
 *  2. pyne-lsp on PATH
 *  3. pynescript-lsp on PATH (backward-compatible alias)
 *  4. python -m pynescript.langserver (pynescript.lsp.python)
 */
export function resolveLspLaunch(): {
  command: string;
  args: string[];
  label: string;
  found: boolean;
} {
  const configured = expandWorkspaceVars((cfg<string>('lsp.command') || 'auto').trim());
  const python = (cfg<string>('lsp.python') || 'python3').trim() || 'python3';
  const installPython = (cfg<string>('install.python') || '').trim();
  const extraArgs = (cfg<string[]>('lsp.args') || []).map(expandWorkspaceVars);

  if (configured && configured !== 'auto') {
    const args =
      configured.toLowerCase() === 'docker' && extraArgs.length === 0
        ? [...DEFAULT_DOCKER_ARGS]
        : extraArgs;
    const found = fs.existsSync(configured) || commandOnPath(configured);
    return {
      command: configured,
      args: [...args],
      label: args.length ? `${configured} ${args.join(' ')}` : configured,
      found,
    };
  }

  // Prefer product brand, then legacy alias.
  for (const bin of ['pyne-lsp', 'pynescript-lsp'] as const) {
    if (commandOnPath(bin)) {
      return {
        command: bin,
        args: [...extraArgs],
        label: bin,
        found: true,
      };
    }
  }

  for (const py of [python, installPython, 'python3', 'python', process.platform === 'win32' ? 'py' : '']) {
    if (!py) continue;
    if (pythonCanImportLangserver(py)) {
      return {
        command: py,
        args: ['-m', 'pynescript.langserver', ...extraArgs],
        label: `${py} -m pynescript.langserver`,
        found: true,
      };
    }
  }

  return {
    command: 'pyne-lsp',
    args: [...extraArgs],
    label: 'pyne-lsp (not found — install: pip install "hoox-pyne[lsp]")',
    found: false,
  };
}

function documentFormatAllowed(source: string): boolean {
  if (cfg<boolean>('formatting.enabled') === false) {
    return false;
  }
  if (allowDocumentFormat(source, state.preservesComments)) {
    return true;
  }
  if (!state.formatSkipLogged) {
    state.formatSkipLogged = true;
    log(
      'Format skipped: this pyne-lsp drops prose comments. ' +
        'It will format a comment-free buffer. pyne-lsp 0.6.35 and later keep comments.',
    );
  }
  return false;
}

function diagnosticFilter(): { enabled: boolean; severity?: Record<string, string> } {
  return {
    enabled: cfg<boolean>('diagnostics.enabled') !== false,
    severity: cfg<Record<string, string>>('diagnostics.severity'),
  };
}

function mapWorkspaceDiagnosticReport<T extends { kind: string; items?: Parameters<typeof filterDiagnostics>[0] }>(
  item: T,
): T {
  if (item.kind !== vsdiag.DocumentDiagnosticReportKind.full || !item.items) {
    return item;
  }
  return { ...item, items: filterDiagnostics(item.items, diagnosticFilter()) };
}

export function buildServerOptions(): ServerOptions {
  const launch = resolveLspLaunch();
  // Executable form (stdio). Do not pass TransportKind as a confusing dual field
  // that some client versions mis-handle when combined incorrectly.
  return {
    command: launch.command,
    args: launch.args,
    options: {
      env: { ...process.env },
    },
    transport: TransportKind.stdio,
  };
}

/** Normalize an LSP hover item to a MarkdownString so it can carry ThemeIcons. */
function toMarkdownString(item: MarkdownString | MarkedString): MarkdownString {
  if (item instanceof MarkdownString) return item;
  if (typeof item === 'string') return new MarkdownString(item);
  return new MarkdownString('```' + item.language + '\n' + item.value + '\n```');
}

/**
 * Apply the hover-card rules to one content block.
 *
 * Theme icons render, relative links use the document as `baseUri`, and an
 * untrusted card cannot gain command links or HTML.
 */
function applyHoverCard(
  item: MarkdownString | MarkedString,
  documentUri: Uri,
  icons: boolean,
): MarkdownString {
  const markdown = toMarkdownString(item);
  const parts = prepareHoverCard({
    markdown: markdown.value,
    icons,
    isTrusted: markdown.isTrusted,
    supportHtml: markdown.supportHtml,
    baseUri: markdown.baseUri?.toString(),
    documentUri: documentUri.toString(),
  });
  const next = new MarkdownString(parts.value, true);
  next.isTrusted = parts.isTrusted;
  next.supportHtml = parts.supportHtml;
  next.baseUri = markdown.baseUri ?? documentUri;
  return next;
}

export function buildClientOptions(): LanguageClientOptions {
  return {
    documentSelector: [
      { language: 'pinescript', scheme: 'file' },
      { language: 'pinescript', scheme: 'untitled' },
      // Accept PyneIDE / manual language modes until normalizePineLanguage remaps them.
      { language: 'pine', scheme: 'file' },
      { language: 'pine', scheme: 'untitled' },
      { language: 'pyne', scheme: 'file' },
      { language: 'pyne', scheme: 'untitled' },
    ],
    synchronize: {
      fileEvents: workspace.createFileSystemWatcher(
        '**/*.{pyne,pine,pinev5,pinev6,pinescript,psc}',
      ),
      // The client sends workspace/didChangeConfiguration with the
      // `pynescript` section; the server applies it live (no restart).
      configurationSection: 'pynescript',
    },
    diagnosticCollectionName: 'pynescript',
    initializationOptions: serverSettings(),
    middleware: {
      handleDiagnostics(uri, diagnostics, next) {
        // pyne-lsp publishes diagnostics and also serves pull
        // (textDocument/diagnostic). The client keeps a collection for each.
        // Showing both doubles every squiggle. When pull is advertised, the
        // pull collection is the one we filter; the push copy is dropped.
        const pulls = !!state.client?.initializeResult?.capabilities?.diagnosticProvider;
        if (pulls) {
          next(uri, []);
          return;
        }
        next(uri, filterDiagnostics(diagnostics, diagnosticFilter()));
      },
      provideDiagnostics(document, previousResultId, token, next) {
        if (cfg<boolean>('diagnostics.enabled') === false) {
          return { kind: vsdiag.DocumentDiagnosticReportKind.full, items: [] };
        }
        return Promise.resolve(next(document, previousResultId, token)).then((report) => {
          if (!report || report.kind !== vsdiag.DocumentDiagnosticReportKind.full) {
            return report;
          }
          return { ...report, items: filterDiagnostics(report.items, diagnosticFilter()) };
        });
      },
      provideWorkspaceDiagnostics(resultIds, token, resultReporter, next) {
        const reportChunk = (
          chunk: vsdiag.WorkspaceDiagnosticReportPartialResult | null,
        ): void => {
          if (!chunk) {
            resultReporter(chunk);
            return;
          }
          resultReporter({ items: chunk.items.map(mapWorkspaceDiagnosticReport) });
        };
        return Promise.resolve(next(resultIds, token, reportChunk)).then((report) => {
          if (!report) {
            return report;
          }
          return { ...report, items: report.items.map(mapWorkspaceDiagnosticReport) };
        });
      },
      // --- Client-side feature gates ---------------------------------------
      // Read live settings so toggles take effect without a server restart.
      // Returning an empty/null result short-circuits the request; calling
      // `next(...)` forwards to pyne-lsp.
      provideHover(document, position, token, next) {
        if (!settingOn('hover.enabled') || token.isCancellationRequested) {
          return null;
        }
        return Promise.resolve(next(document, position, token)).then((hover) => {
          if (token.isCancellationRequested || !hover) return null;
          const icons = settingOn('hover.icons');
          const contents = hover.contents.map((item) =>
            applyHoverCard(item, document.uri, icons),
          );
          return new Hover(contents, hover.range);
        });
      },
      provideSignatureHelp(document, position, context, token, next) {
        if (!settingOn('signatureHelp.enabled')) {
          return null;
        }
        return next(document, position, context, token);
      },
      provideDocumentHighlights(document, position, token, next) {
        if (!settingOn('documentHighlight.enabled')) {
          return [];
        }
        return next(document, position, token);
      },
      provideSelectionRanges(document, positions, token, next) {
        if (!settingOn('selectionRange.enabled')) {
          return [];
        }
        return next(document, positions, token);
      },
      provideDocumentLinks(document, token, next) {
        if (!settingOn('documentLink.enabled')) {
          return [];
        }
        return next(document, token);
      },
      provideCodeActions(document, range, context, token, next) {
        if (!settingOn('codeAction.enabled')) {
          return [];
        }
        return next(document, range, context, token);
      },
      provideCodeLenses(document, token, next) {
        if (cfg<boolean>('codeLens.enabled') === false) {
          return [];
        }
        return next(document, token);
      },
      provideInlineCompletionItems(document, position, context, token, next) {
        // Opt-in: an undefined setting means off (unlike settingOn's default).
        if (cfg<boolean>('inlineCompletion.enabled') !== true) {
          return [];
        }
        return next(document, position, context, token);
      },
      provideDocumentSemanticTokens(document, token, next) {
        if (!settingOn('semanticTokens.enabled')) {
          return null;
        }
        return next(document, token);
      },
      provideDocumentRangeSemanticTokens(document, range, token, next) {
        if (!settingOn('semanticTokens.enabled')) {
          return null;
        }
        return next(document, range, token);
      },
      provideDocumentFormattingEdits(document, options, token, next) {
        if (!documentFormatAllowed(document.getText())) {
          return [];
        }
        return next(document, options, token);
      },
      provideDocumentRangeFormattingEdits(document, range, options, token, next) {
        // Old servers unparse the whole buffer, then clip. A comment anywhere
        // is enough to refuse, same as a full-document request.
        if (!documentFormatAllowed(document.getText())) {
          return [];
        }
        return next(document, range, options, token);
      },
      provideOnTypeFormattingEdits(document, position, ch, options, token, next) {
        if (!documentFormatAllowed(document.getText())) {
          return [];
        }
        return next(document, position, ch, options, token);
      },
      provideLinkedEditingRange(document, position, token, next) {
        if (!settingOn('linkedEditing.enabled')) {
          return null;
        }
        return next(document, position, token);
      },
    },
    // Share our channel so Show Output works even when client is mid-start/fail.
    outputChannel: state.output,
    traceOutputChannel: lspTraceChannel(),
  };
}

/** `pynescript.trace.server` → vscode-jsonrpc trace level. */
export function configuredTrace(): Trace {
  switch (String(cfg<string>('trace.server') || 'off').toLowerCase()) {
    case 'messages':
      return Trace.Messages;
    case 'compact':
      return Trace.Compact;
    case 'verbose':
      return Trace.Verbose;
    default:
      return Trace.Off;
  }
}

/** Apply `pynescript.trace.server` to a running client (no restart needed). */
export async function applyServerTrace(): Promise<void> {
  if (!state.client || !isClientRunning()) {
    return;
  }
  try {
    await state.client.setTrace(configuredTrace());
    logDebug(`LSP trace set to ${String(cfg<string>('trace.server') || 'off')}.`);
  } catch (err) {
    logWarn(`Could not set LSP trace: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export function getClient(): LanguageClient | undefined {
  return state.client;
}

export function isClientRunning(): boolean {
  return !!state.client && state.client.state === State.Running;
}

export async function stopClient(): Promise<void> {
  if (!state.client) return;
  const c = state.client;
  state.client = undefined;
  state.preservesComments = false;
  state.formatSkipLogged = false;
  try {
    if (c.state !== State.Stopped) {
      await c.stop();
    }
  } catch (err) {
    log(`stopClient: ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    c.dispose();
  } catch {
    /* ignore */
  }
}

export async function startClient(): Promise<void> {
  if (cfg<boolean>('lsp.enabled') === false) {
    setStatus('$(circle-slash) PYNE LSP off', 'pynescript.lsp.enabled is false', true);
    log('LSP disabled via pynescript.lsp.enabled');
    return;
  }

  // Ensure previous instance is fully gone
  await stopClient();

  const launch = resolveLspLaunch();
  state.resolvedLaunch = launch;
  logSection('language server start');
  log(`Resolved LSP: ${launch.label} (found=${launch.found})`);

  if (!launch.found && (cfg<string>('lsp.command') || 'auto') === 'auto') {
    setStatus('$(error) PYNE LSP', launch.label, true);
    logError('No language server binary/module found on PATH.');
    // Fire-and-forget: the prompt/install restarts the client via the lock once
    // it completes, so we must not await here (startClient already holds it).
    void handleMissingServer(launch.label);
    return;
  }

  const serverOptions = buildServerOptions();
  const clientOptions = buildClientOptions();

  state.client = new LanguageClient(
    'pyne-lsp',
    'PYNE Language Server',
    serverOptions,
    clientOptions,
  );

  state.client.onDidChangeState((e) => {
    logDebug(`client state: ${State[e.oldState]} → ${State[e.newState]}`);
    if (e.newState === State.Running) {
      setStatus(
        '$(check) PYNE LSP',
        `Running: ${launch.label}  ·  ${Object.keys(COMMANDS).length} commands`,
      );
    } else if (e.newState === State.Stopped) {
      setStatus('$(circle-slash) PYNE LSP', 'Language server stopped', true);
    }
  });

  setStatus('$(sync~spin) PYNE LSP…', `Starting: ${launch.label}`);
  logDebug(`Starting: ${launch.command} ${launch.args.join(' ')}`);

  try {
    await state.client.start();
    await applyServerTrace();
    const tokenTypes = legendFromCapabilities(state.client.initializeResult?.capabilities);
    const version = state.client.initializeResult?.serverInfo?.version;
    state.preservesComments = serverPreservesComments({ tokenTypes, version });
    setStatus('$(check) PYNE LSP', `Running: ${launch.label}`);
    const tail =
      tokenTypes &&
      tokenTypes.length >= 2 &&
      tokenTypes[tokenTypes.length - 2] === 'series' &&
      tokenTypes[tokenTypes.length - 1] === 'simple';
    const why = tail
      ? 'advertised legend ends with series, simple'
      : `serverInfo.version ${version ?? 'unknown'}`;
    log(
      `Language server started${version ? ` (${version})` : ''}. ` +
        (state.preservesComments
          ? `${why} — full format keeps comments.`
          : 'No series/simple legend and version is below 0.6.35 — format stays comment-free only.'),
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setStatus('$(error) PYNE LSP', msg, true);
    logError(`Start failed: ${msg}`);
    const docker = launch.command.toLowerCase() === 'docker';
    const hint = docker
      ? 'Check that Docker is running, or set pynescript.lsp.command to auto.'
      : 'Run PYNE: Install Language Server, or pip install "hoox-pyne[lsp]".';
    const actions = docker
      ? (['Show Output', 'Copy Report'] as const)
      : (['Install Language Server', 'Show Output', 'Retry', 'Copy Report'] as const);
    // Fire-and-forget so the client lock is released before the user answers.
    void window
      .showErrorMessage(
        `PYNE language server failed to start (${launch.label}). ${hint} Error: ${msg}`,
        ...actions,
      )
      .then((choice) => {
        if (choice === 'Install Language Server') {
          void installLanguageServer({ restart: true });
        } else if (choice === 'Show Output') {
          state.output?.show(true);
        } else if (choice === 'Retry') {
          void withClientLock(() => startClient());
        } else if (choice === 'Copy Report') {
          void commands.executeCommand(COMMANDS.copyTroubleshootingReport);
        }
      });
    await stopClient();
    throw err;
  }
}

/** Serialize client lifecycle ops so restart/config don't race. */
export function withClientLock(fn: () => Promise<void>): Promise<void> {
  state.clientOp = state.clientOp.then(fn, fn);
  return state.clientOp;
}
