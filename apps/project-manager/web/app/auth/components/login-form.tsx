import { useId, useMemo, useState } from "react";
import { useForm, useSelector } from "@tanstack/react-form";
import { useApolloClient, useMutation, useQuery } from "@apollo/client/react";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogIn, ShieldCheck, UserPlus } from "lucide-react";
import { t } from "i18next";
import { Trans, useTranslation } from "react-i18next";
import { z } from "zod";
import { twMerge } from "tailwind-variants";
import { defaultFormOptions, handleFieldBlur, submitForm } from "@/lib/form";
import { createExistingPasswordSchema } from "@/lib/password-schema";
import { usePasswordPolicy } from "@/hooks/use-password-policy";
import { getFormErrorMessage } from "@/lib/form-errors";
import { FormLayout, FormLayoutItem } from "@/components/thread-ui/form-layout";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldSeparator,
} from "@/components/thread-ui/field/index.js";
import { Spinner } from "@/components/thread-ui/spinner";
import { toast } from "@/components/thread-ui/toast";

import { Button } from "@/components/thread-ui/button";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/thread-ui/tabs/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import {
  createEmailVerificationCallbackUrl,
  createEmailVerificationPagePath,
  resolvePostAuthPath,
} from "@/lib/auth-redirect";
import { graphql } from "@/gql";
import { SubmitButton } from "@/components/form/submit-button";
import { Input } from "@/components/thread-ui/input";
import type { ComponentProps } from "react";

const AUTH_SIGN_IN_FROM_LOGIN_FORM = graphql(`
  mutation authSignInFromLoginForm($input: AuthSignInInput!) {
    authSignIn(input: $input) {
      user {
        id
      }
    }
  }
`);

const AUTH_SIGN_UP_FROM_LOGIN_FORM = graphql(`
  mutation authSignUpFromLoginForm($input: AuthSignUpInput!) {
    authSignUp(input: $input) {
      id
    }
  }
`);

const GET_SOCIAL_PROVIDERS_FROM_LOGIN_FORM = graphql(`
  query getSocialProvidersFromLoginForm {
    authEmailPasswordEnabled
    socialProviders {
      id
      name
    }
  }
`);

const AUTH_SOCIAL_SIGN_IN_FROM_LOGIN_FORM = graphql(`
  mutation authSocialSignInFromLoginForm($input: AuthSocialSignInInput!) {
    authSocialSignIn(input: $input) {
      redirect
      url
    }
  }
`);

const WORKSPACE_INVITATION_ID_KEY = "invitation_id";

type AuthMode = "login" | "register";

export function LoginForm({
  className,
  mode,
  redirect,
  ...props
}: Omit<ComponentProps<"div">, "ref"> & {
  mode: AuthMode;
  redirect?: string;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const apolloClient = useApolloClient();
  const navigate = useNavigate();
  const [authSignIn] = useMutation(AUTH_SIGN_IN_FROM_LOGIN_FORM);
  const [authSignUp] = useMutation(AUTH_SIGN_UP_FROM_LOGIN_FORM);
  const [authSocialSignIn] = useMutation(AUTH_SOCIAL_SIGN_IN_FROM_LOGIN_FORM);
  const {
    data: socialProviderData,
    error: providerError,
    refetch,
  } = useQuery(GET_SOCIAL_PROVIDERS_FROM_LOGIN_FORM);
  const [socialProviderId, setSocialProviderId] = useState<string>();
  const emailEnabled = socialProviderData?.authEmailPasswordEnabled;
  const socialProviders = socialProviderData?.socialProviders ?? [];
  const submitLabel = useMemo(
    () =>
      mode === "login"
        ? t("auth:form.login_submit")
        : t("auth:form.register_submit"),
    [mode, t],
  );

  const handleSocialLogin = async (provider: { id: string; name: string }) => {
    form.setErrorMap({ onSubmit: undefined });
    setSocialProviderId(provider.id);

    try {
      const callbackURL = new URL(
        resolvePostAuthUrl(redirect),
        window.location.origin,
      ).toString();
      const errorCallbackURL = new URL(
        mode === "register" ? "/auth/register" : "/auth/login",
        window.location.origin,
      );
      if (redirect) errorCallbackURL.searchParams.set("redirect", redirect);

      const result = await authSocialSignIn({
        variables: {
          input: {
            callbackURL,
            errorCallbackURL: errorCallbackURL.toString(),
            newUserCallbackURL: callbackURL,
            provider: provider.id,
            requestSignUp: mode === "register" ? true : undefined,
          },
        },
      });
      const url = result.data?.authSocialSignIn.url;
      if (!url) throw new Error(t("auth:form.auth_failed"));

      window.location.assign(url);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : t("auth:form.auth_failed");
      form.setErrorMap({ onSubmit: { form: message, fields: {} } });
      toast.add({ type: "error", title: message });
      setSocialProviderId(undefined);
    }
  };

  const { passwordSchema } = usePasswordPolicy(
    mode === "login" || !emailEnabled,
  );
  const schema =
    mode === "login"
      ? createLoginSchema()
      : createRegisterSchema(createLoginSchema(), passwordSchema);
  const form = useForm({
    ...defaultFormOptions,
    defaultValues: { email: "", name: "", password: "", rememberMe: true },
    validators: { onDynamic: schema },

    onSubmit: async ({ value, formApi }) => {
      try {
        if (mode === "login") {
          const input = createLoginSchema().parse(value);
          const result = await authSignIn({
            variables: {
              input: {
                email: input.email,
                password: input.password,
                rememberMe: input.rememberMe,
              },
            },
          });

          if (!result.data?.authSignIn.user.id) {
            throw new Error(t("auth:form.auth_failed"));
          }
        } else {
          const input = createRegisterSchema(
            createLoginSchema(),
            passwordSchema,
          ).parse(value);
          const postAuthPath = resolvePostAuthUrl(redirect);
          const result = await authSignUp({
            variables: {
              input: {
                callbackURL: createEmailVerificationCallbackUrl(
                  window.location.origin,
                  postAuthPath,
                ),
                email: input.email,
                name: input.name,
                password: input.password,
              },
            },
          });

          if (!result.data?.authSignUp.id) {
            throw new Error(t("auth:form.auth_failed"));
          }

          await apolloClient.clearStore();
          window.location.assign(
            createEmailVerificationPagePath(input.email, postAuthPath),
          );
          return;
        }

        await apolloClient.clearStore();
        toast.add({
          type: "success",
          title:
            mode === "login"
              ? t("auth:form.login_success")
              : t("auth:form.register_success"),
        });
        window.location.assign(resolvePostAuthUrl(redirect));
      } catch (error) {
        const message =
          error instanceof Error ? error.message : t("auth:form.auth_failed");

        formApi.setErrorMap({ onSubmit: { form: message, fields: {} } });
        toast.add({ type: "error", title: message });
      }
    },
  });
  const loading = useSelector(form.store, (state) => state.isSubmitting);
  const formError = useSelector(form.store, (state) =>
    getFormErrorMessage(state.errors),
  );

  return (
    <div className={twMerge("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle>{t("auth:welcome_back")}</CardTitle>
          {emailEnabled && (
            <CardDescription>
              {t("auth:email_auth_description")}
            </CardDescription>
          )}
        </CardHeader>
        {emailEnabled && (
          <CardContent>
            <Tabs
              value={mode}
              onValueChange={(value) =>
                navigate({
                  to: value === "register" ? "/auth/register" : "/auth/login",
                  search: redirect ? { redirect } : {},
                })
              }
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">
                  <LogIn />
                  {t("auth:form.login_tab")}
                </TabsTrigger>
                <TabsTrigger value="register">
                  <UserPlus />
                  {t("auth:form.register_tab")}
                </TabsTrigger>
              </TabsList>

              <form
                noValidate
                id={formId}
                onSubmit={(event) => {
                  void submitForm(event, form);
                }}
                className="mt-6"
              >
                <FormLayout>
                  {mode === "register" && (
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
                            autoComplete="name"
                            label={t("common:field.person_name")}
                            placeholder={t("auth:form.name.placeholder")}
                          />
                        )}
                      </form.Field>
                    </FormLayoutItem>
                  )}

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
                          id="email"
                          type="email"
                          autoComplete="email"
                          label={t("common:field.email")}
                          placeholder={t("auth:form.email.placeholder")}
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>

                  <FormLayoutItem>
                    <form.Field name="password">
                      {(field) => (
                        <Input
                          name={field.name}
                          value={field.state.value}
                          onChange={(event) =>
                            field.handleChange(event.target.value)
                          }
                          onBlur={() => handleFieldBlur(field)}
                          error={getFormErrorMessage(field.state.meta.errors)}
                          id="password"
                          type="password"
                          autoComplete={
                            mode === "login"
                              ? "current-password"
                              : "new-password"
                          }
                          label={t("auth:form.password.label")}
                          placeholder={t("auth:form.password.placeholder")}
                        />
                      )}
                    </form.Field>
                  </FormLayoutItem>

                  {mode === "login" && (
                    <FormLayoutItem>
                      <div className="flex items-center justify-between gap-4 text-sm">
                        <div>
                          <Field orientation="horizontal">
                            <form.Field name="rememberMe">
                              {(field) => (
                                <Checkbox
                                  id="remember-me"
                                  checked={field.state.value}
                                  onCheckedChange={field.handleChange}
                                />
                              )}
                            </form.Field>
                            <FieldLabel htmlFor="remember-me">
                              {t("auth:form.remember_me")}
                            </FieldLabel>
                          </Field>
                        </div>

                        <Link
                          to="/auth/forgot-password"
                          className="text-primary underline-offset-4 hover:underline"
                        >
                          {t("auth:form.forgot_password")}
                        </Link>
                      </div>
                    </FormLayoutItem>
                  )}

                  {formError && (
                    <FormLayoutItem>
                      <FieldError>{formError}</FieldError>
                    </FormLayoutItem>
                  )}
                </FormLayout>
              </form>
            </Tabs>
          </CardContent>
        )}
        <CardFooter>
          <FormLayout className="w-full">
            {!socialProviderData &&
              (providerError ? (
                <FormLayoutItem>
                  <FieldError>{t("auth:form.auth_failed")}</FieldError>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void refetch()}
                  >
                    {t("common:action.retry")}
                  </Button>
                </FormLayoutItem>
              ) : (
                <Spinner className="mx-auto" />
              ))}
            {emailEnabled === false && socialProviders.length === 0 && (
              <FieldDescription className="text-center">
                {t("auth:form.no_login_methods")}
              </FieldDescription>
            )}
            {emailEnabled && (
              <FormLayoutItem>
                <SubmitButton formApi={form} form={formId} className="w-full">
                  {mode === "login" ? <LogIn /> : <UserPlus />}
                  {submitLabel}
                </SubmitButton>
              </FormLayoutItem>
            )}
            {!emailEnabled && formError && <FieldError>{formError}</FieldError>}
            {emailEnabled && socialProviders.length > 0 && (
              <FormLayoutItem>
                <FieldSeparator>{t("auth:form.or")}</FieldSeparator>
              </FormLayoutItem>
            )}

            {socialProviders.map((provider) => (
              <FormLayoutItem key={provider.id}>
                <Button
                  className="w-full"
                  variant="outline"
                  type="button"
                  onClick={() => handleSocialLogin(provider)}
                  disabled={loading || socialProviderId !== undefined}
                  loading={socialProviderId === provider.id}
                >
                  <ShieldCheck />
                  {provider.id === "oidc" && provider.name === "SSO"
                    ? t("auth:continue_with_sso")
                    : t("auth:continue_with_provider", {
                        provider: provider.name,
                      })}
                </Button>
              </FormLayoutItem>
            ))}
          </FormLayout>
        </CardFooter>
      </Card>
      <div className="px-6">
        <FieldDescription className="text-center">
          <Trans
            i18nKey="auth:agreement"
            components={{ terms: <a href="#" />, privacy: <a href="#" /> }}
          />
        </FieldDescription>
      </div>
    </div>
  );
}

function createLoginSchema() {
  return z.object({
    name: z.string(),
    email: z
      .string()
      .trim()
      .email(t("common:validation.email_invalid"))
      .max(255, t("common:validation.email_invalid")),
    password: createExistingPasswordSchema(),
    rememberMe: z.boolean(),
  });
}

function createRegisterSchema(
  loginSchema: ReturnType<typeof createLoginSchema>,
  passwordSchema: z.ZodType<string, string>,
) {
  return loginSchema.extend({
    password: passwordSchema,
    name: z
      .string()
      .trim()
      .min(1, t("auth:form.name.required"))
      .max(255, t("common:validation.max_length", { max: 255 })),
  });
}

function resolvePostAuthUrl(redirect?: string, invitationId?: string | null) {
  const storedWorkspaceInvitationId =
    invitationId ??
    (typeof window !== "undefined"
      ? localStorage.getItem(WORKSPACE_INVITATION_ID_KEY)
      : null);

  return resolvePostAuthPath(
    redirect,
    typeof window === "undefined" ? "http://localhost" : window.location.origin,
    storedWorkspaceInvitationId,
  );
}
