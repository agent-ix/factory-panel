---
id: FR-020
title: Scope choice
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-012"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-014"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-013"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/NFR-004"
    type: traces_to
---
# FR-020: Scope choice

## Description

**M65 cutover.** M65 submits one typed identity or the configured default in each protected selection. Ordered input and `all` can request qualifying constituent views or a declared aggregate, with no wildcard scope. M03 authorizes and resolves the exact scope. Older direct Board CLI discovery and selector caching examples are superseded. [M65 view authority](../machines/FR-1620.md)

The user's scope choice for a pane SHALL be `all`, or an ordered list of refs that ix-board resolves from names or refs, stored as refs and shown by their names.

## Context

`ix-board scope resolve <name|ref>... --json` prints `{"refs": [{"kind", "id", "label"}]}`, in the order given. Where it cannot, it exits non-zero and prints `{"error": "ambiguous" | "unknown", "input", "candidates": [{"kind", "id", "label"}]}`. A ref is `initiative:<Linear ID>`, `project:<Linear ID>` or `ticket:<identifier>`, which says what the ID is of without a lookup. The mod matches nothing itself.

## Behavior

### Choosing

- `/factory scope all` SHALL store `all`.
- `/factory scope <inputs>` SHALL run `ix-board --json scope resolve` with the inputs, split at commas, and store the refs it prints, in order.
- Where ix-board answers `ambiguous` or `unknown`, the mod SHALL say so, list the candidates with their refs and labels, and leave the choice unchanged.
- Where ix-board fails otherwise, the mod SHALL say what it printed and leave the choice unchanged.
- The mod SHALL NOT match an input against a lane address, a lane scope description, or any name it holds.

### Naming

- The mod SHALL name each ref with its label where ix-board gave one, else with Linear's name, taken from the progress it holds, else `ix-board roadmap`, else, for a project, `ix-board project-chunk`, and a ticket by its identifier.
- A ref nothing names SHALL be shown as its kind and the first 8 characters of its ID.
- The roadmap and the project names SHALL be read through the shared 30 minute gate of [FR-025](./FR-025-per-project-last-good.md).

### What it shows

- With refs shown, from the user or the program, the Scope view SHALL show one card for them in place of the lane cards, with ix-board's progress over each ref under [FR-016](./FR-016-isolated-selectors.md), and the Work view SHALL count only their tickets.
- A shown initiative SHALL be expanded to its projects under [FR-021](./FR-021-initiative-expansion.md).
- A shown ref SHALL stay applied whether or not a lane reports it or anything names it.
- The mod SHALL NOT run `agent-msg focuses` or `agent-msg work scope`.

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-020-AC-2 | `/factory scope <name>` stores the ref ix-board resolves, and the command, the banner and the Work header show the name. | Test |
| FR-020-AC-3 | Given ix-board answers `ambiguous` with two candidates, `/factory scope <name>` lists both with their refs, and the choice is unchanged. | Test |
| FR-020-AC-4 | Given ix-board answers `unknown`, `/factory scope <name>` says so and the choice is unchanged. | Test |
| FR-020-AC-5 | `/factory scope A, B` resolves both inputs in one call and stores both refs in order. | Test |
| FR-020-AC-6 | A shown project nothing names is drawn as `project` and the first 8 characters of its ID. | Test |
| FR-020-AC-7 | A chosen project shows one card with progress over that project, in place of the lane cards. | Test |
| FR-020-AC-8 | A chosen initiative is expanded to its projects and shows their progress. | Test |
| FR-020-AC-9 | A chosen ref that no lane reports stays applied. | Test |
| FR-020-AC-11 | The mod runs no `agent-msg focuses` command and asks no lane report for a shown scope. | Test |

## Dependencies

- **Upstream**: [US-012](../usecase/US-012-know-why-and-choose-a-scope.md)
- **See also**: [FR-011](FR-011-program-scope.md), [FR-013](FR-013-scoping.md), [FR-014](FR-014-user-choice.md), [FR-016](FR-016-isolated-selectors.md), [FR-021](FR-021-initiative-expansion.md), [NFR-004](../non-functional/NFR-004-selection-never-blocks.md)
