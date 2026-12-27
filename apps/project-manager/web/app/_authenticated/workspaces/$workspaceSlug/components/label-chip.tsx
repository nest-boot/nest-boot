export function LabelChip({
  label,
}: {
  label: { name: string; color: string; parent?: { name: string } | null };
}) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-sm wrap-anywhere">
      <svg aria-hidden className="size-2 shrink-0" viewBox="0 0 8 8">
        <circle cx="4" cy="4" r="4" fill={label.color} />
      </svg>
      {label.parent && (
        <span className="text-muted-foreground">{label.parent.name} /</span>
      )}
      {label.name}
    </span>
  );
}
