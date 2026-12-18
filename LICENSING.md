# Licensing

How PYNE Language Support is licensed, what you may do with it, and what you
owe back. Plain words, not legal advice. The legal text is [LICENSE](./LICENSE).

## What license

PYNE Language Support is free software under the GNU Affero General Public
License, version 3 or (at your option) any later version —
**AGPL-3.0-or-later**.

- Full license text: [LICENSE](./LICENSE)
- SPDX-License-Identifier: AGPL-3.0-or-later
- Copyright (C) 2024-2026 jango_blockchained

## What it covers

Everything first-party in this repository: source code (`src/`), syntax
grammars, themes, snippets, configuration, docs (including `docs/` and
`okf/`), and the packaged VSIX you install in VS Code. Files carry copyright
and SPDX headers; their absence does not make a file proprietary.

## What the AGPL asks of you

If you distribute this extension, or a modified version of it, you must keep
the copyright and SPDX notices intact and make the complete corresponding
source available under the same license. If you run a modified version so that
others interact with it over a network, the AGPL extends the same source
offer to those users (section 13). Derivative works stay under the AGPL, same
or a later version — you may not take this private. Keep the headers; do not
strip them and relicense.

## "Or later"

"AGPL-3.0-or-later" means you may choose the terms of AGPLv3, or of any later
version of the GNU Affero GPL published by the Free Software Foundation. If a
later AGPL is published, it becomes an option for this code automatically.
"AGPL-3.0-only" would not have that property; the "or later" grant is
deliberate.

## Third-party components

The bundled extension (`out/extension.js`, built by esbuild) includes
third-party code under the MIT license, copyright Microsoft Corporation:

- `vscode-languageclient` (MIT)
- `vscode-languageserver-types` (MIT)

The MIT license permits use, copying, modification, and redistribution,
provided the copyright and permission notices are retained. Their license
texts ship in the respective packages.

Build tools (esbuild, TypeScript, ESLint, and friends) are used to build the
extension but are not distributed with it; they impose no terms on the
shipped artifact.

The Python language server — `hoox-pyne` (`pyne-lsp`) — is a separate
package, also licensed AGPL-3.0-or-later, distributed separately on PyPI. It
is not bundled in the VSIX; you install it yourself
(`pip install "hoox-pyne[lsp]"`). Its license applies to that package.

## Trademarks

No endorsement is claimed or implied. Pine Script™ and TradingView® are
trademarks of TradingView, Inc. Cloudflare® is a trademark of Cloudflare,
Inc. All other marks belong to their respective owners. PYNE Language Support
is an independent, unofficial extension.

## Contributions

By contributing, you agree that your contribution is licensed under the same
terms as the project: AGPL-3.0-or-later, copyright attributed to the project
authors. Keep the SPDX header style used across the tree.

## No warranty

This program comes with NO WARRANTY, to the extent the law allows. See
sections 15–17 of [LICENSE](./LICENSE). This file is a plain-language guide,
not legal advice; if you need certainty, read the license or ask a lawyer.
