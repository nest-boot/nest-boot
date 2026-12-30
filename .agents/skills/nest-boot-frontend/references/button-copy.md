# Button copy

Choose the shortest label that lets someone predict what the control will do.
Read the page title, the enclosing card or row and the other visible actions
together. Check the same context on a phone, where the title may be clipped
or a command may move into an overflow menu.

## Pick the verb from the outcome

| Outcome                                          | 中文     | English | Project Manager key     |
| ------------------------------------------------ | -------- | ------- | ----------------------- |
| Start creating or submit a new record            | 创建     | Create  | `common:action.create`  |
| Open an existing record for changes              | 编辑     | Edit    | `common:action.edit`    |
| Commit changes to an existing record or settings | 保存     | Save    | `common:action.save`    |
| Leave an editor without committing               | 取消     | Cancel  | `common:action.cancel`  |
| Reset unsaved settings                           | 放弃更改 | Discard | `common:action.discard` |
| Move an item out of active work                  | 归档     | Archive | `common:action.archive` |
| Bring an item back                               | 恢复     | Restore | `common:action.restore` |

- In **分诊设置 / Triage settings**, the heading identifies the settings.
  Use **保存 / Save** in the [SaveBar](settings.md). Keep the success message specific so it
  still makes sense after the editor closes.
- In **工作区助手 / Workspace assistant**, use **创建会话 / Create conversation**.
  The assistant can also create issues and projects, so **创建 / Create**
  alone leaves the outcome unclear.
- In a shared editor such as `issues/components/issue-editor.tsx`, follow the
  same record check as the mutation. Use **创建 / Create** for a new issue and
  **保存 / Save** when updating it. Hide a competing page-level Create while
  the editor is open. Keep existing permissions and pending guards.
- Use **编辑 / Edit** in the issue row menu. The row identifies the task.
  Keep the object when it distinguishes actions, as in **移入回收站 / Move to
  trash** and **删除工作区 / Delete workspace**. Distinguish creating a relation
  from **标记为重复 / Mark as duplicate** in the shared relation form. Use a
  complete domain translation for each phrase so languages can reorder words.
- Preserve navigation titles, field legends and toasts. Give an ambiguous
  short control a localized accessible name that includes its visible text.
  For example, the task header shows **编辑 / Edit** and announces
  **编辑任务 / Edit issue** alongside comment and label editors. If sighted
  users also need the object, include it in the visible label.

## Verify the rendered flow

Check both languages, the page action, the initial submit and the edited
submit. Scope repeated verbs to their form, row or dialog. When navigating
between lists, wait for the destination heading before clicking Create.
Assert the visible label separately when the accessible name is longer.
Check cancellation, saving and a failed retry without losing the draft.
See `web/test/e2e/compact-workspace.spec.ts`, `web/test/e2e/project.spec.ts` and
`web/test/e2e/issue-suggestions.spec.ts` under `apps/project-manager`.

## Design references

Shopify's [Button guide](https://shopify.dev/docs/api/app-home/latest/web-components/actions/button#best-practices)
uses short verbs such as Save and Edit. Use sentence case in English and omit
trailing punctuation. Keep primary actions in a consistent position, give
icon-only buttons localized accessible names and reserve critical styling for
destructive actions that are difficult to undo. Show progress while saving
and explain what needs fixing when validation blocks submission.

Shopify's [content guide](https://shopify.dev/docs/apps/design/content)
recommends consistent terms and avoiding repeated titles. Its
[page action guidance](https://shopify.dev/docs/apps/design/navigation)
favors a single primary task and verb–object labels. Its
[Save Bar examples](https://shopify.dev/docs/api/app-home/apis/save-bar)
use Save and Discard. The short labels above are the project convention
when the interface already identifies the object.
