export function FileLinks({
  files,
}: {
  files: Array<{ id: string; filename: string; url?: string | null }>;
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map(({ id, filename, url }) => (
        <li key={id}>
          <a
            className="text-sm wrap-anywhere underline"
            href={url ?? undefined}
            target="_blank"
            rel="noreferrer"
          >
            {filename}
          </a>
        </li>
      ))}
    </ul>
  );
}
