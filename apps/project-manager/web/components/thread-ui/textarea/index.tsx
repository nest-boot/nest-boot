import { tv } from "tailwind-variants";
import { useId } from "react";
import {
  Field,
  FieldDescription,
  FieldLabel,
} from "@/components/thread-ui/field/index.js";
import { Textarea as TextareaComponent } from "./primitives.js";
import type { ComponentProps, FC } from "react";

export { TextareaComponent as TextareaControl };
export { textareaSurfaceVariants } from "./primitives.js";

const descriptionVariants = tv({
  base: "",
  variants: { invalid: { true: "text-destructive" } },
});

export type TextareaProps = ComponentProps<typeof TextareaComponent> & {
  label?: string;
  description?: string;
  error?: string;
};

export const Textarea: FC<TextareaProps> = ({
  label,
  description,
  error,
  className,
  id: idProp,
  "aria-describedby": ariaDescribedBy,
  "aria-invalid": ariaInvalid,
  ...props
}) => {
  const generatedId = useId();
  const id = idProp ?? generatedId;
  const descriptionId = `${id}-description`;
  const describedBy =
    [ariaDescribedBy, error || description ? descriptionId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <Field
      className={className}
      data-disabled={props.disabled}
      data-invalid={!!error}
    >
      {label && <FieldLabel htmlFor={id}>{label}</FieldLabel>}

      <TextareaComponent
        {...props}
        aria-describedby={describedBy}
        aria-invalid={error ? true : ariaInvalid}
        id={id}
      />

      {(error || description) && (
        <FieldDescription
          className={descriptionVariants({ invalid: !!error })}
          id={descriptionId}
          role={error ? "alert" : undefined}
        >
          {error || description}
        </FieldDescription>
      )}
    </Field>
  );
};
