# Cycle decisions

A cycle has scheduled dates and two recorded events, start and close. The
workspace time zone determines the calendar day. An issue has one optional
cycle. The issue editor and the API use the same assignment function.

## Assignment

Read the persisted issue after each edit. The Linear column describes API
observations in a disposable team, including the same-status probes on
2026-12-26 UTC. The example applies the result in the write transaction.
The Started and Completed rules below assume their respective flags are on.

| Operation                                                      | Linear observation                                                                       | Example               |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | --------------------- |
| Change the title or estimate alone                             | Keep the cycle. On editing a title after switching from Fibonacci to Linear, 8 became 5. | Same                  |
| Assign a cycle to Backlog without sending status               | Change to Todo and keep the selection.                                                   | Same                  |
| Submit Backlog with a cycle ID                                 | Clear the assignment.                                                                    | Same                  |
| Start planned work                                             | Keep the future cycle.                                                                   | Same                  |
| Complete future work with a current cycle                      | Move to the current cycle.                                                               | Same                  |
| Move completed work to a future cycle, then resubmit Completed | Keep the manual move until the status is resubmitted. Then move back to current.         | Keep the manual move. |
| Require scheduling with no available period                    | Leave work unscheduled.                                                                  | Same                  |
| Reopen past work while scheduling is disabled                  | Keep its previous assignment.                                                            | Same                  |
| Disable and enable with a future start                         | Outstanding work stays in the previous period until the next start.                      | Same                  |

For unscheduled work, the following table defines the local calendar rules.
A missing target leaves the issue unscheduled. Automated tests exercise gaps
and week boundaries without waiting for a real Linear week to elapse.

| Event                                          | Current cycle available | Before kickoff or during a break |
| ---------------------------------------------- | ----------------------- | -------------------------------- |
| Require a cycle for Todo or Started            | Current                 | Next                             |
| Enter Started                                  | Current                 | None                             |
| Complete work, including creation as Completed | Current                 | None                             |

Creation and a change of status category trigger assignment. Saving the
same category preserves manual choices. Linear can assign newly completed
work to the next period during a break and an existing issue to the previous
one. We keep the original assignment in both cases. This avoids attributing
work to a period in which it did not occur.

Reopening past work targets the current or next period. A cycle-only edit
can clear an assignment. Enabling the requirement only changes existing
work when the administrator chooses a bulk action.

## Schedule and rollover

| Event                                                         | Decision                                                                                                                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enable or change the upcoming count                           | Plan from the last period. When shrinking, keep the sequence through the last assigned period.                                                                                            |
| Change duration or cooldown                                   | Adjust dates of the open schedule.                                                                                                                                                        |
| Archive                                                       | Detach issues and leave the gap.                                                                                                                                                          |
| Start early                                                   | Advance once and retain the planned end.                                                                                                                                                  |
| Save unrelated settings                                       | Leave the schedule alone. Linear showed periods 1 and 2 after archiving 3 and starting 1 early, then 1, 2, 4 and 5 after saving estimate settings. We deliberately omit that side effect. |
| End or enter cooldown                                         | Leave work in place until the next start.                                                                                                                                                 |
| Process a scheduled start or reach the end of the last period | Extend the recurring plan. At start, transfer visible Todo and Started issues since the preceding actual start. Skip archived and trashed work.                                           |
| Repeat a start or catch up after downtime                     | A recorded start prevents a second transfer. A late worker transfers once to the latest due period.                                                                                       |

## Reporting and verification

Use the last issue revision before the exclusive close for membership,
estimates and completion. The closing instant is capped at the scheduled
end, even if the worker runs later. The current estimation settings control
units and the current time zone controls daily buckets. Changing either can
change historical charts. Permanent deletion removes the issue history.
There is no separate cycle snapshot. These reporting choices and the exact
cross-week worker timing have not been verified against live Linear.

The assignment cases live in
[`assigned-cycle.util.spec.ts`](src/app/issue-status/utils/assigned-cycle.util.spec.ts).
The [sequence tests](test/e2e/cycle-sequences.spec.ts) exercise retries,
downtime and the order of settings changes against PostgreSQL. Use
`advanceCycleDays` in the [UTC fixture](test/cycle-automation.fixture.ts)
to move a workspace's calendar, recorded boundaries and issue revisions
together. The [browser tests](web/test/e2e/cycles.spec.ts) compare the editor
preview with the saved issue.

The stopping criteria are passing assignment cases, PostgreSQL sequences
including retries, browser checks of displayed choices, migration round-trip,
build, type checks, lint and formatting, with no known high-priority defect
on these paths. Reopen a decision for a reproducible counterexample.
