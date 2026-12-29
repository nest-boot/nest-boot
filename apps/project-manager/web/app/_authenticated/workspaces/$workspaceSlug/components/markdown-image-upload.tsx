import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { useWorkspaceFileCreate } from "./use-workspace-file-create.js";

const imageTypes = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
];
export const imageAccept = imageTypes.join(",");
export const markdownMaxLength = 20_000;
export const descriptionLimits = {
  Issue: markdownMaxLength,
  Project: 5_000,
} as const;
export type MarkdownImage = { url: string; filename: string };

export function imageMarkdown({ filename, url }: MarkdownImage) {
  const alt = filename.replace(/[[\]\\\r\n]/g, " ");
  return `![${alt}](<${url}>)`;
}

export function useMarkdownImageUpload({
  canUpload,
  onImage,
  onUploading,
}: {
  canUpload: boolean;
  onImage: (image: MarkdownImage) => void;
  onUploading?: (uploading: boolean) => void;
}) {
  const { workspaceFileCreate, pendingFile, dismiss } =
    useWorkspaceFileCreate();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);

  async function addImage(file?: File) {
    if (uploading || !canUpload || (file && pendingFile)) return;
    setError(false);
    setUploading(true);
    onUploading?.(true);
    try {
      if (file && !imageTypes.includes(file.type))
        throw new Error("Unsupported image type");
      onImage(await workspaceFileCreate(file));
    } catch {
      setError(true);
    } finally {
      setUploading(false);
      onUploading?.(false);
    }
  }

  return {
    uploading,
    error,
    pending: !!pendingFile,
    addImage,
    cancel() {
      dismiss();
      setError(false);
    },
  };
}

export function ImageUploadStatus({
  upload,
}: {
  upload: ReturnType<typeof useMarkdownImageUpload>;
}) {
  const { t } = useTranslation("file");
  if (upload.uploading) return <p role="status">{t("uploading")}</p>;
  if (!upload.error) return null;
  return (
    <div className="space-y-2 text-sm">
      <p role="alert">
        {upload.pending ? t("import_accepted") : t("upload_failed")}
      </p>
      {upload.pending && (
        <div className="flex gap-2">
          <Button type="button" onClick={() => void upload.addImage()}>
            {t("check_status")}
          </Button>
          <Button type="button" variant="outline" onClick={upload.cancel}>
            {t("common:action.cancel")}
          </Button>
        </div>
      )}
    </div>
  );
}
