import { useId } from "react";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation } from "@apollo/client/react";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { t } from "i18next";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { defaultFormOptions, handleFieldBlur, submitForm } from "@/lib/form";
import { Link } from "@/components/link";
import { useAuthUserContext } from "@/app/_authenticated/contexts/auth-user-context";
import { adminUserSearchSchema } from "@/schemas/admin-user-search-schema";
import { adminUsersResourceKey } from "@/lib/resource-keys";
import { useResourceNavigation } from "@/hooks/use-resource-navigation";
import { usePasswordPolicy } from "@/hooks/use-password-policy";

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
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { FieldError } from "@/components/thread-ui/field/index.js";
import { useAbility } from "@/contexts/ability-context";
import { graphql } from "@/gql";
import { getFormErrorMessage } from "@/lib/form-errors";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";

const USER_CREATE_FROM_CREATE_USER_ROUTE = graphql(`
  mutation userCreateFromCreateUserRoute($input: UserCreateInput!) {
    userCreate(input: $input) {
      id
    }
  }
`);

export const Route = createFileRoute("/_authenticated/admin/users/create/")({
  component: CreateUserPage,
  beforeLoad: ({ context }) => {
    if (!context.ability.can("create", "User"))
      throw redirect({ to: "/admin/users" });
    return { title: t("admin:users.create.title") };
  },
});

function CreateUserPage() {
  const { t } = useTranslation();
  const { passwordSchema } = usePasswordPolicy();
  const formId = useId();
  const currentUser = useAuthUserContext();
  const { backSearch } = useResourceNavigation({
    key: [currentUser.id, ...adminUsersResourceKey],
    searchSchema: adminUserSearchSchema,
  });
  const navigate = useNavigate();
  const ability = useAbility();
  const canCreate = ability.can("create", "User");
  const [userCreate] = useMutation(USER_CREATE_FROM_CREATE_USER_ROUTE);
  const createForm = useForm({
    ...defaultFormOptions,
    defaultValues: { name: "", email: "", password: "" },
    validators: {
      onDynamic: z.object({
        name: z
          .string()
          .trim()
          .min(1, t("common:validation.name_required"))
          .max(255, t("common:validation.max_length", { max: 255 })),
        email: z
          .string()
          .trim()
          .email(t("common:validation.email_invalid"))
          .max(255, t("common:validation.email_invalid")),
        password: passwordSchema,
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canCreate) return;
      try {
        const result = await userCreate({
          variables: {
            input: {
              ...value,
              name: value.name.trim(),
              email: value.email.trim(),
            },
          },
        });
        if (!result.data?.userCreate.id)
          throw new Error(t("admin:users.create.failed"));
        await navigate({
          to: "/admin/users",
          search: backSearch,
          replace: true,
        });
        toast.add({ type: "success", title: t("admin:users.create.success") });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : t("admin:users.create.failed");
        formApi.setErrorMap({ onSubmit: { form: message, fields: {} } });
        toast.add({ type: "error", title: message });
      }
    },
  });
  const creating = useSelector(createForm.store, (state) => state.isSubmitting);
  const createError = useSelector(createForm.store, (state) =>
    getFormErrorMessage(state.errors),
  );

  return (
    <Page
      variant="compact"
      title={t("admin:users.create.title")}
      description={t("admin:users.create.description")}
      breadcrumbActions={[
        {
          label: t("admin:users.title"),
          render: <Link to={"/admin/users"} search={backSearch} />,
        },
      ]}
    >
      <PageLayout>
        <PageLayoutSection>
          <Card>
            <CardHeader>
              <CardTitle>{t("admin:user.profile.title")}</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                id={formId}
                noValidate
                onSubmit={(event) => {
                  void submitForm(event, createForm);
                }}
              >
                <FormLayout>
                  <FormLayoutItem>
                    <createForm.Field name="name">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          label={t("common:field.name")}
                          disabled={creating}
                        />
                      )}
                    </createForm.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <createForm.Field name="email">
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
                          disabled={creating}
                        />
                      )}
                    </createForm.Field>
                  </FormLayoutItem>
                  <FormLayoutItem>
                    <createForm.Field name="password">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          type="password"
                          label={t("admin:users.create.password")}
                          disabled={creating}
                        />
                      )}
                    </createForm.Field>
                  </FormLayoutItem>
                  {createError && (
                    <FormLayoutItem>
                      <FieldError>{createError}</FieldError>
                    </FormLayoutItem>
                  )}
                </FormLayout>
              </form>
            </CardContent>
            <CardFooter>
              <SubmitButton
                formApi={createForm}
                form={formId}
                disabled={!canCreate}
              >
                {t("action.create")}
              </SubmitButton>
            </CardFooter>
          </Card>
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
