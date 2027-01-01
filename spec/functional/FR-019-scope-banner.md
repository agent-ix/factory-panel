---
id: FR-019
title: Scope banner
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-012"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-013"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-020"
    type: traces_to
---
# FR-019: Scope banner

## Description

**M65 cutover.** The scope banner represents the current M65 selection and the verified selection source. It may report held or unresolved scope and its cause. A filter or draft does not count as the selected scope. [M65 view authority](../machines/FR-1620.md)

The mod SHALL state in one line why the scope cards it shows are shown.

## Behavior

- The Scope pane SHALL state the line in the footer warning expansion, and its header SHALL name where the scope comes from: `program <P>` (`programs <P>, <Q>` for several), `your choice for this pane`, or `all lanes` with the reason.
- `/factory show` SHALL print the line as its banner line.
- The card body SHALL NOT carry the line.
- The mod SHALL choose the reason by the first of these that holds: 1, the stored scope is unusable ([FR-014](./FR-014-user-choice.md)), with the line naming the file, the value and what to type; 2, the program's scope is shown, with the line `program scope: <name>`, or several programs' scopes, with the line `program scopes: <card names>`; 3, a scope chosen by the user is shown, with the line `your choice: <name>`; 4, no team is selected and the session is not identified, with the line `could not tell who this session is, showing the scope of every lane`; 5, every team is selected, with the line `lane scopes of every team`; 6, a lane of the selected teams has a scope, with the line `lane scopes of <teams>`; 7, otherwise, with the line `no lane scope in <teams>`.
- `<name>` SHALL be the scope's description, else the names of its refs joined by `, `, never a bare ID where a name is known.
- The line `no selectors` of a card with no ref SHALL be drawn in the footer warning expansion and in `/factory show`.
- The line SHALL name exactly one reason.

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-019-AC-1 | Given a chosen project, the pane and `/factory show` have the line `your choice: <its Linear name>`, not its ID. | Test |
| FR-019-AC-2 | Given nothing selected, no program and an identified session of team QSL whose lane has a scope, the line is `lane scopes of QSL`. | Test |
| FR-019-AC-3 | Given `teams` of QSL and ENG, the line is `lane scopes of QSL, ENG`. | Test |
| FR-019-AC-4 | Given an identified session whose team has no lane with a scope, the line is `no lane scope in <team>`. | Test |
| FR-019-AC-5 | Given whoami fails and nothing selected, the line is `could not tell who this session is, showing the scope of every lane`. | Test |
| FR-019-AC-6 | Given a program scope of an initiative named `FSL Alpha` and no description, the line is `program scope: FSL Alpha`. | Test |
| FR-019-AC-7 | Given a stored scope that is unusable, the line names the file and the value, and no card is drawn. | Test |
| FR-019-AC-8 | Given whoami fails and a chosen initiative named `FSL Alpha`, the line is `your choice: FSL Alpha`. | Test |
| FR-019-AC-10 | Given `/factory teams all`, the line is `lane scopes of every team`. | Test |

## Dependencies

- **Upstream**: [US-012](../usecase/US-012-know-why-and-choose-a-scope.md)
- **See also**: [FR-011](FR-011-program-scope.md), [FR-013](FR-013-scoping.md), [FR-020](FR-020-scope-choice.md)
