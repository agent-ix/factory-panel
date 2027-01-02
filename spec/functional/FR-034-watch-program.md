---
id: FR-034
title: Watching a program from any session
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-010"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-011"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-014"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-027"
    type: traces_to
---
# FR-034: Watching a program from any session

## Description

**M65 cutover.** The watch input requests a canonical M65 program selection. M03 establishes current program authority. Watching cannot bypass scope, select a synthetic program or take precedence over a higher authorized choice. [M65 view authority](../machines/FR-1620.md)

The mod SHALL let a session that is not a placed lead, such as one outside herdr or one in the desktop app, watch a program by its own choice. A surface that attaches, interactive or not, draws and opens the panes.

## Behavior

### Watching

- `/factory watch <program>` SHALL store the program name in the `program` key of the session's choice file ([FR-014](./FR-014-user-choice.md)), with or without a lane address.
- `/factory watch` with no name SHALL watch the program when `ix-board --json program list` lists exactly one, and otherwise name the programs and leave the choice unchanged.
- `/factory watch`, with or without a name, and `/factory watch off` SHALL each answer in one line, and errors too; `/factory show` keeps the full report.
- `/factory watch off` SHALL remove the choice. A name that is not a listed program SHALL be rejected with the listed names, and the choice left unchanged.
- A session with the choice SHALL read `ix-board --json program list` without `--mine` and use the program of that name in place of the programs that list the session. Its scope, coordinator, lanes and leads follow that program ([FR-011](./FR-011-program-scope.md), [FR-033](./FR-033-leads.md)). A program that is not listed SHALL be an error, never the scope `all`.
- Where the user has chosen no teams or hosts, a watched program SHALL show the teams of its coordinator and lanes and all hosts.

### Surfaces

- The first read of the selection SHALL follow a surface attaching (`session.attach`), not the host's `isInteractive`, so that a desktop session the engine counts as non-interactive reads and draws.
- Panes SHALL open on an attach whose viewport docks panes, whether or not the session is interactive. A desktop client SHALL count as docking panes whatever layout it reports.
- `/factory` SHALL give the docked answer where a desktop client is attached and no terminal is.
- A session with no surface attached SHALL read and draw nothing.

### Outside herdr

- Where `HERDR_ENV` is not `1` and the herdr snapshot cannot be read, the herdr chip SHALL read `not in herdr` in the inactive color, with no error.

## Acceptance Criteria

| ID | Criteria | Verification |
| --- | --- | --- |
| FR-034-AC-1 | A session that watches a program, with no lane address, shows that program's scope on the Scope pane on both the terminal and desktop surfaces, read with `program list` and no `--mine`. A program that is not listed shows an error and not `all`. | Test |
| FR-034-AC-2 | `/factory watch <program>`, `/factory watch` with one program, `/factory watch off` and an unknown name behave as stated, each answering in one line; the choice file holds the program name. | Test |
| FR-034-AC-3 | A watched program's teams and all hosts show where the user chose none. | Test |
| FR-034-AC-4 | A non-interactive session opens its panes when a docking viewport or a desktop client attaches, whatever `isFullscreen` says, and reads the selection; `/factory` on the desktop gives the docked answer and on the terminal keeps its own layout's; a session with no attach reads and opens nothing. | Test |
| FR-034-AC-5 | Outside herdr the herdr chip reads `not in herdr` in the inactive color; inside herdr a failed read still warns. | Test |

## Dependencies

- ix-board 0.24.0 or later supplies `program list` without `--mine`.
