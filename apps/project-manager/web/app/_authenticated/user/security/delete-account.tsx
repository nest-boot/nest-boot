import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation } from "@apollo/client/react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { defaultFormOptions, handleFieldBlur, submitForm } from "@/lib/form";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { FieldError } from "@/components/thread-ui/field/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout";
import { toast } from "@/components/thread-ui/toast";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { graphql } from "@/gql";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";

const CURRENT_USER_DELETE_FROM_USER_SECURITY = graphql(`
  mutation currentUserDeleteFromUserSecurity($input: CurrentUserDeleteInput) {
    currentUserDelete(input: $input) {
      success
      message
    }
  }
`);

export function DeleteAccount() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [currentUserDelete, { client }] = useMutation(
    CURRENT_USER_DELETE_FROM_USER_SECURITY,
  );
  const deleteForm = useForm({
    ...defaultFormOptions,
    defaultValues: { password: "" },
    validators: {
      onDynamic: z.object({
        password: z.string().min(1, t("user:security.form.current_required")),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      const confirmed = await alertDialog({
        title: t("user:security.delete.confirm_title"),
        description: t("user:security.delete.confirm_description"),
        confirmText: t("user:security.delete.action"),
        cancelText: t("action.cancel"),
        variant: "destructive",
      });
      if (!confirmed) return;

      try {
        const result = await currentUserDelete({
          variables: { input: { password: value.password } },
        });
        if (!result.data?.currentUserDelete.success) {
          throw new Error(
            result.data?.currentUserDelete.message ||
              t("user:security.delete.failed"),
          );
        }
        await client.clearStore();
        await navigate({ to: "/auth/login", replace: true });
        toast.add({
          type: "success",
          title: t("user:security.delete.success"),
        });
      } catch (cause) {
        const message =
          cause instanceof Error
            ? cause.message
            : t("user:security.delete.failed");
        formApi.setErrorMap({ onSubmit: { form: message, fields: {} } });
        toast.add({ type: "error", title: message });
      }
    },
  });

  const deletePassword = useSelector(
    deleteForm.store,
    (state) => state.values.password,
  );
  const deleteError = useSelector(deleteForm.store, (state) =>
    getFormErrorMessage(state.errors),
  );

  return (
    <PageLayoutSection>
      <Card>
        <CardHeader>
          <CardTitle>{t("user:security.delete.title")}</CardTitle>
          <CardDescription>
            {t("user:security.delete.description")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            noValidate
            id="user-delete-form"
            onSubmit={(event) => {
              void submitForm(event, deleteForm);
            }}
          >
            <FormLayout>
              <FormLayoutItem>
                <deleteForm.Field name="password">
                  {(field) => (
                    <Input
                      name={field.name}
                      value={field.state.value}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                      onBlur={() => handleFieldBlur(field)}
                      error={getFormErrorMessage(field.state.meta.errors)}
                      id="delete-account-password"
                      type="password"
                      autoComplete="current-password"
                      label={t("user:security.delete.password")}
                    />
                  )}
                </deleteForm.Field>
              </FormLayoutItem>
              {deleteError && (
                <FormLayoutItem>
                  <FieldError>{deleteError}</FieldError>
                </FormLayoutItem>
              )}
            </FormLayout>
          </form>
        </CardContent>
        <CardFooter>
          <SubmitButton
            formApi={deleteForm}
            form="user-delete-form"
            variant="destructive"
            disabled={!deletePassword}
          >
            {t("user:security.delete.action")}
          </SubmitButton>
        </CardFooter>
      </Card>
    </PageLayoutSection>
  );
}
