import { useId, useState } from "react";
import { useMutation } from "@apollo/client/react";
import { useForm, useSelector } from "@tanstack/react-form";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { Check, Copy } from "lucide-react";
import z from "zod";
import { defaultFormOptions, handleFieldBlur, submitForm } from "@/lib/form";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { getWorkspaceMembersResourceKey } from "@/lib/resource-keys";
import { workspaceMemberSearchSchema } from "@/schemas/workspace-member-search-schema";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";

import { Link } from "@/components/link";
import { RoleCheckboxGroup } from "@/components/role-checkbox-group";
import { Button } from "@/components/thread-ui/button";

import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Page } from "@/components/thread-ui/page";
import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout";
import { toast } from "@/components/thread-ui/toast";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { FieldError } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { WorkspaceRole } from "@/gql/graphql";
import { isAccessDenied } from "@/lib/auth-errors";
import { getFormErrorMessage } from "@/lib/form-errors";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";

const GET_ROLES_FROM_INVITE_WORKSPACE_MEMBER_ROUTE = graphql(`
  query getRolesFromInviteWorkspaceMemberRoute {
    workspaceRoles {
      role
      grantable
    }
  }
`);

const WORKSPACE_INVITATION_CREATE_FROM_INVITE_WORKSPACE_MEMBER_ROUTE = graphql(`
  mutation workspaceInvitationCreateFromInviteWorkspaceMemberRoute(
    $input: WorkspaceInvitationCreateInput!
  ) {
    workspaceInvitationCreate(input: $input) {
      id
    }
  }
`);

export const Route = createFileRoute(
  "/_authenticated/workspaces/$workspaceSlug/settings/members/invite/",
)({
  component: InviteWorkspaceMemberPage,
  beforeLoad: async ({ context, params }) => {
    if (!context.ability.can("read", "WorkspaceMember")) {
      throw redirect({ to: "/workspaces/$workspaceSlug", params });
    }
    const denied = () =>
      redirect({ to: "/workspaces/$workspaceSlug/settings/members", params });
    if (!context.ability.can("write", "WorkspaceInvitation")) throw denied();
    const { data } = await context.apolloClient
      .query({
        query: GET_ROLES_FROM_INVITE_WORKSPACE_MEMBER_ROUTE,
        context: { headers: { "x-workspace": params.workspaceSlug } },
        fetchPolicy: "network-only",
      })
      .catch((error: unknown) => {
        if (isAccessDenied(error)) throw denied();
        throw error;
      });
    return {
      roleOptions: data?.workspaceRoles ?? [],
      title: t("workspace-member:invite.title"),
    };
  },
});

function InviteWorkspaceMemberPage() {
  const { workspaceSlug } = Route.useParams();
  return <InviteWorkspaceMemberForm key={workspaceSlug} />;
}

function InviteWorkspaceMemberForm() {
  const { t } = useTranslation();
  const { workspaceSlug } = Route.useParams();
  const {
    selectedWorkspace: { id: workspaceId },
  } = Route.useRouteContext();
  const { roleOptions } = Route.useRouteContext();
  const currentUser = useAuthUserContext();
  const { backSearch } = useResourceNavigation({
    key: [currentUser.id, ...getWorkspaceMembersResourceKey(workspaceId)],
    searchSchema: workspaceMemberSearchSchema,
  });
  const ability = useAbility();
  const canInvite = ability.can("write", "WorkspaceInvitation");
  const formId = useId();
  const [inviteLink, setInviteLink] = useState<string>();
  const [copied, setCopied] = useState(false);
  const grantableOptions = roleOptions.filter(({ grantable }) => grantable);
  const [workspaceInvitationCreate] = useMutation(
    WORKSPACE_INVITATION_CREATE_FROM_INVITE_WORKSPACE_MEMBER_ROUTE,
  );

  const copyInviteLink = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      toast.add({
        type: "success",
        title: t("workspace-member:details.toast.link_copied"),
      });
    } catch {
      toast.add({
        type: "error",
        title: t("workspace-member:invite.copy_failed"),
      });
    }
  };

  const form = useForm({
    ...defaultFormOptions,
    defaultValues: { email: "", roles: [] as Array<WorkspaceRole> },
    validators: {
      onDynamic: z.object({
        email: z
          .string()
          .trim()
          .min(1, t("workspace-member:invite.email_required"))
          .email(t("common:validation.email_invalid")),
        roles: z
          .array(z.enum(WorkspaceRole))
          .min(1, t("workspace-member:invite.role_required"))
          .refine(
            (roles) =>
              roles.every((role) =>
                grantableOptions.some((option) => option.role === role),
              ),
            t("workspace-member:invite.role_invalid"),
          ),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canInvite || inviteLink) return;
      try {
        const result = await workspaceInvitationCreate({
          variables: {
            input: { email: value.email.trim(), roles: value.roles },
          },
        });
        if (!result.data?.workspaceInvitationCreate.id)
          throw new Error(t("workspace-member:invite.failed"));
        const link = `${window.location.origin}/invite?invitationId=${result.data.workspaceInvitationCreate.id}`;
        setInviteLink(link);
        await copyInviteLink(link);
      } catch (error) {
        formApi.setErrorMap({
          onSubmit: {
            form:
              error instanceof Error
                ? error.message
                : t("workspace-member:invite.failed"),
            fields: {},
          },
        });
      }
    },
  });
  const submitting = useSelector(form.store, (state) => state.isSubmitting);
  const error = useSelector(form.store, (state) =>
    getFormErrorMessage(state.errors),
  );

  return (
    <Page
      variant="compact"
      title={t("workspace-member:invite.title")}
      description={t("workspace-member:invite.description")}
      breadcrumbActions={[
        {
          label: t("workspace-member:title"),
          render: (
            <Link
              to="/workspaces/$workspaceSlug/settings/members"
              params={{ workspaceSlug }}
              search={backSearch}
            />
          ),
        },
      ]}
    >
      <PageLayout>
        <PageLayoutSection>
          {inviteLink ? (
            <Card>
              <CardHeader>
                <CardTitle>
                  {t("workspace-member:invite.link_generated")}
                </CardTitle>
                <CardDescription>
                  {t("workspace-member:invite.link_generated_description")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="bg-muted rounded-md p-4">
                  <code className="text-sm break-all">{inviteLink}</code>
                </div>
              </CardContent>
              <CardFooter>
                <Button
                  variant="outline"
                  onClick={() => copyInviteLink(inviteLink)}
                >
                  {copied ? (
                    <Check data-icon="inline-start" />
                  ) : (
                    <Copy data-icon="inline-start" />
                  )}
                  {t("workspace-member:invite.copy_link")}
                </Button>
              </CardFooter>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>{t("workspace-member:invite.form_title")}</CardTitle>
                <CardDescription>
                  {t("workspace-member:invite.form_description")}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  id={formId}
                  noValidate
                  onSubmit={(event) => {
                    void submitForm(event, form);
                  }}
                >
                  <FormLayout>
                    <FormLayoutItem>
                      <form.Field name="email">
                        {(field) => (
                          <Input
                            name={field.name}
                            value={field.state.value}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            onBlur={() => handleFieldBlur(field)}
                            error={getFormErrorMessage(field.state.meta.errors)}
                            type="email"
                            label={t("common:field.email")}
                            placeholder={t(
                              "workspace-member:invite.email_placeholder",
                            )}
                            disabled={submitting || !canInvite}
                          />
                        )}
                      </form.Field>
                    </FormLayoutItem>
                    <FormLayoutItem>
                      <form.Field name="roles">
                        {(field) => (
                          <>
                            <RoleCheckboxGroup
                              label={t("common:field.role")}
                              options={grantableOptions}
                              value={field.state.value}
                              onValueChange={field.handleChange}
                              disabled={submitting || !canInvite}
                            />
                            <FieldError>
                              {getFormErrorMessage(field.state.meta.errors)}
                            </FieldError>
                          </>
                        )}
                      </form.Field>
                    </FormLayoutItem>
                    {grantableOptions.length === 0 && (
                      <FormLayoutItem>
                        <FieldError>
                          {t("workspace-member:invite.no_roles")}
                        </FieldError>
                      </FormLayoutItem>
                    )}
                    {error && (
                      <FormLayoutItem>
                        <FieldError>{error}</FieldError>
                      </FormLayoutItem>
                    )}
                  </FormLayout>
                </form>
              </CardContent>
              <CardFooter>
                <SubmitButton
                  formApi={form}
                  form={formId}
                  disabled={!canInvite || grantableOptions.length === 0}
                >
                  {t("workspace-member:invite.confirm_and_copy")}
                </SubmitButton>
              </CardFooter>
            </Card>
          )}
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
