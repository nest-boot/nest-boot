"use client";

import {
  BlockquoteRules,
  BoldRules,
  CodeRules,
  HeadingRules,
  HorizontalRuleRules,
  ItalicRules,
  StrikethroughRules,
} from "@platejs/basic-nodes";
import {
  BlockquotePlugin,
  BoldPlugin,
  CodePlugin,
  H1Plugin,
  H2Plugin,
  H3Plugin,
  H4Plugin,
  H5Plugin,
  H6Plugin,
  HorizontalRulePlugin,
  ItalicPlugin,
  StrikethroughPlugin,
} from "@platejs/basic-nodes/react";
import { CodeBlockRules } from "@platejs/code-block";
import { CodeBlockPlugin, CodeLinePlugin } from "@platejs/code-block/react";
import { IndentPlugin } from "@platejs/indent/react";
import { LinkRules, getLinkAttributes } from "@platejs/link";
import { LinkPlugin } from "@platejs/link/react";
import {
  BulletedListRules,
  OrderedListRules,
  TaskListRules,
  isOrderedList,
} from "@platejs/list";
import {
  ListPlugin,
  useTodoListElement,
  useTodoListElementState,
} from "@platejs/list/react";
import { MarkdownPlugin } from "@platejs/markdown";
import { ImagePlugin } from "@platejs/media/react";
import {
  TableCellHeaderPlugin,
  TableCellPlugin,
  TablePlugin,
  TableRowPlugin,
} from "@platejs/table/react";
import { KEYS } from "platejs";
import { PlateElement, useReadOnly, useSelected } from "platejs/react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import remarkGfm from "remark-gfm";
import { tv } from "tailwind-variants";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { EditorFeatures } from "./features.js";
import type {
  AnySlatePlugin,
  TImageElement,
  TLinkElement,
  TListElement,
} from "platejs";
import type {
  AnyPlatePlugin,
  PlateElementProps,
  RenderNodeWrapper,
} from "platejs/react";

const styles = tv({
  slots: {
    ordered: "list-decimal",
    bullets: "list-disc",
    marker: "absolute top-1 -start-6",
    todo: "relative list-none data-[checked=true]:text-muted-foreground data-[checked=true]:line-through",
    rule: "py-2",
    imageBlock: "my-2",
    image:
      "max-h-96 max-w-full rounded-lg data-[movable=true]:cursor-grab data-[movable=true]:active:cursor-grabbing data-[selected=true]:ring-2 data-[selected=true]:ring-ring",
    table: "max-w-full overflow-x-auto",
  },
})();

function Todo({ element, children }: PlateElementProps) {
  const { t } = useTranslation("thread-ui");
  const state = useTodoListElementState({ element });
  const { checkboxProps } = useTodoListElement(state);
  return (
    <div className={styles.todo()} data-checked={state.checked}>
      <span className={styles.marker()} contentEditable={false}>
        <Checkbox
          {...checkboxProps}
          aria-label={t("markdownEditor.task", "Task completed")}
          disabled={state.readOnly}
        />
      </span>
      {children}
    </div>
  );
}

function ListBlock(props: PlateElementProps) {
  const { element, children } = props;
  // Plate calls wrappers directly. Keep checkbox hooks inside a React component.
  if (element.listStyleType === "todo") return <Todo {...props} />;
  const Tag = isOrderedList(element) ? "ol" : "ul";
  const { listStart } = element as TListElement;
  return (
    <Tag
      className={Tag === "ol" ? styles.ordered() : styles.bullets()}
      start={listStart}
    >
      <li>{children}</li>
    </Tag>
  );
}

const renderList: RenderNodeWrapper = ({ element }) => {
  if (!element.listStyleType) return;
  return ListBlock;
};

function ImageBlock(props: PlateElementProps<TImageElement>) {
  const { url, caption } = props.element;
  const { dnd } = useContext(EditorFeatures);
  const selected = useSelected();
  const readOnly = useReadOnly();
  const alt = Array.isArray(caption)
    ? caption.map((item) => item.text).join("")
    : "";
  return (
    <PlateElement {...props} className={styles.imageBlock()}>
      <div contentEditable={false}>
        {/^(?:https?:\/\/|\/(?!\/)|\.\.?\/)/i.test(url) ? (
          <img
            alt={alt}
            className={styles.image()}
            data-movable={dnd && !readOnly}
            data-selected={selected && !readOnly}
            draggable={readOnly}
            loading="lazy"
            referrerPolicy="no-referrer"
            src={url}
          />
        ) : (
          alt
        )}
      </div>
      {props.children}
    </PlateElement>
  );
}

function LinkElement(props: PlateElementProps<TLinkElement>) {
  return (
    <PlateElement
      {...props}
      as="a"
      attributes={{
        ...props.attributes,
        ...getLinkAttributes(props.editor, props.element),
        target: "_blank",
        rel: "noopener noreferrer",
      }}
    />
  );
}

export const plugins: Array<AnyPlatePlugin | AnySlatePlugin> = [
  ...[H1Plugin, H2Plugin, H3Plugin, H4Plugin, H5Plugin, H6Plugin].map(
    (plugin) =>
      plugin.configure({
        inputRules: [HeadingRules.markdown()],
        rules: { break: { empty: "reset" } },
      }),
  ),
  BlockquotePlugin.configure({ inputRules: [BlockquoteRules.markdown()] }),
  HorizontalRulePlugin.configure({
    inputRules: [HorizontalRuleRules.markdown({ variant: "-" })],
  }).withComponent((props) => (
    <PlateElement {...props} as="div">
      <div className={styles.rule()} contentEditable={false}>
        <hr />
      </div>
      {props.children}
    </PlateElement>
  )),
  BoldPlugin.configure({
    inputRules: [
      BoldRules.markdown({ variant: "*" }),
      BoldRules.markdown({ variant: "_" }),
    ],
  }),
  ItalicPlugin.configure({
    inputRules: [
      ItalicRules.markdown({ variant: "*" }),
      ItalicRules.markdown({ variant: "_" }),
    ],
  }),
  StrikethroughPlugin.configure({
    inputRules: [StrikethroughRules.markdown()],
  }),
  CodePlugin.configure({
    inputRules: [CodeRules.markdown()],
    shortcuts: { toggle: { keys: "mod+e" } },
  }),
  CodeBlockPlugin.configure({
    inputRules: [CodeBlockRules.markdown({ on: "match" })],
  }),
  CodeLinePlugin,
  LinkPlugin.configure({
    inputRules: [
      LinkRules.markdown(),
      LinkRules.autolink({ variant: "paste" }),
      LinkRules.autolink({ variant: "space" }),
    ],
  }).withComponent(LinkElement),
  ImagePlugin.configure({
    options: { disableUploadInsert: true, disableEmbedInsert: true },
  }).withComponent(ImageBlock),
  IndentPlugin.configure({
    inject: {
      targetPlugins: [KEYS.p, ...KEYS.heading, KEYS.blockquote, KEYS.codeBlock],
    },
    options: { offset: 24 },
  }),
  ListPlugin.configure({
    inputRules: [
      BulletedListRules.markdown({ variant: "-" }),
      BulletedListRules.markdown({ variant: "*" }),
      OrderedListRules.markdown({ variant: "." }),
      TaskListRules.markdown({ checked: false }),
      TaskListRules.markdown({ checked: true }),
    ],
    render: { belowNodes: renderList },
  }),
  TablePlugin.withComponent((props) => (
    <PlateElement {...props} className={styles.table()}>
      <table>
        <tbody>{props.children}</tbody>
      </table>
    </PlateElement>
  )),
  TableRowPlugin.configure({ render: { as: "tr" } }),
  TableCellPlugin.configure({ render: { as: "td" } }),
  TableCellHeaderPlugin.configure({ render: { as: "th" } }),
  MarkdownPlugin.configure({
    options: {
      remarkPlugins: [remarkGfm],
      remarkStringifyOptions: { bullet: "-" },
    },
  }),
];
