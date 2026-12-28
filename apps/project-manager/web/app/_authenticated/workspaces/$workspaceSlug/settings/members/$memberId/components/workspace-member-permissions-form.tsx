import { useId } from "react";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { useForm } from "@tanstack/react-form";
import { defaultFormOptions, resetFormAfterSave, submitForm } from "@/lib/form";
import { useFormChanges, useSyncFormChanges } from "@/hooks/use-form-changes";
import { getFormErrorMessage } from "@/lib/form-errors";

import { CardContent, CardFooter } from "@/components/thread-ui/card/index.js";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { Permission } from "@/gql/graphql";
import { graphql } from "@/gql";
import { getPermissionOptions } from "@/lib/permissions";
import { PermissionCheckboxGroup } from "@/components/permission-checkbox-group";

import { FieldError, FieldSet } from "@/components/thread-ui/field/index.js";
import { SubmitButton } from "@/components/form/submit-button";
import type { GetWorkspaceMemberFromWorkspaceMemberRouteQuery } from "@/gql/graphql";
import type { WorkspaceMemberFormProps } from "./workspace-member-form-props";

const WORKSPACE_MEMBER_PERMISSIONS_SET_FROM_WORKSPACE_MEMBER_ROUTE = graphql(`
  mutation workspaceMemberPermissionsSetFromWorkspaceMemberRoute(
    $id: ID!
    $input: WorkspaceMemberPermissionsSetInput!
  ) {
    workspaceMemberPermissionsSet(id: $id, input: $input) {
      id
    }
  }
`);

export function WorkspaceMemberPermissionsForm({
  member,
  disabled,
  onSave,
  options,
}: WorkspaceMemberFormProps & {
  options: GetWorkspaceMemberFromWorkspaceMemberRouteQuery["workspacePermissions"];
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [workspaceMemberPermissionsSet] = useMutation(
    WORKSPACE_MEMBER_PERMISSIONS_SET_FROM_WORKSPACE_MEMBER_ROUTE,
  );
  const permissionChanges = useFormChanges(
    { permissions: member.permissions },
    { revision: member.updatedAt, setFields: ["permissions"] },
  );
  const form = useForm({
    ...defaultFormOptions,
    defaultValues: permissionChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        permissions: z
          .array(z.enum(Permission))
          .refine(
            (permissions) =>
              permissions.every((permission) =>
                options.some(
                  (option) =>
                    option.permission === permission && option.grantable,
                ),
              ),
            t("admin:user.permissions.invalid"),
          ),
      }),
    },
    onSubmit: async ({ value }) => {
      if (!permissionChanges.getChanges(value).permissions) return;
      const saved = await onSave(async () => {
        await workspaceMemberPermissionsSet({
          variables: { id: member.id, input: value },
        });
      }, true);
      if (saved) {
        permissionChanges.accept(value);
        resetFormAfterSave(form, value);
      }
    },
  });
  useSyncFormChanges(form, permissionChanges);
  return (
    <>
      <CardContent>
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            void submitForm(event, form);
          }}
        >
          <FieldSet
            disabled={disabled}
            aria-label={t("workspace-member:details.sections.permissions")}
          >
            <FormLayout>
              <FormLayoutItem>
                <form.Field name="permissions">
                  {(field) => (
                    <>
                      <PermissionCheckboxGroup
                        options={getPermissionOptions(options)}
                        value={field.state.value}
                        onChange={field.handleChange}
                        disabled={disabled}
                      />
                      <FieldError>
                        {getFormErrorMessage(field.state.meta.errors)}
                      </FieldError>
                    </>
                  )}
                </form.Field>
              </FormLayoutItem>
            </FormLayout>
          </FieldSet>
        </form>
      </CardContent>
      <CardFooter>
        <SubmitButton
          formApi={form}
          form={formId}
          requireDirty
          disabled={disabled}
        >
          {t("action.save")}
        </SubmitButton>
      </CardFooter>
    </>
  );
}
