import { useForm } from "@tanstack/react-form";
import { z } from "zod";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { defaultFormOptions, handleFieldBlur, submitForm } from "@/lib/form";
import { usePasswordPolicy } from "@/hooks/use-password-policy";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { FieldError } from "@/components/thread-ui/field/index.js";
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

const USER_PASSWORD_SET_FROM_USER_ROUTE = graphql(`
  mutation userPasswordSetFromUserRoute(
    $id: ID!
    $input: UserPasswordSetInput!
  ) {
    userPasswordSet(id: $id, input: $input)
  }
`);

export function UserPassword({ user, run }: UserFormProps) {
  const { t } = useTranslation();
  const ability = useAbility();
  const userSubject = createAbilitySubject("User", user);
  const { passwordSchema } = usePasswordPolicy();
  const [userPasswordSet] = useMutation(USER_PASSWORD_SET_FROM_USER_ROUTE);
  const canSetPassword = ability.can("set-password", userSubject);
  const passwordForm = useForm({
    ...defaultFormOptions,
    defaultValues: { password: "" },
    validators: {
      onDynamic: z.object({
        password: passwordSchema,
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSetPassword) return;
      const error = await run(
        () => userPasswordSet({ variables: { id: user.id, input: value } }),
        t("admin:user.password.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else formApi.reset();
    },
  });
  return (
    <PageLayoutSection>
      <Card>
        <CardHeader>
          <CardTitle>{t("admin:user.password.title")}</CardTitle>
          <CardDescription>
            {t("admin:user.password.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            id="admin-user-password-form"
            noValidate
            onSubmit={(event) => {
              void submitForm(event, passwordForm);
            }}
          >
            <FormLayout>
              <FormLayoutItem>
                <passwordForm.Field name="password">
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
                      label={t("admin:user.password.new")}
                      disabled={!canSetPassword}
                    />
                  )}
                </passwordForm.Field>
              </FormLayoutItem>
              <passwordForm.Subscribe
                selector={(state) => getFormErrorMessage(state.errors)}
              >
                {(error) =>
                  error ? (
                    <FormLayoutItem>
                      <FieldError>{error}</FieldError>
                    </FormLayoutItem>
                  ) : null
                }
              </passwordForm.Subscribe>
            </FormLayout>
          </form>
        </CardContent>
        <CardFooter>
          <SubmitButton
            formApi={passwordForm}
            disabled={!canSetPassword}
            form="admin-user-password-form"
          >
            {t("admin:user.password.action")}
          </SubmitButton>
        </CardFooter>
      </Card>
    </PageLayoutSection>
  );
}
