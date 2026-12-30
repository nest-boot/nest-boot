import { FileText, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { controlSurfaceVariants } from "@/components/thread-ui/common/index.js";
import { FilePicker } from "./file-picker.js";

export type AttachmentFile = {
  id: string;
  filename: string;
  url?: string | null;
};

export function AttachmentList({
  files,
  onAdd,
  onRemove,
  disabled,
}: {
  files: Array<AttachmentFile>;
  onAdd?: (files: Array<File>) => void;
  onRemove?: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("file");
  if (!files.length && !onAdd) return null;
  return (
    <ul
      className="flex min-w-0 flex-wrap items-center gap-1.5"
      aria-label={t("attachments")}
    >
      {files.map((file) => (
        <li
          key={file.id}
          className={controlSurfaceVariants({
            className:
              "flex h-7 max-w-full min-w-0 items-center gap-1 rounded-2xl px-2 text-sm has-[button]:pe-0.5",
          })}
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
              <X aria-hidden className="text-muted-foreground" />
            </Button>
          )}
        </li>
      ))}
      {onAdd && (
        <li>
          <FilePicker
            variant="attachment"
            label={t("attach_file")}
            disabled={disabled}
            onFiles={onAdd}
          />
        </li>
      )}
    </ul>
  );
}
