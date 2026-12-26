export function LabelChip({
  label,
}: {
  label: { name: string; color: string };
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-sm">
      <svg aria-hidden className="size-2" viewBox="0 0 8 8">
        <circle cx="4" cy="4" r="4" fill={label.color} />
      </svg>
      {label.name}
    </span>
  );
}
