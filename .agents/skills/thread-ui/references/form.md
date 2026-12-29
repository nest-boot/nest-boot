# Form layout and values

[Contact details](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/form-layout.stories.tsx) uses two `FormLayoutItem` children with `span="1/2"` for names, then full-width email and notes. `FormLayout` stacks items in source order as the container narrows. Keep a real form around it for submission.

- Bind labels, descriptions and validation messages to the corresponding fields. Reuse the app's form library and submit handler.
- Read the [Input event](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/input.tsx) from `event.target.value`. The [multiple Select](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/select-multiple.tsx) uses `multiple`, an array value and `onValueChange`. Use [CheckboxGroup](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/checkbox-group.tsx) for a short visible set of choices.
- Keep IDs separate from translated labels. Normalize values at the form boundary and send only editable fields. Disable repeat submission while saving.

Use `@thread-ui/select` for labeled fields. It installs Thread UI Field, Label and Separator. For a custom trigger, compose `SelectRoot`, `SelectTrigger`, `SelectValue`, `SelectContent` and `SelectItem` from the same module. Keep `Select` for the props-based form control. Use [ListSelect](list.md) for inline settings.

For an inline editor, keep one draft mounted until save, cancel or an explicit discard. Disable competing actions that would replace its record. For a [Dialog](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/dialog.stories.tsx), use controlled `open` and `onOpenChange` when closing during a write would lose work. Check Escape, outside clicks and the close button during a delayed save, then verify dismissal works again after failure.

Try submitting by keyboard, fixing a validation error and retrying a failed save. Retain input on failure. After success update the saved baseline so unchanged fields no longer appear dirty.

For a localized file picker, check whether the app already owns upload and retry. A translated `Button` can open a hidden file `Input` via a ref. Give the button `type="button"` and expose only one accessible trigger. Show the selected filename for deferred submission. Keep the selected file in app state before clearing the input for repeat selection. Test cancellation and selecting the same file again.

## Markdown

Use [MarkdownInput](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/markdown-input.stories.tsx) for a field with a visible label, optional description and error. Use [MarkdownEditor](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/markdown-editor.stories.tsx) for a document surface with an accessible name. Both accept a Markdown string through `value` and `onValueChange`. Pass `name` for native form submission. Keep block dragging and slash commands independent with `dnd` and `slashCommand`.

The app handles uploads in `onFiles(files, insert)` and passes ready images to `insert`. Keep other attachments in form state. For writing suggestions, return an AI SDK UI message stream Response from `onSuggest(action, text, signal)` and forward the abort signal. Keep credentials, authorization, endpoints and saving in the app.

## Page-level save actions

For sections that save together, use one native form and one [SaveBar](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/save-bar.stories.tsx). Check that the installed `layout` exports `LayoutTopOverlay`. For TanStack Form, use `<form id={form.formId}>` with `<SaveBar form={form} />`. The bar tracks changes against defaults, subscribes to submission and resets on discard. Advance the baseline after success with `formApi.reset(savedValues)`. Override `dirty` for normalized changes. A navigation wrapper can use `useSaveBar(form, dirty)` and spread its result into `SaveBar`.

For controlled forms, pass the native ID as `form` with `pending` and `onDiscard`. Mount only when changed or supply `dirty`. Both modes have localized labels. Keep submission, validation and navigation guards in the application.

Inside `LayoutContent` the bar floats above the current pane and replaces the page header on phones. Outside that layout it renders inline. Check that the header returns after saving or discarding and a failed save keeps the draft.
