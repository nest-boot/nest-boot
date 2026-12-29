import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldTitle } from "@/components/thread-ui/field/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { MarkdownInput } from "@/components/thread-ui/markdown-input/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { AttachmentList } from "./attachment-list.js";
import { FilePicker } from "./file-picker.js";
import { descriptionLimits, imageAccept } from "./markdown-image-upload.js";
import { useWorkspaceFileCreate } from "./use-workspace-file-create.js";
import type { ComponentProps, ReactNode } from "react";
import type { AttachmentFile } from "./attachment-list.js";
import type {
  InsertImages,
  MarkdownEditorProps,
} from "@/components/thread-ui/markdown-editor/index.js";

type ReadyFile = { id: string; url: string; filename: string };
type Batch = {
  remaining: Array<File>;
  images: Array<ReadyFile>;
  attachments: Array<ReadyFile>;
  insert?: InsertImages;
};

export function DescriptionFields({
  title,
  children,
  placeholder,
  value,
  onValueChange,
  resource,
  onUploading,
  disabled,
  files = [],
  onFilesChange,
  dropZoneRef,
  compact = false,
}: {
  children?: ReactNode;
  title: ComponentProps<typeof Input> & { label: string };
  placeholder?: string;
  value: string;
  onValueChange: (value: string) => void;
  resource: keyof typeof descriptionLimits;
  disabled?: boolean;
  onUploading: (uploading: boolean) => void;
  files?: Array<AttachmentFile>;
  onFilesChange?: (files: Array<AttachmentFile>) => void;
  compact?: boolean;
  dropZoneRef?: MarkdownEditorProps["dropZoneRef"];
}) {
  const { t, i18n } = useTranslation("file");
  const ability = useAbility();
  const canUpload =
    ability.can("create", "WorkspaceFile") &&
    ability.can("read", "WorkspaceFile");
  const maxLength = descriptionLimits[resource];
  const error =
    value.length > maxLength
      ? t("markdown_too_long", {
          limit: maxLength.toLocaleString(i18n.language),
        })
      : undefined;
  const { slug } = useSelectedWorkspaceContext();
  const { workspaceFileCreate, pendingFile, dismiss } =
    useWorkspaceFileCreate();
  const [uploading, setUploading] = useState(false);
  const [failed, setFailed] = useState(false);
  const batch = useRef<Batch | null>(null);
  const blocked = disabled || uploading || !!pendingFile;

  async function upload(sources?: Array<File>, insert?: InsertImages) {
    if (disabled || !canUpload || uploading || (sources && pendingFile)) return;
    if (sources)
      batch.current = {
        remaining: sources.slice(),
        images: [],
        attachments: [],
        insert,
      };
    const job = batch.current;
    if (!job) return;
    setUploading(true);
    onUploading(true);
    setFailed(false);
    let resume = !sources;
    try {
      while (job.remaining.length) {
        const source = job.remaining[0];
        const inline =
          job.insert && imageAccept.split(",").includes(source.type);
        if (!inline && !onFilesChange) throw new Error("Unsupported file");
        const file = await workspaceFileCreate(resume ? undefined : source);
        resume = false;
        (inline ? job.images : job.attachments).push(file);
        job.remaining.shift();
      }
      if (job.images.length) job.insert?.(job.images);
      if (job.attachments.length)
        onFilesChange?.([...files, ...job.attachments]);
      batch.current = null;
    } catch {
      setFailed(true);
    } finally {
      setUploading(false);
      onUploading(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-4">
      <Input required {...title} />
      <MarkdownInput
        dnd={false}
        // Slate sets an inline minimum based on the placeholder while empty.
        contentClassName={compact ? "min-h-24!" : "min-h-[150px]!"}
        dropZoneRef={dropZoneRef}
        name="description"
        label={t("common:field.description")}
        placeholder={placeholder}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        readOnly={uploading || !!pendingFile}
        error={error}
        imageAccept={imageAccept}
        onFiles={canUpload ? upload : undefined}
        onSuggest={
          ability.can("update", resource)
            ? (action, text, signal) =>
                fetch(
                  resource === "Project"
                    ? "/projects/writing"
                    : "/issues/writing",
                  {
                    method: "POST",
                    credentials: "include",
                    headers: {
                      "Content-Type": "application/json",
                      "x-workspace": slug,
                    },
                    body: JSON.stringify({ action, text }),
                    signal,
                  },
                )
            : undefined
        }
      />
      {children}
      {(files.length > 0 || (canUpload && onFilesChange)) && (
        <div className="flex min-w-0 items-center gap-2">
          <FieldTitle className="shrink-0">{t("attachments")}</FieldTitle>
          {canUpload && onFilesChange && (
            <FilePicker
              variant="attachment"
              label={t("attach_file")}
              disabled={blocked}
              onFiles={(selected) => void upload(selected)}
            />
          )}
          <AttachmentList
            files={files}
            disabled={blocked}
            onRemove={
              onFilesChange
                ? (id) => onFilesChange(files.filter((f) => f.id !== id))
                : undefined
            }
          />
        </div>
      )}
      {uploading ? (
        <p role="status">{t("uploading_file")}</p>
      ) : (
        failed && (
          <div className="space-y-2 text-sm">
            <p role="alert">
              {pendingFile ? t("import_accepted") : t("file_upload_failed")}
            </p>
            {pendingFile && (
              <Button type="button" onClick={() => void upload()}>
                {t("check_status")}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                batch.current = null;
                dismiss();
                setFailed(false);
              }}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        )
      )}
    </div>
  );
}
