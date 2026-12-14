<!--
Copyright (C) 2024-2026 jango_blockchained

This file is part of pynescript.

pynescript is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

pynescript is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with pynescript.  If not, see <https://www.gnu.org/licenses/>.

SPDX-License-Identifier: AGPL-3.0-or-later
-->
# Security Policy

## Reporting a vulnerability

Do not open a public issue for a security problem. Report it privately to the
maintainers.

Include:

- the affected version or commit,
- a minimal reproduction,
- the impact (what an attacker can read, change, or execute),
- any suggested fix.

## Secrets

Never commit API keys, tokens, or credentials. Use environment variables.
OpenOrchestrate's `oo doctor` command scans generated files for common key
patterns.

## Gates

The team stops and asks before anything irreversible:

- Ask first before spending money or buying anything.
- Ask first before changing permissions or logins.
- Ask first before running database migrations or destructive commands.
- Ask first before deploying to production.
- Ask first before deleting data.
- Ask first before messaging people outside my team.

When rules conflict, Ask-first wins.
