import { FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";

export type AttachmentFile = {
  id: string;
  filename: string;
  url?: string | null;
};

export function AttachmentList({
  files,
  onRemove,
  disabled,
}: {
  files: Array<AttachmentFile>;
  onRemove?: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("file");
  if (!files.length) return null;
  return (
    <ul
      className="flex min-w-0 flex-1 flex-wrap gap-2"
      aria-label={t("attachments")}
    >
      {files.map((file) => (
        <li
          key={file.id}
          className="bg-muted flex max-w-full min-w-0 items-center gap-1 rounded-xl px-2 py-1 text-sm"
        >
          <FileText
            className="text-muted-foreground size-3.5 shrink-0"
            aria-hidden
          />
          <a
            className="truncate hover:underline"
            title={file.filename}
            href={file.url ?? undefined}
            target="_blank"
            rel="noreferrer"
          >
            {file.filename}
          </a>
          {onRemove && (
            <Button
              variant="ghost"
              size="icon-xs"
              type="button"
              disabled={disabled}
              aria-label={t("detach", { filename: file.filename })}
              onClick={() => onRemove(file.id)}
            >
              <X aria-hidden />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
