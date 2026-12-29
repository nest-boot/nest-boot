import { Paperclip, Plus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/thread-ui/button/index.js";
import { Input } from "@/components/thread-ui/input/index.js";

export function FilePicker({
  label,
  filename,
  accept,
  disabled,
  onFile,
  onFiles,
  variant = "default",
}: {
  label: string;
  filename?: string;
  accept?: string;
  disabled?: boolean;
  variant?: "default" | "add" | "attachment";
} & (
  | { onFile: (file: File) => void; onFiles?: never }
  | { onFiles: (files: Array<File>) => void; onFile?: never }
)) {
  const iconOnly = variant !== "default";
  const attachment = variant === "attachment";
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Input
        ref={input}
        type="file"
        className="hidden"
        accept={accept}
        multiple={!!onFiles}
        disabled={disabled}
        onChange={({ currentTarget }) => {
          const files = Array.from(currentTarget.files ?? []);
          currentTarget.value = "";
          if (!files.length) return;
          if (onFiles) onFiles(files);
          else onFile(files[0]);
        }}
      />
      <Button
        type="button"
        variant={attachment ? "ghost" : "outline"}
        className={attachment ? "-ms-1.5" : undefined}
        size={attachment ? "icon-sm" : iconOnly ? "icon" : "default"}
        aria-label={iconOnly ? label : undefined}
        title={iconOnly ? label : undefined}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        {attachment ? (
          <Paperclip aria-hidden className="text-muted-foreground size-3.5" />
        ) : iconOnly ? (
          <Plus aria-hidden className="size-3.5" />
        ) : (
          <>
            <Paperclip aria-hidden />
            {label}
          </>
        )}
      </Button>
      {!iconOnly && (
        <span className="truncate text-sm" aria-live="polite">
          {filename}
        </span>
      )}
    </div>
  );
}
