---
id: FR-013
title: Scoping hosts, scope and teams
type: FR
relationships:
  - target: "ix://agent-ix/factory-panel/US-007"
    type: implements
  - target: "ix://agent-ix/factory-panel/US-008"
    type: implements
  - target: "ix://agent-ix/factory-panel/FR-020"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-019"
    type: traces_to
---
# FR-013: Scoping hosts, scope and teams

## Description

**M65 cutover.** `all` and team and host filters apply to the authorized projection. A missing session identity or owner binding displays an attributable unavailable status with no broader data. Earlier fallback examples that display every lane or host on identity failure are superseded. [M65 view authority](../machines/FR-1620.md)

The mod SHALL narrow the hosts, scopes, tickets and lanes it shows to the selection made for each.

## Behavior

- The default hosts scope SHALL be `local`.
- The hosts scope `all` SHALL show every machine.
- Teams and scope SHALL be two settings, each chosen and remembered on its own.
- The teams setting SHALL say which leads are listed and read: one or more teams, or `all`, which is every team.
- The default `teams` list SHALL be the session's own team.
- A `teams` selection SHALL replace the default `teams` list.
- A `teams` list that names `all` SHALL select every team.
- The scope setting SHALL be `all` or an ordered list of refs ([FR-020](./FR-020-scope-choice.md)), chosen by the user or set for the program ([FR-011](./FR-011-program-scope.md)).
- The default scope SHALL be `all`.
- A stored scope of `all`, in any case, SHALL mean `all`.
- A scope SHALL narrow what is shown within the selected teams.
- A scope SHALL NOT change or widen the selected teams.
- With scope `all` the mod SHALL show one card per lane of the selected teams that has a lane scope, named by the lane scope's description and dated `set <age>` from its `set_at_ms`, together under each team in the order the teams are listed, under the team's name where more than one team is shown.
- With refs shown the Scope view and band SHALL show their card in place of the lane cards.
- A stored scope that is unusable SHALL show no card and say what is wrong, as [FR-014](./FR-014-user-choice.md) says.
- The Work view SHALL narrow its tickets by the scope as [FR-028](./FR-028-work-tab.md) says.
- Lanes SHALL show only the teams of the `teams` list.
- Where `agent-msg whoami` fails and no `teams` selection exists, the mod SHALL show every machine, every lane scope and every team's lanes.
- Where `agent-msg whoami` fails and a `teams` selection exists, the mod SHALL restrict lane scopes and lanes to those teams.
- Where `agent-msg whoami` fails, the mod SHALL say it could not tell who this session is.

## Acceptance Criteria

| ID | Criteria | Verification |
|----|----------|--------------|
| FR-013-AC-1 | Given lane scopes for `host1:QSL:code`, `host2:ENG:code` and `host3:SWM:code`, the session `host1:QSL:plan` and nothing selected, only the QSL card is shown. | Test |
| FR-013-AC-2 | Given `teams` of QSL and ENG, the view groups the lane cards under QSL and ENG, and given every team it shows every card. | Test |
| FR-013-AC-3 | Given hosts `local` the band shows only this machine, and given `all` it shows every machine. | Test |
| FR-013-AC-4 | Given refs shown, the Scope view and band show their card in place of the lane cards, and with scope `all` the lane cards of the selected teams. | Test |
| FR-013-AC-5 | Given a chosen scope no progress is held for yet, neither the Scope view nor the band is blank. | Test |
| FR-013-AC-6 | Given a stored scope that is not `all` or a list of refs, no card is shown and a note names the file and the value. | Test |
| FR-013-AC-7 | Given a stored scope of `all` in any case, the scope is `all`. | Test |
| FR-013-AC-8 | Given whoami fails and no `teams` selection, the band shows every machine, every lane scope and all lanes, and says it could not tell who the session is. | Test |
| FR-013-AC-9 | Given whoami fails and `teams` of ENG, lane scopes and lanes show only ENG. | Test |
| FR-013-AC-10 | Given the session `host1:QSL:code` and no `teams` selection, lanes shows only QSL, and given `teams` of ENG it shows only ENG. | Test |
| FR-013-AC-11 | Given `teams` naming `all`, every team is selected. | Test |

## Dependencies

- **Upstream**: [US-007](../usecase/US-007-own-scope.md), [US-008](../usecase/US-008-coordinator-teams.md)
- **See also**: [FR-011](FR-011-program-scope.md), [FR-019](FR-019-scope-banner.md), [FR-020](FR-020-scope-choice.md)
