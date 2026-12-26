import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button";
import type { Dispatch, SetStateAction } from "react";

type Cursors = Array<string | null>;

type ConnectionProps = {
  cursors: Cursors;
  setCursors: Dispatch<SetStateAction<Cursors>>;
  pageInfo: { hasNextPage: boolean; endCursor?: string | null };
};

export function connectionPagination({
  cursors,
  setCursors,
  pageInfo,
}: ConnectionProps) {
  const next = pageInfo.hasNextPage ? pageInfo.endCursor : null;
  if (!next && cursors.length === 1) return undefined;
  return {
    hasPreviousPage: cursors.length > 1,
    hasNextPage: !!next,
    onPreviousPage: () => setCursors(cursors.slice(0, -1)),
    onNextPage: () => {
      if (next) setCursors([...cursors, next]);
    },
  };
}

export function ConnectionNavigation(props: ConnectionProps) {
  const { t } = useTranslation("common");
  const pagination = connectionPagination(props);
  if (!pagination) return null;
  return (
    <div className="flex gap-2">
      {pagination.hasPreviousPage && (
        <Button variant="outline" onClick={pagination.onPreviousPage}>
          {t("pagination.previous")}
        </Button>
      )}
      {pagination.hasNextPage && (
        <Button variant="outline" onClick={pagination.onNextPage}>
          {t("pagination.next")}
        </Button>
      )}
    </div>
  );
}
