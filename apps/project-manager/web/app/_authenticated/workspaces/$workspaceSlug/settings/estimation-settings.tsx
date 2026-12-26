import { useMutation } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import {
  FormLayout,
  FormLayoutItem,
} from "@/components/thread-ui/form-layout/index.js";
import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";
import { toast } from "@/components/thread-ui/toast";
import { FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { IssueEstimationType } from "@/gql/graphql";
import { useFormRequest, workspaceRequest } from "../components/workspace-form";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { useEstimation } from "../issues/components/use-estimation";

const update = graphql(`
  mutation UpdateEstimation($input: WorkspaceSettingsUpdateInput!) {
    workspaceSettingsUpdate(input: $input) {
      settings {
        issueEstimationType
      }
    }
  }
`);

export function EstimationSettings() {
  const { t } = useTranslation("issue");
  const { settings, error, refetch } = useEstimation();
  const writable = useAbility().can("write", "Cycle");
  if (error) return <p role="alert">{t("estimation_error")}</p>;
  if (!settings) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("estimation_settings")}</CardTitle>
        <CardDescription>{t("estimation_hint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <EstimationForm
          settings={settings}
          writable={writable}
          refresh={refetch}
        />
      </CardContent>
    </Card>
  );
}

function EstimationForm({
  settings,
  writable,
  refresh,
}: {
  settings: NonNullable<ReturnType<typeof useEstimation>["settings"]>;
  writable: boolean;
  refresh: () => Promise<unknown>;
}) {
  const { t } = useTranslation("issue");
  const { slug } = useSelectedWorkspaceContext();
  const [save] = useMutation(update, { context: workspaceRequest(slug) });
  const { submit, pending, failed } = useFormRequest();
  const [type, setType] = useState(settings.issueEstimationType);
  const [extended, setExtended] = useState(settings.issueEstimationExtended);
  const [zero, setZero] = useState(settings.issueEstimationAllowZero);
  const [weight, setWeight] = useState(settings.defaultIssueEstimate);
  const disabled = !writable || pending;
  const dirty =
    type !== settings.issueEstimationType ||
    extended !== settings.issueEstimationExtended ||
    zero !== settings.issueEstimationAllowZero ||
    weight !== settings.defaultIssueEstimate;
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) =>
        void submit(event, async () => {
          await save({
            variables: {
              input: {
                issueEstimationType:
                  type !== settings.issueEstimationType ? type : undefined,
                issueEstimationAllowZero:
                  zero !== settings.issueEstimationAllowZero ? zero : undefined,
                issueEstimationExtended:
                  extended !== settings.issueEstimationExtended
                    ? extended
                    : undefined,
                defaultIssueEstimate:
                  weight !== settings.defaultIssueEstimate ? weight : undefined,
              },
            },
          });
          toast.add({ type: "success", title: t("estimation_saved") });
          await refreshAfterMutation(refresh);
        })
      }
    >
      <FormLayout>
        <FormLayoutItem>
          <Select<IssueEstimationType>
            label={t("estimation_scale")}
            value={type}
            disabled={disabled}
            onValueChange={(value) => {
              if (value) setType(value);
            }}
            items={[
              {
                value: IssueEstimationType.NOT_USED,
                label: t("estimation_off"),
              },
              {
                value: IssueEstimationType.LINEAR,
                label: t("estimation_linear"),
              },
              {
                value: IssueEstimationType.FIBONACCI,
                label: t("estimation_fibonacci"),
              },
              {
                value: IssueEstimationType.EXPONENTIAL,
                label: t("estimation_exponential"),
              },
              {
                value: IssueEstimationType.T_SHIRT,
                label: t("estimation_tshirt"),
              },
            ]}
          />
        </FormLayoutItem>
        {type !== IssueEstimationType.NOT_USED && (
          <>
            <FormLayoutItem>
              <FieldLabel className="w-full justify-between">
                {t("estimation_extended")}
                <Switch
                  disabled={disabled}
                  checked={extended}
                  onCheckedChange={setExtended}
                />
              </FieldLabel>
            </FormLayoutItem>
            <FormLayoutItem>
              <FieldLabel className="w-full justify-between">
                {t("estimation_zero")}
                <Switch
                  disabled={disabled}
                  checked={zero}
                  onCheckedChange={setZero}
                />
              </FieldLabel>
            </FormLayoutItem>
            <FormLayoutItem>
              <FieldLabel className="w-full justify-between">
                {t("estimation_default")}
                <Switch
                  disabled={disabled}
                  checked={weight === 1}
                  onCheckedChange={(checked) => setWeight(checked ? 1 : 0)}
                />
              </FieldLabel>
            </FormLayoutItem>
          </>
        )}
      </FormLayout>
      {failed && <p role="alert">{t("estimation_error")}</p>}
      {writable && (
        <Button
          className="justify-self-start"
          type="submit"
          disabled={!dirty}
          loading={pending}
        >
          {t("estimation_save")}
        </Button>
      )}
    </form>
  );
}
