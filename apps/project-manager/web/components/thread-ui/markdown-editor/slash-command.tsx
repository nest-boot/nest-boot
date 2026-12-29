"use client";

import { Popover } from "@base-ui/react/popover";
import {
  useComboboxInput,
  useHTMLInputCursorState,
} from "@platejs/combobox/react";
import { toggleList } from "@platejs/list";
import { SlashInputPlugin, SlashPlugin } from "@platejs/slash-command/react";
import {
  CheckSquare,
  Heading1,
  Heading2,
  ImagePlus,
  List,
  ListOrdered,
  Quote,
} from "lucide-react";
import { KEYS } from "platejs";
import {
  ParagraphPlugin,
  PlateElement,
  useComposing,
  useEditorSelector,
  useFocused,
} from "platejs/react";
import { useContext, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import { EditorFeatures } from "./features.js";
import type { PlateEditor, PlateElementProps } from "platejs/react";

const styles = tv({
  slots: {
    hint: "relative before:pointer-events-none before:absolute before:inset-x-0 before:truncate before:text-muted-foreground before:select-none before:content-[attr(data-command-hint)]",
    input: "max-w-full bg-transparent outline-none field-sizing-content",
    layer: "isolate z-50",
    popup:
      "max-h-[min(20rem,var(--available-height))] max-w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl bg-popover p-1 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none",
    menu: "w-56",
    option:
      "h-9 w-full justify-start gap-2 rounded-xl px-2 font-normal data-[active=true]:bg-muted",
  },
})();

function SlashInput(props: PlateElementProps) {
  const { editor, path } = props;
  const { pickImage } = useContext(EditorFeatures);
  const { t } = useTranslation("thread-ui");
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState("");
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const resolved = useRef(false);
  const input = useComboboxInput({
    ref,
    cursorState: useHTMLInputCursorState(ref),
    onCancelInput: (cause) => {
      if (resolved.current) return;
      resolved.current = true;
      if (cause === "backspace") return;
      // An explicit insertion point keeps a literal slash from triggering another menu.
      const at = editor.api.start([path[0]]);
      if (at) editor.tf.insertText("/" + query, { at });
    },
  });
  const options = [
    {
      key: "heading 1",
      label: t("markdownEditor.heading1", "Heading 1"),
      icon: Heading1,
      run: () => editor.tf.setNodes({ type: KEYS.h1 }),
    },
    {
      key: "heading 2",
      label: t("markdownEditor.heading2", "Heading 2"),
      icon: Heading2,
      run: () => editor.tf.setNodes({ type: KEYS.h2 }),
    },
    {
      key: "bullet list",
      label: t("markdownEditor.bullets", "Bulleted list"),
      icon: List,
      run: () => toggleList(editor, { listStyleType: "disc" }),
    },
    {
      key: "numbered list",
      label: t("markdownEditor.numbers", "Numbered list"),
      icon: ListOrdered,
      run: () => toggleList(editor, { listStyleType: "decimal" }),
    },
    {
      key: "todo checklist",
      label: t("markdownEditor.todo", "Checklist"),
      icon: CheckSquare,
      run: () => toggleList(editor, { listStyleType: "todo" }),
    },
    {
      key: "quote",
      label: t("markdownEditor.quote", "Quote"),
      icon: Quote,
      run: () => editor.tf.setNodes({ type: KEYS.blockquote }),
    },
    ...(pickImage
      ? [
          {
            key: "image",
            label: t("markdownEditor.image", "Insert image"),
            icon: ImagePlus,
            run: pickImage,
          },
        ]
      : []),
  ].filter((item) =>
    (item.key + " " + item.label).toLowerCase().includes(query.toLowerCase()),
  );
  function execute(index: number) {
    resolved.current = true;
    input.removeInput();
    editor.tf.select(editor.api.start([path[0]]));
    options[index].run();
    queueMicrotask(() =>
      editor.api.toDOMNode(editor)?.focus({ preventScroll: true }),
    );
  }
  return (
    <PlateElement {...props} as="span">
      <span contentEditable={false}>
        /
        <input
          ref={ref}
          aria-activedescendant={options.length ? id + active : undefined}
          aria-controls={id}
          aria-expanded={!!options.length}
          aria-label={t("markdownEditor.commands", "Editor commands")}
          className={styles.input()}
          role="combobox"
          value={query}
          onBlur={input.props.onBlur}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter") {
              event.preventDefault();
              if (options.length) execute(active);
              else input.cancelInput("manual", true);
            } else if (
              options.length &&
              (event.key === "ArrowDown" || event.key === "ArrowUp")
            ) {
              event.preventDefault();
              const next =
                (active +
                  (event.key === "ArrowDown" ? 1 : -1) +
                  options.length) %
                options.length;
              setActive(next);
              document
                .getElementById(id + next)
                ?.scrollIntoView({ block: "nearest" });
            } else input.props.onKeyDown(event);
          }}
        />
        <Popover.Root modal={false} open={!!options.length}>
          <Popover.Portal>
            <Popover.Positioner
              align="start"
              anchor={ref}
              className={styles.layer()}
              sideOffset={6}
            >
              <Popover.Popup
                className={styles.popup()}
                finalFocus={false}
                initialFocus={false}
                onMouseDown={(e) => e.preventDefault()}
              >
                <div className={styles.menu()} id={id} role="listbox">
                  {options.map(({ key, label, icon: Icon }, i) => (
                    <Button
                      key={key}
                      aria-selected={active === i}
                      className={styles.option()}
                      data-active={active === i}
                      id={id + i}
                      role="option"
                      type="button"
                      variant="ghost"
                      onClick={() => execute(i)}
                      onMouseMove={() => setActive(i)}
                    >
                      <Icon aria-hidden />
                      {label}
                    </Button>
                  ))}
                </div>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      </span>
      {props.children}
    </PlateElement>
  );
}

function canOpenCommands(
  editor: PlateEditor,
  element?: PlateElementProps["element"],
) {
  if (!editor.selection || editor.api.isExpanded()) return false;
  const block = editor.children[editor.selection.anchor.path[0]];
  return (
    (!element || element === block) &&
    block?.type === KEYS.p &&
    !block.listStyleType &&
    editor.api.isEmpty(block)
  );
}

function Paragraph(props: PlateElementProps) {
  const { slashCommand } = useContext(EditorFeatures);
  const focused = useFocused();
  const composing = useComposing();
  const { t } = useTranslation("thread-ui");
  const active = useEditorSelector(
    (editor) =>
      editor.children.length > 1 && canOpenCommands(editor, props.element),
    [props.element],
  );
  const showHint = slashCommand && focused && !composing && active;
  return (
    <PlateElement
      {...props}
      className={showHint ? styles.hint() : undefined}
      attributes={{
        ...props.attributes,
        "data-command-hint": showHint
          ? t("markdownEditor.commandHint", "Type / for commands…")
          : undefined,
      }}
    />
  );
}

export const slashPlugins = [
  ParagraphPlugin.withComponent(Paragraph),
  SlashPlugin.configure({
    options: { triggerQuery: (editor) => canOpenCommands(editor) },
  }),
  SlashInputPlugin.withComponent(SlashInput),
];
