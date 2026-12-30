# Linear settings reference

Use this index when reviewing [workspace settings](web/README.md#workspace-settings).
Numbers refer to the original ten screenshots, kept outside the repository.
They show one team in a wide browser window. Counts, switch positions and plan
messages describe that session only.

## Team overview

Read **10 → 09 → 08 → 07 → 06** as sections of one scrollable page. The
sidebar stays on the team. The content pane links back to Teams. On a detail
page the same link leads back to the team.

| Photo | Group       | Visible entries                                                                                      |
| ----- | ----------- | ---------------------------------------------------------------------------------------------------- |
| 10    | Team        | General, Members, Team hierarchy                                                                     |
| 09    | Issues      | Labels, Statuses, Estimates, Recurring issues, Email intake, Rules                                   |
| 08    | Projects    | Labels, Statuses                                                                                     |
| 08    | Workflows   | Templates, Triage, Cycles, Slack (partially visible)                                                 |
| 07    | AI & agents | Team agents, Agent skills, Agent connectors, Automations, Project updates, Resolved thread summaries |
| 06    | Danger zone | Leave, retire and delete the team                                                                    |

Navigation rows pair an icon and explanation with an optional value and
chevron. “None”, “Off” and “Not in use” communicate different states. Project
rows show a plan requirement in place of the chevron. Danger zone rows end
with the action itself. Group headings sit above the cards in these photos.

## Detail pages

| Photo   | What to look for                                                                                                                                                                                                                               | Related local feature                                                                                                                |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 05      | Issue statuses are grouped by workflow category. The category has an add action. Individual rows show a default marker or usage count and an overflow menu. Only part of the list is visible.                                                  | `issue-statuses`                                                                                                                     |
| 04 → 03 | Estimates shows just the selector for “Not in use”. Fibonacci reveals three indented switches for zero, extended scale and counting unestimated issues. Counting an unestimated issue as one point is distinct from assigning zero explicitly. | [Issue estimates](README.md#issue-estimates) in `settings/estimates`                                                                 |
| 02      | Triage describes reviewing incoming requests. With the inbox off, explicit prioritization stays visible and dimmed. Triage responsibility has a separate trial prompt.                                                                         | The inbox and priority switches share one card in `settings/triage`. [AI suggestions](ISSUE-SUGGESTIONS.md) have a separate section. |
| 01      | With cycles off, the rules for active issues and due dates, started issues and completed issues remain visible and dimmed.                                                                                                                     | Cycles links to `settings/cycles`. The switch, schedule and rules have separate cards. See [cycle decisions](CYCLES.md).             |

## Applying the reference

- Our workspace owns team settings. Keep the index focused on accessible
  destinations. The four label and status links retain their original URLs.
  General contains the workspace actions. The index reads permitted summaries in one query
  and keeps navigation available when the query fails.
- Compare 04 with 01 and 02 before deciding whether to hide or disable
  dependent controls. The photos show visibility only. Check the actual
  save and reload flow before making assumptions about retained values.
- Use [browser tests](web/test/e2e/settings.spec.ts) for navigation and permissions.
  The screenshots cannot establish mobile behavior, authorization, defaults,
  or background processing.
