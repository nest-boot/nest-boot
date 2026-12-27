import { t } from "i18next";
import { useMutation } from "@apollo/client/react";
import { z } from "zod";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useForm, useSelector } from "@tanstack/react-form";
import { List, ListItem } from "@/components/thread-ui/list/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";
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
import { toast } from "@/components/thread-ui/toast";

import { useAbility } from "@/contexts/ability-context";

import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";

import { graphql } from "@/gql";
import { createAbilitySubject } from "@/lib/ability";
import { RegionalPreferenceSelect } from "@/components/form/regional-preference-select";
import { SaveBar } from "@/components/form/save-bar.js";
import { Input } from "@/components/thread-ui/input";
import { getFormErrorMessage } from "@/lib/form-errors";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context";
import { SettingsPage } from "../settings-page.js";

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
  "/_authenticated/workspaces/$workspaceSlug/settings/general/",
)({
  component: ScopedSettingsComponent,
  beforeLoad: () => {
    return {
      title: t("workspace:settings.general"),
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
          .min(1, t("workspace:form.name.required"))
          .max(255, t("common:validation.max_length", { max: 255 })),
        slug: createUrlIdentifierSchema(
          t("workspace:settings.form.slug.format"),
        ),
      }),
    },
    onSubmit: async ({ value, formApi }) => {
      if (!canUpdateWorkspace) return;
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
                to: "/workspaces/$workspaceSlug/settings/general",
                params: { workspaceSlug: updatedSlug },
                replace: true,
                ignoreBlocker: true,
              })
            : router.invalidate(),
        );
        workspaceChanges.accept(values);
        resetFormAfterSave(form, value, values);
        toast.add({ type: "success", title: t("workspace:settings.saved") });
      } catch {
        formApi.setErrorMap({
          onSubmit: { form: t("workspace:settings.save_failed"), fields: {} },
        });
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const pending = useSelector(form.store, (state) => state.isSubmitting);
  const failed = useSelector(form.store, (state) => !!state.errorMap.onSubmit);
  const dirty =
    canUpdateWorkspace &&
    Object.keys(workspaceChanges.getChanges(values)).length > 0;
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
        ignoreBlocker: true,
      });
      toast.add({
        type: "success",
        title: t("workspace:settings.danger_zone.deleted"),
      });
    } catch (error) {
      toast.add({
        type: "error",
        title:
          error instanceof Error
            ? error.message
            : t("workspace:settings.danger_zone.failed"),
      });
    }
  };

  const handleLeaveWorkspace = async () => {
    const confirmed = await alertDialog({
      title: t("workspace:settings.leave.confirm_title", {
        name: workspace.name,
      }),
      description: t("workspace:settings.leave.confirm_description"),
      confirmText: t("workspace:settings.leave.action"),
      cancelText: t("action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;

    try {
      await workspaceLeave();
      await navigate({
        to: "/user/workspaces",
        search: backSearch,
        ignoreBlocker: true,
      });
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
    <SettingsPage
      title={t("workspace:settings.general")}
      description={t("workspace:settings.description")}
    >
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
                        readOnly={!canUpdateWorkspace}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={() => handleFieldBlur(field)}
                        error={getFormErrorMessage(field.state.meta.errors)}
                        id="name"
                        label={t("common:field.name")}
                        placeholder={t("workspace:form.name.placeholder")}
                        description={t("workspace:settings.form.name_hint")}
                      />
                    )}
                  </form.Field>
                </FormLayoutItem>
                <FormLayoutItem>
                  <form.Field name="slug">
                    {(field) => (
                      <Input
                        name={field.name}
                        readOnly={!canUpdateWorkspace}
                        value={field.state.value}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        onBlur={() => handleFieldBlur(field)}
                        error={getFormErrorMessage(field.state.meta.errors)}
                        id="slug"
                        label={t("workspace:settings.form.slug.label")}
                        description={t("workspace:settings.form.slug.hint")}
                        required
                        {...urlIdentifierInput}
                      />
                    )}
                  </form.Field>
                </FormLayoutItem>
                <FormLayoutItem>
                  <List aria-label={t("workspace:settings.regional")}>
                    <form.Field name="language">
                      {(field) => (
                        <RegionalPreferenceSelect
                          asListItem
                          preference="language"
                          description={t(
                            "workspace:settings.form.language_hint",
                          )}
                          value={field.state.value}
                          disabled={!canUpdateWorkspace}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                    <form.Field name="timezone">
                      {(field) => (
                        <RegionalPreferenceSelect
                          asListItem
                          preference="timezone"
                          description={t(
                            "workspace:settings.form.timezone_hint",
                          )}
                          value={field.state.value}
                          disabled={!canUpdateWorkspace}
                          onChange={field.handleChange}
                        />
                      )}
                    </form.Field>
                  </List>
                </FormLayoutItem>
              </FormLayout>
            </form>
          </CardContent>
        </Card>
        {failed && (
          <p className="text-destructive text-sm" role="alert">
            {t("workspace:settings.save_failed")}
          </p>
        )}
      </PageLayoutSection>
      <SaveBar
        form="workspace-settings-form"
        dirty={dirty}
        pending={pending}
        onDiscard={() => form.reset(workspaceChanges.defaultValues)}
      />
      <PageLayoutSection title={t("workspace:settings.danger_zone.title")}>
        <Card>
          <CardContent>
            <List aria-label={t("workspace:settings.danger_zone.title")}>
              <ListItem
                description={t("workspace:settings.leave.description")}
                actions={
                  <Button
                    variant="outline"
                    disabled={pending || deleting}
                    loading={leaving}
                    onClick={handleLeaveWorkspace}
                  >
                    {t("workspace:settings.leave.action")}
                  </Button>
                }
              >
                {t("workspace:settings.leave.title")}
              </ListItem>
              {canDeleteWorkspace && (
                <ListItem
                  description={t("workspace:settings.danger_zone.description")}
                  actions={
                    <Button
                      variant="destructive"
                      disabled={pending || leaving}
                      loading={deleting}
                      onClick={async () => {
                        const confirmed = await alertDialog({
                          title: t(
                            "workspace:settings.danger_zone.confirm_title",
                            { name: workspace.name },
                          ),
                          description: t(
                            "workspace:settings.danger_zone.description",
                          ),
                          variant: "destructive",
                          confirmText: t("action.delete"),
                          cancelText: t("action.cancel"),
                        });
                        if (confirmed) await handleDelete();
                      }}
                    >
                      {t("workspace:settings.danger_zone.delete_button")}
                    </Button>
                  }
                >
                  {t("workspace:settings.danger_zone.delete_title")}
                </ListItem>
              )}
            </List>
          </CardContent>
        </Card>
      </PageLayoutSection>
    </SettingsPage>
  );
}
