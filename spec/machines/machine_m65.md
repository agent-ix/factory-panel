---
id: machine_m65
title: "M65 Operator view and selection"
type: state_machine
object: state_machine
relationships:
  - {type: references, target: ix://agent-ix/factory-panel/subject_m65}
  - {type: consumes, target: ix://agent-ix/dev-team/E263}
  - {type: consumes, target: ix://agent-ix/dev-team/E264}
  - {type: consumes, target: ix://agent-ix/dev-team/E265}
  - {type: consumes, target: ix://agent-ix/dev-team/E266}
  - {type: consumes, target: ix://agent-ix/dev-team/E485}
  - {type: consumes, target: ix://agent-ix/dev-team/E486}
  - {type: consumes, target: ix://agent-ix/dev-team/E487}
  - {type: consumes, target: ix://agent-ix/ix-board/E222}
  - {type: consumes, target: ix://agent-ix/ix-board/E223}
  - {type: consumes, target: ix://agent-ix/ix-board/E226}
  - {type: consumes, target: ix://agent-ix/ix-board/E227}
  - {type: consumes, target: ix://agent-ix/ix-board/E228}
  - {type: consumes, target: ix://agent-ix/ix-board/E229}
  - {type: consumes, target: ix://agent-ix/ix-board/E230}
  - {type: consumes, target: ix://agent-ix/ix-board/E240}
  - {type: consumes, target: ix://agent-ix/ix-board/E241}
  - {type: consumes, target: ix://agent-ix/ix-board/E242}
  - {type: consumes, target: ix://agent-ix/dev-team/E262}
  - {type: consumes, target: ix://agent-ix/factory-panel/M65-ReadRequested}
  - {type: consumes, target: ix://agent-ix/factory-panel/M65-RefreshDue}
  - {type: raises, target: ix://agent-ix/factory-panel/M65-RefreshDue}
  - {type: references, target: ix://agent-ix/factory-panel/M65-RequestSharedRead}
  - {type: references, target: ix://agent-ix/factory-panel/M65-ForwardOwnerCommand}
operating_contract:
  owner: ix://agent-ix/factory-panel/FR-1620
  subject: ix://agent-ix/factory-panel/subject_m65
  common_contract: ix://agent-ix/dev-team/FR-020
  common_revision: "aba3ce767b18eb268c1bbbb18876d9297d0da7a9"
  initial_state: Unselected
  terminal_states: ["Closed"]
  actors:
    - {id: client, authority: ix://agent-ix/factory-panel/FR-1620}
    - {id: operator, authority: ix://agent-ix/factory-panel/FR-1620}
    - {id: source_layer, authority: ix://agent-ix/ix-board/M50}
    - {id: cache, authority: ix://agent-ix/ix-board/M51}
    - {id: validator, authority: ix://agent-ix/ix-board/M50}
    - {id: journal, authority: ix://agent-ix/ix-board/M55}
    - {id: observation_store, authority: ix://agent-ix/ix-board/M56}
    - {id: measurement_clock, authority: ix://agent-ix/ix-board/M64}
    - {id: view_clock, authority: ix://agent-ix/factory-panel/FR-1620}
  transitions:
    - {id: open_view, operation: open_view, event: ix://agent-ix/dev-team/E263, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: refuse_open, operation: refuse_open, event: ix://agent-ix/dev-team/E263, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: request_selection, operation: request_selection, event: ix://agent-ix/dev-team/E485, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: refuse_selection, operation: refuse_selection, event: ix://agent-ix/dev-team/E485, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: select_scope, operation: select_scope, event: ix://agent-ix/dev-team/E264, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_unresolved, operation: show_unresolved, event: ix://agent-ix/dev-team/E264, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_resolution_unknown, operation: show_resolution_unknown, event: ix://agent-ix/dev-team/E264, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_resolution, operation: ignore_resolution, event: ix://agent-ix/dev-team/E264, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: attach_read, operation: attach_read, event: ix://agent-ix/ix-board/E222, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: join_read, operation: join_read, event: ix://agent-ix/ix-board/E222, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: refuse_read, operation: refuse_read, event: ix://agent-ix/ix-board/E222, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: read_without_selection, operation: read_without_selection, event: ix://agent-ix/ix-board/E222, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_fresh_cache_hit, operation: show_fresh_cache_hit, event: ix://agent-ix/ix-board/E223, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_empty_cache_hit, operation: show_empty_cache_hit, event: ix://agent-ix/ix-board/E223, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_incomplete_cache_hit, operation: ignore_incomplete_cache_hit, event: ix://agent-ix/ix-board/E223, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_cache_hit, operation: ignore_unselected_cache_hit, event: ix://agent-ix/ix-board/E223, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_fresh_validation, operation: show_fresh_validation, event: ix://agent-ix/ix-board/E226, actor: validator, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_partial_validation, operation: show_partial_validation, event: ix://agent-ix/ix-board/E226, actor: validator, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_empty_validation, operation: show_empty_validation, event: ix://agent-ix/ix-board/E226, actor: validator, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_incomplete_validation, operation: ignore_incomplete_validation, event: ix://agent-ix/ix-board/E226, actor: validator, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_validation, operation: ignore_unselected_validation, event: ix://agent-ix/ix-board/E226, actor: validator, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_fresh_publication, operation: show_fresh_publication, event: ix://agent-ix/ix-board/E227, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_partial_publication, operation: show_partial_publication, event: ix://agent-ix/ix-board/E227, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_empty_publication, operation: show_empty_publication, event: ix://agent-ix/ix-board/E227, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_incomplete_publication, operation: ignore_incomplete_publication, event: ix://agent-ix/ix-board/E227, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_publication, operation: ignore_unselected_publication, event: ix://agent-ix/ix-board/E227, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_fresh_replay, operation: show_fresh_replay, event: ix://agent-ix/ix-board/E241, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_partial_replay, operation: show_partial_replay, event: ix://agent-ix/ix-board/E241, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_empty_replay, operation: show_empty_replay, event: ix://agent-ix/ix-board/E241, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_incomplete_replay, operation: ignore_incomplete_replay, event: ix://agent-ix/ix-board/E241, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_replay, operation: ignore_unselected_replay, event: ix://agent-ix/ix-board/E241, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_fresh_observation, operation: show_fresh_observation, event: ix://agent-ix/ix-board/E242, actor: observation_store, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_partial_observation, operation: show_partial_observation, event: ix://agent-ix/ix-board/E242, actor: observation_store, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_empty_observation, operation: show_empty_observation, event: ix://agent-ix/ix-board/E242, actor: observation_store, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_incomplete_observation, operation: ignore_incomplete_observation, event: ix://agent-ix/ix-board/E242, actor: observation_store, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_observation, operation: ignore_unselected_observation, event: ix://agent-ix/ix-board/E242, actor: observation_store, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_stale_failure, operation: show_stale_failure, event: ix://agent-ix/ix-board/E228, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_failed_failure, operation: show_failed_failure, event: ix://agent-ix/ix-board/E228, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_old_failure, operation: ignore_old_failure, event: ix://agent-ix/ix-board/E228, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_failure, operation: ignore_unselected_failure, event: ix://agent-ix/ix-board/E228, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_stale_deferral, operation: show_stale_deferral, event: ix://agent-ix/ix-board/E229, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: show_failed_deferral, operation: show_failed_deferral, event: ix://agent-ix/ix-board/E229, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_old_deferral, operation: ignore_old_deferral, event: ix://agent-ix/ix-board/E229, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_unselected_deferral, operation: ignore_unselected_deferral, event: ix://agent-ix/ix-board/E229, actor: source_layer, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: stale_age, operation: stale_age, event: ix://agent-ix/dev-team/E486, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: remember_aged_age, operation: remember_aged_age, event: ix://agent-ix/dev-team/E486, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_aging_age, operation: ignore_aging_age, event: ix://agent-ix/dev-team/E486, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: stale_series, operation: stale_series, event: ix://agent-ix/dev-team/E262, actor: measurement_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: remember_aged_series, operation: remember_aged_series, event: ix://agent-ix/dev-team/E262, actor: measurement_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_aging_series, operation: ignore_aging_series, event: ix://agent-ix/dev-team/E262, actor: measurement_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: stale_cache, operation: stale_cache, event: ix://agent-ix/ix-board/E230, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: remember_aged_cache, operation: remember_aged_cache, event: ix://agent-ix/ix-board/E230, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_aging_cache, operation: ignore_aging_cache, event: ix://agent-ix/ix-board/E230, actor: cache, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: stale_journal, operation: stale_journal, event: ix://agent-ix/ix-board/E240, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: remember_aged_journal, operation: remember_aged_journal, event: ix://agent-ix/ix-board/E240, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_aging_journal, operation: ignore_aging_journal, event: ix://agent-ix/ix-board/E240, actor: journal, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: submit_command, operation: submit_command, event: ix://agent-ix/dev-team/E265, actor: operator, guard_mode: clause, permitted_effects: [ix://agent-ix/factory-panel/M65-ForwardOwnerCommand], emitted_events: []}
    - {id: refuse_command, operation: refuse_command, event: ix://agent-ix/dev-team/E265, actor: operator, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: close_view, operation: close_view, event: ix://agent-ix/dev-team/E266, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_close, operation: ignore_close, event: ix://agent-ix/dev-team/E266, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: expire_view, operation: expire_view, event: ix://agent-ix/dev-team/E487, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_idle, operation: ignore_idle, event: ix://agent-ix/dev-team/E487, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: reserve_explicit_read, operation: reserve_explicit_read, event: ix://agent-ix/factory-panel/M65-ReadRequested, actor: client, guard_mode: clause, permitted_effects: [ix://agent-ix/factory-panel/M65-RequestSharedRead], emitted_events: []}
    - {id: join_explicit_read, operation: join_explicit_read, event: ix://agent-ix/factory-panel/M65-ReadRequested, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: refuse_explicit_read, operation: refuse_explicit_read, event: ix://agent-ix/factory-panel/M65-ReadRequested, actor: client, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: reserve_due_refresh, operation: reserve_due_refresh, event: ix://agent-ix/factory-panel/M65-RefreshDue, actor: view_clock, guard_mode: clause, permitted_effects: [ix://agent-ix/factory-panel/M65-RequestSharedRead], emitted_events: []}
    - {id: join_due_refresh, operation: join_due_refresh, event: ix://agent-ix/factory-panel/M65-RefreshDue, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
    - {id: ignore_due_refresh, operation: ignore_due_refresh, event: ix://agent-ix/factory-panel/M65-RefreshDue, actor: view_clock, guard_mode: clause, permitted_effects: [], emitted_events: []}
  guards:
    - clause: open_verified
      evidence:
        - {fact: ix://agent-ix/dev-team/E263, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-1}
      on_unknown: wait-for-evidence
    - clause: open_refused
      evidence:
        - {fact: ix://agent-ix/dev-team/E263, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-1}
      on_unknown: wait-for-evidence
    - clause: selection_admitted
      evidence:
        - {fact: ix://agent-ix/dev-team/E485, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-2}
      on_unknown: wait-for-evidence
    - clause: selection_refused
      evidence:
        - {fact: ix://agent-ix/dev-team/E485, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-2}
      on_unknown: wait-for-evidence
    - clause: resolved
      evidence:
        - {fact: ix://agent-ix/dev-team/E264, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-2}
      on_unknown: wait-for-evidence
    - clause: unresolved
      evidence:
        - {fact: ix://agent-ix/dev-team/E264, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-2}
      on_unknown: wait-for-evidence
    - clause: resolution_unknown
      evidence:
        - {fact: ix://agent-ix/dev-team/E264, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-2}
      on_unknown: wait-for-evidence
    - clause: resolution_ignored
      evidence:
        - {fact: ix://agent-ix/dev-team/E264, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-2}
      on_unknown: wait-for-evidence
    - clause: read_admitted
      evidence:
        - {fact: ix://agent-ix/ix-board/E222, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_joined
      evidence:
        - {fact: ix://agent-ix/ix-board/E222, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_refused
      evidence:
        - {fact: ix://agent-ix/ix-board/E222, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: complete_e223
      evidence:
        - {fact: ix://agent-ix/ix-board/E223, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: complete_e226
      evidence:
        - {fact: ix://agent-ix/ix-board/E226, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: complete_e227
      evidence:
        - {fact: ix://agent-ix/ix-board/E227, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: complete_e241
      evidence:
        - {fact: ix://agent-ix/ix-board/E241, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: complete_e242
      evidence:
        - {fact: ix://agent-ix/ix-board/E242, authority: ix://agent-ix/ix-board/M56, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: partial_e226
      evidence:
        - {fact: ix://agent-ix/ix-board/E226, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: partial_e227
      evidence:
        - {fact: ix://agent-ix/ix-board/E227, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: partial_e241
      evidence:
        - {fact: ix://agent-ix/ix-board/E241, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: partial_e242
      evidence:
        - {fact: ix://agent-ix/ix-board/E242, authority: ix://agent-ix/ix-board/M56, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: verified_empty_e223
      evidence:
        - {fact: ix://agent-ix/ix-board/E223, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: verified_empty_e226
      evidence:
        - {fact: ix://agent-ix/ix-board/E226, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: verified_empty_e227
      evidence:
        - {fact: ix://agent-ix/ix-board/E227, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: verified_empty_e241
      evidence:
        - {fact: ix://agent-ix/ix-board/E241, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: verified_empty_e242
      evidence:
        - {fact: ix://agent-ix/ix-board/E242, authority: ix://agent-ix/ix-board/M56, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: stale_fallback_e228
      evidence:
        - {fact: ix://agent-ix/ix-board/E228, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: stale_fallback_e229
      evidence:
        - {fact: ix://agent-ix/ix-board/E229, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: failed_e228
      evidence:
        - {fact: ix://agent-ix/ix-board/E228, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: failed_e229
      evidence:
        - {fact: ix://agent-ix/ix-board/E229, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-4}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e223
      evidence:
        - {fact: ix://agent-ix/ix-board/E223, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e226
      evidence:
        - {fact: ix://agent-ix/ix-board/E226, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e227
      evidence:
        - {fact: ix://agent-ix/ix-board/E227, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e241
      evidence:
        - {fact: ix://agent-ix/ix-board/E241, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e242
      evidence:
        - {fact: ix://agent-ix/ix-board/E242, authority: ix://agent-ix/ix-board/M56, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e228
      evidence:
        - {fact: ix://agent-ix/ix-board/E228, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: result_ignored_e229
      evidence:
        - {fact: ix://agent-ix/ix-board/E229, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e222
      evidence:
        - {fact: ix://agent-ix/ix-board/E222, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e223
      evidence:
        - {fact: ix://agent-ix/ix-board/E223, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e226
      evidence:
        - {fact: ix://agent-ix/ix-board/E226, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e227
      evidence:
        - {fact: ix://agent-ix/ix-board/E227, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e241
      evidence:
        - {fact: ix://agent-ix/ix-board/E241, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e242
      evidence:
        - {fact: ix://agent-ix/ix-board/E242, authority: ix://agent-ix/ix-board/M56, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e228
      evidence:
        - {fact: ix://agent-ix/ix-board/E228, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: read_unselected_e229
      evidence:
        - {fact: ix://agent-ix/ix-board/E229, authority: ix://agent-ix/ix-board/M50, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: age_verified_e486
      evidence:
        - {fact: ix://agent-ix/dev-team/E486, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_verified_e262
      evidence:
        - {fact: ix://agent-ix/dev-team/E262, authority: ix://agent-ix/ix-board/M64, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_verified_e230
      evidence:
        - {fact: ix://agent-ix/ix-board/E230, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_verified_e240
      evidence:
        - {fact: ix://agent-ix/ix-board/E240, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_ignored_e486
      evidence:
        - {fact: ix://agent-ix/dev-team/E486, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_ignored_e262
      evidence:
        - {fact: ix://agent-ix/dev-team/E262, authority: ix://agent-ix/ix-board/M64, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_ignored_e230
      evidence:
        - {fact: ix://agent-ix/ix-board/E230, authority: ix://agent-ix/ix-board/M51, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: age_ignored_e240
      evidence:
        - {fact: ix://agent-ix/ix-board/E240, authority: ix://agent-ix/ix-board/M55, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: command_allowed
      evidence:
        - {fact: ix://agent-ix/dev-team/E265, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-6}
      on_unknown: wait-for-evidence
    - clause: command_refused
      evidence:
        - {fact: ix://agent-ix/dev-team/E265, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-6}
      on_unknown: wait-for-evidence
    - clause: close_verified
      evidence:
        - {fact: ix://agent-ix/dev-team/E266, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-7}
      on_unknown: wait-for-evidence
    - clause: close_ignored
      evidence:
        - {fact: ix://agent-ix/dev-team/E266, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-7}
      on_unknown: wait-for-evidence
    - clause: idle_verified
      evidence:
        - {fact: ix://agent-ix/dev-team/E487, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: idle_ignored
      evidence:
        - {fact: ix://agent-ix/dev-team/E487, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: guard_reserve_explicit_read
      evidence:
        - {fact: ix://agent-ix/factory-panel/M65-ReadRequested, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: guard_join_explicit_read
      evidence:
        - {fact: ix://agent-ix/factory-panel/M65-ReadRequested, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: guard_refuse_explicit_read
      evidence:
        - {fact: ix://agent-ix/factory-panel/M65-ReadRequested, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-3}
      on_unknown: wait-for-evidence
    - clause: guard_reserve_due_refresh
      evidence:
        - {fact: ix://agent-ix/factory-panel/M65-RefreshDue, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: guard_join_due_refresh
      evidence:
        - {fact: ix://agent-ix/factory-panel/M65-RefreshDue, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
    - clause: guard_ignore_due_refresh
      evidence:
        - {fact: ix://agent-ix/factory-panel/M65-RefreshDue, authority: ix://agent-ix/factory-panel/FR-1620, freshness_rule: ix://agent-ix/factory-panel/FR-1620-AC-5}
      on_unknown: wait-for-evidence
  clocks:
    - {id: displayed_age_e223, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/ix-board/E223, expires_as: ix://agent-ix/dev-team/E486, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: displayed_age_e226, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/ix-board/E226, expires_as: ix://agent-ix/dev-team/E486, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: displayed_age_e227, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/ix-board/E227, expires_as: ix://agent-ix/dev-team/E486, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: displayed_age_e241, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/ix-board/E241, expires_as: ix://agent-ix/dev-team/E486, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: displayed_age_e242, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/ix-board/E242, expires_as: ix://agent-ix/dev-team/E486, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: refresh_selection, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/dev-team/E264, expires_as: ix://agent-ix/factory-panel/M65-RefreshDue, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: refresh_cycle, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/factory-panel/M65-RefreshDue, expires_as: ix://agent-ix/factory-panel/M65-RefreshDue, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E485","ix://agent-ix/dev-team/E266","ix://agent-ix/dev-team/E487"]}
    - {id: session_idle, authority: ix://agent-ix/factory-panel/FR-1620, starts_on: ix://agent-ix/dev-team/E263, expires_as: ix://agent-ix/dev-team/E487, duration_rule: ix://agent-ix/factory-panel/FR-1620-AC-5, cancel_on: ["ix://agent-ix/dev-team/E266"]}
---

# [machine_m65] M65 Operator view and selection

[FR-1620](FR-1620.md) defines the owner authorities, fixed event/attempt joins and all permitted effects. The state, operation and guard binding types are the SWM-1545 revision `e8dc67c2fc852e5a40e6972e90e30474cb48d043`. The typed permission to request a shared read ends at M50, and the typed command permission ends at the declared owner handoff. The view has no provider mutation or admission authority.

In Unselected, E263 creates the durable session only when no record exists for its issuer-qualified identity. The following operations require a live session. At ingress, duplicate event IDs with verified identical issuer and original content replay the recorded result (T20). A content conflict is refused. For a Closed view, later events are ignored (T21), including results from cancelled/detached reads. A new E263 with a new identity opens a separate projection. Other events without an applicable row leave the current projection unchanged. In particular, late results for a finished attempt do not create another read.

The selector properties below are disjoint outcomes for one original event and source state. They are computed from authenticated, attributable evidence at the owner's revision. A computed `unknown`, `ignored` or refusal outcome is distinct from an unavailable selector. Real admission, expiry and installation require affirmative proof. A later authorized E485 may supersede any live selection or attempt, including Resolving. A response to its predecessor cannot match its new request and revision.

An authenticated explicit input or verified local refresh due input first reserves the exact active read attempt under the current session/selection fence and requests Board M50 through the typed shared-read permission. An identical active attempt joins without another request. An occupied, uncertain, wrong-cut or closed projection cannot reserve a replacement. Only then can Board's E222 attach its exact original SourceRun. The local request key, reserved attempt and authenticated owner record must join. E222 alone cannot allocate a local read attempt, call M50, act as a clock, or start provider access. An authorized M50 chain can return E229 after recording E222 without acquiring a live provider reservation. Hold results arriving before the matching E222 until the original Board record is verified.

Each displayed-age clock row lists an eligible result kind whose verified Fresh or Partial installation can anchor that logical clock. E486 consumes the exact current instance for the displayed observation once. Fetching or Stale can retain that same reading and its still-current deadline. Installing a different observation or ceasing to display the reading retires the deadline. NoData installs verified empty evidence without a new deadline, and Failed has no authorized displayed reading. E262, E230 and E240 can independently age exact verified-empty evidence and remove its current-empty assertion. A qualified source invalidation leaves any still-bound D-129 instance unspent.

Refresh begins on the selected E264 branch. It expires only as local M65-RefreshDue and advances at most once for the exact current configured deadline when its original disposition is recorded. The Board receipt consumes no client clock. Authenticated current contact supersedes the idle clock. Clock binding alone supplies neither a duration nor a run. D-129, D-130 and D-131 leave values unset.

```mermaid
stateDiagram-v2
    [*] --> Unselected
    Unselected --> Resolving: E485
    Resolving --> Selected: E264 resolved
    Resolving --> Unselected: E264 unresolved or unknown
    Selected --> Selected: local read reservation and M50 request
    Selected --> Fetching: exact reserved E222
    Fetching --> Fresh: complete rows
    Fetching --> Partial: attributable gaps
    Fetching --> NoData: verified empty
    Fetching --> Stale: failed or deferred with last good
    Fetching --> Failed: failed or deferred without last good
    Fresh --> Stale: exact ageing or invalidation
    Partial --> Stale: exact ageing or invalidation
    Stale --> Fetching: accepted E222
    Unselected --> Closed: E266 or verified E487
    Fetching --> Closed: E266 or verified E487
    Fresh --> Closed: E266 or verified E487
    Closed --> [*]
```

## Properties

| Field | Type | Multiplicity | Constraints |
|---|---|---|---|
| open_disposition | String | 0..1 | |
| selection_request_disposition | String | 0..1 | |
| resolution_disposition | String | 0..1 | |
| read_disposition | String | 0..1 | |
| result_disposition | String | 0..1 | |
| age_disposition | String | 0..1 | |
| command_disposition | String | 0..1 | |
| close_disposition | String | 0..1 | |
| idle_disposition | String | 0..1 | |
| explicit_read_disposition | String | 0..1 | |
| refresh_read_disposition | String | 0..1 | |

## Invariants

### open_verified

Authenticated principal may open the exact registered view session. The session identity is newly issued.

```filament
self.open_disposition = "admitted"
```

### open_refused

Open authentication, session identity, view declaration or registry authority failed or is unknown. Record the refusal without allocating a session.

```filament
self.open_disposition = "refused"
```

### selection_admitted

Qualified v2 request, authenticated and current session, with applicable precedence and exact scope request. Allocate its new revision and fence any prior attempt.

```filament
self.selection_request_disposition = "admitted"
```

### selection_refused

Malformed, unauthorized, unknown or losing request. Show the cause and retain the projection.

```filament
self.selection_request_disposition = "refused"
```

### resolved

Exact active E485 occurrence, session and selection revision, authenticated v2 resolved result, authorized unique current M03 scope and verified winning source.

```filament
self.resolution_disposition = "resolved"
```

### unresolved

Exact authenticated active E485 binding and verified v2 refusal reason. Clear the selected scope and render the reason.

```filament
self.resolution_disposition = "unresolved"
```

### resolution_unknown

Exact authenticated active E485 binding with v2 typed unknown cause and responsible evidence owner. Clear the scope and show unavailable evidence.

```filament
self.resolution_disposition = "unknown"
```

### resolution_ignored

Unrelated, stale, unauthenticated or unsupported response. Preserve the active selection request.

```filament
self.resolution_disposition = "ignored"
```

### read_admitted

The authenticated original M50 E222 joins a previously committed active reservation through the original request key, view session, selection revision, exact attempt and authorized operation. Without it, hold or refuse. A qualifying local attach grants no provider authority.

```filament
self.read_disposition = "admitted"
```

### read_joined

Exact E222 readback joins the existing in-flight request from an authorized caller. Neither allocate a new attempt nor repeat a provider effect.

```filament
self.read_disposition = "joined"
```

### read_refused

A scope, attempt, authorization or owner join is absent or mismatched. Preserve the caller's verified projection and record the reason.

```filament
self.read_disposition = "refused"
```

### complete_e223

The terminal current result joins the exact selection and active attempt. It covers all required keys, has at least one verified row and retains the original observation times.

```filament
self.result_disposition = "complete"
```

### complete_e226

The terminal current result joins the exact selection and active attempt. It covers all required keys, has at least one verified row and retains the original observation times.

```filament
self.result_disposition = "complete"
```

### complete_e227

The terminal current result joins the exact selection and active attempt. It covers all required keys, has at least one verified row and retains the original observation times.

```filament
self.result_disposition = "complete"
```

### complete_e241

The terminal current result joins the exact selection and active attempt. It covers all required keys, has at least one verified row and retains the original observation times.

```filament
self.result_disposition = "complete"
```

### complete_e242

The terminal current result joins the exact selection and active attempt. It covers all required keys, has at least one verified row and retains the original observation times.

```filament
self.result_disposition = "complete"
```

### partial_e226

Settled owner records join the exact selection and active attempt. They prove a successful reading for some required keys and have attributable gaps for all others.

```filament
self.result_disposition = "partial"
```

### partial_e227

Settled owner records join the exact selection and active attempt. They prove a successful reading for some required keys and have attributable gaps for all others.

```filament
self.result_disposition = "partial"
```

### partial_e241

Settled owner records join the exact selection and active attempt. They prove a successful reading for some required keys and have attributable gaps for all others.

```filament
self.result_disposition = "partial"
```

### partial_e242

Settled owner records join the exact selection and active attempt. They prove a successful reading for some required keys and have attributable gaps for all others.

```filament
self.result_disposition = "partial"
```

### verified_empty_e223

Positive authoritative completion joins the exact selection and active attempt. It covers each required key and verifies zero rows.

```filament
self.result_disposition = "empty"
```

### verified_empty_e226

Positive authoritative completion joins the exact selection and active attempt. It covers each required key and verifies zero rows.

```filament
self.result_disposition = "empty"
```

### verified_empty_e227

Positive authoritative completion joins the exact selection and active attempt. It covers each required key and verifies zero rows.

```filament
self.result_disposition = "empty"
```

### verified_empty_e241

Positive authoritative completion joins the exact selection and active attempt. It covers each required key and verifies zero rows.

```filament
self.result_disposition = "empty"
```

### verified_empty_e242

Positive authoritative completion joins the exact selection and active attempt. It covers each required key and verifies zero rows.

```filament
self.result_disposition = "empty"
```

### stale_fallback_e228

Exact terminal all-key failure or deferral, and authorized prior complete or partial observation for the same exact scope and program revision.

```filament
self.result_disposition = "stale_fallback"
```

### stale_fallback_e229

Exact terminal all-key failure or deferral, and authorized prior complete or partial observation for the same exact scope and program revision.

```filament
self.result_disposition = "stale_fallback"
```

### failed_e228

Exact terminal all-key failure or deferral without an authorized prior complete or partial observation for this scope and program revision.

```filament
self.result_disposition = "failed"
```

### failed_e229

Exact terminal all-key failure or deferral without an authorized prior complete or partial observation for this scope and program revision.

```filament
self.result_disposition = "failed"
```

### result_ignored_e223

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### result_ignored_e226

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### result_ignored_e227

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### result_ignored_e241

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### result_ignored_e242

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### result_ignored_e228

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### result_ignored_e229

The event is unrelated, lacks exact attempt evidence, or is not a settled qualifying reading. Preserve the projection and request missing evidence from its owner if applicable.

```filament
self.result_disposition = "ignored"
```

### read_unselected_e222

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e223

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e226

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e227

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e241

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e242

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e228

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### read_unselected_e229

No selected scope. Refuse or discard the read input.

```filament
self.read_disposition = "unselected"
```

### age_verified_e486

Authenticated due E486 binds the exact displayed reading and active selection revision to their current, configured, unspent D-129 instance. Only this clock proof authorizes consumption.

```filament
self.age_disposition = "verified"
```

### age_verified_e262

Authenticated E262 joins the series and prior sample time to the exact displayed observation and active selection revision.

```filament
self.age_disposition = "verified"
```

### age_verified_e230

Authenticated E230 joins the entity and key, previous provider generation and authorized successor to the exact displayed observation and active selection revision.

```filament
self.age_disposition = "verified"
```

### age_verified_e240

Authenticated E240 joins the original append identity and sequence to an affected dependency of the exact displayed observation and active selection revision.

```filament
self.age_disposition = "verified"
```

### age_ignored_e486

Unknown, duplicate, unrelated, stale, early, unauthenticated or clock-unset evidence. No staleness assertion for this display.

```filament
self.age_disposition = "ignored"
```

### age_ignored_e262

Unknown, duplicate, unrelated, stale, early, unauthenticated or clock-unset evidence. No staleness assertion for this display.

```filament
self.age_disposition = "ignored"
```

### age_ignored_e230

Unknown, duplicate, unrelated, stale, early, unauthenticated or clock-unset evidence. No staleness assertion for this display.

```filament
self.age_disposition = "ignored"
```

### age_ignored_e240

Unknown, duplicate, unrelated, stale, early, unauthenticated or clock-unset evidence. No staleness assertion for this display.

```filament
self.age_disposition = "ignored"
```

### command_allowed

Authenticated operator and exact originating view/target. Named owner authorizes this operation and original intent with a bound interface and exact receipt path.

```filament
self.command_disposition = "allowed"
```

### command_refused

Refuse invalid or unknown authority or target. Report pending for uncertain prior exact acceptance, without retry or success assertion.

```filament
self.command_disposition = "refused_or_pending"
```

### close_verified

E266 authenticates the bound principal, client and exact current view session.

```filament
self.close_disposition = "authenticated"
```

### close_ignored

E266 has the wrong session or lacks exact caller authority, or repeats an already disposed close.

```filament
self.close_disposition = "ignored"
```

### idle_verified

E487 is authorized and due for the exact current session, last authenticated contact, clock domain, policy and immutable instance.

```filament
self.idle_disposition = "due"
```

### idle_ignored

E487 is stale, early, unconfigured, unverified or for another session or contact.

```filament
self.idle_disposition = "ignored"
```

### guard_reserve_explicit_read

Commit the exact local read reservation and request M50 once under the permitted handoff.

```filament
self.explicit_read_disposition = "reserve"
```

### guard_join_explicit_read

Return the original active local association for the exact same attempt.

```filament
self.explicit_read_disposition = "join"
```

### guard_refuse_explicit_read

Present the exact refusal or named hold without a source request.

```filament
self.explicit_read_disposition = "refuse"
```

### guard_reserve_due_refresh

Verify the configured due instance and commit the exact read reservation before requesting M50 once.

```filament
self.refresh_read_disposition = "reserve"
```

### guard_join_due_refresh

Settle the qualified current clock instance and preserve the original matching local read association without another request.

```filament
self.refresh_read_disposition = "join"
```

### guard_ignore_due_refresh

Refuse a missing, early, stale or wrong clock, fenced selection or mismatched read attempt.

```filament
self.refresh_read_disposition = "ignore"
```

## Operations

### open_view

Draft T01. E263. Create the exact session. Keep its optional hint outside the selection state.

Pre: open_verified

### refuse_open

Draft T02. E263. Return a typed refusal. The absent session stays absent.

Pre: open_refused

### request_selection

Draft T03, T23. E485. Store the request ID and new selection revision, fence the old attempt and suppress its display.

Pre: selection_admitted

### refuse_selection

Draft T03, T23. E485. Return the reason without a new selection or read.

Pre: selection_refused

### select_scope

Draft T04. E264. Store the canonical scope and verified provenance, with no provider effect.

Pre: resolved

### show_unresolved

Draft T05. E264. Show the attributable failure. Clear old figures and no longer expose a selected scope.

Pre: unresolved

### show_resolution_unknown

Draft T06. E264. Show the typed evidence gap and owner. Clear old scope and figures.

Pre: resolution_unknown

### ignore_resolution

Draft T25. E264. Preserve the active request without revealing data from a mismatched response.

Pre: resolution_ignored

### attach_read

Draft T07. E222. Attach the exact Board SourceRun to its earlier M65 reservation. No permitted command or provider effect.

Pre: read_admitted

### join_read

Draft T24. E222. Join only the original attached SourceRun and exact already-reserved read attempt. No request or provider permission.

Pre: read_joined

### refuse_read

Draft T07, T24. E222. Preserve the current projection and give the caller a typed refusal or missing owner evidence.

Pre: read_refused

### read_without_selection

Draft T22. E222. Refuse the attempt.

Pre: read_unselected_e222

### show_fresh_cache_hit

Draft T08. E223. Install and show the original complete reading with its sample time and coverage.

Pre: complete_e223

### show_empty_cache_hit

Draft T10. E223. Install authoritative, complete empty coverage and its verification time.

Pre: verified_empty_e223

### ignore_incomplete_cache_hit

Draft T13. E223. Keep fetching. A nonwinning, inapplicable or unverified result does not install data.

Pre: result_ignored_e223

### ignore_unselected_cache_hit

Draft T22. E223. Discard input without a selected scope.

Pre: read_unselected_e223

### show_fresh_validation

Draft T08. E226. Install and show the original complete reading with its sample time and coverage.

Pre: complete_e226

### show_partial_validation

Draft T09. E226. Install the verified slices and show each remaining key, cause and original age.

Pre: partial_e226

### show_empty_validation

Draft T10. E226. Install authoritative, complete empty coverage and its verification time.

Pre: verified_empty_e226

### ignore_incomplete_validation

Draft T13. E226. Keep fetching. A nonwinning, inapplicable or unverified result does not install data.

Pre: result_ignored_e226

### ignore_unselected_validation

Draft T22. E226. Discard input without a selected scope.

Pre: read_unselected_e226

### show_fresh_publication

Draft T08. E227. Install and show the original complete reading with its sample time and coverage.

Pre: complete_e227

### show_partial_publication

Draft T09. E227. Install the verified slices and show each remaining key, cause and original age.

Pre: partial_e227

### show_empty_publication

Draft T10. E227. Install authoritative, complete empty coverage and its verification time.

Pre: verified_empty_e227

### ignore_incomplete_publication

Draft T13. E227. Keep fetching. A nonwinning, inapplicable or unverified result does not install data.

Pre: result_ignored_e227

### ignore_unselected_publication

Draft T22. E227. Discard input without a selected scope.

Pre: read_unselected_e227

### show_fresh_replay

Draft T08. E241. Install and show the original complete reading with its sample time and coverage.

Pre: complete_e241

### show_partial_replay

Draft T09. E241. Install the verified slices and show each remaining key, cause and original age.

Pre: partial_e241

### show_empty_replay

Draft T10. E241. Install authoritative, complete empty coverage and its verification time.

Pre: verified_empty_e241

### ignore_incomplete_replay

Draft T13. E241. Keep fetching. A nonwinning, inapplicable or unverified result does not install data.

Pre: result_ignored_e241

### ignore_unselected_replay

Draft T22. E241. Discard input without a selected scope.

Pre: read_unselected_e241

### show_fresh_observation

Draft T08. E242. Install and show the original complete reading with its sample time and coverage.

Pre: complete_e242

### show_partial_observation

Draft T09. E242. Install the verified slices and show each remaining key, cause and original age.

Pre: partial_e242

### show_empty_observation

Draft T10. E242. Install authoritative, complete empty coverage and its verification time.

Pre: verified_empty_e242

### ignore_incomplete_observation

Draft T13. E242. Keep fetching. A nonwinning, inapplicable or unverified result does not install data.

Pre: result_ignored_e242

### ignore_unselected_observation

Draft T22. E242. Discard input without a selected scope.

Pre: read_unselected_e242

### show_stale_failure

Draft T11. E228. Show the exact authorized last-good observations and their original coverage, age and attributable cause.

Pre: stale_fallback_e228

### show_failed_failure

Draft T12. E228. Show the source cause and any authoritative retry time, with no figures.

Pre: failed_e228

### ignore_old_failure

Draft T13. E228. Preserve the active attempt and the readings already verified.

Pre: result_ignored_e228

### ignore_unselected_failure

Draft T22. E228. Discard input without a selected scope.

Pre: read_unselected_e228

### show_stale_deferral

Draft T11. E229. Show the exact authorized last-good observations and their original coverage, age and attributable cause.

Pre: stale_fallback_e229

### show_failed_deferral

Draft T12. E229. Show the source cause and any authoritative retry time, with no figures.

Pre: failed_e229

### ignore_old_deferral

Draft T13. E229. Preserve the active attempt and the readings already verified.

Pre: result_ignored_e229

### ignore_unselected_deferral

Draft T22. E229. Discard input without a selected scope.

Pre: read_unselected_e229

### stale_age

Draft T14. E486. Consume the exact deadline and mark its bound observation old while retaining original age and coverage.

Pre: age_verified_e486

### remember_aged_age

Draft T15. E486. Consume the exact deadline and mark its still-displayed observation aged while preserving Fetching or Stale.

Pre: age_verified_e486

### ignore_aging_age

Draft T15, T26. E486. No freshness change for unknown, early, unconfigured or foreign input.

Pre: age_ignored_e486

### stale_series

Draft T14. E262. Mark only the exact bound observation old while retaining its original age and coverage.

Pre: age_verified_e262

### remember_aged_series

Draft T15. E262. Preserve lifecycle and mark only exact bound prior evidence aged. No replacement data or empty assertion.

Pre: age_verified_e262

### ignore_aging_series

Draft T15, T26. E262. No freshness change for unknown, early, unconfigured or foreign input.

Pre: age_ignored_e262

### stale_cache

Draft T14. E230. Mark only the exact bound observation old while retaining its original age and coverage.

Pre: age_verified_e230

### remember_aged_cache

Draft T15. E230. Preserve lifecycle and mark only exact bound prior evidence aged. No replacement data or empty assertion.

Pre: age_verified_e230

### ignore_aging_cache

Draft T15, T26. E230. No freshness change for unknown, early, unconfigured or foreign input.

Pre: age_ignored_e230

### stale_journal

Draft T14. E240. Mark only the exact bound observation old while retaining its original age and coverage.

Pre: age_verified_e240

### remember_aged_journal

Draft T15. E240. Preserve lifecycle and mark only exact bound prior evidence aged. No replacement data or empty assertion.

Pre: age_verified_e240

### ignore_aging_journal

Draft T15, T26. E240. No freshness change for unknown, early, unconfigured or foreign input.

Pre: age_ignored_e240

### submit_command

Draft T16. E265. Forward the one reserved original intent through the exact authorized M17/M23 interface under M65-ForwardOwnerCommand. Verify the exact owner receipt under the original key.

Pre: command_allowed

### refuse_command

Draft T17. E265. Refuse or report pending with exact evidence. Send no replacement effect.

Pre: command_refused

### close_view

Draft T18. E266. Retire the view and locally invalidate its original read association. M50 retains source-run custody. The row performs no external cancel or detach.

Pre: close_verified

### ignore_close

Draft T18. E266. Retain the live session.

Pre: close_ignored

### expire_view

Draft T19. E487. Retire the current session and invalidate its read association locally. M50 retains source-run custody. The row performs no external cancel or detach.

Pre: idle_verified

### ignore_idle

Draft T19. E487. Retain the live session.

Pre: idle_ignored

### reserve_explicit_read

Local M65-ReadRequested. Commit the exact local read reservation and request M50 once under the permitted handoff.

Pre: guard_reserve_explicit_read

### join_explicit_read

Local M65-ReadRequested. Return the original active local association for the exact same attempt.

Pre: guard_join_explicit_read

### refuse_explicit_read

Local M65-ReadRequested. Present the exact refusal or named hold without a source request.

Pre: guard_refuse_explicit_read

### reserve_due_refresh

Local M65-RefreshDue. Verify the configured due instance and commit the exact read reservation before requesting M50 once.

Pre: guard_reserve_due_refresh

### join_due_refresh

Local M65-RefreshDue. Settle the qualified current clock instance and preserve the original matching local read association without another request.

Pre: guard_join_due_refresh

### ignore_due_refresh

Local M65-RefreshDue. Refuse a missing, early, stale or wrong clock, fenced selection or mismatched read attempt.

Pre: guard_ignore_due_refresh

## States

| State | Description |
|---|---|
| Unselected | No authorized selected scope. A typed unresolved or unknown outcome can be shown. |
| Resolving | One admitted E485 and immutable selection revision await exact resolution. |
| Selected | An authorized scope is selected and eligible to request a read through M50. |
| Fetching | One authorized SourceRun is attached to the active view attempt. |
| Fresh | Complete source-current nonempty reading with owner time and coverage. |
| Partial | Verified readings for some keys plus attributable gaps and ages. |
| NoData | Verified complete empty reading. An invalidation can age the visible empty evidence while preserving the lifecycle state. |
| Stale | An exact previously good observation or an aged display with a named cause and retained original time. |
| Failed | Failed or deferred with no authorized last-good observation to render. |
| Closed | Terminal. The session no longer accepts reads, commands or results. |

## Transitions

| From | To | Trigger | Guard | Emits |
|---|---|---|---|---|
| Selected | Selected | reserve_explicit_read | guard_reserve_explicit_read | |
| Fresh | Fresh | reserve_explicit_read | guard_reserve_explicit_read | |
| Partial | Partial | reserve_explicit_read | guard_reserve_explicit_read | |
| NoData | NoData | reserve_explicit_read | guard_reserve_explicit_read | |
| Stale | Stale | reserve_explicit_read | guard_reserve_explicit_read | |
| Failed | Failed | reserve_explicit_read | guard_reserve_explicit_read | |
| Selected | Selected | join_explicit_read | guard_join_explicit_read | |
| Fresh | Fresh | join_explicit_read | guard_join_explicit_read | |
| Partial | Partial | join_explicit_read | guard_join_explicit_read | |
| NoData | NoData | join_explicit_read | guard_join_explicit_read | |
| Stale | Stale | join_explicit_read | guard_join_explicit_read | |
| Failed | Failed | join_explicit_read | guard_join_explicit_read | |
| Fetching | Fetching | join_explicit_read | guard_join_explicit_read | |
| Unselected | Unselected | refuse_explicit_read | guard_refuse_explicit_read | |
| Resolving | Resolving | refuse_explicit_read | guard_refuse_explicit_read | |
| Selected | Selected | refuse_explicit_read | guard_refuse_explicit_read | |
| Fetching | Fetching | refuse_explicit_read | guard_refuse_explicit_read | |
| Fresh | Fresh | refuse_explicit_read | guard_refuse_explicit_read | |
| Partial | Partial | refuse_explicit_read | guard_refuse_explicit_read | |
| NoData | NoData | refuse_explicit_read | guard_refuse_explicit_read | |
| Stale | Stale | refuse_explicit_read | guard_refuse_explicit_read | |
| Failed | Failed | refuse_explicit_read | guard_refuse_explicit_read | |
| Selected | Selected | reserve_due_refresh | guard_reserve_due_refresh | |
| Fresh | Fresh | reserve_due_refresh | guard_reserve_due_refresh | |
| Partial | Partial | reserve_due_refresh | guard_reserve_due_refresh | |
| NoData | NoData | reserve_due_refresh | guard_reserve_due_refresh | |
| Stale | Stale | reserve_due_refresh | guard_reserve_due_refresh | |
| Failed | Failed | reserve_due_refresh | guard_reserve_due_refresh | |
| Selected | Selected | join_due_refresh | guard_join_due_refresh | |
| Fresh | Fresh | join_due_refresh | guard_join_due_refresh | |
| Partial | Partial | join_due_refresh | guard_join_due_refresh | |
| NoData | NoData | join_due_refresh | guard_join_due_refresh | |
| Stale | Stale | join_due_refresh | guard_join_due_refresh | |
| Failed | Failed | join_due_refresh | guard_join_due_refresh | |
| Fetching | Fetching | join_due_refresh | guard_join_due_refresh | |
| Unselected | Unselected | ignore_due_refresh | guard_ignore_due_refresh | |
| Resolving | Resolving | ignore_due_refresh | guard_ignore_due_refresh | |
| Selected | Selected | ignore_due_refresh | guard_ignore_due_refresh | |
| Fetching | Fetching | ignore_due_refresh | guard_ignore_due_refresh | |
| Fresh | Fresh | ignore_due_refresh | guard_ignore_due_refresh | |
| Partial | Partial | ignore_due_refresh | guard_ignore_due_refresh | |
| NoData | NoData | ignore_due_refresh | guard_ignore_due_refresh | |
| Stale | Stale | ignore_due_refresh | guard_ignore_due_refresh | |
| Failed | Failed | ignore_due_refresh | guard_ignore_due_refresh | |
| Unselected | Unselected | open_view | open_verified | |
| Unselected | Unselected | refuse_open | open_refused | |
| Unselected | Resolving | request_selection | selection_admitted | |
| Resolving | Resolving | request_selection | selection_admitted | |
| Selected | Resolving | request_selection | selection_admitted | |
| Fetching | Resolving | request_selection | selection_admitted | |
| Fresh | Resolving | request_selection | selection_admitted | |
| Partial | Resolving | request_selection | selection_admitted | |
| NoData | Resolving | request_selection | selection_admitted | |
| Stale | Resolving | request_selection | selection_admitted | |
| Failed | Resolving | request_selection | selection_admitted | |
| Unselected | Unselected | refuse_selection | selection_refused | |
| Resolving | Resolving | refuse_selection | selection_refused | |
| Selected | Selected | refuse_selection | selection_refused | |
| Fetching | Fetching | refuse_selection | selection_refused | |
| Fresh | Fresh | refuse_selection | selection_refused | |
| Partial | Partial | refuse_selection | selection_refused | |
| NoData | NoData | refuse_selection | selection_refused | |
| Stale | Stale | refuse_selection | selection_refused | |
| Failed | Failed | refuse_selection | selection_refused | |
| Resolving | Selected | select_scope | resolved | |
| Resolving | Unselected | show_unresolved | unresolved | |
| Resolving | Unselected | show_resolution_unknown | resolution_unknown | |
| Resolving | Resolving | ignore_resolution | resolution_ignored | |
| Selected | Fetching | attach_read | read_admitted | |
| Fresh | Fetching | attach_read | read_admitted | |
| Partial | Fetching | attach_read | read_admitted | |
| NoData | Fetching | attach_read | read_admitted | |
| Stale | Fetching | attach_read | read_admitted | |
| Failed | Fetching | attach_read | read_admitted | |
| Fetching | Fetching | join_read | read_joined | |
| Selected | Selected | refuse_read | read_refused | |
| Fresh | Fresh | refuse_read | read_refused | |
| Partial | Partial | refuse_read | read_refused | |
| NoData | NoData | refuse_read | read_refused | |
| Stale | Stale | refuse_read | read_refused | |
| Failed | Failed | refuse_read | read_refused | |
| Fetching | Fetching | refuse_read | read_refused | |
| Unselected | Unselected | read_without_selection | read_unselected_e222 | |
| Resolving | Resolving | read_without_selection | read_unselected_e222 | |
| Fetching | Fresh | show_fresh_cache_hit | complete_e223 | |
| Fetching | NoData | show_empty_cache_hit | verified_empty_e223 | |
| Fetching | Fetching | ignore_incomplete_cache_hit | result_ignored_e223 | |
| Unselected | Unselected | ignore_unselected_cache_hit | read_unselected_e223 | |
| Resolving | Resolving | ignore_unselected_cache_hit | read_unselected_e223 | |
| Fetching | Fresh | show_fresh_validation | complete_e226 | |
| Fetching | Partial | show_partial_validation | partial_e226 | |
| Fetching | NoData | show_empty_validation | verified_empty_e226 | |
| Fetching | Fetching | ignore_incomplete_validation | result_ignored_e226 | |
| Unselected | Unselected | ignore_unselected_validation | read_unselected_e226 | |
| Resolving | Resolving | ignore_unselected_validation | read_unselected_e226 | |
| Fetching | Fresh | show_fresh_publication | complete_e227 | |
| Fetching | Partial | show_partial_publication | partial_e227 | |
| Fetching | NoData | show_empty_publication | verified_empty_e227 | |
| Fetching | Fetching | ignore_incomplete_publication | result_ignored_e227 | |
| Unselected | Unselected | ignore_unselected_publication | read_unselected_e227 | |
| Resolving | Resolving | ignore_unselected_publication | read_unselected_e227 | |
| Fetching | Fresh | show_fresh_replay | complete_e241 | |
| Fetching | Partial | show_partial_replay | partial_e241 | |
| Fetching | NoData | show_empty_replay | verified_empty_e241 | |
| Fetching | Fetching | ignore_incomplete_replay | result_ignored_e241 | |
| Unselected | Unselected | ignore_unselected_replay | read_unselected_e241 | |
| Resolving | Resolving | ignore_unselected_replay | read_unselected_e241 | |
| Fetching | Fresh | show_fresh_observation | complete_e242 | |
| Fetching | Partial | show_partial_observation | partial_e242 | |
| Fetching | NoData | show_empty_observation | verified_empty_e242 | |
| Fetching | Fetching | ignore_incomplete_observation | result_ignored_e242 | |
| Unselected | Unselected | ignore_unselected_observation | read_unselected_e242 | |
| Resolving | Resolving | ignore_unselected_observation | read_unselected_e242 | |
| Fetching | Stale | show_stale_failure | stale_fallback_e228 | |
| Fetching | Failed | show_failed_failure | failed_e228 | |
| Fetching | Fetching | ignore_old_failure | result_ignored_e228 | |
| Unselected | Unselected | ignore_unselected_failure | read_unselected_e228 | |
| Resolving | Resolving | ignore_unselected_failure | read_unselected_e228 | |
| Fetching | Stale | show_stale_deferral | stale_fallback_e229 | |
| Fetching | Failed | show_failed_deferral | failed_e229 | |
| Fetching | Fetching | ignore_old_deferral | result_ignored_e229 | |
| Unselected | Unselected | ignore_unselected_deferral | read_unselected_e229 | |
| Resolving | Resolving | ignore_unselected_deferral | read_unselected_e229 | |
| Fresh | Stale | stale_age | age_verified_e486 | |
| Partial | Stale | stale_age | age_verified_e486 | |
| Fetching | Fetching | remember_aged_age | age_verified_e486 | |
| Stale | Stale | remember_aged_age | age_verified_e486 | |
| Fresh | Fresh | ignore_aging_age | age_ignored_e486 | |
| Partial | Partial | ignore_aging_age | age_ignored_e486 | |
| Fetching | Fetching | ignore_aging_age | age_ignored_e486 | |
| NoData | NoData | ignore_aging_age | age_ignored_e486 | |
| Stale | Stale | ignore_aging_age | age_ignored_e486 | |
| Failed | Failed | ignore_aging_age | age_ignored_e486 | |
| Fresh | Stale | stale_series | age_verified_e262 | |
| Partial | Stale | stale_series | age_verified_e262 | |
| Fetching | Fetching | remember_aged_series | age_verified_e262 | |
| NoData | NoData | remember_aged_series | age_verified_e262 | |
| Stale | Stale | remember_aged_series | age_verified_e262 | |
| Failed | Failed | remember_aged_series | age_verified_e262 | |
| Fresh | Fresh | ignore_aging_series | age_ignored_e262 | |
| Partial | Partial | ignore_aging_series | age_ignored_e262 | |
| Fetching | Fetching | ignore_aging_series | age_ignored_e262 | |
| NoData | NoData | ignore_aging_series | age_ignored_e262 | |
| Stale | Stale | ignore_aging_series | age_ignored_e262 | |
| Failed | Failed | ignore_aging_series | age_ignored_e262 | |
| Fresh | Stale | stale_cache | age_verified_e230 | |
| Partial | Stale | stale_cache | age_verified_e230 | |
| Fetching | Fetching | remember_aged_cache | age_verified_e230 | |
| NoData | NoData | remember_aged_cache | age_verified_e230 | |
| Stale | Stale | remember_aged_cache | age_verified_e230 | |
| Failed | Failed | remember_aged_cache | age_verified_e230 | |
| Fresh | Fresh | ignore_aging_cache | age_ignored_e230 | |
| Partial | Partial | ignore_aging_cache | age_ignored_e230 | |
| Fetching | Fetching | ignore_aging_cache | age_ignored_e230 | |
| NoData | NoData | ignore_aging_cache | age_ignored_e230 | |
| Stale | Stale | ignore_aging_cache | age_ignored_e230 | |
| Failed | Failed | ignore_aging_cache | age_ignored_e230 | |
| Fresh | Stale | stale_journal | age_verified_e240 | |
| Partial | Stale | stale_journal | age_verified_e240 | |
| Fetching | Fetching | remember_aged_journal | age_verified_e240 | |
| NoData | NoData | remember_aged_journal | age_verified_e240 | |
| Stale | Stale | remember_aged_journal | age_verified_e240 | |
| Failed | Failed | remember_aged_journal | age_verified_e240 | |
| Fresh | Fresh | ignore_aging_journal | age_ignored_e240 | |
| Partial | Partial | ignore_aging_journal | age_ignored_e240 | |
| Fetching | Fetching | ignore_aging_journal | age_ignored_e240 | |
| NoData | NoData | ignore_aging_journal | age_ignored_e240 | |
| Stale | Stale | ignore_aging_journal | age_ignored_e240 | |
| Failed | Failed | ignore_aging_journal | age_ignored_e240 | |
| Unselected | Unselected | submit_command | command_allowed | |
| Resolving | Resolving | submit_command | command_allowed | |
| Selected | Selected | submit_command | command_allowed | |
| Fetching | Fetching | submit_command | command_allowed | |
| Fresh | Fresh | submit_command | command_allowed | |
| Partial | Partial | submit_command | command_allowed | |
| NoData | NoData | submit_command | command_allowed | |
| Stale | Stale | submit_command | command_allowed | |
| Failed | Failed | submit_command | command_allowed | |
| Unselected | Unselected | refuse_command | command_refused | |
| Resolving | Resolving | refuse_command | command_refused | |
| Selected | Selected | refuse_command | command_refused | |
| Fetching | Fetching | refuse_command | command_refused | |
| Fresh | Fresh | refuse_command | command_refused | |
| Partial | Partial | refuse_command | command_refused | |
| NoData | NoData | refuse_command | command_refused | |
| Stale | Stale | refuse_command | command_refused | |
| Failed | Failed | refuse_command | command_refused | |
| Unselected | Closed | close_view | close_verified | |
| Resolving | Closed | close_view | close_verified | |
| Selected | Closed | close_view | close_verified | |
| Fetching | Closed | close_view | close_verified | |
| Fresh | Closed | close_view | close_verified | |
| Partial | Closed | close_view | close_verified | |
| NoData | Closed | close_view | close_verified | |
| Stale | Closed | close_view | close_verified | |
| Failed | Closed | close_view | close_verified | |
| Unselected | Unselected | ignore_close | close_ignored | |
| Resolving | Resolving | ignore_close | close_ignored | |
| Selected | Selected | ignore_close | close_ignored | |
| Fetching | Fetching | ignore_close | close_ignored | |
| Fresh | Fresh | ignore_close | close_ignored | |
| Partial | Partial | ignore_close | close_ignored | |
| NoData | NoData | ignore_close | close_ignored | |
| Stale | Stale | ignore_close | close_ignored | |
| Failed | Failed | ignore_close | close_ignored | |
| Unselected | Closed | expire_view | idle_verified | |
| Resolving | Closed | expire_view | idle_verified | |
| Selected | Closed | expire_view | idle_verified | |
| Fetching | Closed | expire_view | idle_verified | |
| Fresh | Closed | expire_view | idle_verified | |
| Partial | Closed | expire_view | idle_verified | |
| NoData | Closed | expire_view | idle_verified | |
| Stale | Closed | expire_view | idle_verified | |
| Failed | Closed | expire_view | idle_verified | |
| Unselected | Unselected | ignore_idle | idle_ignored | |
| Resolving | Resolving | ignore_idle | idle_ignored | |
| Selected | Selected | ignore_idle | idle_ignored | |
| Fetching | Fetching | ignore_idle | idle_ignored | |
| Fresh | Fresh | ignore_idle | idle_ignored | |
| Partial | Partial | ignore_idle | idle_ignored | |
| NoData | NoData | ignore_idle | idle_ignored | |
| Stale | Stale | ignore_idle | idle_ignored | |
| Failed | Failed | ignore_idle | idle_ignored | |
