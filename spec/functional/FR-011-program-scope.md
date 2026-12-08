---
id: FR-011
title: Program scope
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-009"
    type: implements
  - target: "ix://agent-ix/factory-panel/US-008"
    type: implements
---
# FR-011: Program scope

## Description

The mod SHALL show the scope of the session's program, as `ix-board program show` gives it, wherever the user has not chosen a scope for the pane.

## Context

A scope is an ordered list of refs (`initiative:<Linear ID>`, `project:<Linear ID>`, `ticket:<identifier>`) with an optional description. A program keeps its scope in its scope file; a lane keeps its own in the relay. `ix-board program show --json`, run with no program name, answers for the program of the caller's herdr workspace:

```json
{"program": "QSL", "linear_team": "QSL", "herdr_workspace": "w1", "coordinator": "host1:QSL:arch",
 "orchestrator": null, "planner": null, "lanes": [{"address": "host1:QSL:code"}],
 "scope": {"refs": [{"kind": "initiative", "id": "<uuid>", "label": "FSL Alpha"}],
           "description": "finish the alpha", "set_by": "host1:QSL:arch", "set_at_ms": 1795575673000} }
```

Where no registered program uses the caller's workspace it exits 2 and prints `{"error": "no_program", "workspace": <workspace>}` on standard output. A scope file it cannot load, or a workspace two programs use, exits 3 with the reason on standard error; any other non-zero exit is a failure too. An agent changes the program scope with `ix-board scope set --program <P> <name|ref>... [--description <text>]`.

## Behavior

- The mod SHALL run `ix-board --json program show` when the selection is first read, at every command, and at most every 30 seconds while a view that draws the selection is on screen.
- Where it answers with a program whose `scope` has refs, and the user has chosen no scope for the pane, the mod SHALL show those refs, in order, as one scope card ([FR-013](./FR-013-scoping.md)).
- The card SHALL be named by the scope's `description`, else by the refs' `label`s, else by the names [FR-020](./FR-020-scope-choice.md) reads.
- Where it exits 2 and prints `{"error": "no_program"}` on standard output, the mod SHALL take the session as having no program, show the scope `all`, and print `Program: none (no program uses workspace <workspace>)` in `/factory show`.
- Where it exits non-zero otherwise, or exits 0 without a program in JSON, the mod SHALL show no scope where the program's would apply: the Scope pane, the band and `/factory show` SHALL say `ix-board program show failed: <its last line>`, and `/factory show` SHALL print `Program: unreadable (<its last line>)`. The mod SHALL NOT show `all` in its place.
- Where the program has no scope or no refs, the mod SHALL show the scope `all` and print `Program: <P>, no scope set`.
- Where the call fails to run, the mod SHALL keep the program last read, and where none was read, SHALL treat it as a failure.
- The mod SHALL NOT read any file an agent writes to select what the panel shows; `~/.ix/factory-panel/features/` is not read.
- The mod SHALL name the scope each session shows under the key `scopes.<session key>` of `~/.ix/factory-panel/progress.json`: `value` (`all`, the refs joined by commas, or `error`), `source` (`user`, `program` or `default`) and `program`, written when they change.

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-011-AC-1 | Given a program whose scope is one project, and no choice, the Scope pane shows one card for that project with its progress, and `/factory show` prints the scope with the source `program`. | Test |
| FR-011-AC-2 | Given the program's scope is changed while the Scope pane is on screen, the pane shows the new scope within 30 seconds. | Test |
| FR-011-AC-3 | Given `ix-board program show` exits 2 printing `{"error": "no_program", "workspace": "w1"}`, the scope is `all` and `/factory show` prints `Program: none (no program uses workspace w1)`; the same JSON with another exit, or on standard error, is a failure. | Test |
| FR-011-AC-4 | Given a program with no scope, the scope is `all` and `/factory show` prints that the program has no scope set. | Test |
| FR-011-AC-5 | Given a file in `~/.ix/factory-panel/features/` for the session, the mod does not read it and the display is unchanged. | Test |
| FR-011-AC-6 | Given a program scope with a description, the card and the banner are named by the description. | Test |
| FR-011-AC-7 | After a refresh, `progress.json` holds `scopes.<session key>` with the value, the source and the program shown. | Test |
| FR-011-AC-8 | Given `ix-board program show` exits 3 with `invalid program scope: scope file has no version`, and no choice, the Scope pane, the band and `/factory show` say `ix-board program show failed: invalid program scope: scope file has no version`, no card is drawn, and the scope is not `all`. | Test |

## Dependencies

- **Upstream**: [US-009](../usecase/US-009-agent-sets-the-scope.md), [US-008](../usecase/US-008-coordinator-teams.md)
- **See also**: [FR-012](FR-012-selection-precedence.md), [FR-013](FR-013-scoping.md), [FR-020](FR-020-scope-choice.md)
