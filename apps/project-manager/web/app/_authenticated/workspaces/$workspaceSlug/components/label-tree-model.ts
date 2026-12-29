import { getDataFilterCondition } from "@/components/thread-ui/data-filter/utils/index.js";
import type { DataFilterValue } from "@/components/thread-ui/data-filter/index.js";
import type { Label } from "../hooks/use-label-catalog.js";

export function labelBranches(
  labels: Array<Label>,
  view: DataFilterValue,
  locale: string,
) {
  const term = view.query.trim().toLocaleLowerCase(locale);
  const groups = getDataFilterCondition(view.filter.group).value;
  const states = getDataFilterCondition(view.filter.state).value;
  const order = view.orderBy;
  const collator = new Intl.Collator(locale, {
    numeric: true,
    sensitivity: "base",
  });
  function compare(a: Label, b: Label) {
    const diff =
      order?.field === "CREATED_AT"
        ? (a.createdAt ?? "").localeCompare(b.createdAt ?? "")
        : 0;
    return (
      (diff || collator.compare(a.name, b.name)) *
      (order?.direction === "DESC" ? -1 : 1)
    );
  }
  function matches(node: Label) {
    const group = node.isGroup ? node.id : (node.parent?.id ?? "none");
    return (
      (!Array.isArray(groups) || groups.includes(group)) &&
      (!Array.isArray(states) ||
        states.includes(node.retiredAt ? "archived" : "active")) &&
      (!term ||
        [node.name, node.parent?.name].some((name) =>
          name?.toLocaleLowerCase(locale).includes(term),
        ))
    );
  }

  // Build branches after the catalog has joined all cursor pages. A match
  // on a child keeps its parent as context, never its unrelated siblings.
  const children = new Map<string, Array<Label>>();
  for (const label of labels) {
    if (!label.parent || !matches(label)) continue;
    const branch = children.get(label.parent.id) ?? [];
    branch.push(label);
    children.set(label.parent.id, branch);
  }
  return labels
    .filter((node) => !node.parent && (matches(node) || children.has(node.id)))
    .sort(compare)
    .map((node) => ({
      node,
      children: (children.get(node.id) ?? []).sort(compare),
    }));
}
