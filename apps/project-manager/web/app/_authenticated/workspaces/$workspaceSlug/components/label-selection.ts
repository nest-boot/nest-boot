import type { Label } from "../hooks/use-label-catalog.js";

export function labelChanges(initial: Array<Label>, selected: Array<Label>) {
  const before = new Set(initial.map((label) => label.id));
  const after = new Set(selected.map((label) => label.id));
  return {
    labelIdsToAdd: [...after].filter((id) => !before.has(id)),
    labelIdsToRemove: [...before].filter((id) => !after.has(id)),
  };
}

export function withLabel(selected: Array<Label>, label: Label) {
  return [
    ...selected.filter(
      (item) =>
        item.id !== label.id &&
        !(
          label.parent?.groupType === "SINGLE_SELECT" &&
          item.parent?.id === label.parent.id
        ),
    ),
    label,
  ];
}

export function labelInput(query: string) {
  const raw = query.trim();
  const match = /^([^/:]+)[/:]([^/:]+)$/.exec(raw);
  return match
    ? { parentName: match[1].trim(), name: match[2].trim() }
    : { name: raw };
}

export function labelGroups(all: Array<Label>, query: string) {
  const groups = new Map<string, Array<Label>>();
  for (const l of all) {
    const group = l.parent?.name ?? "";
    if (
      !(group + " " + l.name).toLowerCase().includes(query.trim().toLowerCase())
    )
      continue;
    const values = groups.get(group) ?? [];
    values.push(l);
    groups.set(group, values);
  }
  return groups;
}
