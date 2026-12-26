import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { formatCalendarDate } from "@/lib/workspace-date.js";
import { useCycles } from "./use-cycles.js";

export function useCycleOptions() {
  const { t, i18n } = useTranslation("cycle");
  const { data, loading, error, fetchMore } = useCycles();
  const [loadFailed, setLoadFailed] = useState(false);
  const schedule = data?.currentWorkspace;
  const periods = schedule?.cycles.edges.map(({ node }) => node) ?? [];
  const option = (
    cycle: Pick<
      (typeof periods)[number],
      "id" | "name" | "number" | "startDate"
    >,
  ) => ({
    value: cycle.id,
    label: cycle.name
      ? t("named_choice", {
          number: cycle.number,
          name: cycle.name,
          start: formatCalendarDate(cycle.startDate, i18n.resolvedLanguage),
        })
      : t("choice", {
          number: cycle.number,
          start: formatCalendarDate(cycle.startDate, i18n.resolvedLanguage),
        }),
  });
  const cursor = schedule?.cycles.pageInfo.hasNextPage
    ? schedule.cycles.pageInfo.endCursor
    : null;
  async function loadEarlier(after: string) {
    setLoadFailed(false);
    try {
      await fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => {
          const earlier = fetchMoreResult.currentWorkspace;
          const current = previous.currentWorkspace;
          if (!earlier || !current || earlier.id !== current.id)
            return previous;
          return {
            currentWorkspace: {
              ...earlier,
              cycles: {
                ...earlier.cycles,
                edges: [...current.cycles.edges, ...earlier.cycles.edges],
              },
            },
          };
        },
      });
    } catch {
      setLoadFailed(true);
    }
  }

  const controls = (
    <>
      {cursor && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void loadEarlier(cursor)}
        >
          {t("load_earlier")}
        </Button>
      )}
      {(error || loadFailed) && <p role="alert">{t("load_failed")}</p>}
    </>
  );
  return { schedule, periods, option, loading, controls };
}
