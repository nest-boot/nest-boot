import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button";
import type { Dispatch, SetStateAction } from "react";

type Cursors = Array<string | null>;

export function ConnectionNavigation({
  cursors,
  setCursors,
  pageInfo,
}: {
  cursors: Cursors;
  setCursors: Dispatch<SetStateAction<Cursors>>;
  pageInfo: { hasNextPage: boolean; endCursor?: string | null };
}) {
  const { t } = useTranslation("project");
  const next = pageInfo.hasNextPage ? pageInfo.endCursor : null;

  return (
    <div className="flex gap-2">
      {cursors.length > 1 && (
        <Button
          variant="outline"
          onClick={() => setCursors(cursors.slice(0, -1))}
        >
          {t("previous")}
        </Button>
      )}
      {next && (
        <Button
          variant="outline"
          onClick={() => setCursors([...cursors, next])}
        >
          {t("next")}
        </Button>
      )}
    </div>
  );
}
