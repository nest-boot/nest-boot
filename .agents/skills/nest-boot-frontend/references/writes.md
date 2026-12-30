# Edits, polling and recovery

Workspace paths below start at `apps/project-manager/web/app/_authenticated/workspaces/$workspaceSlug/`.

## Open an editor

Check the actor's ability to read and change this resource. Omit unavailable commands, including row menus. Use the selected workspace context for Apollo operations. The example's `components/workspace-form.ts` supplies `workspaceRequest(slug)` and a small `useFormRequest` for native `FormData` submissions. Keep the target project's form library for existing managed forms.

- In `issues/components/workspace-issues.tsx`, starting a second editor could replace an unsaved draft. Lock competing commands until save or explicit cancellation. Keep editable controls mounted on read failure.
- In `triage/page.tsx`, the workspace ID keys the screen. A failed poll can reuse previous workspace metadata to keep the editor open. Show feedback by the results. Avoid showing records from a previous scope or filter as current results.
- In `cycles/cycle-actions.tsx`, a controlled Thread UI dialog guards dismissal during a pending write. Keep the real form, accessible labels and submit action. Use `FormLayoutItem` for related fields. Preserve date-only strings, native bounds and workspace timezone semantics.
- Reuse `components/file-picker.tsx` for a localized file button. `files/page.tsx` retains the selection until save. `components/description-fields.tsx` starts image insertion immediately. After the server accepts an import, retry only the status check. See `web/test/integration/file-import.spec.tsx` for both locales and `web/test/e2e/workspace-content.spec.ts` for the browser chooser and filename.

## Separate two outcomes

Follow `components/workspace-label-settings.tsx` into `web/lib/refresh-after-mutation.ts`.

| Outcome                         | UI and retry                                                                                                          |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Write rejected                  | Keep the draft, clear pending and show the write error.                                                               |
| Write accepted                  | Finish the edit once. Refresh affected reads.                                                                         |
| Refresh failed after acceptance | Explain that the change was saved. Offer one read retry. Use `retryInPage: true` when the page already exposes retry. |

Pass only repeatable reads to the retry callback. Keep mutation calls, draft resets and navigation outside it. For destructive actions cancel before sending any request. Check `apps/project-manager/web/test/e2e/workspace-interactions.spec.ts` for a failed poll during composition, a delayed dialog save and a deletion followed by a failed read. Assert the mutation count remains one after retry.
