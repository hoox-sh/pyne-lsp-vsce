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

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { KIND_ICONS, decorateHoverMarkdown, prepareHoverCard } from '../hover-card';

describe('decorateHoverMarkdown', () => {
  it('prefixes a known kind chip with its codicon', () => {
    const card = '`function`\n\n```pinescript\nta.sma(close, 14)\n```\n';
    assert.equal(decorateHoverMarkdown(card), `$(symbol-function) ${card}`);
  });

  it('maps every kind in the shared vocabulary', () => {
    for (const [kind, icon] of Object.entries(KIND_ICONS)) {
      const card = `\`${kind}\`\n\nBody`;
      assert.equal(decorateHoverMarkdown(card), `$(${icon}) \`${kind}\`\n\nBody`);
    }
  });

  it('leaves an unknown kind untouched', () => {
    assert.equal(decorateHoverMarkdown('`mystery`\n\nBody'), undefined);
  });

  it('leaves markdown without a leading chip untouched', () => {
    assert.equal(decorateHoverMarkdown('**Bold**\n\nBody'), undefined);
    assert.equal(decorateHoverMarkdown('Body\n\n`function`'), undefined);
    assert.equal(decorateHoverMarkdown(''), undefined);
  });

  it('does not double-prefix an already decorated card', () => {
    const card = '`function`\n\nBody';
    const once = decorateHoverMarkdown(card);
    assert.equal(once, '$(symbol-function) `function`\n\nBody');
    assert.equal(decorateHoverMarkdown(once ?? ''), undefined);
    assert.equal(decorateHoverMarkdown('$(symbol-method) `function`\n'), undefined);
    assert.equal(decorateHoverMarkdown('$(pulse) `profile`\n\n4.0 ms'), undefined);
  });

  it('keeps the rest of the card byte-for-byte', () => {
    const tail =
      '\n\n```pinescript\nta.sma(close, 14)\n```\n\n---\n[Pine v6](https://example.test)\n';
    assert.equal(
      decorateHoverMarkdown(`\`namespace\`${tail}`),
      `$(symbol-namespace) \`namespace\`${tail}`,
    );
  });
});

describe('prepareHoverCard', () => {
  const documentUri = 'file:///workspace/study.pyne';

  it('prefixes a kind chip and points relative links at the document', () => {
    const card = '`function`\n\n```pinescript\nta.sma(close, 14)\n```\n';
    assert.deepEqual(
      prepareHoverCard({ markdown: card, icons: true, documentUri }),
      {
        value: `$(symbol-function) ${card}`,
        supportThemeIcons: true,
        isTrusted: false,
        supportHtml: false,
        baseUri: documentUri,
      },
    );
  });

  it('leaves the body plain when icons are off', () => {
    const card = '`function`\n\nBody';
    const parts = prepareHoverCard({ markdown: card, icons: false, documentUri });
    assert.equal(parts.value, card);
    assert.equal(parts.supportThemeIcons, true);
    assert.equal(parts.baseUri, documentUri);
  });

  it('does not turn trust or HTML on', () => {
    const parts = prepareHoverCard({
      markdown: '[Run](command:pynescript.formatDocument)',
      icons: true,
      documentUri,
    });
    assert.equal(parts.isTrusted, false);
    assert.equal(parts.supportHtml, false);
    assert.equal(parts.value, '[Run](command:pynescript.formatDocument)');
  });

  it('keeps trust and HTML the source card already set', () => {
    const trust = { enabledCommands: ['pynescript.formatDocument'] as const };
    const parts = prepareHoverCard({
      markdown: '`function`\n\nBody',
      icons: true,
      isTrusted: trust,
      supportHtml: true,
      baseUri: 'file:///workspace/docs/',
      documentUri,
    });
    assert.deepEqual(parts.isTrusted, trust);
    assert.equal(parts.supportHtml, true);
    assert.equal(parts.baseUri, 'file:///workspace/docs/');
  });

  it('omits baseUri when neither source nor document has one', () => {
    const parts = prepareHoverCard({ markdown: 'Body', icons: false });
    assert.equal(parts.baseUri, undefined);
    assert.equal(parts.isTrusted, false);
  });
});
