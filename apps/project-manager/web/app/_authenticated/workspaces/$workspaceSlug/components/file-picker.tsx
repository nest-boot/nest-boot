import { Paperclip, Plus } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/thread-ui/button/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { PropertyChip } from "@/components/thread-ui/property-list/index.js";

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
  const iconOnly = variant === "add";
  const input = useRef<HTMLInputElement>(null);
  const openPicker = () => input.current?.click();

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
      {variant === "attachment" ? (
        <PropertyChip
          variant="dashed"
          icon={<Plus aria-hidden />}
          disabled={disabled}
          onClick={openPicker}
        >
          {label}
        </PropertyChip>
      ) : (
        <Button
          type="button"
          variant="outline"
          size={iconOnly ? "icon" : "default"}
          aria-label={iconOnly ? label : undefined}
          title={iconOnly ? label : undefined}
          disabled={disabled}
          onClick={openPicker}
        >
          {iconOnly ? (
            <Plus aria-hidden className="size-3.5" />
          ) : (
            <>
              <Paperclip aria-hidden />
              {label}
            </>
          )}
        </Button>
      )}
      {variant === "default" && (
        <span className="truncate text-sm" aria-live="polite">
          {filename}
        </span>
      )}
    </div>
  );
}
