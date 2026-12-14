# factory-panel

factory-panel is a Claude Code plugin that keeps the state of an Agent IX factory in view while you work: what is wrong, how far your project has come and what needs you.

## What you see

In the classic layout there is one line above the prompt. Each cell on it starts with a number and shows one thing: machines up or down, this machine's load, your scope and its progress, tickets ready, the lead, the lanes, the work in hand (tickets, open PRs, merges of the last 24 hours), escalations waiting, relay problems, tickets closed today. A cell with nothing to report is left out. A machine that has not reported shows as no data, never as healthy. The work cell reads `N tickets · M PRs open · K merged 24h`, N the tickets in hand of the leads with a current report, at most 2 hours old. `≥` is a number that may be short (`≥N tickets (r/t leads)` where fewer leads report than are listed, a ticket whose PRs ix-board does not name, merges ix-board does not list or has not been asked for lately), `+L old` counts the tickets only older reports name, `—` is a number that is not known, with the reason in brackets, and an ix-board answer over 35 minutes old has its age said.

In the fullscreen layout the same views are docked at the right of the chat as tabs and there is no line above the prompt.

The views behind the cells are:

| View | Shows |
| --- | --- |
| Factory | Each machine's up or down, CPU, memory and temperature, agents by status, 24-hour spend, and the herdr, ix-relay and ix-board state |
| Scope | One card for the scope shown, from your choice or your program: its initiatives with their projects nested under them, progress, Ready and Blocked, and one warning icon. Under `all`, one card per lane scope |
| Work | One line a host: a bar of its leads’ tickets by state (`█` done, `▓` in review, `▒` being worked on, `░` not started, `?` unread), their count, `⚠ N` stuck leads, `⏱ N` leads with a time warning and `▲ N` unread reports. A host opens to a line a lead (`QSL:code  ███▓▒░  6  ⚠ 2h`): `⚠` is stuck (its lane waits on a permission, question or login, or a tool call ran past its limit), `⏱` a report over 2 hours old or a working lane with no ticket, role or PR change for 2 hours, `▲` a report not read. A lead opens to what its alert means and its tickets under their Linear projects, each a row of state mark, id, title, `[pr]`, `[review×N]`, `[spec]` and `[gate]` badges and age. Old leads fold behind `▸ ⏱ N` and leads that report no work behind their own line. The bars need one `ix-board --json issues` read of every reported ticket (every 5 minutes, shared by the sessions), the relay’s work reports and events, and the watcher’s lane series; project names are read when a lead is opened. `▸ Recent` is closed until pressed, then lists the recent merges (`a` shows every kind). Under a scope, a lead’s tickets are those of the scope; a lead with none is folded away and tickets whose project is unknown are kept apart. PRs and merges need ix-board 0.9.0 |
| Leads | Each program’s leads grouped by host, with session state, responsibility, time in state and tickets in assignment order. Requires ix-board 0.22.0 or later. |
| Escalations | What the leads escalated, open first, with context, options and recommendation |
| Message (`/factory relay`) | A message to every lead or one lead, and the recent broadcasts |
| Team | For each Linear team its figures with sparklines: closed and merged; in progress, blocked and oldest; ready; first review and PR cycle, with the rest behind `more`; one retro health line; and a Hosts table (working, stuck, idle, CPU, done/h) |

## How to use it

- Open more: type `/factory`. It opens Scope when the scope cell is shown and Factory otherwise. `/factory scope`, `/factory work`, `/factory leads`, `/factory escalations`, `/factory relay`, `/factory team` and `/factory factory` open one view directly.
- Switch: with a view open in the classic layout, type a cell's number at an empty prompt. A number typed while the prompt holds text goes into the prompt. In the fullscreen layout, click a tab or type `/factory` and the view name.
- Refresh and close: `r` refreshes the open view and Esc closes it and gives the keyboard back to the prompt.
- Reading: the mod reads a source only while a view that draws it is on screen, and catches up when the view appears. In herdr and tmux that excludes a session whose pane is off view.
- Help: `/factory help` answers these questions in the words of your layout.
- Short forms: `/scope`, `/escalations`, `/relay` and `/team` are the same as `/factory` with that word.

## Choosing what to show

The mod asks no question. It reads who the session is from the relay (`agent-msg whoami`, an address like `host:TEAM:segment`) and shows this machine, the scope of your program and your own team's lanes: the cells local, scope, lead, lanes and work. If the relay does not answer within five seconds the band is drawn anyway, shows everything, and says it could not tell who this session is.

What is shown is decided one feature at a time. The features are the cells (`health`, `local`, `lanes`, `agents`, `spend`, `scope`, `queue`, `lead`, `work`, `attention`, `relay`, `team`), the hosts (`all` or `local`), the scope and the teams list. For the scope the first of these that is set wins:

1. Your choice for this pane, made with `/factory scope`.
2. The scope of your program, read with `ix-board --json program list --mine`. A coordinator that runs several programs sees one card for each, and the band shows the first and `+N`. Where that command fails, the pane says why and shows no scope until it is fixed or you choose one.
3. `all`, where the list is empty and ix-board could load every program that may be yours (a program it could not load is said on the pane, the band and `/factory show`): one card for each lane of the selected teams that has a lane scope.

For the cells, hosts and teams your choice wins, else the automatic view from the relay.

| Command | Effect |
| --- | --- |
| `/factory use queue,lanes` | Show these cells, in this order |
| `/factory scope Release Train` | Show an initiative, project or ticket by its Linear name or a ref; several are separated by commas. `all` shows every lane's scope |
| `/factory teams QSL,ENG` | The teams whose lanes show, `all` for every team (the default is your own). A team that matches nothing is kept and the band says so |
| `/factory hosts all` | `all` shows every machine (and puts the host list first), `local` only this one |
| `/factory show` | Prints the program, each feature with its value and its source (`user`, `program` or `default`), and the session key |
| `/factory show fetch` | Prints what the mod has read since the session started: by source, its reads, processes, HTTP calls, bytes, p50/p95 time, failures, slow answers, skipped reads and the outcomes of the shared gate. With `FACTORY_PANEL_METER=1` the same counts are written to `~/.ix/factory-panel/meter-<session>.json` every 5 minutes, with the Linear requests the gated reads spent (approximate: ix-board's counters are machine-wide) |
| `/factory reset` | Clears your choices, so the pane follows the program's scope |

Teams and scope are two settings. Teams say whose lanes are listed; the scope narrows their tickets and never adds a team. The Work tab has both at its top, `Work   Teams: QSL, quoin ▾   Scope: FSL alpha`. Pressing `Teams` changes the teams; only `/factory scope` changes the scope.

Your choices are kept in `~/.ix/factory-panel/choices/<key>.json`. The key is the relay address with `:` and any character outside letters, digits, `_`, `.` and `-` replaced by `_` (`host1:QSL:code` is `host1_QSL_code`), or `default` when the session has no placement. Without a file for the key the mod reads `default.json` in the same folder. A stored scope that is not `all` or a list of refs, or a file with a `focus` key, shows no card: the pane, the band and `/factory show` name the file and the value and say to type `/factory reset` or `/factory scope`.

The header of the Scope pane says where its scope comes from: `program <P>`, `your choice for this pane`, or `all lanes`. Its warning, and a line of `/factory show`, says why these cards are shown: `program scope: <name>`, `your choice: <name>`, `lane scopes of <teams>`, `lane scopes of every team`, `no lane scope in <teams>` or `could not tell who this session is, showing the scope of every lane`. `/factory show` and a choice command read the scope themselves when no view has, through the same gates, and wait up to 5 seconds. Until a read has ended they say `scope data: not read yet` and do not claim that no lane has a scope; afterwards they say how old the data is.

Open **Leads** to see everyone in the programs returned by `ix-board --json program list --mine`. Hosts start open. Press a host to fold it or a lead to inspect its full address, execution, capacity, reason for attention, last progress, tickets, PRs, reviews, workers and recovery history. An idle lead can still own an open PR. The time beside the lead measures time in its state. The expanded row identifies the last observed milestone, such as a commit or a merged PR, and shows its age separately.

Press `a` to show only leads that need attention, including unknowns. Host counts and occupied/total worker slots still cover every lead on that host. The ticket strip shows done/total and keeps assignment order. Read ✓ as done, × canceled, ▶ active, ○ ready, · pending, ! blocked and ? unknown. A narrow strip ends in `+N` for tickets you can see by opening the lead.

Press `o` in **Scope** to show owners and responsibilities below matching tickets and projects. Both views include all hosts unless you explicitly chose `/factory hosts local`. They share one read of `ix-board --json lead list --program <name>` per visible program each minute. Press `r` to request a refresh. The panel marks incomplete evidence and shows the age of older samples when reads fail. These views never wake or assign a lead.

Open a lead on **Work** to see the latest local fleet sample. The line shows the parent turn, relay messages queued and in flight, the age of the last local branch commit and the duty ix-board recommends for a visible ticket. A quiet branch can have an open turn. A queued message alone does not mark a lead stuck.

The panel reads the local ledger written by `ix-board fleet status` or `ix-board fleet tick` when the installed build includes fleet signals. The Work view never starts a live fleet probe. Samples expire after five minutes. A changed assignment hides the old recommendation.

With a complete sample for the same session and assignment, Work uses the workers observed by the harness. `workers 2/3 · 1 attributed · 1 unattributed` means two of three slots are in use and one worker has a verified ticket in the assignment. Missing coverage leaves the relay report in place.

For a lead with a fixed queue, Work shows the total tickets the planner approved and the target inventory per lane. The total includes approvals already used. A dependency can still prevent an approved ticket from starting.

### Scope

A scope is `all`, or an ordered list of refs: `initiative:<Linear ID>`, `project:<Linear ID>` or `ticket:<identifier>`, with an optional description. `/factory scope` passes its names or refs to `ix-board scope resolve` and stores the refs it prints. A name that ix-board finds ambiguous or unknown is refused, with the candidates and their refs listed. The Scope pane and the Work tab show each ref by its Linear name, else by its kind and the first 8 characters of its ID. An initiative's projects and their progress come from ix-board.

A program keeps its scope in its scope file, and each lane keeps its own in the relay (`agent-msg work`). Under `all`, each lane's card is named by its scope's description and dated by when it was set.

### An agent sets what the panel shows

An agent cannot type `/factory`. It changes the program's scope, which every pane without a choice of its own follows:

```bash
ix-board scope set --program <P> <name|ref>... [--description <text>]
ix-board scope set --lane <address> <name|ref>... [--description <text>]
ix-board --json program list --mine
```

Within about 30 seconds of a Scope or Work pane being on screen, `~/.ix/factory-panel/progress.json` names the scope each session shows under `scopes.<session key>`, with its value, its source and the program names, so an agent can check the change arrived. Agents never write or edit a file under `~/.ix/factory-panel/`. The plugin ships this as an agent skill, `skills/factory-panel/SKILL.md`.

### Team tab

Each team shows its figures with sparklines in fixed columns, two to a line where the pane has room, grouped as: `closed` and `merged` (today, with the last seven days); `in progress`, `blocked` and `oldest` (the oldest age in a stage); `ready` issues; `first review` and `PR cycle` medians. `more` holds leaf work remaining, ready unmerged PRs, findings by severity and changes requested. A figure that is not known is left out, and one `○` beside the team’s name says what is missing and why when pressed.

`Health` is one line a team, `◔ Health  retro 1d ▸` or `○ Health  no retro ▸`; pressed, it says what the retro checks, what regresses, when it last ran and the command that runs it.

`Hosts` has a row a host: `working`, `stuck` and `idle` lanes, `CPU` and `done/h`, with `(best N)` once a best is recorded; a column no host has a figure of is not drawn, and until then a host reads `—` there. Pressing a host lists its stuck lanes with their reasons. A lane the watcher marks `wait_loop` repeats a sleep or poll line, which an agent waiting on a build also does, so it is counted as waiting and not as stuck. After a host’s figures, `↓ N` is a shortfall of N ready tickets, `◌ N` the lanes in a wait loop and `⏱ 2h` a churning host, one whose lanes have worked with nothing finished for 2 hours; pressing them says so in words.

### When a source fails

The leads' work reports are read once for the Scope and Work views, at most eight at a time, each given 20 seconds since a lead on another machine is reached through ssh; a Redis, herdr or ssh failure that may pass is tried once more. The sessions of a machine share the reads of leads on other machines through `~/.ix/factory-panel/lead-reports.json`: one session claims and reads a lead, at most eight claims stand at once, a report read in the last 50 seconds is not read again, and a lead there that reports nothing is asked every 5 minutes. A lead that cannot be read is drawn from the report last read and marked old, or listed as not read.

Each source keeps to its own part of the view. ix-board is asked about all the projects of a scope in one call (`ix-board --json scope status --project <ref> --project <ref>`), and about each milestone and ticket on its own. At most four ix-board processes of progress and ticket reads run at once across every scope, each call is given up on after 20 seconds, and a refresh ends after 60 seconds. An ix-board that is missing, refuses your credentials, does not answer the combined call in time or is rate limited by Linear shows one error and no more calls; such an error is never blamed on a project.

A project with bad data, such as a ticket that references a milestone that is not available, makes the whole combined call fail. The mod finds it (from the id in the error, else by asking for halves, in at most 12 further calls), remembers it in `known-bad.json` for every session, leaves it out of the combined call, and asks for it alone at most once an hour or when you press the refresh key. The other projects draw. Where no status call answers at all and the errors do not name every project, that is taken for ix-board's own trouble: one error, nothing remembered, and another try after 5 minutes.

An initiative of the scope is expanded to its projects first: from the project list cached in `progress.json` while that is less than 6 hours old, else from `ix-board --json roadmap` (by id where the roadmap lists ids, else by the initiative's exact name), else by one `scope status --initiative <uuid>` call whose projects are used as they come, else from the older cached list. An initiative that cannot be expanded is one row, `projects unknown`, and the projects the scope lists directly are still drawn; it is tried again after an hour. The initiative row reads `X of Y projects`, is marked partial only when a project is missing, and says `includes old data (oldest 5m)` where a counted project is drawn from its record. The header sums every distinct counted project once and prints the stage counts; it is never drawn as complete while a part is missing, old or not expanded.

Each initiative shows its projects indented beneath it with a bar and `done/total`, and can be collapsed; Remaining, Ready and Blocked are in the expanded warning and in `/factory show`; completed projects are hidden unless shown. A combined answer does not say which project a blocker belongs to, so a project asked together with others shows `-` for Blocked, and the header counts each open blocker of the scope once. Ready of an initiative, of the header and of the band's queue cell is `-` while any counted project's Ready is unknown, never a smaller number. Errors never appear in the card body. One warning, `⚠ N`, sits on the freshness row of the card; clicking it expands the full messages with ticket, milestone and project, the banner and the notes of the card. `/factory show` lists the same errors.

Progress is read at most once every 30 minutes across all sessions on the machine; the refresh key asks again once 60 seconds have passed. A project that fails shows its last good progress as a normal row with a dim age after its counts (`13m`; the age is in the warning tone past 60 minutes) and counts in its initiative; one with no record of at most 24 hours is shown failed, under its name, with no counts. A failed project does not shorten the 30 minutes. Only an error of the source holds the refresh for 5 minutes instead, marked as an earlier outcome, and the refresh key asks again at once. An error the mod only infers from refusals, which could be a project's doing, is held twice as long each time it repeats, up to 30 minutes, and the key asks after 60 seconds. A Linear rate limit is one ix-board error with no further calls until its time has passed. A card whose scope has no ref says `no selectors`.

Known limitation: ix-board fails a whole call when one ticket references a milestone missing from its project, and the roadmap lists names, not ids. An initiative that has this defect cannot be expanded until the data is fixed, the roadmap carries ids, or a project list was cached while it worked.

The last good progress is kept in `~/.ix/factory-panel/progress.json`, shared by the sessions on the machine, by project id with the project's name, and with the project list of each initiative under the key `initiatives`; a record is dropped when no refresh has shown it for 24 hours. Errors of the other sources (`agent-msg work`, Prometheus) are shown on the card of the module that uses them, and `/factory show` lists every failing source with its error and the age of its last success. A failing source never blocks another or the first paint.

All of the mod's own files are under `~/.ix/factory-panel/`: the choices, the last good progress with the scope each session shows, the known-bad selectors and the Linear rate-limit cache.

## Advanced settings

All settings are optional and appear in the config menu.

| Setting | What it does |
| --- | --- |
| `inlineView` | What a classic session shows: band, status or off. Default off |
| `openOnStart` | Open the panes when a fullscreen session starts. Default off; `/factory` opens them |
| `prometheusUrl` | Prometheus to query. Empty uses the shared ix config, then this host's relay endpoint, then the factory's |
| `grafanaUrl` | Grafana for dashboard links. Empty follows Prometheus's name |
| `teams` | Comma-separated herdr workspace labels. The ix-board query list for a session the relay cannot identify, used only when no choice names teams. For such a session the board is fetched for these teams alone, so lanes show only them |
| `refreshSeconds` | How often Prometheus is polled and the choice files are re-read while a view that draws them is on screen. The program and its scope are read every 30 seconds. herdr and `agent-msg doctor` are read once a minute, or at this interval where it is longer |

ix-board reads of Linear (progress and the roadmap) share a gate across sessions on a machine. It keeps each read's result and any Linear retry time in `~/.ix/factory-panel/linear-gate.json`, runs each read at most once every 30 minutes (60 seconds for a manual refresh, 5 minutes after an error of the source) and calls ix-board again only after a Linear rate limit has passed. So does the read of single tickets, `ix-board --json issues`, made again after 5 minutes only where a ticket was not asked for. The file is replaced whole, and a write drops entries nobody has read for a day (those of 0.7.0, after an hour). A cache an earlier version left in `~/.cache/factory-panel/` is read once as the starting point and never written. `ix-board agents` reads herdr and makes no Linear call: the sessions share it for 60 seconds through `~/.ix/factory-panel/agents-gate.json`, which Linear's rate limit does not hold.

A source that fails or answers slowly is read less often, up to every 5 minutes.

The engine draws into a terminal whether or not it can be seen, so before reading for a terminal view the mod asks herdr (`herdr api snapshot`) or tmux (`tmux display-message`), at most once every 15 seconds. Nothing is read while herdr shows another tab (or another pane zoomed over this one), or while no tmux client is viewing the window; reads resume within 15 seconds of coming back, and `r` always reads. Where the answer is unknown the mod reads: outside herdr and tmux, with tmux inside herdr, without herdr's Claude integration, or when the command fails. A terminal window that is hidden or covered counts as on screen.

With two or more clients attached to one herdr server (a second window, or another machine's `herdr --machine`), herdr reports only the view of the client that last switched. A panel that only another client views stops reading until that client switches tab, also after the other clients leave. Set the environment variable `FACTORY_PANEL_VIEW_CHECK=off` to read wherever a view is drawn.

## Install

Install from the agent-ix marketplace:

```bash
claude plugin marketplace add agent-ix/agent-plugins
claude plugin install factory-panel@agent-ix
```

## Developing

Install the plugin from the marketplace, then in a checkout of this repository run:

```bash
claude plugin validate .
claude plugin test .
node --test tests/e2e/static.check.ts
node tests/e2e/layouts.mjs
node tests/e2e/onscreen.mjs
```

`static.check.ts` checks this README and the hotkeys against the plugin's source. `layouts.mjs` drives real sessions in tmux in both layouts and saves captures under `tests/e2e/evidence/`. `onscreen.mjs [seconds-per-phase] [plugin-folder]` logs every read made while views are on and off screen, including behind another herdr tab (on a herdr server of its own) and in a tmux session nobody is attached to, against stand-in commands and a stand-in metrics service, and checks the Work and Team tabs and the work cell draw what was read. Both scripts run their sessions in this repository, or in the folder `FP_E2E_CWD` names; Claude Code must already be trusted there, since neither script answers that question. Each session has a temporary HOME holding a copy of the login keys and of that folder’s trust, and a link to the keychain; nothing else of yours is copied or linked. Requirements and their tests are in `spec/`; see `docs/STYLE.md` for the colours, spacing and widgets the views share.
