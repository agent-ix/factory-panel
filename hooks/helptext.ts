// The words `/factory help` prints about choosing what the panel shows, and the agent skill
// (skills/factory-panel/SKILL.md) repeats verbatim: tests/e2e/static.check.ts fails when the two differ.
// This file imports nothing, so that the check can load it outside the engine.

/** The commands only a person can type, one per line, each with what it does. */
export const USER_COMMANDS: readonly string[] = [
  '/factory scope Release Train  show an initiative, project or ticket by name or ref; all shows every lane',
  '/factory use scope,lanes      the modules, in this order',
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
  'ix-board program show --json                                           the program and the refs it shows',
]
