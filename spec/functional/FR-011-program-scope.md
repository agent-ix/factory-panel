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

**M65 cutover.** Program scope is a candidate for M65 selection. Exact authorization and canonical identity come from M03 at the selected program revision. Pane settings and the old local program-list lookup confer no scope. Unavailable program evidence produces a named gap. [M65 view authority](../machines/FR-1620.md)

The mod SHALL show the scopes of the session's programs, as `ix-board program list --mine` gives them, wherever the user has not chosen a scope for the pane.

## Context

A scope is an ordered list of refs (`initiative:<Linear ID>`, `project:<Linear ID>`, `ticket:<identifier>`) with an optional description. A program keeps its scope in its scope file; a lane keeps its own in the relay. One coordinator can run more than one program, so the mod asks for every program of the caller. `ix-board --json program list --mine` lists each program that names the caller in its `[[lanes]]` or as its coordinator, orchestrator or planner, or whose `herdr_workspace` is the caller's, each as `ix-board program show --json` prints it:

```json
{"programs": [{"program": "QSL", "linear_team": "QSL", "herdr_workspace": "w1", "coordinator": "host1:QSL:arch",
 "orchestrator": null, "planner": null, "lanes": [{"address": "host1:QSL:code"}],
 "scope": {"refs": [{"kind": "initiative", "id": "<uuid>", "label": "FSL Alpha"}],
           "description": "finish the alpha", "set_by": "host1:QSL:arch", "set_at_ms": 1795575673000} }],
 "unreadable": [{"program": "ENG", "path": "<scope file>", "error": "scope file has no version"}]}
```

`unreadable` lists the programs that may be the caller's but could not be loaded, each with its error; it is always present. Empty `programs` and empty `unreadable` mean the caller has no program. Any non-zero exit is a failure. An agent changes the program scope with `ix-board scope set --program <P> <name|ref>... [--description <text>]`.

## Behavior

- The mod SHALL run `ix-board --json program list --mine` when the selection is first read, at every command, and at most every 30 seconds while a view that draws the selection is on screen.
- Where it lists one program whose `scope` has refs, and the user has chosen no scope for the pane, the mod SHALL show those refs, in order, as one scope card ([FR-013](./FR-013-scoping.md)).
- Where it lists more than one program with refs, the mod SHALL show one scope card for each, in the order listed, each with the progress of its own refs and named by its program; the band SHALL show the first card and `+N` for the others, and `/factory show` SHALL print one `Program:` line for each program. Programs with the same refs share one card.
- The pane's choice ([FR-020](./FR-020-scope-choice.md)) SHALL apply in place of every program's scope.
- A single program's card SHALL be named by the scope's `description`, else by the refs' `label`s, else by the names [FR-020](./FR-020-scope-choice.md) reads.
- Where it exits 0 with an empty `programs` list and an empty `unreadable` list, the mod SHALL take the session as having no program, show the scope `all`, and print `Program: none (no program lists this session)` in `/factory show`. This is the only case in which a missing program shows `all`.
- Where `unreadable` is not empty, the mod SHALL say `program scope unreadable: <program>: <error>` for each on the Scope pane, the band and `/factory show`, where `/factory show` also prints `Program: unreadable (<program>: <error>)`. Where `programs` lists no program with refs, the mod SHALL show no scope where the programs' would apply and SHALL NOT show `all`; where it lists programs with refs, the mod SHALL draw their cards and show the warning as well.
- Where it exits non-zero, or exits 0 without a `programs` list of named programs and an `unreadable` list in JSON, the mod SHALL show no scope where the programs' would apply: the Scope pane, the band and `/factory show` SHALL say `ix-board program list failed: <its last line>`, and `/factory show` SHALL print `Program: unreadable (<its last line>)`. The mod SHALL NOT show `all` in its place.
- Where `unreadable` is empty and no listed program has refs, the mod SHALL show the scope `all` and print `Program: <P>, no scope set` for each.
- Where the call fails to run, the mod SHALL keep the program last read, and where none was read, SHALL treat it as a failure.
- The mod SHALL NOT read any file an agent writes to select what the panel shows; `~/.ix/factory-panel/features/` is not read.
- The mod SHALL name the scope each session shows under the key `scopes.<session key>` of `~/.ix/factory-panel/progress.json`: `value` (`all`, the refs joined by commas, or `error`), `source` (`user`, `program` or `default`) and `program` (the names of the programs, joined by commas, or null), written when they change.

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-011-AC-1 | Given a program whose scope is one project, and no choice, the Scope pane shows one card for that project with its progress, and `/factory show` prints the scope with the source `program`. | Test |
| FR-011-AC-2 | Given the program's scope is changed while the Scope pane is on screen, the pane shows the new scope within 30 seconds. | Test |
| FR-011-AC-3 | Given `ix-board program list --mine` prints `{"programs": [], "unreadable": []}`, the scope is `all` and `/factory show` prints `Program: none (no program lists this session)`. | Test |
| FR-011-AC-4 | Given a program with no scope, the scope is `all` and `/factory show` prints that the program has no scope set. | Test |
| FR-011-AC-5 | Given a file in `~/.ix/factory-panel/features/` for the session, the mod does not read it and the display is unchanged. | Test |
| FR-011-AC-6 | Given a program scope with a description, the card and the banner are named by the description. | Test |
| FR-011-AC-7 | After a refresh, `progress.json` holds `scopes.<session key>` with the value, the source and the program shown. | Test |
| FR-011-AC-8 | Given `ix-board program list --mine` exits 3 with `invalid program scope: scope file has no version`, and no choice, the Scope pane, the band and `/factory show` say `ix-board program list failed: invalid program scope: scope file has no version`, no card is drawn, and the scope is not `all`. | Test |
| FR-011-AC-9 | Given two programs with different project scopes, and no choice, the Scope pane shows one card for each, named by its program and with its own progress, the band shows the first and `+1`, and `/factory show` prints a `Program:` line for each; given a pane choice, only the chosen scope is shown. | Test |
| FR-011-AC-10 | Given `{"programs": [], "unreadable": [{"program": "QSL", "error": "scope file has no version"}]}`, and no choice, the Scope pane, the band and `/factory show` say `program scope unreadable: QSL: scope file has no version`, no card is drawn and the scope is not `all`; given a program with refs as well, its card is drawn and the warning still shows; output without the `unreadable` key is a failure. | Test |

## Dependencies

- **Upstream**: [US-009](../usecase/US-009-agent-sets-the-scope.md), [US-008](../usecase/US-008-coordinator-teams.md)
- **See also**: [FR-012](FR-012-selection-precedence.md), [FR-013](FR-013-scoping.md), [FR-020](FR-020-scope-choice.md)
