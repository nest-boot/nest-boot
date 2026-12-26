import { CombinedGraphQLErrors } from "@apollo/client";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function QueryLoading() {
  const { t } = useTranslation();
  return <p role="status">{t("common:query.loading")}</p>;
}

export function QueryReadError({
  retry,
  title,
}: {
  title?: string;
  retry: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  return (
    <Alert variant="destructive">
      <AlertTitle>{title ?? t("common:query.failed")}</AlertTitle>
      <AlertDescription>
        <Button
          variant="outline"
          onClick={() => void retry().catch(() => undefined)}
        >
          {t("common:action.retry")}
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export function ListReadError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  if (
    CombinedGraphQLErrors.is(error) &&
    error.errors.length > 0 &&
    error.errors.every(
      ({ extensions }) => extensions?.code === "BAD_USER_INPUT",
    )
  ) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t("common:query.invalid_input")}</AlertTitle>
      </Alert>
    );
  }
  return <QueryReadError retry={retry} />;
}
