export type Machine = {
  name: string
  /** seconds since the machine's ix-relay watcher last pushed a sample; null when never seen */
  lastSeenSecs: number | null
  leads: number
  panesWorking: number
  panesIdle: number
  panesDone: number
  /** percent busy over the last 2 minutes; null until a node exporter is scraped */
  cpuPct: number | null
  /** percent of memory in use; null until a node exporter is scraped */
  memPct: number | null
  /** hottest sensor in Celsius; null until a node exporter is scraped */
  tempC: number | null
  /** Claude Code spend over the last 24 hours, USD */
  spend24hUsd: number | null
}

export type HerdrAgent = {
  agent: string
  status: string
  title: string
  workspace: string
  paneId: string
}

export type HerdrView = {
  running: boolean
  version: string
  agents: HerdrAgent[]
}

export type RelayCheck = { check: string; status: string; subject: string | null; message: string }

export type RelayView = {
  ok: boolean
  redis: string
  watchers: { machine: string; status: string; message: string }[]
  warnings: number
  deadLetters: number
  inboxWaiting: number
  checks: RelayCheck[]
}

export type BoardAgent = {
  team: string
  agent: string
  status: string
  machine: string
  paneId: string
  title: string
  lastTurnAgeSecs: number | null
}

export type BoardView = {
  teams: string[]
  agents: BoardAgent[]
  error: string | null
}

export type Freshness = {
  prometheusAt: number | null
  prometheusError: string | null
  nodeMetricsSeen: boolean
  herdrAt: number | null
  herdrError: string | null
  herdrOutside: boolean
  relayAt: number | null
  relayError: string | null
  boardAt: number | null
  boardBusy: boolean
}

// ---------------------------------------------------------------- Scope pane

export type ScopeProject = {
  /** The record key or id this row is drawn under. */
  key: string
  /** The ref the project was called by. */
  ref: string
  /** The project id of the answer or record; null for a milestone, a ticket and a project never answered. */
  id: string | null
  name: string
  /** True when no answer and no record of at most 24 hours exists: the row carries a short mark and no counts. */
  failed: boolean
  done: number
  total: number
  inProgress: number
  /** null where the answer lacks the key: drawn as `-` */
  ready: number | null
  blocked: number | null
  /** In-progress tickets with no recent activity, a part of `inProgress`; null where the answer lacks the key. */
  stalled: number | null
  /** ms since the epoch of the success this progress comes from; null for a failed row */
  at: number | null
  /** True when this is a recorded value of an earlier success, because the call of the project failed or was not made. */
  old: boolean
  /** Stage counts of the open work by state. */
  stages: Record<string, number> | null
}

/** An initiative drawn with its projects, and the roll-up of those counted. */
export type ScopeInitiative = {
  /** The initiative id where the selector is one, else its name: the key of its collapsed state. */
  key: string
  name: string
  /** `projects unknown` or `initiative not found` where it could not be expanded. */
  failed: string | null
  projects: ScopeProject[]
  counted: number
  enumerated: number
  done: number
  total: number
  inProgress: number
  remaining: number
  ready: number | null
  blocked: number | null
  /** In-progress tickets with no recent activity, a part of `inProgress`; null where the answer lacks the key. */
  stalled: number | null
  partial: boolean
  /** The oldest success among counted old projects. */
  oldestAt: number | null
}

/** The header total over every distinct counted project. */
export type ScopeHeader = {
  done: number
  total: number
  inProgress: number
  remaining: number
  ready: number | null
  blocked: number | null
  /** In-progress tickets with no recent activity, a part of `inProgress`; null where the answer lacks the key. */
  stalled: number | null
  /** Stage counts by state, from `open_by_state`. */
  stages: [string, number][]
  counted: number
  enumerated: number
  notExpanded: number
  partial: boolean
  oldestAt: number | null
  complete: boolean
}

/** One entry of the footer warning: a failed project, an initiative that cannot be expanded, or a source error. */
export type ScopeWarning = { kind: 'project' | 'initiative' | 'source'; name: string; text: string; id: string | null }

export type ScopeCard = {
  /** The lane's herdr address, e.g. hub:TEAM:arch, for a lane's scope; the scope value for the shown scope. */
  address: string
  machine: string
  kind: string
  summary: string
  /** Derived from the agents of the lead's work report: failed, running, waiting, done or unknown. */
  status: string
  /** How many refs of each kind the card is made of. */
  parts: { initiatives: number; projects: number; tickets: number }
  /** When the lane's scope was set (`set_at_ms`); null for the shown scope. */
  setAt: number | null
  /** ms since the epoch when ix-board was asked */
  fetchedAt: number | null
  initiatives: ScopeInitiative[]
  /** Projects, milestones and tickets of the scope that no selected initiative holds. */
  loose: ScopeProject[]
  header: ScopeHeader | null
  warnings: ScopeWarning[]
  /** The name shown in place of the address: the chosen scope's. */
  title: string | null
  /** `chosen` for the chosen initiative or project; null for a lane's own scope. */
  via: 'chosen' | null
  /** For one of several programs' cards: the whole scope shown, which it is part of. */
  partOf?: string
  /** Lines the card adds: no selectors, earlier outcome. */
  notes: string[]
  /** What the scope is made of: its refs, chosen or the program's, or a lane's. */
  selectors: { kind: 'initiative' | 'project' | 'milestone' | 'ticket'; ref: string; project?: string; label?: string }[]
}

/** An initiative or project leads report, with its Linear name where one is known; `value` is what the choice stores. */
export type ScopeOption = { value: string; kind: 'initiative' | 'project' | 'ticket'; id: string; name: string | null }

/** The shown scope and its name: the description, else the names of its refs. */
export type ChosenScope = { value: string; name: string | null }

/** A source's error, shown on the pane and in `/factory show`. */
export type SourceError = { source: string; text: string }

/** `scope` is the scope and teams the last finished read was made for, `heldFor` those the cards held were found for. */
export type ScopeMeta = { at: number | null; busy: boolean; error: string | null; errors: SourceError[]; scope?: string; heldFor?: string; chosen?: ChosenScope }

// ---------------------------------------------------------------- Escalations and Relay panes

export type EscalationStatus = 'waiting' | 'investigating' | 'resolved'

export type Escalation = {
  id: string
  status: EscalationStatus
  ticket: string
  lead: string
  filed: string
  machine: string
  kind: string
  context: string
  options: string[]
  recommendation: string
  decision: string
  hasDetail: boolean
}

/** The Escalations pane's views: still open (waiting or investigating), resolved, or hidden by the person. */
export type EscalationFilter = 'open' | 'resolved' | 'hidden'

export type Announcement = { at: string; from: string; to: string; text: string }

export type RelayMeta = { at: number | null; error: string | null; human: string }

// ---------------------------------------------------------------- Team pane

export type TeamMetric = {
  key: string
  label: string
  /** the latest value, null when the series is absent */
  value: number | null
  /** whether `value` is a lower bound: the largest count of one of several scopes */
  atLeast: boolean
  unit: 'count' | 'rate' | 'seconds' | 'share'
  /** the last sample of each cell of the last 6 hours, oldest first; null where a cell has none */
  history: (number | null)[]
  /** the share of its population the exporter measured, 0 to 1; null where it does not say */
  coverage: number | null
  /** why there is no `value`; null where there is one */
  reason: string | null
}

/** The counts of 7 UTC days, oldest first and today last; null for a day with no sample. `atLeast` marks lower bounds. */
export type DailyRow = { counts: (number | null)[]; atLeast: boolean; /** why a day has no count */ reason: string }

export type TeamView = {
  /** the Linear team key, else the exporter's team id */
  team: string
  /** whether `team` is a team key the series carry */
  keyed: boolean
  metrics: TeamMetric[]
  /** completed issues and merged PRs per day */
  days: { closures: DailyRow; merges: DailyRow }
}

export type TeamMeta = { at: number | null; error: string | null }

/** One metric class of a team's retro delta: its mark and the metrics that regress. */
export type RetroClass = { id: string; rating: 'red' | 'amber' | 'green' | 'unknown'; regressing: string[]; unavailable: number; total: number }

/** A team's retro health: its classes, or `null` classes with the reason there is no baseline. */
export type RetroView = { team: string; classes: RetroClass[] | null; latest: string | null; reason: string | null }

export type RetroMeta = { at: number | null; error: string | null }

/** A lane of a host that is stuck, or waiting on something that is no fault, and why. */
export type LaneNote = { lane: string; kind: 'stuck' | 'waiting'; reason: string }

/** One host of the fleet; a figure is null where it is not known. `needs` is the shortfall of ready work above 0. */
export type HostRow = { host: string; working: number | null; stuck: number | null; idle: number | null; waiting: number; lanes: LaneNote[]; cpu: number | null; done: number | null; best: number | null; needs: number | null; isChurning: boolean }

/** The fleet as read at `at`, with what is missing and why. */
export type CapacityView = { hosts: HostRow[]; why: string[]; /** why a host has no done/h */ doneWhy: string[]; at: number }

// ---------------------------------------------------------------- Leads pane

export type LeadTicket = {
  id: string
  project_id?: string | null
  title: string
  state: string
  status: string
  responsibility: string
  prs: { number: number; url: string; state: string }[]
  review?: string | null
}
export type LeadRow = {
  host: string
  lane: string
  role: string
  session: string
  execution: string
  assignment: string
  responsibility: string
  attention: string
  state_since_ms?: number | null
  progress_at_ms?: number | null
  progress_source?: string | null
  occupied?: number | null
  slots?: number | null
  reason?: string | null
  tickets: LeadTicket[]
  workers: string[]
  history: string[]
  next?: string | null
  primary?: string | null
  gaps?: string[] | null
}
export type LeadList = { program: string; observed_ms: number; evidence_complete: boolean; leads: LeadRow[] }
export type LeadResult = { name: string; list: LeadList | null; error: string | null }

// ---------------------------------------------------------------- Work pane

/** A pull request of a ticket, as ix-board's scope status lists it. */
export type WorkPr = { url: string; repo: string; number: number | null; status: string; draft: boolean }

/** A ticket of the scope status: started, or closed lately. `prs` is null where ix-board is too old to say. */
export type WorkIssue = {
  identifier: string
  title: string
  state: string
  prs: WorkPr[] | null
  /** when the answer naming it was read */
  at?: number | null
  /** the ids of its project and milestone, of an `ix-board issues` answer: null in none, absent where not said */
  project?: string | null
  milestone?: string | null
  /** Linear's state category, when it last updated the ticket and when a PR of it was last opened or merged */
  stateType?: string
  updatedAt?: number | null
  prAt?: number | null
}

/** The lanes by lead address: `since` is the time a stuck lane has been so for at least. */
export type WorkLanes = { at: number; lanes: Record<string, { state: string; reason: string | null; isStuck: boolean; since: number | null }> }

export type WorkSignal = {
  address: string
  session: string | null
  native: { occupied: number; slots: number; active: { ticket: string; status: string }[] } | null
  gaps: number | null
  at: number
  scopeAt: number | null
  turn: boolean | null
  queued: number | null
  inFlight: number | null
  commitAge: number | null
  quiet: boolean
  status: string | null
  ticket: string | null
  action: string | null
}

/** One entry of ix-board's `activity[]`: `at` in ms since the epoch. */
export type WorkActivity = { at: number; kind: 'merged' | 'closed' | 'opened'; identifier: string; title: string; project: string; repo: string | null; number: number | null }

/**
 * What one answer of ix-board says of tickets; `activity` is null where ix-board has no such field. `cutAt` is set
 * where ix-board cut the activity at its cap: entries older than this time (ms since the epoch) are missing. Of an
 * answer held for the views, `at` is when it was read, null where none ever was, and `error` why the latest read
 * failed. `ticketsOnly` marks the read of single tickets, which says nothing of what was merged.
 */
export type WorkBoard = { issues: WorkIssue[]; activity: WorkActivity[] | null; cutAt?: number; at?: number | null; error?: string | null; ticketsOnly?: true; unknown?: string[]; /** the tickets that read asked for */ asked?: string[]; /** the tickets wanted that no read has asked for, or could */ left?: string[] }

/** The gated `ix-board issues` answer: the tickets asked for, those answered, and when. */
export type TicketsAnswer = { /** the TICKETS_SHAPE of the build that read it */ shape?: number; at: number; asked: string[]; issues: WorkIssue[]; /** those asked for that Linear has no record of */ unknown: string[] }

export type WorkAgent = { name: string; ticket: string; role: string; status: string; reportedAt: number | null }

/**
 * A lead of `agent-msg who` with the agents of its work report. `error` is why the latest read failed, and `readAt`
 * when the report drawn was read: null where none ever was, so that nothing is known of the lead.
 */
export type WorkLead = { address: string; session?: string; status: string; reportedAt: number | null; agents: WorkAgent[]; scope: WorkLeadScope | null; error: string | null; readAt: number | null }

/** A lane's scope: its description, its ticket refs, and when it was set. */
export type WorkLeadScope = { description: string; tickets: string[]; at: number | null }

/**
 * `relayError` is why the last read of the leads gave nothing new: no list of leads, or no report of any lead.
 * `listed` counts the leads that read asked, `silent` names those that answered with no report, and `pending` counts
 * those another session was reading.
 */
export type WorkMeta = { at: number | null; busy: boolean; error: string | null; relayError: string | null; listed: number; silent: string[]; pending: number; /** the teams of every lead `agent-msg who` lists */ teams: string[] }

/** The choice open under the Work tab's header, and why a choice failed. */
export type WorkPicker = { open: 'teams' | null; error: string | null }

/** A reviewer, spec or gate agent starting or finishing on a ticket, from `agent-msg work events`. */
export type WorkRoleEvent = { at: number; role: 'review' | 'spec' | 'gate'; step: 'start' | 'done'; ticket: string; address: string }

/**
 * What the event stream has said of those roles: the latest events, oldest first, and where each assignment
 * (lead, agent, ticket) stands, so that a repeated report adds no event. `error` is the last read's problem.
 */
export type WorkFeed = { events: WorkRoleEvent[]; phase: Record<string, 'running' | 'done'>; error: string | null; /** when the events were last read without failing */ at?: number; /** when an agent of each lead last changed role, status or ticket, and what each was */ turns?: Record<string, number>; marks?: Record<string, string> }

declare module 'claude-code' {
  interface PluginState {
    'factory-panel': {
      machines: Shaped<Machine[]>
      herdr: Shaped<HerdrView>
      relay: Shaped<RelayView>
      board: Shaped<BoardView>
      freshness: Shaped<Freshness>
      detail: 'none' | 'herdr' | 'relay' | 'board'
      cards: Shaped<ScopeCard[]>
      scopeMeta: Shaped<ScopeMeta>
      scopeCollapsed: string[]
      scopeShowDone: boolean
      scopeWarnings: boolean
      escalations: Shaped<Escalation[]>
      announcements: Shaped<Announcement[]>
      relayMeta: Shaped<RelayMeta>
      relayLeads: string[]
      escalationMeta: Shaped<RelayMeta>
      escalationFilter: EscalationFilter
      escalationHidden: string[]
      escalationAddress: Record<string, string>
      escalationBusy: string[]
      escalationSelected: string
      escalationDraft: string
      escalationConfirm: string
      escalationNotice: string
      relayAnnounce: string
      relayTarget: string
      relayConfirm: string
      relayNotice: string
      teams: Shaped<TeamView[]>
      teamMeta: Shaped<TeamMeta>
      retro: Shaped<RetroView[]>
      retroMeta: Shaped<RetroMeta>
      retroOpen: string[]
      teamOpen: string[]
      retroWarn: boolean
      capacity: Shaped<CapacityView | null>
      hostsOpen: string[]
      workLeads: Shaped<WorkLead[]>
      workLast: Shaped<Record<string, number>>
      workMeta: Shaped<WorkMeta>
      workPicker: Shaped<WorkPicker>
      workFeed: Shaped<WorkFeed>
      workLanes: Shaped<WorkLanes | null>
      workSignals: Shaped<WorkSignal[] | null>
      workProjects: Record<string, string | null>
      workNameError: string | null
      workBoards: Shaped<Record<string, WorkBoard>>
      workTickets: Shaped<WorkBoard | null>
      workOpen: string[]
      workAll: boolean
      workWarnings: boolean
      leadAttention: boolean
      leadFolds: string[]
      leadList: Shaped<LeadResult[]>
      showOwners: boolean
    }
  }
}
