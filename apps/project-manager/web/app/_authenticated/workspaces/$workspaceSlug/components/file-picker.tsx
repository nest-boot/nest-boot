import { Paperclip } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/thread-ui/button/index.js";
import { Input } from "@/components/thread-ui/input/index.js";

export function FilePicker({
  label,
  filename,
  accept,
  disabled,
  onFile,
}: {
  label: string;
  filename?: string;
  accept?: string;
  disabled?: boolean;
  onFile: (file: File) => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Input
        ref={input}
        type="file"
        className="hidden"
        accept={accept}
        disabled={disabled}
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0];
          currentTarget.value = "";
          if (file) onFile(file);
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <Paperclip aria-hidden />
        {label}
      </Button>
      <span className="truncate text-sm" aria-live="polite">
        {filename}
      </span>
    </div>
  );
}
