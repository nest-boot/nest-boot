import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/thread-ui/input";
import { Textarea } from "@/components/thread-ui/textarea";
import { Button } from "@/components/thread-ui/button";
import { useWorkspaceFileCreate } from "./use-workspace-file-create";
import { Markdown } from "./markdown";

const imageTypes = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];
const maxLength = 20_000;

export function MarkdownField({
  name,
  label,
  initialValue = "",
  required,
  canUpload,
  onUploading,
}: {
  name: string;
  label: string;
  initialValue?: string;
  required?: boolean;
  canUpload: boolean;
  onUploading: (uploading: boolean) => void;
}) {
  const { t } = useTranslation("file");
  const { workspaceFileCreate, pendingFile, dismiss } =
    useWorkspaceFileCreate();
  const [value, setValue] = useState(initialValue);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);

  async function addImage(file?: File) {
    if (uploading || !canUpload) return;
    setError(false);
    setUploading(true);
    onUploading(true);
    try {
      if (file && !imageTypes.includes(file.type))
        throw new Error("Unsupported image type");
      const { url, filename } = await workspaceFileCreate(file);
      const alt = filename.replace(/[[\]\\\r\n]/g, " ");
      const next = `${value}${value ? "\n\n" : ""}![${alt}](<${url}>)`;
      if (next.length > maxLength) throw new Error("Markdown is too long");
      setValue(next);
    } catch {
      setError(true);
    } finally {
      setUploading(false);
      onUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <Textarea
        name={name}
        label={label}
        value={value}
        maxLength={maxLength}
        required={required}
        readOnly={uploading}
        onChange={(event) => setValue(event.currentTarget.value)}
      />
      {canUpload && (
        <Input
          label={t("insert_image")}
          type="file"
          accept={imageTypes.join(",")}
          disabled={uploading || !!pendingFile}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void addImage(file);
          }}
        />
      )}
      {uploading && <p role="status">{t("uploading")}</p>}
      {error && (
        <p role="alert">
          {pendingFile ? t("import_accepted") : t("upload_failed")}
        </p>
      )}
      {canUpload && pendingFile && !uploading && (
        <div className="flex gap-2">
          <Button type="button" onClick={() => void addImage()}>
            {t("check_status")}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              dismiss();
              setError(false);
            }}
          >
            {t("common:action.cancel")}
          </Button>
        </div>
      )}
      {value && (
        <details className="space-y-2 rounded-md border p-3">
          <summary className="cursor-pointer text-sm">
            {t("markdown_preview")}
          </summary>
          <Markdown>{value}</Markdown>
        </details>
      )}
    </div>
  );
}
