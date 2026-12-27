import { useForm } from "@tanstack/react-form";
import { z } from "zod";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { defaultFormOptions, resetFormAfterSave, submitForm } from "@/lib/form";
import { Permission, UserRole } from "@/gql/graphql";
import { useFormChanges, useSyncFormChanges } from "@/hooks/use-form-changes";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import { FieldError } from "@/components/thread-ui/field/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout";
import { useAbility } from "@/contexts/ability-context";
import { PermissionCheckboxGroup } from "@/components/permission-checkbox-group";
import { RoleCheckboxGroup } from "@/components/role-checkbox-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { graphql } from "@/gql";
import { getPermissionOptions } from "@/lib/permissions";
import { createAbilitySubject } from "@/lib/ability";
import { SubmitButton } from "@/components/form/submit-button";
import type { UserFormProps } from "./user-operations.js";
import type { GetUserFromUserRouteQuery } from "@/gql/graphql";

const USER_PERMISSIONS_SET_FROM_USER_ROUTE = graphql(`
  mutation userPermissionsSetFromUserRoute(
    $id: ID!
    $input: UserPermissionsSetInput!
  ) {
    userPermissionsSet(id: $id, input: $input) {
      id
    }
  }
`);

const USER_ROLES_SET_FROM_USER_ROUTE = graphql(`
  mutation userRolesSetFromUserRoute($id: ID!, $input: UserRolesSetInput!) {
    userRolesSet(id: $id, input: $input) {
      id
    }
  }
`);

export function UserAccess({
  user,
  run,
  userRoles,
  userPermissions,
}: UserFormProps &
  Pick<GetUserFromUserRouteQuery, "userRoles" | "userPermissions">) {
  const { t } = useTranslation();
  const ability = useAbility();
  const userSubject = createAbilitySubject("User", user);
  const [userPermissionsSet] = useMutation(
    USER_PERMISSIONS_SET_FROM_USER_ROUTE,
  );
  const [userRolesSet] = useMutation(USER_ROLES_SET_FROM_USER_ROUTE);
  const canSetRoles = ability.can("set-roles", userSubject);
  const canSetPermissions = ability.can("set-permissions", userSubject);
  const canGrantRoles = (roles: Array<UserRole>) =>
    roles.length > 0 &&
    roles.every((role) =>
      userRoles?.some((option) => option.role === role && option.grantable),
    );
  const canGrantPermissions = (permissions: Array<Permission>) =>
    permissions.every((permission) =>
      userPermissions?.some(
        (option) => option.permission === permission && option.grantable,
      ),
    );

  const roleChanges = useFormChanges(
    { roles: user.roles },
    { revision: user.updatedAt, setFields: ["roles"] },
  );
  const rolesForm = useForm({
    ...defaultFormOptions,
    defaultValues: roleChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        roles: z
          .array(z.enum(UserRole))
          .refine(canGrantRoles, t("admin:user.roles.invalid")),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSetRoles || !canGrantRoles(value.roles)) return;
      if (!roleChanges.getChanges(value).roles) return;
      const error = await run(
        () => userRolesSet({ variables: { id: user.id, input: value } }),
        t("admin:user.roles.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else {
        roleChanges.accept(value);
        resetFormAfterSave(formApi, value);
      }
    },
  });
  useSyncFormChanges(rolesForm, roleChanges);
  const permissionChanges = useFormChanges(
    { permissions: user.permissions },
    { revision: user.updatedAt, setFields: ["permissions"] },
  );
  const permissionsForm = useForm({
    ...defaultFormOptions,
    defaultValues: permissionChanges.defaultValues,
    validators: {
      onDynamic: z.object({
        permissions: z
          .array(z.enum(Permission))
          .refine(canGrantPermissions, t("admin:user.permissions.invalid")),
      }),
    },

    onSubmit: async ({ value, formApi }) => {
      if (!canSetPermissions || !canGrantPermissions(value.permissions)) return;
      if (!permissionChanges.getChanges(value).permissions) return;
      const error = await run(
        () => userPermissionsSet({ variables: { id: user.id, input: value } }),
        t("admin:user.permissions.success"),
      );
      if (error) formApi.setErrorMap({ onSubmit: { form: error, fields: {} } });
      else {
        permissionChanges.accept(value);
        resetFormAfterSave(formApi, value);
      }
    },
  });
  useSyncFormChanges(permissionsForm, permissionChanges);
  return (
    <>
      {" "}
      <PageLayoutSection>
        <Card>
          <CardHeader>
            <CardTitle>{t("admin:user.roles.title")}</CardTitle>
            <CardDescription>
              {t("admin:user.roles.description")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              id="admin-user-roles-form"
              noValidate
              onSubmit={(event) => {
                void submitForm(event, rolesForm);
              }}
            >
              <FormLayout>
                <FormLayoutItem>
                  <rolesForm.Field name="roles">
                    {(field) => (
                      <>
                        <RoleCheckboxGroup
                          label={t("admin:user.roles.label")}
                          options={userRoles ?? []}
                          value={field.state.value}
                          disabled={!canSetRoles}
                          onValueChange={field.handleChange}
                        />
                        <FieldError>
                          {getFormErrorMessage(field.state.meta.errors)}
                        </FieldError>
                      </>
                    )}
                  </rolesForm.Field>
                </FormLayoutItem>
                <rolesForm.Subscribe
                  selector={(state) => getFormErrorMessage(state.errors)}
                >
                  {(error) =>
                    error ? (
                      <FormLayoutItem>
                        <FieldError>{error}</FieldError>
                      </FormLayoutItem>
                    ) : null
                  }
                </rolesForm.Subscribe>
              </FormLayout>
            </form>
          </CardContent>
          <CardFooter>
            <SubmitButton
              formApi={rolesForm}
              disabled={!canSetRoles}
              form="admin-user-roles-form"
            >
              {t("action.save")}
            </SubmitButton>
          </CardFooter>
        </Card>
      </PageLayoutSection>
      <PageLayoutSection>
        <Card>
          <CardHeader>
            <CardTitle>{t("admin:user.permissions.title")}</CardTitle>
            <CardDescription>
              {t("admin:user.permissions.description")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              id="admin-user-permissions-form"
              noValidate
              onSubmit={(event) => {
                void submitForm(event, permissionsForm);
              }}
            >
              <FormLayout>
                <FormLayoutItem>
                  <permissionsForm.Field name="permissions">
                    {(field) => (
                      <>
                        <PermissionCheckboxGroup
                          options={getPermissionOptions(userPermissions ?? [])}
                          value={field.state.value}
                          disabled={!canSetPermissions}
                          onChange={field.handleChange}
                        />
                        <FieldError>
                          {getFormErrorMessage(field.state.meta.errors)}
                        </FieldError>
                      </>
                    )}
                  </permissionsForm.Field>
                </FormLayoutItem>
                <permissionsForm.Subscribe
                  selector={(state) => getFormErrorMessage(state.errors)}
                >
                  {(error) =>
                    error ? (
                      <FormLayoutItem>
                        <FieldError>{error}</FieldError>
                      </FormLayoutItem>
                    ) : null
                  }
                </permissionsForm.Subscribe>
              </FormLayout>
            </form>
          </CardContent>
          <CardFooter>
            <SubmitButton
              formApi={permissionsForm}
              disabled={!canSetPermissions}
              form="admin-user-permissions-form"
            >
              {t("action.save")}
            </SubmitButton>
          </CardFooter>
        </Card>
      </PageLayoutSection>
    </>
  );
}
