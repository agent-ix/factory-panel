---
id: FR-014
title: User choice of display
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-010"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-010"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-019"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-020"
    type: traces_to
---
# FR-014: User choice of display

## Description

**M65 cutover.** The existing inputs are presentation intent. The native M65 client prepares and submits protected choices and renders the exact winning or refused outcome. Prior choice files and lane placement are not authoritative inputs. Invalid input is visible and cannot widen scope. [M65 view authority](../machines/FR-1620.md)

The mod SHALL let the user choose the modules, scope, teams and hosts of a pane from `/factory`, and the choice outranks every other source.

## Behavior

### Commands

- `/factory use <modules>` SHALL replace the module selection with the listed modules.
- `/factory scope <all|name|ref>[, <name|ref>...]` SHALL set the scope of the pane, where each name is the text between commas, spaces included.
- The mod SHALL resolve the names or refs of `/factory scope` and store the refs as [FR-020](./FR-020-scope-choice.md) says.
- The Scope pane SHALL state the reason for its scope as [FR-019](./FR-019-scope-banner.md) says.
- `/factory scope` with no argument SHALL open the Scope view and print the scope shown and how to change it.
- `/factory teams <list|all>` SHALL replace the `teams` selection.
- The Work view SHALL offer the teams choice at its top, `Teams: <teams> ▾`, which writes the same choice file as the command ([FR-028](./FR-028-work-tab.md)), and SHALL name the scope shown as `Scope: <name>`, which only `/factory scope` changes.
- A team that matches nothing SHALL be kept in the `teams` selection and reported as matching nothing.
- `/factory hosts <all|local>` SHALL set the hosts scope.
- The mod SHALL reject a value that is not valid for a choice, name the valid values, and leave the choice unchanged.
- The mod SHALL reject `/factory use` with no argument and name the valid modules.

### The choice file

- The mod SHALL store a choice in `~/.ix/factory-panel/choices/<key>.json`, where `<key>` is the output of `agent-msg whoami` with every `:` replaced by `_`, or `default` when the session has no placement, after which every character outside `[A-Za-z0-9_.-]` is replaced by `_`.
- The mod SHALL NOT use the working directory as part of the key.
- The file SHALL be a JSON object with the optional keys `modules` (list of module names), `hosts` (`all` or `local`), `scope` (`"all"`, one ref, or a list of refs) and `teams` (list of team names, or `["all"]`).
- Only the commands of this requirement SHALL write the file.
- The mod SHALL re-read the file on each refresh.
- Where the key's file does not exist, or is ignored because it is not a JSON object or not valid JSON, the mod SHALL read `default.json` there.
- The mod SHALL ignore a key it does not know, and treat a `modules` list with no known module name, an empty list, or a value of the wrong type as not selected.
- A `scope` value that is not `all`, a ref or a list of refs SHALL show no scope: the Scope pane, the band and `/factory show` SHALL say the file, the value and what to type, and SHALL NOT show `all` in its place.
- A file with a `focus` key, which an earlier version wrote, SHALL show no scope and say to type `/factory reset`.
- The mod SHALL show one note naming the file and the reason when it ignores a file or a value, in `/factory show` and once in the band line, and SHALL NOT repeat the band note on later refreshes of the same file content.
- The mod SHALL treat a missing `~/.ix/factory-panel` directory as no choice.
- Where two sessions share one key, the last write to the choice file SHALL win.
- `/factory reset` SHALL write an empty JSON object to the key's own choice file, and SHALL NOT change `default.json` or any other key's file.

### Show and read

- `/factory show` SHALL print each feature with its value and the source that decided it, being `user`, `program` or `default`, and the program line of [FR-011](./FR-011-program-scope.md).
- `/factory show` SHALL print the session's key and the third segment of its address verbatim.
- `/factory show` and a choice command SHALL read the scope before they print, although no view that draws it is on screen.
- A read for a command SHALL pass the same gates as a view's reads, so that no command asks ix-board sooner than the 30 minute gate of [FR-025](./FR-025-per-project-last-good.md) allows.
- A choice command SHALL read for what it has just chosen.
- `/factory show` SHALL read the scope only where it is due.
- The mod SHALL print what it holds once that read ends, or after 5 seconds where it has not ended.
- Where no read has ended for the scope and teams now selected, `/factory show` and a choice command SHALL print `scope data: not read yet`.
- The mod SHALL NOT count a read in which the leads could not be listed as a read that has ended.
- Where no such read has ended, `/factory show` and a choice command SHALL NOT say that no lane has a scope.
- Where such a read has ended, they SHALL print `scope data: read <age>`, with the age of the oldest progress shown where there is progress.
- The help SHALL list each choice command with one example.
- The mod SHALL NOT register a command for these choices other than `/factory` and the aliases of [FR-003](./FR-003-one-command.md).

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-014-AC-1 | `/factory use queue,lanes` makes the band show queue and lanes, a later `/factory use scope` replaces them, and a later session with the same key shows scope. | Test |
| FR-014-AC-2 | `/factory scope Release Train`, `/factory teams QSL` and `/factory hosts all` each change the named choice and no other. | Test |
| FR-014-AC-3 | `/factory scope <a name with spaces>` asks ix-board to resolve that whole name. | Test |
| FR-014-AC-4 | `/factory hosts bogus` names `all` and `local` and leaves the hosts scope unchanged. | Test |
| FR-014-AC-5 | `/factory use bogus` and `/factory use` with no argument each name the valid modules and change nothing. | Test |
| FR-014-AC-6 | `/factory teams NOPE` keeps `NOPE`, and the band says team NOPE matched nothing. | Test |
| FR-014-AC-7 | `/factory show` prints each feature with its value and a source that is `user`, `program` or `default`, matching where each came from. | Test |
| FR-014-AC-8 | `/factory show` for the session `host1:QSL:code` prints the key `host1_QSL_code` and the word `code`. | Test |
| FR-014-AC-9 | `/factory reset` returns each feature to the program's scope or its default and `/factory show` says so. | Test |
| FR-014-AC-10 | Choices made for the session `host1:QSL:code` do not change the band of the session `host2:ENG:plan`. | Test |
| FR-014-AC-11 | `/factory help` lists `use`, `scope`, `teams`, `hosts`, `show` and `reset`, each with an example. | Test |
| FR-014-AC-12 | The plugin registers `/factory` and the aliases of FR-003 and no other command. | Test |
| FR-014-AC-13 | For two sessions with the same key, a choice made in the first and then one in the second leaves the second's choice in effect for both. | Test |
| FR-014-AC-14 | Given a malformed key choice file and a `default.json` of choices, the choices of `default.json` apply, and after `/factory reset` the key has none and `default.json` is unchanged. | Test |
| FR-014-AC-15 | With no view drawn nothing reads the scope until `/factory show` is typed, which reads it once and prints its age; a second `/factory show` within 2 minutes reads nothing. | Test |
| FR-014-AC-16 | With `agent-msg who` not answering, `/factory show` prints after 5 seconds that the scope data is not read yet, and does not say no lane has a scope. | Test |
| FR-014-AC-17 | With the progress read less than 30 minutes ago, `/factory show` and a choice command make no ix-board `scope status` call. | Test |
| FR-014-AC-18 | With `agent-msg who` failing, `/factory show` prints that the scope data is not read yet with that error, and does not say no lane has a scope. | Test |
| FR-014-AC-19 | `/factory teams all` selects every team and `/factory scope all` sets the scope to `all`, each leaving the other choice. | Test |
| FR-014-AC-20 | A teams choice made in the Work view's header is in the choice file and leaves the scope choice as it was. | Test |
| FR-014-AC-21 | Given a choice file whose `scope` is a name, an empty list or a ref of no known kind, the Scope pane, the band and `/factory show` name the file and the value, say to type `/factory scope` or `/factory reset`, and show no card. | Test |
| FR-014-AC-22 | Given a choice file with a `focus` key, no scope is shown and the pane and `/factory show` say to type `/factory reset`. | Test |
| FR-014-AC-23 | Given a choice file whose content is not a JSON object or is not valid JSON, the display is as if no file existed and one note names the file and the reason. | Test |
| FR-014-AC-24 | Given the same malformed file over three refreshes, the band shows the note once and `/factory show` shows it each time. | Test |
| FR-014-AC-25 | Given no `~/.ix/factory-panel` directory, the band shows the fallback modules, no note, and the mod creates no choice file. | Test |
| FR-014-AC-26 | Given the address `host1:QSL:../../x`, the key contains only characters of `[A-Za-z0-9_.-]` and the file read lies directly inside `~/.ix/factory-panel/choices/`. | Test |
| FR-014-AC-27 | Given a file with an unknown key, or a `modules` list that is empty, holds only unknown names or is not a list, the known keys apply, the fallback modules show, and `/factory show` names the reason. | Test |

## Dependencies

- **Upstream**: [US-010](../usecase/US-010-choose-display.md)
- **See also**: [FR-010](FR-010-features.md), [FR-011](FR-011-program-scope.md), [FR-019](FR-019-scope-banner.md), [FR-020](FR-020-scope-choice.md)
