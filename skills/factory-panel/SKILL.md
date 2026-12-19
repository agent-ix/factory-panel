---
name: factory-panel
description: Change or check what the factory-panel mod shows, and read its /factory show output. Use when asked to point the panel at an initiative, project or ticket, when the Scope pane shows the wrong thing, or when a user pastes /factory show output.
---

# factory-panel

factory-panel is a Claude Code mod. It draws panes beside the chat and a band above the prompt. An agent cannot type `/factory`: an agent changes what the panel shows through ix-board, and asks the user to type a `/factory` command only where this page says so.

## What the panel shows and where it comes from

| Part | Shows | Comes from |
| --- | --- | --- |
| Scope pane and the band's scope cell | One card for the scope shown, with progress over its refs (one card per program where the session has several); under `all`, one card per lane of the selected teams | The pane's own choice (`/factory scope`), else the programs' scopes (`ix-board --json program list --mine`), else `all` where that list is empty with each lane's scope (`agent-msg work --lead <address> show`) |
| Progress on a card | Done, in progress, stalled, ready, blocked and the rest, per initiative and project | `ix-board scope status` |
| Leads pane | Each lead has one row with a session icon, done/total and time in state. Open a lead for tickets and PRs, then diagnostics for evidence. Use `a` to filter for attention or `o` in Scope to show owners. | `ix-board --json lead list --program <name>` with ix-board 0.24.0 or later |
| Work pane | The lanes' tickets, narrowed to the scope shown | `agent-msg work`, `ix-board issues` |
| Factory pane, band cells local and health | Machines, panes, spend | Prometheus, herdr, ix-relay |
| Escalations, Relay and Team panes | The inbox, announcements, team metrics | `agent-msg escalations`, the relay, `ix-board retro` |

A scope is an ordered list of refs (`initiative:<Linear ID>`, `project:<Linear ID>`, `ticket:<identifier>`) with an optional description. A program keeps its scope in its scope file; a lane keeps its own in the relay.

## Changing what the panel shows

Run ix-board. Every pane of the program that has no choice of its own follows the program's scope.

<!-- factory-agent:start -->
```
ix-board scope set --program <P> <name|ref>... [--description <text>]   change what the panel shows
ix-board scope set --lane <address> <name|ref>... [--description <text>]   change one lane's scope
ix-board --json program list --mine                                    the programs of this session and the refs each shows
```
<!-- factory-agent:end -->

Never write or edit any file under `~/.ix/factory-panel/`. The panel writes them; a hand-written file there is an error the user has to clear.

## Checking that it arrived

1. `ix-board --json program list --mine` lists your program with `scope.refs` and `scope.description` as you set them. A coordinator that runs several programs sees one entry, one `Program:` line and one Scope card for each.
2. Within about 30 seconds of a Scope or Work pane being on screen, `~/.ix/factory-panel/progress.json` names the scope under `scopes.<session key>`: `value` (the refs joined by commas, `all`, or `error`), `source` (`program`, `user` or `default`) and `program` (the program names, joined by commas). Read it; do not write it.
3. `source` `user` means the user chose a scope for that pane, which outranks the program's. Ask the user to type `/factory reset` if they want the program's scope back.

## Commands only the user can type

<!-- factory-help:start -->
```
/factory scope Release Train  show an initiative, project or ticket by name or ref; all shows every lane
/factory use scope,lanes      the modules, in this order
/factory watch QSL            watch a program from any session, with or without a lane address; off stops, no name picks the only program
/factory teams QSL,ENG        the teams whose lanes show; all is every team
/factory hosts all            all | local machines
/factory show                 what is shown and where each value came from
/factory show fetch           what the panel has read since the session started
/factory reset                back to the program scope and the automatic view
/factory help                 this help
```
<!-- factory-help:end -->

Ask the user to type one when:

- the pane shows a scope error naming a file under `~/.ix/factory-panel/choices/`: `/factory reset`;
- they want one pane to show something other than the program's scope: `/factory scope <name>`;
- you need to see what the panel holds: `/factory show`, and ask them to paste the output.

## Reading pasted /factory show output

```
Session key: host1_QSL_code (address host1:QSL:code, third segment: code)
Program: QSL, scope initiative:5c1e… set by host1:QSL:arch 4m ago (finish the alpha)
  modules  local, scope, lead, lanes, work   [default] automatic
  hosts    local   [default] automatic
  scope    FSL Alpha (initiative:5c1e…)   [program] the program's scope
  teams    QSL   [default] automatic
program scope: finish the alpha
scope data: read 12s ago, progress from 40s ago
```

<!-- factory-show:start -->
```
Program: <P>, scope <refs>    a program's scope, shown wherever this pane has no choice of its own; one line and one card for each program
Program: none (<why>)         no program lists this session: the scope is all, each lane its own
watching <P>                  this pane watches program P by its own choice: its scope, coordinator, lanes and teams show
Program: unreadable (<why>)   ix-board program list failed or could not load a program: the pane, band and show say why; never all
scope unusable: <why>         the stored choice or the program cannot be read: nothing is shown in its place, never all
[user] [program] [default]    where a value came from: this pane's choice, the program, the automatic view
```
<!-- factory-show:end -->

- If it says `Program: unreadable`, fix what ix-board says (run `ix-board --json program list --mine` yourself) before changing any scope; the panel shows no scope until then.
- A `scope unusable` line that names a file under `choices/`: ask the user to type `/factory reset` or `/factory scope <name>`.
- The line after the features says why these cards are shown: `program scope: <name>`, `program scopes: <names>` for several programs, `your choice: <name>`, `lane scopes of <teams>`, `no lane scope in <teams>`, or that the session could not be identified.
- `scope data: not read yet: …` means no read has finished; nothing is known to be missing yet.
- `Note:` lines name a file the panel ignored and why.
