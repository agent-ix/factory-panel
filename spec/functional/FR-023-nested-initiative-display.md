---
id: FR-023
title: Nested initiative display
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-013"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-022"
    type: traces_to
---
# FR-023: Nested initiative display

## Description

The mod SHALL draw each initiative with its projects indented beneath it, each with its own bar and counts, as the relay terminal monitor's Scope view does.

## Behavior

- The mod SHALL draw an initiative row followed by one indented row per child project.
- A project row SHALL show its name, its bar and `done/total` and no other text.
- An initiative row SHALL show its name, its bar and the sum of `done/total` over its counted projects and no other text.
- The mod SHALL give every top-level row a bar starting at one column and every child row a bar starting at a second column, the indent to the right of the first, both ending at the same right edge.
- The mod SHALL right-align the `done/total` counts in one column as wide as the widest count.
- The mod SHALL draw the overall bar over the whole card width on one row with its `done/total` at the right edge, and the legend on its own row below.
- The mod SHALL draw every bar in six sections, in this order and colour: done green, in progress teal, stalled warm amber, blocked muted red, ready backlog with a denser gray texture and the rest of the backlog with a lighter density texture. Stalled and blocked counts cover started work only. A blocked ticket appears only in the red section. Backlog dependencies affect ready-work selection.
- The mod SHALL give each non-zero section at least one whole cell where the bar has room, and SHALL NOT draw a bar full while work remains.
- The mod SHALL draw the legend on one row as `done`, `in progress`, `stalled`, `blocked`, `ready` and `backlog`, each beside a mark in its colour.
- The mod SHALL put Remaining, Ready and Blocked of each project and of each initiative in the footer warning expansion of [FR-024](./FR-024-warning-icon-in-footer.md) and in `/factory show`, not in the card body.
- The mod SHALL compute Remaining as `total - done`.
- The mod SHALL compute Ready of a project asked alone as the count of `ready_queue` entries of its answer, and of a project asked with others as the count of entries that name it as their `project`.
- Where two projects of one answer share a name, the mod SHALL show no Ready for either.
- Where a `ready_queue` entry of an answer for several projects names no project, the mod SHALL show no Ready for any project of that answer.
- The mod SHALL read Blocked of a project as the integer `blocked` of its entry when the response carries `blocked_is_in_progress: true`, and Stalled as the integer `stalled`, the part of its in-progress tickets with no recent activity.
- The mod SHALL NOT fall back to another source for Blocked or Stalled where the answer lacks the key; the count is then unknown.
- The mod SHALL show `-` for a Ready or Blocked that is not shown by these rules or whose key is absent from the answer.
- The mod SHALL show `0` for Ready or Blocked where its key is present and empty.
- The mod SHALL compute an initiative's Remaining as the sum over its counted projects.
- The mod SHALL compute the Ready of an initiative and of the header as the sum over the counted projects only where every one of them has it, and show `-` otherwise, in the band's queue cell too.
- The record of a project whose Ready is unknown SHALL hold no `ready`.
- The mod SHALL compute the Blocked and Stalled of an initiative and of the header as the sum over the counted projects only where every one of them has it, and show `-` for Blocked otherwise.
- The mod SHALL limit Blocked to started tickets, subtract those tickets from the started count, and limit Stalled to the remaining started tickets, so that every sum is of what the rows draw.
- The record of a project whose Blocked or Stalled is unknown SHALL hold no `blocked` or `stalled`.
- The mod SHALL let the user collapse and expand an initiative, using the existing `scopeCollapsed` state.
- The mod SHALL key `scopeCollapsed` by initiative id where the id is known, and by initiative name otherwise.
- The mod SHALL show a collapsed initiative row with its roll-up and no child rows.
- The mod SHALL hide completed projects, those with `done` equal to `total`, unless the existing `scopeShowDone` state is set.
- Where hiding completed projects leaves an initiative with no child row, the mod SHALL still draw the initiative row.
- A failed project row SHALL carry the project name, an empty dim bar and `—` in place of the counts, with no error text.
- The mod SHALL leave every error text out of the card body, the error being in the footer warning expansion and in `/factory show`.
- The mod SHALL list a project in several selected initiatives under each of them.

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-023-AC-1 | For initiative A with projects P1 and P2, the card draws A, then P1 and P2 indented, and each row has a bar and `done/total`; top-level bars share one start column and child bars share a second, later one, and the overall bar and its total share one row. | Test |
| FR-023-AC-2 | A project asked alone with done 10, total 25, 3 `ready_queue` entries, `blocked` 3 and `stalled` 1 has no Remaining, Ready or Blocked text in the card body, and `/factory show` shows Remaining 15, Ready 3 and Blocked 3 for it. | Test |
| FR-023-AC-3 | A project whose answer has an empty `ready_queue` shows Ready `0`, and one whose answer lacks `ready_queue` shows `-`. | Test |
| FR-023-AC-4 | Collapsing A draws A's row and roll-up without P1 and P2, expanding restores them, and the collapsed state is held under A's id, or A's name where no id is known. | Test |
| FR-023-AC-5 | With P1 complete and `scopeShowDone` unset, P1 is hidden, and with it set P1 is drawn. | Test |
| FR-023-AC-6 | With every project of A complete and hidden, A is drawn as its own row with no child row. | Test |
| FR-023-AC-7 | A failed project P2 shows its name, an empty bar and `—` and no error text, and its error is in the footer warning expansion and in `/factory show`. | Test |
| FR-023-AC-8 | A project under A and B is drawn under both. | Test |
| FR-023-AC-9 | Given two projects answered by one call with `blocked` 3 and 2, each shows its own Ready and Blocked, and the header shows Blocked 5. | Test |
| FR-023-AC-10 | Given an initiative with two projects of one name in one answer and a third whose Ready is 1, the initiative and the header show no Ready, the two records hold no `ready`, and a project later drawn from such a record shows no Ready. | Test |
| FR-023-AC-11 | A row whose done, in progress, stalled, ready, blocked and rest counts are all non-zero draws six runs in the colours done green, in progress teal, stalled warm amber, blocked muted red, ready backlog with a denser gray texture and a dotted backlog track, the legend names the six on one row, and the desktop bar uses the same six colours. | Test |
| FR-023-AC-12 | When the started list includes a parent, the chart reserves room for the known blocked and ready leaves. Clamp the remaining started work and the stalled count to the available space. The header stalled and blocked counts equal the sums of the rows. | Test |
| FR-023-AC-13 | A project whose answer lacks `blocked` or `stalled` has a record that holds no `blocked` or `stalled`. | Test |
| FR-023-AC-14 | Where any counted project lacks Stalled or Blocked, the header shows no Stalled or Blocked. | Test |

## Dependencies

- **Upstream**: [US-013](../usecase/US-013-see-initiatives-with-their-projects.md)
- **See also**: [FR-022](FR-022-initiative-rollup-and-honest-totals.md)
