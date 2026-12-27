import { useState } from "react";
import { useMutation } from "@apollo/client/react";
import { createFileRoute } from "@tanstack/react-router";
import { CircleCheck, CircleX, MailCheck, RotateCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import {
  FieldDescription,
  FieldError,
} from "@/components/thread-ui/field/index.js";
import { Button } from "@/components/thread-ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { graphql } from "@/gql";
import { createEmailVerificationCallbackUrl } from "@/lib/auth-redirect";
import { AuthPageShell } from "../components/auth-page-shell";

const AUTH_VERIFICATION_EMAIL_SEND_FROM_VERIFY_EMAIL = graphql(`
  mutation authVerificationEmailSendFromVerifyEmail(
    $input: AuthVerificationEmailSendInput!
  ) {
    authVerificationEmailSend(input: $input)
  }
`);

export const Route = createFileRoute("/auth/verify-email/")({
  component: VerifyEmailComponent,
  validateSearch: z.object({
    email: z.string().optional(),
    error: z.string().optional(),
    redirect: z.string().optional(),
    verified: z.union([z.literal(true), z.literal("true")]).optional(),
  }),
});

function VerifyEmailComponent() {
  const { t } = useTranslation();
  const search = Route.useSearch();
  const [authVerificationEmailSend] = useMutation(
    AUTH_VERIFICATION_EMAIL_SEND_FROM_VERIFY_EMAIL,
  );
  const [error, setError] = useState<string>();
  const [resent, setResent] = useState(false);
  const [loading, setLoading] = useState(false);
  const redirect = normalizeRedirect(search.redirect);
  const loginUrl = `/auth/login?${new URLSearchParams({ redirect }).toString()}`;
  const invalid = Boolean(search.error);
  const verified = Boolean(search.verified && !invalid);

  const resend = async () => {
    if (!search.email) return;

    setError(undefined);
    setLoading(true);
    try {
      const result = await authVerificationEmailSend({
        variables: {
          input: {
            callbackURL: createEmailVerificationCallbackUrl(
              window.location.origin,
              redirect,
            ),
            email: search.email,
          },
        },
      });

      if (!result.data?.authVerificationEmailSend) {
        throw new Error(t("auth:email_verification.resend_failed"));
      }
      setResent(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("auth:email_verification.resend_failed"),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthPageShell>
      <Card>
        <CardHeader className="text-center">
          <div className="mb-2 flex justify-center">
            {invalid ? (
              <CircleX className="text-destructive size-10" />
            ) : verified ? (
              <CircleCheck className="text-primary size-10" />
            ) : (
              <MailCheck className="text-primary size-10" />
            )}
          </div>
          <CardTitle>
            {invalid
              ? t("auth:email_verification.invalid_title")
              : verified
                ? t("auth:email_verification.verified_title")
                : t("auth:email_verification.pending_title")}
          </CardTitle>
          <CardDescription>
            {invalid
              ? t("auth:email_verification.invalid_description")
              : verified
                ? t("auth:email_verification.verified_description")
                : t("auth:email_verification.pending_description", {
                    email: search.email,
                  })}
          </CardDescription>
        </CardHeader>
        {(resent || error) && (
          <CardContent>
            <div className="flex flex-col gap-4">
              {resent && (
                <FieldDescription className="text-center">
                  {t("auth:email_verification.resent")}
                </FieldDescription>
              )}
              {error && (
                <FieldError className="text-center">{error}</FieldError>
              )}
            </div>
          </CardContent>
        )}
        <CardFooter>
          {verified ? (
            <Button className="w-full" render={<a href={loginUrl} />}>
              {t("auth:email_verification.sign_in")}
            </Button>
          ) : search.email ? (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={resend}
              loading={loading}
            >
              <RotateCw />
              {t("auth:email_verification.resend")}
            </Button>
          ) : (
            <Button
              className="w-full"
              variant="outline"
              render={<a href={loginUrl} />}
            >
              {t("auth:email_verification.back_to_sign_in")}
            </Button>
          )}
        </CardFooter>
      </Card>
    </AuthPageShell>
  );
}

function normalizeRedirect(redirect?: string): string {
  if (redirect?.startsWith("/") && !redirect.startsWith("//")) return redirect;
  return "/workspaces";
}
