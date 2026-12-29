import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { Field, FieldLabel } from "@/components/thread-ui/field/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import { Input, InputControl } from "@/components/thread-ui/input/index.js";
import { Textarea } from "@/components/thread-ui/textarea/index.js";
import { FormDialog } from "@/components/form/form-dialog.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { StatusIcon } from "../components/status-icon.js";
import { issueStatusColors } from "../issues/components/use-issue-status-name.js";
import type { IssueStatusType, ProjectStatusType } from "@/gql/graphql.js";

const palette = [
  "#94a3b8",
  "#ef4444",
  "#f58232",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#2563eb",
  "#6366d9",
  "#8b5cf6",
  "#d946ef",
  "#ec4899",
];

export type StatusFields = {
  name: string;
  color: string;
  description: string | null;
};

export function StatusEditor({
  title,
  project,
  type,
  status,
  pending,
  error,
  onCancel,
  onSubmit,
}: {
  title: string;
  project: boolean;
  type: IssueStatusType | ProjectStatusType;
  status?: StatusFields & { indefinite?: boolean; label: string };
  pending: boolean;
  error?: string;
  onCancel: () => void;
  onSubmit: (fields: StatusFields, indefinite: boolean) => void;
}) {
  const { t } = useTranslation(["common", project ? "project" : "issue"]);
  const initialColor =
    status?.color ?? (type === "PLANNED" ? "#94a3b8" : issueStatusColors[type]);
  const [choosingColor, setChoosingColor] = useState(false);
  const [color, setColor] = useState(initialColor);
  const [name, setName] = useState(status?.label ?? "");
  const [description, setDescription] = useState(status?.description ?? "");
  const [indefinite, setIndefinite] = useState(!!status?.indefinite);
  const dirty =
    name !== (status?.label ?? "") ||
    color !== initialColor ||
    description !== (status?.description ?? "") ||
    indefinite !== !!status?.indefinite;
  return (
    <FormDialog
      title={title}
      pending={pending}
      dirty={dirty}
      disabled={!name.trim()}
      submitLabel={t(status ? "action.save" : "action.create")}
      onCancel={onCancel}
      onSubmit={() => {
        onSubmit(
          {
            name: name.trim() === status?.label ? status.name : name.trim(),
            color,
            description: description.trim() || null,
          },
          indefinite,
        );
      }}
    >
      <FormLayout>
        <FormLayoutItem>
          <div className="flex items-end gap-3">
            <Input
              label={t("workflow.name")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={120}
              disabled={pending}
            />
            <Popover open={choosingColor} onOpenChange={setChoosingColor}>
              <div
                className="shrink-0 rounded-lg bg-(--status-bg)"
                style={{ "--status-bg": color + "1a" } as React.CSSProperties}
              >
                <PopoverTrigger
                  disabled={pending}
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      type="button"
                      aria-label={t("workflow.color")}
                      title={t("workflow.color")}
                    />
                  }
                >
                  <StatusIcon status={{ color, type }} project={project} />
                </PopoverTrigger>
              </div>
              <PopoverContent
                align="end"
                aria-label={t("workflow.color")}
                className="w-56"
              >
                <div className="grid grid-cols-6 gap-y-1">
                  {palette.map((swatch) => (
                    <Button
                      type="button"
                      key={swatch}
                      variant="ghost"
                      size="icon"
                      aria-pressed={swatch === color}
                      aria-label={swatch}
                      title={swatch}
                      onClick={() => {
                        setColor(swatch);
                        setChoosingColor(false);
                      }}
                    >
                      <svg
                        viewBox="0 0 20 20"
                        className="size-5"
                        aria-hidden="true"
                      >
                        <circle cx="10" cy="10" r="9" fill={swatch} />
                        {swatch === color && (
                          <path
                            d="m6 10 3 3 5-6"
                            fill="none"
                            stroke="var(--primary-foreground)"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        )}
                      </svg>
                    </Button>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <InputControl
                    type="color"
                    aria-label={t("workflow.custom_color")}
                    className="w-14 cursor-pointer"
                    value={color}
                    onChange={(event) => setColor(event.target.value)}
                  />
                  <span className="text-muted-foreground font-mono text-xs uppercase">
                    {color}
                  </span>
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </FormLayoutItem>
        <FormLayoutItem>
          <Textarea
            label={t("workflow.description")}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={5000}
            disabled={pending}
          />
        </FormLayoutItem>
        {project && (
          <FormLayoutItem>
            <Field orientation="horizontal">
              <Checkbox
                id="status-indefinite"
                checked={indefinite}
                onCheckedChange={setIndefinite}
                disabled={pending}
              />
              <FieldLabel htmlFor="status-indefinite">
                {t("project:status_settings.indefinite")}
              </FieldLabel>
            </Field>
          </FormLayoutItem>
        )}
        {error && (
          <FormLayoutItem>
            <p role="alert" className="text-destructive">
              {error}
            </p>
          </FormLayoutItem>
        )}
      </FormLayout>
    </FormDialog>
  );
}
