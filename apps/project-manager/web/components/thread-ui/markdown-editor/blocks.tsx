"use client";

import { DndPlugin, useDraggable, useDropLine } from "@platejs/dnd";
import { GripVertical } from "lucide-react";
import { KEYS } from "platejs";
import { usePluginOption } from "platejs/react";
import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/thread-ui/tooltip/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { EditorFeatures } from "./features.js";
import type {
  PlateEditor,
  PlateElementProps,
  RenderNodeWrapper,
} from "platejs/react";
import type { KeyboardEvent } from "react";

const styles = tv({
  slots: {
    block: "group/block relative min-w-0 data-[dragging=true]:opacity-50",
    gutter: "absolute inset-y-0 -start-8 w-8 touch-none select-none",
    handle:
      "invisible absolute -top-1 group-has-[h1,h2]/block:-top-0.5 group-has-[pre]/block:top-2 start-0 z-10 touch-none cursor-grab justify-end rounded-lg border-0 pe-1 text-muted-foreground transition-none group-hover/block:visible hover:bg-transparent hover:text-muted-foreground active:cursor-grabbing active:not-aria-[haspopup]:translate-y-0 dark:hover:bg-transparent pointer-coarse:visible",
    grip: "pointer-events-none flex h-6 w-4.5 items-center justify-center rounded-lg group-hover/button:bg-muted group-focus-visible/button:bg-muted",
    hint: "rounded-lg [&>[aria-hidden=true]]:hidden",
    line: "pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-primary data-[line=top]:top-0 data-[line=bottom]:bottom-0",
  },
})();

export function moveBlock(
  editor: PlateEditor,
  event: KeyboardEvent,
  from: number,
) {
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  const to = from + (event.key === "ArrowUp" ? -1 : 1);
  if (to < 0 || to >= editor.children.length) return;
  editor.tf.moveNodes({ at: [from], to: [to] });
  editor.tf.focus({ at: editor.api.start([to]) });
}

function DraggableBlock({
  element,
  children,
  editor,
  path,
}: PlateElementProps) {
  const { t } = useTranslation("thread-ui");
  const { isDragging, nodeRef, handleRef } = useDraggable({
    element,
    type: editor.id,
    canDropNode: ({ dragItem }) =>
      "editorId" in dragItem && dragItem.editorId === editor.id,
  });
  const { dropLine } = useDropLine();
  const dragging = usePluginOption(DndPlugin, "isDragging");
  const image =
    element.type === KEYS.img &&
    typeof window !== "undefined" &&
    !window.matchMedia("(pointer: coarse)").matches;
  return (
    <div
      ref={nodeRef}
      className={styles.block()}
      data-block-id={element.id}
      data-dragging={isDragging}
    >
      <div ref={image ? handleRef : undefined}>
        <div className={styles.gutter()} contentEditable={false}>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  ref={image ? undefined : handleRef}
                  aria-label={t("markdownEditor.move", "Move block")}
                  className={styles.handle()}
                  size="icon"
                  type="button"
                  variant="ghost"
                  onKeyDown={(e) => moveBlock(editor, e, path[0])}
                  onMouseDown={(e) => e.preventDefault()}
                >
                  <span className={styles.grip()}>
                    <GripVertical
                      aria-hidden
                      className="size-4"
                      strokeWidth={2.5}
                    />
                  </span>
                </Button>
              }
            />
            <TooltipContent
              alignOffset={3}
              className={styles.hint()}
              sideOffset={0}
            >
              {t("markdownEditor.dragToMove", "Drag to move")}
            </TooltipContent>
          </Tooltip>
        </div>
        {children}
      </div>
      {dragging && dropLine && (
        <div
          className={styles.line()}
          contentEditable={false}
          data-line={dropLine}
        />
      )}
    </div>
  );
}

function Block(props: PlateElementProps) {
  const { dnd } = useContext(EditorFeatures);
  return dnd ? <DraggableBlock {...props} /> : props.children;
}

const renderBlock: RenderNodeWrapper = ({ path }) => {
  if (path.length === 1) return Block;
};

export const blockPlugin = DndPlugin.configure({
  render: { aboveNodes: renderBlock },
});
