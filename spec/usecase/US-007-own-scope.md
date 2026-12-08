---
id: US-007
title: See only my own scope
type: US
relationships:
  - target: "ix://agent-ix/factory-panel/FR-012"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-013"
    type: traces_to
  - target: "ix://agent-ix/factory-panel/FR-005"
    type: traces_to
---
# US-007: See only my own scope

## Story

**As a** lead working in a session that shares a factory with other leads
**I want** the view to show my own scope and my own machine
**So that** I am not distracted by every other lead's work.

## Context

A view of every lane's scope makes it unclear which one is mine. The relay knows which session this is and its team, and the program knows its scope, so the mod can narrow what it shows without being told.

## Acceptance Examples (Illustrative)

### US-007-EX-1: A lead among other leads

- **Given** three leads are registered on the relay and this session is one of them
- **When** the session starts with nothing selected
- **Then** the band shows the scope of this session's program, or the lane scopes of its own team where the program has none, and this machine, and none of the other teams' leads

### US-007-EX-2: The session cannot tell who it is

- **Given** the relay does not answer
- **When** the band draws
- **Then** it shows the configured teams, or everything when none are configured, and says it could not tell who this session is
