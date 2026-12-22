import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { CheckboxGroup } from "@/components/thread-ui/checkbox-group";
import { Select } from "@/components/thread-ui/select";
import { useActiveWorkspaceMembers } from "../../hooks/use-active-workspace-members";

export type Person = { id: string; name: string };
export type PeopleChanges = {
  leaderId?: string | null;
  memberIdsToAdd?: Array<string>;
  memberIdsToRemove?: Array<string>;
};

export function ProjectPeopleFields({
  leader,
  initial,
  onChange,
}: {
  leader?: Person | null;
  initial: Array<Person>;
  onChange: (changes: PeopleChanges) => void;
}) {
  const { t } = useTranslation("project");
  const { members, loading, failed, loadMore } = useActiveWorkspaceMembers();
  const [leaderId, setLeaderId] = useState(leader?.id ?? null);
  const original = new Set(initial.map(({ id }) => id));
  const [selected, setSelected] = useState([...original]);
  const choices = new Map(
    [...initial, ...members].map(({ id, name }) => [id, name]),
  );
  const leaders = new Map(
    [...(leader ? [leader] : []), ...members].map(({ id, name }) => [id, name]),
  );

  function change(id: string | null, ids: Array<string>) {
    const next = new Set(ids);
    if (id) next.add(id);
    setLeaderId(id);
    setSelected([...next]);
    const add = [...next].filter(
      (value) => !original.has(value) && value !== id,
    );
    const remove = [...original].filter((value) => !next.has(value));
    onChange({
      leaderId: id === (leader?.id ?? null) ? undefined : id,
      memberIdsToAdd: add.length ? add : undefined,
      memberIdsToRemove: remove.length ? remove : undefined,
    });
  }

  return (
    <div className="space-y-3">
      <Select<string>
        label={t("leader")}
        value={leaderId ?? "none"}
        items={[
          { value: "none", label: t("no_leader") },
          ...[...leaders].map(([value, label]) => ({ value, label })),
        ]}
        onValueChange={(id) => {
          if (id) change(id === "none" ? null : id, selected);
        }}
      />
      <CheckboxGroup<string>
        label={t("members")}
        description={t("leader_help")}
        value={selected}
        items={[...choices].map(([value, label]) => ({
          value,
          label,
          disabled: value === leaderId,
        }))}
        onValueChange={(ids) => change(leaderId, ids)}
      />
      {failed && <p role="alert">{t("members_failed")}</p>}
      {loadMore && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void loadMore()}
        >
          {t("more_workspace_members")}
        </Button>
      )}
    </div>
  );
}
