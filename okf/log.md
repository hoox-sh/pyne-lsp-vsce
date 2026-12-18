<!--
Copyright (C) 2024-2026 jango_blockchained
SPDX-License-Identifier: AGPL-3.0-or-later
-->

# Bundle Update Log

## 2026-11-12

- Line profiler: `pynescript.profiler.enabled` / **PYNE: Toggle Line Profiler**
  sends `profiler: true` on the one-bar smoke and paints AXIS-style `%` chips at
  the start of each profiled line, heat accents, and hover details (ms / execs /
  share + phase split). Model ported from AXIS `results/profiler.ts`; **PYNE:
  Clear Line Profile** clears it, and editing the buffer or a successful run
  with no usable data clears it too.
- Logging & troubleshooting: `pynescript.logging.level` (`off`…`trace`),
  `pynescript.trace.server` (`off`/`messages`/`compact`/`verbose`, live),
  timestamped/deduplicated/capped channel with secret redaction, a
  `PYNE: Copy Troubleshooting Report` command, status-bar error tone, and
  install/retry/report actions on start failures. Startup settings moved to
  debug so activation no longer re-probes Python.
- LSP 3.18 / VS Code 1.146 review (`docs/lsp-feature-gaps-2026.md`) and the
  first integrations: declaration, type definition, call hierarchy, code lens,
  inline completion (server); PYNE MCP registration + code-lens/inline gates
  (extension). VS Code engine floor is now 1.102.
- Review follow-ups: lazy LSP start (no Python server in non-Pine workspaces),
  validated `pyne-mcp` discovery, code-lens refresh on settings changes,
  comment/string guard for inline completion.

## 2026-11-10

- Format gate uses the initialize legend (`series`/`simple` tail) or
  `serverInfo.version` >= 0.6.35. 0.6.34 stays comment-free only.

- Editor pass: severity remap, single diagnostic collection, link and lookahead
  positions, inlay toggle, grammar operator order, AXIS Day, status-bar
  recovery. See `docs/editor-pass.md`.

## 2026-11-09

- AXIS pack language surface: canonical id `pinescript`, Convert to v6 UX,
  `/run` smoke vs AXIS chart run. See `docs/axis-pack-language-review.md`.

## 2026-11-07

- **Initialized**: Created the OpenOrchestrate setup, project scaffold, hooks,
  and knowledge bundle.
