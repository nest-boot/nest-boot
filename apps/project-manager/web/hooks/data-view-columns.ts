import type {
  DataFilterColumnsProps,
  DataFilterSelectOption,
} from "@/components/thread-ui/data-filter/index.js";
import type { DataTableProps } from "@/components/thread-ui/data-table/index.js";

export interface ColumnChoice {
  id: string;
  label: string;
  options: Array<DataFilterSelectOption>;
  /** The selected option is stored in place of the column ID. */
  value: string;
}

export function columnDefaults<Row extends object>(
  columns: DataTableProps<Row>["columns"],
  choice?: ColumnChoice,
) {
  return columns.flatMap(({ id, hidden, listSlot }) =>
    id && !hidden && listSlot !== "title" && id !== choice?.id ? [id] : [],
  );
}

export function dataViewColumns<Row extends object>(
  columns: DataTableProps<Row>["columns"],
  selected: Array<string> | undefined,
  change: (ids: Array<string>) => void,
  choice?: ColumnChoice,
) {
  const defaults = columnDefaults(columns, choice);
  const available = choice ? [...defaults, choice.id] : defaults;
  const visible = (selected ?? defaults).map((id) =>
    choice && id === choice.value ? choice.id : id,
  );
  const ordered = visible.filter((id) => available.includes(id));
  const byId = new Map(columns.map((column) => [column.id, column]));
  const fixed = columns.filter(
    ({ id, listSlot, hidden }) => !hidden && (!id || listSlot === "title"),
  );
  const displayed = ordered.flatMap((id) => {
    const column = byId.get(id);
    return column && !column.hidden ? [column] : [];
  });

  // Hidden controls stay in the same slots while visible columns move.
  let index = 0;
  const ids = available.map((id) =>
    visible.includes(id) ? ordered[index++] : id,
  );
  function commit(next: Array<string>, option = choice?.value) {
    change(next.map((id) => (option && id === choice?.id ? option : id)));
  }
  function toggle(id: string, show: boolean) {
    if (!show) return visible.filter((key) => key !== id);
    if (visible.includes(id)) return visible;
    const next = ids
      .slice(ids.indexOf(id) + 1)
      .find((key) => visible.includes(key));
    const result = visible.slice();
    result.splice(next ? visible.indexOf(next) : visible.length, 0, id);
    return result;
  }

  const controls: DataFilterColumnsProps = {
    defaultValue: defaults,
    items: ids.map((id) => {
      if (id === choice?.id)
        return {
          ...choice,
          onChange: (option: string) => commit(toggle(id, !!option), option),
        };
      const header = byId.get(id)?.header;
      return {
        id,
        label: typeof header === "string" ? header : id,
        visible: visible.includes(id),
        onChange: (show: boolean) => commit(toggle(id, show)),
      };
    }),
    onReorder(id, target) {
      const from = visible.indexOf(id);
      const to = visible.indexOf(target);
      if (from < 0 || to < 0 || from === to) return;
      const next = visible.slice();
      next.splice(from, 1);
      next.splice(to, 0, id);
      commit(next);
    },
  };
  return {
    controls,
    visibleColumns: ordered,
    columns: [...fixed, ...displayed],
  };
}
