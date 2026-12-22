import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";
import { formatCalendarDate } from "@/lib/workspace-date";
import { useWorkspaceToday } from "../hooks/use-workspace-today";
import { useCycles } from "./use-cycles";

export function CycleSelect({
  current,
  value,
  onChange,
  filter = false,
  disabled,
}: {
  current?: { id: string; number: number } | null;
  value?: string | null;
  onChange: (id: string | null) => void;
  filter?: boolean;
  disabled?: boolean;
}) {
  const { t, i18n } = useTranslation("cycle");
  const { data, loading, error, fetchMore } = useCycles();
  const [loadFailed, setLoadFailed] = useState(false);
  const today = useWorkspaceToday();
  if (error) return <p role="alert">{t("load_failed")}</p>;
  if (!data?.cycles.edges.length) return null;
  const options = data.cycles.edges
    .map(({ node }) => node)
    .filter((cycle) => filter || (!cycle.closedAt && cycle.endDate >= today))
    .map((cycle) => ({
      value: cycle.id,
      label: t("choice", {
        number: cycle.number,
        start: formatCalendarDate(cycle.startDate, i18n.resolvedLanguage),
      }),
    }));
  if (current && !options.some((option) => option.value === current.id)) {
    options.push({
      value: current.id,
      label: t("number", { number: current.number }),
    });
  }

  const next = data.cycles.pageInfo.hasNextPage
    ? data.cycles.pageInfo.endCursor
    : null;
  async function loadEarlier(after: string) {
    setLoadFailed(false);
    try {
      await fetchMore({
        variables: { after },
        updateQuery: (previous, { fetchMoreResult }) => ({
          cycles: {
            ...fetchMoreResult.cycles,
            edges: [...previous.cycles.edges, ...fetchMoreResult.cycles.edges],
          },
        }),
      });
    } catch {
      setLoadFailed(true);
    }
  }
  return (
    <>
      <Select<string>
        className="w-auto min-w-40"
        label={filter ? t("filter") : t("field")}
        disabled={loading || disabled}
        items={[
          ...(filter ? [{ value: "all", label: t("all") }] : []),
          { value: "none", label: t("none") },
          ...options,
        ]}
        value={
          filter
            ? (value ?? "all")
            : ((value === undefined ? current?.id : value) ?? "none")
        }
        onValueChange={(id) => {
          if (id) onChange(id === (filter ? "all" : "none") ? null : id);
        }}
      />
      {filter && next && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void loadEarlier(next)}
        >
          {t("load_earlier")}
        </Button>
      )}
      {loadFailed && <p role="alert">{t("load_failed")}</p>}
    </>
  );
}
