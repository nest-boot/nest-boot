import { useState } from "react";
import type { MemberOption } from "../../components/workspace-member-select.js";

export function useProjectPeople(
  leader: MemberOption | null | undefined,
  initial: Array<MemberOption>,
) {
  const [leaderId = leader?.id ?? null, setLeaderId] = useState<
    string | null
  >();
  const original = new Set(initial.map(({ id }) => id));
  const [selected = [...original], setSelected] = useState<Array<string>>();
  // A leader found by search may be outside the loaded workspace member pages.
  const [leaders, setLeaders] = useState(() => new Map<string, MemberOption>());
  function changeLeader(id: string | null, member?: MemberOption) {
    setLeaderId(id);
    if (!id || !member) return;
    setLeaders((previous) => new Map(previous).set(id, member));
    if (!selected.includes(id)) setSelected([...selected, id]);
  }
  const add = selected.filter((id) => !original.has(id) && id !== leaderId);
  const selectedIds = new Set(selected);
  const remove = [...original].filter((id) => !selectedIds.has(id));
  return {
    leaderId,
    changeLeader,
    changes: {
      leaderId: leaderId === (leader?.id ?? null) ? undefined : leaderId,
      memberIdsToAdd: add.length ? add : undefined,
      memberIdsToRemove: remove.length ? remove : undefined,
    },
    memberProps: {
      initialMembers: [...leaders.values(), ...initial],
      value: selected,
      onChange: setSelected,
    },
  };
}
