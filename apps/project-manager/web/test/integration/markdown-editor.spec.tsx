import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { MarkdownEditor } from "@/components/thread-ui/markdown-editor/index.js";
import { MarkdownInput } from "@/components/thread-ui/markdown-input/index.js";
import { Textarea } from "@/components/thread-ui/textarea/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { renderWithRouter } from "./test-providers.js";

const sample = [
  "## Release",
  "",
  "**Ready** for [review](https://example.org) with ~~old~~ `code`.",
  "",
  "- [ ] Run tests",
  "- [x] Ship",
  "",
  "| Task | Status |",
  "| --- | --- |",
  "| Build | Done |",
  "",
  "```ts",
  "const answer = 42;",
  "```",
  "",
  "![Logo](/files/logo.png?token=example#file=1)",
].join("\n");

function Example({
  initial = sample,
  readOnly = false,
  onChange = () => {},
}: {
  initial?: string;
  readOnly?: boolean;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <form aria-label="Draft">
      <MarkdownEditor
        label="Body"
        name="body"
        value={value}
        readOnly={readOnly}
        onValueChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
      <Button type="button" onClick={() => setValue(initial)}>
        Reset
      </Button>
    </form>
  );
}
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const body = () => page.getByRole("textbox", { name: "Body" });
const draft = () =>
  new FormData(
    page.getByRole("form", { name: "Draft" }).element() as HTMLFormElement,
  ).get("body");

it("renders a bare editor with an accessible name", async () => {
  await renderWithRouter(() => <Example initial="" />);
  await expect.element(body()).toBeVisible();
  expect(body().element().closest('[data-slot="field"]')).toBeNull();
  expect(getComputedStyle(body().element()).backgroundColor).toBe(
    "rgba(0, 0, 0, 0)",
  );
});

it("uses the standard textarea surface for MarkdownInput", async () => {
  await renderWithRouter(() => (
    <>
      <Textarea label="Notes" />
      <MarkdownInput label="Body" value="" onValueChange={vi.fn()} />
    </>
  ));
  await expect.element(body()).toBeVisible();
  const textarea = getComputedStyle(
    page.getByRole("textbox", { name: "Notes" }).element(),
  );
  const editor = getComputedStyle(body().element());
  expect(editor.backgroundColor).toBe(textarea.backgroundColor);
  expect(editor.borderRadius).toBe(textarea.borderRadius);
  expect(editor.borderColor).toBe(textarea.borderColor);
  expect(editor.boxShadow).toBe(textarea.boxShadow);
});

it("round-trips GFM, and restores the original without emitting a synthetic edit", async () => {
  const changed = vi.fn();
  await renderWithRouter(() => <Example onChange={changed} />);
  await expect
    .element(page.getByRole("heading", { name: "Release" }))
    .toBeVisible();
  await expect.element(page.getByRole("cell", { name: "Build" })).toBeVisible();
  await expect.element(page.getByRole("img", { name: "Logo" })).toBeVisible();
  await expect
    .element(page.getByRole("link", { name: "review" }))
    .toHaveAttribute("href", "https://example.org/");
  expect(changed).not.toHaveBeenCalled();
  expect(draft()).toBe(sample);
  await page.getByRole("checkbox", { name: "Task completed" }).first().click();
  await expect.poll(draft).toContain("- [x] Run tests");
  for (const fragment of [
    "**Ready**",
    "~~old~~",
    "`code`",
    "[review](https://example.org)",
    "| Build",
    "const answer = 42;",
    "![Logo](/files/logo.png?token=example#file=1)",
  ])
    expect(draft()).toContain(fragment);
  changed.mockClear();
  await button("Reset").click();
  await expect
    .element(page.getByRole("heading", { name: "Release" }))
    .toBeVisible();
  expect(changed).not.toHaveBeenCalled();
  expect(draft()).toBe(sample);
});

it("formats inline Markdown without a toolbar and clears a formatted draft", async () => {
  await renderWithRouter(() => <Example initial="" />);
  await body().click();
  await userEvent.keyboard("**Hello**");
  await expect.poll(draft).toBe("**Hello**");
  await expect.element(page.getByText("Hello", { exact: true })).toBeVisible();
  expect(body().element().querySelector("strong")?.textContent).toBe("Hello");
  await expect.element(button("Bold")).not.toBeInTheDocument();
  await userEvent.clear(body());
  await expect.poll(draft).toBe("");
});

it("keeps the document read-only", async () => {
  await renderWithRouter(() => <Example readOnly />);
  await expect
    .element(page.getByRole("heading", { name: "Release" }))
    .toBeVisible();
  await expect
    .element(page.getByRole("checkbox", { name: "Task completed" }).first())
    .toBeDisabled();
  await expect.element(button("Bold")).not.toBeInTheDocument();
  await expect.element(body()).toHaveAttribute("aria-readonly", "true");
  expect(draft()).toBe(sample);
});

it("delegates image paste and drop without embedding file data", async () => {
  const onFile = vi.fn();
  const onChange = vi.fn();
  await renderWithRouter(() => (
    <MarkdownEditor
      label="Body"
      value=""
      onValueChange={onChange}
      onFiles={onFile}
    />
  ));
  await body().click();
  const file = new File(["image"], "mock.png", { type: "image/png" });
  const data = new DataTransfer();
  data.items.add(file);
  for (const event of [
    new ClipboardEvent("paste", {
      bubbles: true,
      cancelable: true,
      clipboardData: data,
    }),
    new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      dataTransfer: data,
    }),
  ]) {
    body().element().dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  }
  expect(onFile).toHaveBeenCalledTimes(2);
  expect(onFile).toHaveBeenCalledWith([file], expect.any(Function));
  expect(onChange).not.toHaveBeenCalled();
});

it("shows a command hint only at the active empty paragraph inside a draft", async () => {
  await renderWithRouter(() => <Example initial={"Before\n\nAfter"} />);
  await body().getByText("Before").click();
  await userEvent.keyboard("{End}{Enter}");
  const hints = () =>
    Array.from(body().element().querySelectorAll('[data-slate-node="element"]'))
      .map((node) => getComputedStyle(node, "::before").content)
      .filter((content) => content.includes("Type / for commands"));
  await expect.poll(hints).toHaveLength(1);
  expect(draft()).not.toContain("Type / for commands");
  await userEvent.keyboard("{ArrowUp}");
  await expect.poll(hints).toHaveLength(0);
  await userEvent.keyboard("{ArrowDown}");
  await expect.poll(hints).toHaveLength(1);
  await userEvent.keyboard("/");
  await expect.element(page.getByRole("listbox")).toBeVisible();
  await expect.poll(hints).toHaveLength(0);
});

it("executes slash commands and leaves ordinary slashes alone", async () => {
  await renderWithRouter(() => <Example initial="" />);
  await body().click();
  await userEvent.keyboard("/head");
  await expect
    .element(page.getByRole("option", { name: "Heading 2" }))
    .toBeVisible();
  await userEvent.keyboard("{ArrowDown}{Enter}Title");
  await expect.poll(draft).toBe("## Title");
  await userEvent.keyboard("{Enter}a/b");
  await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
  await expect.poll(draft).toContain("a/b");
});

function suggestion(first: string, rest?: Promise<string>, finish = true) {
  return createUIMessageStreamResponse({
    stream: createUIMessageStream({
      async execute({ writer }) {
        const id = "suggestion";
        writer.write({ type: "start" });
        writer.write({ type: "text-start", id });
        writer.write({ type: "text-delta", id, delta: first });
        if (rest) writer.write({ type: "text-delta", id, delta: await rest });
        if (!finish) return;
        writer.write({ type: "text-end", id });
        writer.write({ type: "finish", finishReason: "stop" });
      },
    }),
  });
}

it("streams the preview and waits for completion before allowing apply", async () => {
  let finish!: (text: string) => void;
  const rest = new Promise<string>((resolve) => {
    finish = resolve;
  });
  const suggest = vi.fn().mockResolvedValue(suggestion("Impr", rest));
  function Demo() {
    const [value, setValue] = useState("Draft");
    return (
      <MarkdownEditor
        name="body"
        label="Body"
        value={value}
        onValueChange={setValue}
        onSuggest={suggest}
      />
    );
  }
  await renderWithRouter(() => <Demo />);
  await body().click();
  await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
  await button("Polish").click();
  await expect.element(page.getByText("Impr", { exact: true })).toBeVisible();
  await expect.element(button("Apply")).not.toBeInTheDocument();
  expect(body().element().textContent).toBe("Draft");
  finish("oved");
  await expect.element(button("Apply")).toBeVisible();
  expect(suggest).toHaveBeenCalledWith(
    "POLISH",
    "Draft",
    expect.any(AbortSignal),
  );
  expect(body().element().textContent).toBe("Draft");
  await button("Apply").click();
  await expect.element(body()).toHaveTextContent("Improved");
});

it.each([
  ["Bulleted list", "- Item"],
  ["Numbered list", "1. Item"],
  ["Checklist", "- [ ] Item"],
  ["Quote", "> Item"],
])("inserts %s from the command menu", async (name, markdown) => {
  await renderWithRouter(() => <Example initial="" />);
  await body().click();
  await userEvent.keyboard("/");
  await page.getByRole("option", { name, exact: true }).click();
  await userEvent.keyboard("Item");
  await expect.poll(draft).toBe(markdown);
});

it("keeps the selection intact when cancelling or retrying a failed rewrite", async () => {
  const suggest = vi
    .fn()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(suggestion("Partial", undefined, false))
    .mockResolvedValue(suggestion("Better"));
  await renderWithRouter(() => (
    <MarkdownEditor
      label="Body"
      value="Draft"
      onValueChange={() => {}}
      onSuggest={suggest}
    />
  ));
  await body().click();
  await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
  await button("Rewrite").click();
  for (let attempt = 0; attempt < 2; attempt++) {
    await expect.element(button("Try again")).toBeVisible();
    await expect.element(button("Apply")).not.toBeInTheDocument();
    expect(body().element().textContent).toBe("Draft");
    await button("Try again").click();
  }
  await expect.element(button("Apply")).toBeVisible();
  await button("Cancel").click();
  expect(body().element().textContent).toBe("Draft");
  expect(suggest).toHaveBeenCalledTimes(3);
});

it("continues after the selected text and supports undo", async () => {
  const suggest = vi.fn().mockResolvedValue(suggestion("Next."));
  function Demo() {
    const [value, setValue] = useState("Draft.");
    return (
      <MarkdownEditor
        name="body"
        label="Body"
        value={value}
        onValueChange={setValue}
        onSuggest={suggest}
      />
    );
  }
  await renderWithRouter(() => <Demo />);
  await body().click();
  await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
  await button("Continue").click();
  await button("Apply").click();
  await expect.element(body()).toHaveTextContent("Draft. Next.");
  await userEvent.keyboard(
    navigator.platform.includes("Mac")
      ? "{Meta>}z{/Meta}"
      : "{Control>}z{/Control}",
  );
  await expect.poll(() => body().element().textContent).toBe("Draft.");
});

it("applies a suggestion only to the selected words and undoes it in one step", async () => {
  const suggest = vi.fn().mockResolvedValue(suggestion("Final"));
  await renderWithRouter(() => (
    <MarkdownEditor
      label="Body"
      value="Draft **release**"
      onValueChange={() => {}}
      onSuggest={suggest}
    />
  ));
  await body().click();
  await userEvent.keyboard("{Home}{Shift>}{ArrowRight>5}{/Shift}");
  await button("Rewrite").click();
  expect(suggest).toHaveBeenCalledWith(
    "REWRITE",
    "Draft",
    expect.any(AbortSignal),
  );
  await button("Apply").click();
  await expect.element(body()).toHaveTextContent("Final release");
  expect(body().element().querySelector("strong")?.textContent).toBe("release");
  await userEvent.keyboard(
    navigator.platform.includes("Mac")
      ? "{Meta>}z{/Meta}"
      : "{Control>}z{/Control}",
  );
  await expect.element(body()).toHaveTextContent("Draft release");
});

it.each(["{Escape}", "{ArrowRight}"])(
  "aborts a pending suggestion on %s and ignores a late answer",
  async (key) => {
    let finish!: (answer: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const suggest = vi.fn().mockReturnValue(pending);
    await renderWithRouter(() => (
      <MarkdownEditor
        label="Body"
        value="Draft"
        onValueChange={() => {}}
        onSuggest={suggest}
      />
    ));
    await body().click();
    await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
    await button("Polish").click();
    await expect.element(button("Cancel")).toBeVisible();
    await userEvent.keyboard(key);
    await expect.poll(() => suggest.mock.calls[0][2].aborted).toBe(true);
    finish(suggestion("Late"));
    await expect.element(button("Apply")).not.toBeInTheDocument();
    expect(body().element().textContent).toBe("Draft");
  },
);

it("keeps spaces and slashes literal when commands are disabled and still allows AI edits", async () => {
  const suggest = vi.fn();
  await renderWithRouter(() => (
    <MarkdownEditor
      label="Body"
      value=""
      onValueChange={() => {}}
      onSuggest={suggest}
      dnd={false}
      slashCommand={false}
    />
  ));
  await body().click();
  await userEvent.keyboard("/head{Enter} hello");
  await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
  expect(body().element().textContent).toBe("/head hello");
  await userEvent.keyboard("{Alt>}{Shift>}{ArrowUp}{/Shift}{/Alt}");
  expect(body().element().textContent).toBe("/head hello");
  await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
  await expect.element(button("Polish")).toBeVisible();
  expect(suggest).not.toHaveBeenCalled();
});

it("does not save transient command input and restores the literal text on escape", async () => {
  await renderWithRouter(() => <Example initial="" />);
  await body().click();
  await userEvent.keyboard("/head");
  await expect.element(page.getByRole("listbox")).toBeVisible();
  expect(draft()).toBe("");
  await userEvent.keyboard("{Escape}");
  await expect.poll(draft).toBe("/head");
  await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
});

it("treats a suggestion as plain text even when it looks like Markdown", async () => {
  await renderWithRouter(() => (
    <MarkdownEditor
      label="Body"
      value="Draft"
      onValueChange={() => {}}
      onSuggest={() =>
        Promise.resolve(suggestion("[Link](https://example.org)"))
      }
    />
  ));
  await body().click();
  await userEvent.keyboard("{Home}{Shift>}{End}{/Shift}");
  await button("Rewrite").click();
  await button("Apply").click();
  await expect.element(body()).toHaveTextContent("[Link](https://example.org)");
  await expect
    .element(page.getByRole("link", { name: "Link" }))
    .not.toBeInTheDocument();
});

it("keeps the default block grip aligned and supports keyboard reordering outside workspace forms", async () => {
  await renderWithRouter(() => (
    <div className="w-80 ps-10">
      <Example
        initial={
          "## Heading\n\nA paragraph long enough to wrap onto another line."
        }
      />
    </div>
  ));
  const heading = page.getByRole("heading", { name: "Heading" });
  const text = page.getByText("A paragraph long enough", { exact: false });
  for (const block of [heading, text]) {
    await block.hover();
    const handle = button("Move block");
    await expect.element(handle).toBeVisible();
    const grip = handle
      .element()
      .querySelector("span")!
      .getBoundingClientRect();
    const node = block.element().closest("[data-slate-node=element]")!;
    const rect = node.getBoundingClientRect();
    expect(grip.width).toBe(18);
    expect(grip.height).toBe(24);
    expect(grip.right).toBeCloseTo(rect.left - 4, 0);
    expect(grip.top + grip.height / 2).toBeCloseTo(
      rect.top + parseFloat(getComputedStyle(node).lineHeight) / 2,
      0,
    );
  }
  await text.click();
  await userEvent.keyboard("{Alt>}{Shift>}{ArrowUp}{/Shift}{/Alt}");
  await expect
    .poll(draft)
    .toBe("A paragraph long enough to wrap onto another line.\n\n## Heading");
});
