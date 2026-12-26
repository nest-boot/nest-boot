import { t } from "i18next";
import { useMutation } from "@apollo/client/react";
import { z } from "zod";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useForm } from "@tanstack/react-form";
import {
  defaultFormOptions,
  handleFieldBlur,
  resetFormAfterSave,
  submitForm,
} from "@/lib/form";

import { useFormChanges, useSyncFormChanges } from "@/hooks/use-form-changes";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { workspaceSearchSchema } from "@/schemas/workspace-search-schema";
import { workspacesResourceKey } from "@/lib/resource-keys";
import {
  createUrlIdentifierSchema,
  urlIdentifierInput,
} from "@/lib/url-identifier";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { toast } from "@/components/thread-ui/toast";

import { useAbility } from "@/contexts/ability-context";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Page } from "@/components/thread-ui/page";
import { Button } from "@/components/thread-ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";

import { graphql } from "@/gql";
import { createAbilitySubject } from "@/lib/ability";
import { RegionalPreferenceSelect } from "@/components/form/regional-preference-select";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";
import { getFormErrorMessage } from "@/lib/form-errors";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context";
import { EstimationSettings } from "./estimation-settings";

const WORKSPACE_UPDATE_FROM_SETTINGS_ROUTE = graphql(`
  mutation workspaceUpdateFromSettingsRoute(
    $id: ID!
    $input: WorkspaceUpdateInput!
  ) {
    workspaceUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const WORKSPACE_DELETE_FROM_SETTINGS_ROUTE = graphql(`
  mutation workspaceDeleteFromSettingsRoute($id: ID!) {
    workspaceDelete(id: $id) {
      id
    }
  }
`);

const WORKSPACE_LEAVE_FROM_SETTINGS_ROUTE = graphql(`
  mutation workspaceLeaveFromSettingsRoute {
    workspaceLeave {
      memberId
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/",
)({
  component: ScopedSettingsComponent,
  beforeLoad: () => {
    return {
      title: t("workspace:title"),
    };
  },
});

function ScopedSettingsComponent() {
  const workspace = useSelectedWorkspaceContext();
  return <SettingsComponent key={workspace.id} />;
}

function SettingsComponent() {
  const { t } = useTranslation();
  const router = useRouter();
  const navigate = useNavigate();

  const workspace = useSelectedWorkspaceContext();
  const currentUser = useAuthUserContext();
  const { backSearch } = useResourceNavigation({
    key: [currentUser.id, ...workspacesResourceKey],
    searchSchema: workspaceSearchSchema,
  });
  const ability = useAbility();
  const workspaceSubject = createAbilitySubject("Workspace", workspace);
  const canUpdateWorkspace = ability.can("update", workspaceSubject);
  const canDeleteWorkspace = ability.can("delete", workspaceSubject);

  const [workspaceUpdate] = useMutation(WORKSPACE_UPDATE_FROM_SETTINGS_ROUTE);
  const [workspaceDelete, { loading: deleting, client }] = useMutation(
    WORKSPACE_DELETE_FROM_SETTINGS_ROUTE,
  );
  const [workspaceLeave, { loading: leaving }] = useMutation(
    WORKSPACE_LEAVE_FROM_SETTINGS_ROUTE,
  );
  const workspaceChanges = useFormChanges(
    {
      name: workspace.name.trim(),
      slug: workspace.slug,
      language: workspace.language,
      timezone: workspace.timezone,
    },
    {
      revision: workspace.updatedAt,
      normalize: (values) => ({
        ...values,
        name: values.name.trim(),
        slug: values.slug.trim(),
      }),
    },
  );
  const form = useForm({
    ...defaultFormOptions,
    defaultValues: workspaceChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        language: z.string(),
        timezone: z.string(),
        name: z
          .string()
          .trim()
          .min(1, t("workspace:settings.form.name.required"))
          .max(255, t("common:validation.max_length", { max: 255 })),
        slug: createUrlIdentifierSchema(
          t("workspace:settings.form.slug.format"),
        ),
      }),
    },
    onSubmit: async ({ value }) => {
      const values = workspaceChanges.normalize(value);
      const input = workspaceChanges.getChanges(values);
      if (!Object.keys(input).length) return;
      try {
        await workspaceUpdate({
          variables: {
            id: workspace.id,
            input,
          },
        });
        const updatedSlug = input.slug;
        await refreshAfterMutation(() =>
          updatedSlug && updatedSlug !== workspace.slug
            ? navigate({
                to: "/workspaces/$workspaceSlug/settings",
                params: { workspaceSlug: updatedSlug },
                replace: true,
              })
            : router.invalidate(),
        );
        workspaceChanges.accept(values);
        resetFormAfterSave(form, value, values);
        toast.add({ type: "success", title: t("workspace:settings.saved") });
      } catch (error) {
        toast.add({
          type: "error",
          title:
            error instanceof Error
              ? error.message
              : t("workspace:settings.save_failed"),
        });
      }
    },
  });
  useSyncFormChanges(form, workspaceChanges);

  const handleDelete = async () => {
    try {
      await workspaceDelete({ variables: { id: workspace.id } });

      client.cache.evict({
        id: client.cache.identify({
          __typename: "Workspace",
          id: workspace.id,
        }),
      });

      navigate({
        to: "/user/workspaces",
        search: backSearch,
        reloadDocument: true,
      });
      toast.add({ type: "success", title: "工作区已成功删除" });
    } catch (error) {
      toast.add({
        type: "error",
        title: error instanceof Error ? error.message : "删除失败，请稍后重试",
      });
    }
  };

  const handleLeaveWorkspace = async () => {
    const confirmed = await alertDialog({
      title: t("workspace:settings.leave.confirm_title"),
      description: t("workspace:settings.leave.confirm_description"),
      confirmText: t("workspace:settings.leave.action"),
      cancelText: t("action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;

    try {
      await workspaceLeave();
      await navigate({ to: "/user/workspaces", search: backSearch });
      toast.add({
        type: "success",
        title: t("workspace:settings.leave.success"),
      });
    } catch (error) {
      toast.add({
        type: "error",
        title:
          error instanceof Error
            ? error.message
            : t("workspace:settings.leave.failed"),
      });
    }
  };

  return (
    <Page
      variant="compact"
      title={t("workspace:title")}
      description={t("workspace:settings.description")}
    >
      <PageLayout>
        <PageLayoutSection>
          <Card>
            <CardContent>
              <form
                id="workspace-settings-form"
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, form);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    <form.Field name="name">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          id="name"
                          label={t("workspace:settings.form.name.label")}
                          placeholder={t(
                            "workspace:settings.form.name.placeholder",
                          )}
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <form.Field name="slug">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          id="slug"
                          label={t("workspace:settings.form.slug.label")}
                          title={t("workspace:settings.form.slug.format")}
                          required
                          {...urlIdentifierInput}
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <form.Field name="language">
                      {(field) => (
                        <RegionalPreferenceSelect
                          preference="language"
                          value={field.state.value}
                          disabled={!canUpdateWorkspace}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <form.Field name="timezone">
                      {(field) => (
                        <RegionalPreferenceSelect
                          preference="timezone"
                          value={field.state.value}
                          disabled={!canUpdateWorkspace}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              <SubmitButton
                formApi={form}
                form="workspace-settings-form"
                requireDirty
                disabled={!canUpdateWorkspace}
              >
                {t("action.save")}
              </SubmitButton>
            </CardFooter>
          </Card>
        </PageLayoutSection>
        {ability.can("read", "Cycle") && (
          <PageLayoutSection>
            <EstimationSettings />
          </PageLayoutSection>
        )}

        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("workspace:settings.leave.title")}</CardTitle>
              <CardDescription>
                {t("workspace:settings.leave.description")}
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Button
                variant="destructive"
                loading={leaving}
                onClick={handleLeaveWorkspace}
              >
                {t("workspace:settings.leave.action")}
              </Button>
            </CardFooter>
          </Card>
        </PageLayoutSection>

        {canDeleteWorkspace ? (
          <PageLayoutSection>
            <Card>
              <CardHeader>
                <CardTitle>
                  {t("workspace:settings.dangerZone.title")}
                </CardTitle>
                <CardDescription>
                  {t("workspace:settings.dangerZone.description")}
                </CardDescription>
              </CardHeader>
              <CardFooter>
                <Button
                  disabled={!canDeleteWorkspace}
                  variant="destructive"
                  loading={deleting}
                  onClick={async () => {
                    const confirmed = await alertDialog({
                      title: t("workspace:settings.dangerZone.title"),
                      description: t(
                        "workspace:settings.dangerZone.description",
                      ),
                      variant: "destructive",
                      confirmText: t("action.delete"),
                      cancelText: t("action.cancel"),
                    });
                    if (confirmed) {
                      handleDelete();
                    }
                  }}
                >
                  {t("workspace:settings.dangerZone.deleteButton")}
                </Button>
              </CardFooter>
            </Card>
          </PageLayoutSection>
        ) : null}
      </PageLayout>
    </Page>
  );
}
