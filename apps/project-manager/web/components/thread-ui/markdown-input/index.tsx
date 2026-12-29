"use client";

import { useId } from "react";
import { tv } from "tailwind-variants";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldTitle,
} from "@/components/thread-ui/field/index.js";
import { MarkdownEditor } from "@/components/thread-ui/markdown-editor/index.js";
import { textareaSurfaceVariants } from "@/components/thread-ui/textarea/index.js";
import type { MarkdownEditorProps } from "@/components/thread-ui/markdown-editor/index.js";

const styles = tv({
  slots: {
    field: "min-w-0",
    title: "group-data-[disabled=true]/field:opacity-70",
  },
})();
const surfaceVariants = tv({
  extend: textareaSurfaceVariants,
  base: "text-foreground",
});

export interface MarkdownInputProps extends MarkdownEditorProps {
  description?: string;
  error?: string;
}

export function MarkdownInput({
  className,
  contentClassName,
  label,
  description,
  error,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
  ...props
}: MarkdownInputProps) {
  const messageId = useId();
  const message = error || description;
  const ids = [describedBy, message && messageId].filter(Boolean).join(" ");
  return (
    <Field
      className={styles.field({ className })}
      data-disabled={props.disabled}
      data-invalid={!!error || invalid === true || invalid === "true"}
    >
      {label && <FieldTitle className={styles.title()}>{label}</FieldTitle>}
      <MarkdownEditor
        {...props}
        aria-describedby={ids || undefined}
        aria-invalid={error ? true : (invalid ?? false)}
        label={label}
        contentClassName={surfaceVariants({
          className: contentClassName,
        })}
      />
      {error ? (
        <FieldError id={messageId}>{error}</FieldError>
      ) : description ? (
        <FieldDescription id={messageId}>{description}</FieldDescription>
      ) : null}
    </Field>
  );
}
