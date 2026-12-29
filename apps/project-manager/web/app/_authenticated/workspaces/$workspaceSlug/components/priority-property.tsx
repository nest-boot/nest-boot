import {
  PropertyRow,
  PropertySelect,
} from "@/components/thread-ui/property-list/index.js";
import {
  unsetPriority,
  usePriorityOptions,
} from "../hooks/use-priority-options.js";

function PriorityIcon({ value }: { value: string }) {
  return (
    <svg
      aria-hidden="true"
      data-priority={value}
      viewBox="0 0 16 16"
      className="text-muted-foreground size-4 shrink-0 self-center"
      fill="currentColor"
    >
      {value === unsetPriority ? (
        <path
          d="M1 8h3m2.5 0h3M12 8h3"
          stroke="currentColor"
          strokeWidth="1.75"
        />
      ) : value === "0" ? (
        <>
          <rect x="1" y="1" width="14" height="14" rx="2.5" />
          <path
            d="M8 4.5V9m0 2.5v.1"
            stroke="var(--card)"
            strokeLinecap="round"
            strokeWidth="1.8"
          />
        </>
      ) : (
        [0, 1, 2].map((i) => (
          <rect
            key={i}
            x={1.5 + i * 5}
            y={8 - i * 3}
            width="3"
            height={6 + i * 3}
            rx="0.8"
            opacity={i < 4 - Number(value) ? 1 : 0.35}
          />
        ))
      )}
    </svg>
  );
}

export function PrioritySelect({
  value,
  onValueChange,
  disabled,
  name,
}: {
  value: string;
  onValueChange: (value: string) => void;
  disabled: boolean;
  name?: string;
}) {
  const priority = usePriorityOptions();
  return (
    <PropertySelect
      variant="chip"
      label={priority.label}
      name={name}
      disabled={disabled}
      emptyValue={unsetPriority}
      value={value}
      onValueChange={(next) => onValueChange(next ?? unsetPriority)}
      items={priority.options.map((option) => ({
        ...option,
        icon: <PriorityIcon value={option.value} />,
      }))}
    />
  );
}

export function PriorityRow({ value }: { value: number | null }) {
  const priority = usePriorityOptions();
  return (
    <PropertyRow label={priority.label}>
      <span className="inline-flex items-center gap-2">
        <PriorityIcon value={String(value ?? unsetPriority)} />
        {priority.format(value)}
      </span>
    </PropertyRow>
  );
}
