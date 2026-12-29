import { useId } from "react";
import { FieldLabel } from "@/components/thread-ui/field/index.js";
import { Switch } from "@/components/thread-ui/switch/index.js";

export function SettingsToggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div
      data-disabled={disabled}
      className="data-[disabled=true]:text-muted-foreground flex items-center justify-between gap-4 py-3 first:pt-1 last:pb-1"
    >
      <div className="space-y-1">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint && (
          <p
            id={id + "-hint"}
            className="text-muted-foreground text-xs leading-relaxed"
          >
            {hint}
          </p>
        )}
      </div>
      <Switch
        id={id}
        aria-label={label}
        aria-describedby={hint ? id + "-hint" : undefined}
        disabled={disabled}
        checked={checked}
        onCheckedChange={onChange}
      />
    </div>
  );
}
