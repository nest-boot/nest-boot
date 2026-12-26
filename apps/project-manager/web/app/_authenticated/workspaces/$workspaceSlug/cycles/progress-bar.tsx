export function ProgressBar({
  title,
  value,
}: {
  title: string;
  value: number;
}) {
  return (
    <>
      {" "}
      <div className="flex justify-between font-medium">
        <span>{title}</span>
        <span>
          {value === 1 ? 100 : Math.min(99.9, Math.round(value * 1000) / 10)}%
        </span>
      </div>
      <progress
        className="h-2 w-full"
        aria-label={title}
        max={1}
        value={value}
      />
    </>
  );
}
