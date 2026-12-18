// The words `/factory help` prints about choosing what the panel shows, and the agent skill
// (skills/factory-panel/SKILL.md) repeats verbatim: tests/e2e/static.check.ts fails when the two differ.
// This file imports nothing, so that the check can load it outside the engine.

/** The commands only a person can type, one per line, each with what it does. */
export const USER_COMMANDS: readonly string[] = [
  '/factory scope Release Train  show an initiative, project or ticket by name or ref; all shows every lane',
  '/factory use scope,lanes      the modules, in this order',
  '/factory watch QSL            watch a program from any session, with or without a lane address; off stops, no name picks the only program',
  '/factory teams QSL,ENG        the teams whose lanes show; all is every team',
  '/factory hosts all            all | local machines',
  '/factory show                 what is shown and where each value came from',
  '/factory show fetch           what the panel has read since the session started',
  '/factory reset                back to the program scope and the automatic view',
  '/factory help                 this help',
]

/** How an agent changes what the panel shows: the program's scope, which every pane without a choice follows. */
export const AGENT_LINES: readonly string[] = [
  'ix-board scope set --program <P> <name|ref>... [--description <text>]   change what the panel shows',
  'ix-board scope set --lane <address> <name|ref>... [--description <text>]   change one lane\'s scope',
  'ix-board --json program list --mine                                    the programs of this session and the refs each shows',
]

/** How to read the lines of `/factory show` that say where the scope comes from. */
export const SHOW_LINES: readonly string[] = [
  "Program: <P>, scope <refs>    a program's scope, shown wherever this pane has no choice of its own; one line and one card for each program",
  'Program: none (<why>)         no program lists this session: the scope is all, each lane its own',
  'watching <P>                  this pane watches program P by its own choice: its scope, coordinator, lanes and teams show',
  'Program: unreadable (<why>)   ix-board program list failed or could not load a program: the pane, band and show say why; never all',
  'scope unusable: <why>         the stored choice or the program cannot be read: nothing is shown in its place, never all',
  '[user] [program] [default]    where a value came from: this pane\'s choice, the program, the automatic view',
]
