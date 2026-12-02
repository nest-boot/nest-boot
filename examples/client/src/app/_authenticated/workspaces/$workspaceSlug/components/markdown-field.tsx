import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Input } from "@/components/thread-ui/input";
import { Textarea } from "@/components/thread-ui/textarea";
import { useTemporaryFileUpload } from "@/lib/upload-temporary-file";
import { graphql } from "@/gql";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { workspaceRequest } from "./workspace-form";
import { Markdown } from "./markdown";

const createImage = graphql(`
  mutation CreateMarkdownImage($input: CreateFileInput!) {
    createFile(input: $input) {
      url
    }
  }
`);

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
  const upload = useTemporaryFileUpload();
  const workspace = useSelectedWorkspaceContext();
  const [createFile] = useMutation(createImage, {
    context: workspaceRequest(workspace.slug),
  });
  const [value, setValue] = useState(initialValue);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);

  async function addImage(file: File) {
    if (uploading || !canUpload) return;
    setError(false);
    setUploading(true);
    onUploading(true);
    try {
      if (!imageTypes.includes(file.type))
        throw new Error("Unsupported image type");
      const originalSource = await upload(file);
      const { data } = await createFile({
        variables: { input: { originalSource, filename: file.name } },
      });
      const url = data?.createFile.url;
      if (!url) throw new Error("Missing file URL");
      const alt = file.name.replace(/[[\]\\\r\n]/g, " ");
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
          disabled={uploading}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void addImage(file);
          }}
        />
      )}
      {uploading && <p role="status">{t("uploading")}</p>}
      {error && <p role="alert">{t("upload_failed")}</p>}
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
