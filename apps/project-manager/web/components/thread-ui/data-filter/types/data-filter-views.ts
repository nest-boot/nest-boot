import type { DataFilterValue } from "./data-filter-value.js";

export interface DataFilterViewPreset {
  id: string;
  name: string;
  value: DataFilterValue;
  disabled?: boolean;
}

export interface DataFilterView extends DataFilterViewPreset {
  readOnly?: boolean;
  shared?: boolean;
}

type Result = void | Promise<void>;

export interface DataFilterViews {
  /** Read-only views shown first. Presets take precedence on ID conflicts. */
  presets?: ReadonlyArray<DataFilterViewPreset>;
  /** Saved views, including read-only views shared by other users. */
  items: ReadonlyArray<DataFilterView>;
  selectedId: string;
  /** Read-only equality tags for the current scope, outside editable filter fields. */
  fixedFilters?: ReadonlyArray<{ label: string; value: string }>;
  disabled?: boolean;
  maxNameLength?: number;
  /** Clear the search and visible filters, retaining collapsed view conditions. */
  onClear?: (retained: DataFilterValue["filter"]) => void;
  /** Apply both the id and the complete value together, including on reset. */
  onSelect: (view: DataFilterView) => void;
  /** Persist the new view and select it. Reject writes to keep the dialog open. */
  onCreate?: (name: string, value: DataFilterValue) => Result;
  onUpdate?: (id: string, value: DataFilterValue) => Result;
  onRename?: (id: string, name: string) => Result;
  onDelete?: (id: string) => Result;
  onShare?: (id: string, shared: boolean) => Result;
}
