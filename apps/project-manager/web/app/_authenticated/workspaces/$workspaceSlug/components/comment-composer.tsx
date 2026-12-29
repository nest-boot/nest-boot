import { ArrowUp, Check, Eye, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/thread-ui/input-group/index.js";
import { FilePicker } from "./file-picker.js";
import { Markdown } from "./markdown.js";
import {
  ImageUploadStatus,
  imageAccept,
  imageMarkdown,
  markdownMaxLength,
  useMarkdownImageUpload,
} from "./markdown-image-upload.js";
import { useFormRequest } from "./workspace-form.js";
import type { MarkdownImage } from "./markdown-image-upload.js";

export function CommentComposer({
  initialValue,
  reply,
  canUpload,
  onSave,
  onCancel,
}: {
  initialValue?: string;
  reply: boolean;
  canUpload: boolean;
  onSave: (body: string) => Promise<void>;
  onCancel?: () => void;
}) {
  const { t } = useTranslation(["comment", "common", "file"]);
  const { pending, failed, submit } = useFormRequest();
  const [text, setText] = useState(initialValue ?? "");
  const [images, setImages] = useState<Array<MarkdownImage>>([]);
  const [preview, setPreview] = useState(false);
  const editing = initialValue !== undefined;
  const action = editing
    ? t("common:action.save")
    : reply
      ? t("post_reply")
      : t("post");
  const body = [text, ...images.map(imageMarkdown)]
    .filter(Boolean)
    .join("\n\n");
  const upload = useMarkdownImageUpload({
    canUpload: canUpload && !pending,
    onImage(image) {
      setImages((current) => [...current, image]);
    },
  });
  const tooLong = body.length > markdownMaxLength;
  const blocked =
    pending || upload.uploading || upload.pending || tooLong || !body.trim();

  return (
    <form
      onSubmit={(event) => {
        if (blocked) {
          event.preventDefault();
          return;
        }
        void submit(event, () => onSave(body));
      }}
    >
      <FieldSet disabled={pending} className="min-w-0">
        <InputGroup
          onDragOver={(event) => {
            if (event.dataTransfer.types.includes("Files"))
              event.preventDefault();
          }}
          onDrop={(event) => {
            if (!event.dataTransfer.types.includes("Files")) return;
            event.preventDefault();
            const file = event.dataTransfer.files[0];
            if (file) void upload.addImage(file);
          }}
        >
          {images.length > 0 && (
            <div className="flex w-full flex-wrap gap-2 px-3 pt-3">
              {images.map((image, index) => (
                <div key={image.url + index} className="relative">
                  <img
                    className="size-16 rounded-xl border object-cover"
                    src={image.url}
                    alt={image.filename}
                    referrerPolicy="no-referrer"
                  />
                  <InputGroupButton
                    size="icon-xs"
                    variant="outline"
                    className="absolute -top-1 -right-1"
                    aria-label={t("remove_image", { filename: image.filename })}
                    onClick={() =>
                      setImages((current) =>
                        current.filter((_, i) => i !== index),
                      )
                    }
                  >
                    <X aria-hidden />
                  </InputGroupButton>
                </div>
              ))}
            </div>
          )}
          <InputGroupTextarea
            autoFocus={!!onCancel}
            aria-label={reply ? t("reply_body") : t("body")}
            placeholder={reply ? t("reply_placeholder") : t("placeholder")}
            rows={2}
            className="max-h-48 min-h-14"
            value={text}
            maxLength={markdownMaxLength}
            onChange={(event) => setText(event.currentTarget.value)}
            onPaste={(event) => {
              const file = event.clipboardData.files[0];
              if (file && canUpload) {
                event.preventDefault();
                void upload.addImage(file);
              }
            }}
            onKeyDown={(event) => {
              if (
                event.key === "Enter" &&
                (event.metaKey || event.ctrlKey) &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                if (!blocked) event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <InputGroupAddon align="block-end">
            {canUpload && (
              <FilePicker
                variant="add"
                label={t("file:insert_image")}
                accept={imageAccept}
                disabled={upload.uploading || upload.pending}
                onFile={(file) => void upload.addImage(file)}
              />
            )}
            {text.trim() && (
              <InputGroupButton
                size="icon-sm"
                aria-label={t("file:markdown_preview")}
                title={t("file:markdown_preview")}
                aria-pressed={preview}
                variant={preview ? "secondary" : "ghost"}
                onClick={() => setPreview(!preview)}
              >
                <Eye aria-hidden className="size-3.5" />
              </InputGroupButton>
            )}
            <div className="ml-auto flex items-center gap-1">
              {onCancel && (
                <InputGroupButton size="sm" onClick={onCancel}>
                  {t("common:action.cancel")}
                </InputGroupButton>
              )}
              <InputGroupButton
                variant="default"
                type="submit"
                size="icon-sm"
                loading={pending}
                aria-label={action}
                title={action}
                disabled={blocked}
              >
                {editing ? <Check aria-hidden /> : <ArrowUp aria-hidden />}
              </InputGroupButton>
            </div>
          </InputGroupAddon>
        </InputGroup>
        <ImageUploadStatus upload={upload} />
        {tooLong && <p role="alert">{t("too_long")}</p>}
        {failed && <p role="alert">{t("save_failed")}</p>}
        {preview && text.trim() && (
          <div className="rounded-xl border p-3">
            <Markdown>{text}</Markdown>
          </div>
        )}
      </FieldSet>
    </form>
  );
}
