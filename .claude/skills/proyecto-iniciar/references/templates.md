# Templates for proyecto-iniciar

Replace only the text inside `<...>`. Do not add, remove, rename or reorder sections.

## AGENTS.md

Start the file with the heading, then the agents-core block copied byte for byte from references/agents-core-v0.1.md, then the project part below.

```markdown
# AGENTS.md

<agents-core block: copy references/agents-core-v0.1.md byte for byte>

## Documentation map
| File | Purpose | Read when |
| --- | --- | --- |
| WORKFLOW.md | Procedures: tracks, plans, slices, tests, commits, naming, documentation rules | Before any action listed in Workflow gate |
| STATUS.md | Current state, active slice, next step, blockers | At the start of every session |
| TESTS.md | Test cases, results, risks and findings | When planning, testing or closing work |
| plans/INDEX.md | Plans and their status | When creating or looking up a plan |
| README.md | Overview for people | When usage changes |

## Approvals
| ID | Action | Value |
| --- | --- | --- |
| A-01 | Edit files | <value> |
| A-02 | Commit | <value> |
| A-03 | Push, PR, merge | <value> |
| A-04 | Deployment | <value> |
| A-05 | Write to external systems | <value> |
| A-06 | Add or update dependencies | <value> |
| A-07 | Commands with side effects | Follow the Permission column of Commands; if a command is not listed: ask |

## Project
- Name: <name>
- Purpose: <purpose>
- Boundaries: <what this project is not>
- Owner: <owner>
- Stack: <stack>
- File threshold for splitting: <number>
- Test evidence location: <location>

## Naming conventions
<project-specific additions; or "None. See WORKFLOW.md, section Naming.">

## Commands
| Action | Command | Status | Permission |
| --- | --- | --- | --- |
<one row per command. Status: run or declared only. Permission: allowed or ask.>

## Architecture
- Folder structure: <for example, domain and entrypoint layers; or PENDING>
- Structural style: <for example, Event-Driven; or PENDING>

## Project rules
<project-specific rules; or "None">

## Exceptions to common policies
<policy ID, exception, reason; or "None". U-05 and U-06 allow no exception.>
```

## STATUS.md

```markdown
# Status
Updated: <YYYY-MM-DD>

## Current state
- Active slice: None

## Next step
Ask for the first change, with its reference.

## Blockers
None

## Unverified
None
```

When a slice is active, the first line of Current state is:
`- Active slice: [<slice ID>](plans/<plan folder>/<slice file>) <Title> — <Objective>`

## TESTS.md

```markdown
# Tests

Rules: [WORKFLOW.md](WORKFLOW.md), section Tests.

## Fast-track
| ID | Reference | Case | Status | Result or evidence | Date | Run by |
| --- | --- | --- | --- | --- | --- | --- |
```

Each plan adds this section when it is created:

```markdown
## [<plan ID>](plans/<plan folder>/<plan file>) <plan Title>

### Cases
| Slice | ID | Case | Type | Status | Result or evidence | Date | Run by |
| --- | --- | --- | --- | --- | --- | --- | --- |

### Risks and findings
| Slice | ID | Description | Status | Resolution |
| --- | --- | --- | --- | --- |
```

## README.md

Create it only if the project has no README.md.

```markdown
# <Project name>

## What it is
<short description>

## Requirements
<requirements; or "None">

## Installation and usage
<how to install and use; or "PENDING: usage">

Instructions for AI agents: [AGENTS.md](AGENTS.md).
```

## plans/INDEX.md

```markdown
# Plan index

## Plans
| Plan | Title | Reference | Status | Updated | Replaced by |
| --- | --- | --- | --- | --- | --- |
```

Row format: `| [P001](P001-<short-name>/plan-<acronym>.md) | <Title> | <reference> | <status> | <YYYY-MM-DD> | |`

## Plan file: plans/<plan folder>/plan-<acronym>.md

```markdown
# <plan ID>: <Title>

## Reference
<requirement, bug, ticket or improvement, and where it came from>

## Objective
<one sentence>

## Scope
<what is included>

## Out of scope
<what is excluded>

## Slices
| Slice | Title |
| --- | --- |
| [<slice ID>](<slice file>) | <Title copied from the slice file> |

## Risks
| Risk | Basis | Consequence | Mitigation |
| --- | --- | --- | --- |
```

## Slice file: plans/<plan folder>/<slice ID>-<short-name>.md

```markdown
# <slice ID>: <Title>

- Status: proposed
- Plan: [<plan ID>](<plan file>)

## Objective
<one sentence>

## Includes
<what this slice changes>

## Excludes
<what this slice does not change>

## Acceptance criteria
<observable conditions>

## Verification
<procedure and expected result>

## Dependencies
<slice IDs with links; or "None">

## Rollback
<required when there is an irreversible step; otherwise "Not applicable">

## Evidence
<link to the TESTS.md section; filled when the slice closes>
```

## CLAUDE.md

Create it only if chosen in round 1. Never import WORKFLOW.md.

```markdown
@AGENTS.md

## Claude-only rules
<rules that apply only to Claude Code>
```

## .githooks/pre-commit

Create it only if chosen in round 1. Copy it exactly.

```sh
#!/bin/sh
# Agent documentation check. Blocks the commit if it fails.
# Skip it once with: git commit --no-verify
if [ -f ".agents/tools/verify-docs.ps1" ]; then
  TOOL=".agents/tools/verify-docs.ps1"
elif [ -n "$AGENT_DOCS_TOOLS" ] && [ -f "$AGENT_DOCS_TOOLS/verify-docs.ps1" ]; then
  TOOL="$AGENT_DOCS_TOOLS/verify-docs.ps1"
else
  echo "verify-docs.ps1 not found. Copy it to .agents/tools/ or run sync-skills.ps1 -Apply." >&2
  exit 1
fi
if command -v pwsh >/dev/null 2>&1; then PS=pwsh; else PS=powershell.exe; fi
"$PS" -NoProfile -ExecutionPolicy Bypass -File "$TOOL" -Project .
```
