import { useState } from "react";
import type { DataFilterView, DataFilterViews } from "./types/index.js";

export interface ResolvedDataFilterViews extends Omit<
  DataFilterViews,
  "presets"
> {
  selected?: DataFilterView;
  providerKey: string;
}

export function useDataFilterViews(
  views?: DataFilterViews,
): ResolvedDataFilterViews | undefined {
  const [revision, setRevision] = useState(0);
  if (!views) return;

  const { presets, items, onSelect, ...options } = views;
  const byId = new Map<string, DataFilterView>();
  for (const preset of presets ?? []) {
    byId.set(preset.id, { ...preset, readOnly: true });
  }
  for (const item of items) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }

  return {
    ...options,
    items: Array.from(byId.values()),
    selected: byId.get(views.selectedId),
    providerKey: JSON.stringify([views.selectedId, revision]),
    onSelect(next) {
      // Reset uncontrolled drafts even when the selected ID stays the same.
      if (next.id === views.selectedId) setRevision((current) => current + 1);
      onSelect(next);
    },
  };
}
