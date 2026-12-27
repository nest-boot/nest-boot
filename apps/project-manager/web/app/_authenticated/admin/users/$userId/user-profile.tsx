import { useForm } from "@tanstack/react-form";
import { z } from "zod";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import {
  defaultFormOptions,
  handleFieldBlur,
  resetFormAfterSave,
  submitForm,
} from "@/lib/form";
import { useFormChanges, useSyncFormChanges } from "@/hooks/use-form-changes";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  Field,
  FieldError,
  FieldLabel,
} from "@/components/thread-ui/field/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { graphql } from "@/gql";
import { createAbilitySubject } from "@/lib/ability";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";
import type { UserFormProps } from "./user-operations.js";

const USER_UPDATE_FROM_USER_ROUTE = graphql(`
  mutation userUpdateFromUserRoute($id: ID!, $input: UserUpdateInput!) {
    userUpdate(id: $id, input: $input) {
      id
    }
  }
`);

export function UserProfile({ user, run }: UserFormProps) {
  const { t } = useTranslation();
  const ability = useAbility();
  const userSubject = createAbilitySubject("User", user);
  const [userUpdate] = useMutation(USER_UPDATE_FROM_USER_ROUTE);
  const canUpdate = ability.can("update", userSubject);
  const canSetEmail = canUpdate && ability.can("set-email", userSubject);
  const profileChanges = useFormChanges(
    {
      name: user.name.trim(),
      email: user.email,
      emailVerified: user.emailVerified,
    },
    {
      revision: user.updatedAt,
      normalize: (values) => ({
        ...values,
        name: values.name.trim(),
        email: values.email.trim(),
      }),
    },
  );
  const profileForm = useForm({
    ...defaultFormOptions,
    defaultValues: profileChanges.defaultValues,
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
        emailVerified: z.boolean(),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canUpdate) return;
      const values = profileChanges.normalize(value);
      const changes = profileChanges.getChanges(values);
      const input = {
        ...(changes.name !== undefined ? { name: changes.name } : {}),
        ...(canSetEmail && changes.email !== undefined
          ? { email: changes.email }
          : {}),
        ...(canSetEmail && changes.emailVerified !== undefined
          ? { emailVerified: changes.emailVerified }
          : {}),
      };
      if (!Object.keys(input).length) return;
      const error = await run(
        () =>
          userUpdate({
            variables: {
              id: user.id,
              input,
            },
          }),
        t("admin:user.profile.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else {
        profileChanges.accept(values);
        resetFormAfterSave(formApi, value, values);
      }
    },
  });
  useSyncFormChanges(profileForm, profileChanges);
  return (
    <PageLayoutSection>
      <Card>
        <CardHeader>
          <CardTitle>{t("admin:user.profile.title")}</CardTitle>
          <CardDescription>
            {t("admin:user.profile.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            id="admin-user-profile-form"
            noValidate
            onSubmit={(event) => {
              void submitForm(event, profileForm);
            }}
          >
            <FormLayout>
              <FormLayoutItem>
                <profileForm.Field name="name">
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
                      disabled={!canUpdate}
                    />
                  )}
                </profileForm.Field>
              </FormLayoutItem>
              <FormLayoutItem>
                <profileForm.Field name="email">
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
                      disabled={!canSetEmail}
                    />
                  )}
                </profileForm.Field>
              </FormLayoutItem>
              <FormLayoutItem>
                <Field orientation="horizontal" data-disabled={!canSetEmail}>
                  <profileForm.Field name="emailVerified">
                    {(field) => (
                      <Checkbox
                        id="admin-user-email-verified"
                        checked={field.state.value}
                        disabled={!canSetEmail}
                        onCheckedChange={field.handleChange}
                      />
                    )}
                  </profileForm.Field>
                  <FieldLabel htmlFor="admin-user-email-verified">
                    {t("admin:user.profile.email_verified")}
                  </FieldLabel>
                </Field>
              </FormLayoutItem>
              <profileForm.Subscribe
                selector={(state) => getFormErrorMessage(state.errors)}
              >
                {(error) =>
                  error ? (
                    <FormLayoutItem>
                      <FieldError>{error}</FieldError>
                    </FormLayoutItem>
                  ) : null
                }
              </profileForm.Subscribe>
            </FormLayout>
          </form>
        </CardContent>
        <CardFooter>
          <SubmitButton
            formApi={profileForm}
            disabled={!canUpdate}
            form="admin-user-profile-form"
          >
            {t("action.save")}
          </SubmitButton>
        </CardFooter>
      </Card>
    </PageLayoutSection>
  );
}
