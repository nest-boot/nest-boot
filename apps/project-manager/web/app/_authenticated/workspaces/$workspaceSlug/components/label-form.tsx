import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineEditor } from "@/components/form/inline-editor.js";

import {
  Card,
  CardContent,
  CardFooter,
} from "@/components/thread-ui/card/index.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { Button } from "@/components/thread-ui/button/index.js";
import { Input } from "@/components/thread-ui/input/index.js";
import { Textarea } from "@/components/thread-ui/textarea/index.js";
import { FieldSet } from "@/components/thread-ui/field/index.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { LabelGroupMode, LabelGroupSelect } from "./label-group-controls.js";
import {
  formValue,
  useFormRequest,
  workspaceRequest,
} from "./workspace-form.js";
import type { IssueLabelCreateInput, LabelGroupType } from "@/gql/graphql.js";
import type { Label } from "../hooks/use-label-catalog.js";
import type { LabelDocuments } from "./workspace-label-settings.js";

export function LabelForm({
  groups,
  createGroup,
  selected,
  label,
  documents,
  cancel,
  saved,
}: {
  groups: Array<Label>;
  createGroup: boolean;
  selected: Array<string>;
  label: Label | null;
  documents: LabelDocuments;
  cancel: () => void;
  saved: () => Promise<void>;
}) {
  const { t } = useTranslation(["label", "common"]);
  const workspace = useSelectedWorkspaceContext();
  const context = workspaceRequest(workspace.slug);
  const [isGroup, setIsGroup] = useState(label?.isGroup ?? createGroup);
  const [mode, setMode] = useState<LabelGroupType>(
    label?.groupType ??
      (createGroup && selected.length ? "MULTI_SELECT" : "SINGLE_SELECT"),
  );
  const [parentId, setParentId] = useState(label?.parent?.id ?? "");
  const [customColor, setCustomColor] = useState(label?.color);
  const [labelCreate] = useMutation(documents.create, { context });
  const [labelUpdate] = useMutation(documents.update, { context });
  const { pending, failed, submit } = useFormRequest();
  return (
    <InlineEditor
      pending={pending}
      onSubmit={(event) =>
        void submit(event, async (data) => {
          const raw = formValue(data, "name").trim();
          const quick =
            !label && !isGroup && !parentId
              ? /^([^/:]+)[/:]([^/:]+)$/.exec(raw)
              : null;
          const input: IssueLabelCreateInput = {
            name: quick ? quick[2].trim() : raw,
            isGroup,
            ...(isGroup
              ? {
                  groupType: mode,
                  ...(!label && selected.length ? { childIds: selected } : {}),
                }
              : quick
                ? { parentName: quick[1].trim() }
                : { parentId: parentId || null }),
            ...(customColor ? { color: customColor } : {}),
            description: formValue(data, "description") || null,
          };
          if (label) {
            // Preserve legacy text that exceeds the current limits on unrelated edits.
            const { name, description, ...changes } = input;
            await labelUpdate({
              variables: {
                id: label.id,
                input: {
                  ...changes,
                  ...(name === label.name ? {} : { name }),
                  ...(description === (label.description ?? null)
                    ? {}
                    : { description }),
                },
              },
            });
          } else await labelCreate({ variables: { input } });
          await saved();
        })
      }
    >
      <Card>
        <CardContent>
          <FieldSet disabled={pending}>
            <FormLayout>
              <FormLayoutItem span="1/2">
                <Input
                  name="name"
                  label={t("name")}
                  defaultValue={label?.name}
                  maxLength={80}
                  required
                />
              </FormLayoutItem>
              <FormLayoutItem span="1/2">
                <Input
                  name="color"
                  label={t("color")}
                  className="w-24"
                  type="color"
                  value={
                    customColor ??
                    groups.find((g) => g.id === parentId)?.color ??
                    "#4EA7FC"
                  }
                  onChange={(e) => setCustomColor(e.target.value)}
                />
              </FormLayoutItem>
              <FormLayoutItem>
                {isGroup && selected.length > 0 && !label && (
                  <p>{t("selected", { count: selected.length })}</p>
                )}
                {isGroup ? (
                  <LabelGroupMode value={mode} onChange={setMode} />
                ) : (
                  <LabelGroupSelect
                    groups={groups}
                    value={parentId}
                    onChange={setParentId}
                  />
                )}
                {!label && !isGroup && !parentId && (
                  <p className="text-muted-foreground text-sm">{t("hint")}</p>
                )}
                {label && !label.parent && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setIsGroup(!isGroup);
                      setParentId("");
                    }}
                  >
                    {isGroup ? t("to_label") : t("convert")}
                  </Button>
                )}
              </FormLayoutItem>
              <FormLayoutItem>
                <Textarea
                  name="description"
                  label={t("common:field.description")}
                  defaultValue={label?.description ?? ""}
                  maxLength={255}
                />
              </FormLayoutItem>
            </FormLayout>
            {failed && <p role="alert">{t("conflict")}</p>}
          </FieldSet>
        </CardContent>
        <CardFooter>
          <div className="flex gap-2">
            <Button type="submit" loading={pending}>
              {t(label ? "common:action.save" : "common:action.create")}
            </Button>
            <Button
              type="button"
              disabled={pending}
              variant="outline"
              onClick={cancel}
            >
              {t("common:action.cancel")}
            </Button>
          </div>
        </CardFooter>
      </Card>
    </InlineEditor>
  );
}
