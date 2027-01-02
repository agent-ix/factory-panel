---
id: FR-012
title: Selection precedence
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-007"
    type: implements
  - target: "ix://agent-ix/factory-panel/US-009"
    type: implements
  - target: "ix://agent-ix/factory-panel/US-010"
    type: implements
---
# FR-012: Selection precedence

## Description

**M65 cutover.** For protected scope selection, M65 applies explicit choice, current authorized lead instruction, and configured program default in that order. Unknown higher-priority evidence holds the request. Lower-priority selection and the `all` presentation control confer no independent scope. Independent presentation choices remain valid. [M65 view authority](../machines/FR-1620.md)

The mod SHALL decide each feature from the highest source that selects it.

## Behavior

- For the scope the order of sources SHALL be the user's choice for the pane ([FR-014](./FR-014-user-choice.md)), then the program's scope ([FR-011](./FR-011-program-scope.md)), then `all`.
- For modules, hosts and teams the order SHALL be the user's choice, then the automatic defaults.
- The mod SHALL decide each feature separately.
- The automatic defaults SHALL take identity and team from `agent-msg whoami`, and each lane's scope and status from `agent-msg work`.
- In the default view the scope module SHALL draw the name and progress of the first card shown.
- In the default view the lead module SHALL draw the status of the lane of the first card where it is a lane's scope, derived from the `agents` of its `agent-msg work` report: failed when any agent failed, else running when any is running, else waiting when any is waiting, else done when any is done, else unknown, an approximation derived from the lead's stage agents.
- Where ix-board reports a status for the same lead, the lead module SHALL draw that status instead.
- The mod SHALL NOT ask a question at session start or at a plain `/factory`.
- Where `agent-msg whoami` fails, the automatic defaults SHALL apply the unknown-session scope of [FR-013](./FR-013-scoping.md).

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-012-AC-1 | Given a user choice of a scope and a program scope of another, the Scope pane shows the user's scope and `/factory show` says `user`. | Test |
| FR-012-AC-2 | Given a user choice of modules and a program scope, the band shows the user's modules at the program's scope. | Test |
| FR-012-AC-3 | Given a user choice of `teams` of ENG and the relay address `host1:QSL:code`, lanes shows team ENG. | Test |
| FR-012-AC-4 | Given nothing selected, no program, and the relay address `host1:QSL:code` whose work report has a scope and one waiting agent, the scope cell shows the scope's description and the lead cell shows the waiting mark. | Test |
| FR-012-AC-7 | Given work-report agents with statuses `[done, failed]`, `[running, waiting]`, `[waiting, done]`, `[done]` and `[canceled]`, the derived status is failed, running, waiting, done and unknown. | Test |
| FR-012-AC-6 | Given a program scope and `/factory scope all`, the scope is `all`, and `/factory reset` returns it to the program's. | Test |
| FR-012-AC-5 | A plain `/factory` in a session with nothing selected asks no question. | Test |

## Dependencies

- **Upstream**: [US-007](../usecase/US-007-own-scope.md), [US-009](../usecase/US-009-agent-sets-the-scope.md), [US-010](../usecase/US-010-choose-display.md)
