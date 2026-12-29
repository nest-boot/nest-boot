import { Button as FieldButton } from "@base-ui/react/button";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import { InputControl } from "@/components/thread-ui/input/index.js";
import type { Label } from "../hooks/use-label-catalog.js";

export type SaveLabelField = (
  label: Label,
  input: Partial<Pick<Label, "name" | "description" | "color">>,
) => Promise<boolean>;

export function LabelInlineField({
  label,
  field,
  save,
  busy,
}: {
  label: Label;
  field: "name" | "description";
  save?: SaveLabelField;
  busy: boolean;
}) {
  const { t } = useTranslation("label");
  const name = field === "name";
  const value = label[field] ?? "";
  const [draft, setDraft] = useState<string>();
  const [failed, setFailed] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const finishing = useRef(false);
  const title = name
    ? t("rename", { name: label.name })
    : t("describe", { name: label.name });
  function close(focus: boolean) {
    setDraft(undefined);
    setFailed(false);
    if (focus)
      requestAnimationFrame(() =>
        button.current?.focus({ preventScroll: true }),
      );
  }
  async function commit(focus: boolean) {
    if (draft === undefined || !save || finishing.current) return;
    finishing.current = true;
    const text = draft.trim();
    if ((!text && name) || draft === value || text === value) {
      close(focus);
      return;
    }
    if (
      await save(label, name ? { name: text } : { description: text || null })
    )
      close(focus);
    else {
      finishing.current = false;
      setFailed(true);
      input.current?.focus();
    }
  }
  if (!save)
    return (
      <span className="block min-w-0 truncate px-1.5" title={value}>
        {value}
      </span>
    );
  if (draft !== undefined)
    return (
      <InputControl
        ref={input}
        autoFocus
        aria-label={title}
        aria-invalid={failed}
        className="min-w-0 flex-1"
        maxLength={name ? 80 : 255}
        value={draft}
        readOnly={busy}
        onChange={(event) => {
          setDraft(event.target.value);
          setFailed(false);
        }}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={() => {
          if (!failed) void commit(false);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || busy) return;
          if (event.key === "Escape") {
            event.preventDefault();
            finishing.current = true;
            close(true);
          } else if (event.key === "Enter") {
            event.preventDefault();
            void commit(true);
          }
        }}
      />
    );
  return (
    <FieldButton
      type="button"
      ref={button}
      title={value || title}
      aria-label={title}
      disabled={busy}
      className="hover:bg-background/80 focus-visible:ring-ring hover:border-border max-w-full min-w-0 cursor-text truncate rounded-md border border-transparent px-1.5 py-1 text-start outline-none focus-visible:ring-2"
      onClick={() => {
        finishing.current = false;
        setDraft(value);
      }}
    >
      {value || (
        <span className="text-muted-foreground/60 group-focus-within/label:opacity-100 group-hover/label:opacity-100 pointer-fine:opacity-0">
          {t("add_description")}
        </span>
      )}
    </FieldButton>
  );
}

export function LabelColor({
  label,
  save,
  busy,
}: {
  label: Label;
  save?: SaveLabelField;
  busy: boolean;
}) {
  const { t } = useTranslation("label");
  const title = t("color_for", { name: label.name });
  const [open, setOpen] = useState(false);
  const [color, setColor] = useState(label.color);
  const icon = (
    <svg aria-hidden className="size-4" viewBox="0 0 16 16" fill={label.color}>
      {label.isGroup ? (
        <>
          <circle cx="8" cy="3" r="2.45" />
          <circle cx="8" cy="13" r="2.45" />
          <circle cx="3" cy="8" r="2.45" />
          <circle cx="13" cy="8" r="2.45" />
        </>
      ) : (
        <circle cx="8" cy="8" r="5.5" />
      )}
    </svg>
  );
  if (!save)
    return (
      <span className="grid size-6 shrink-0 place-items-center">{icon}</span>
    );
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setColor(label.color);
        setOpen(next);
      }}
    >
      <PopoverTrigger
        render={
          <Button
            size="icon-xs"
            variant="ghost"
            disabled={busy}
            aria-label={title}
            title={title}
          >
            {icon}
          </Button>
        }
      />
      <PopoverContent className="w-auto" aria-label={title}>
        <div className="flex items-center gap-2">
          <InputControl
            type="color"
            aria-label={t("color")}
            disabled={busy}
            value={color}
            className="w-20"
            onChange={(e) => setColor(e.target.value)}
          />
          <Button
            disabled={busy || color.toLowerCase() === label.color.toLowerCase()}
            onClick={async () => {
              if (await save(label, { color })) setOpen(false);
            }}
          >
            {t("common:action.save")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
