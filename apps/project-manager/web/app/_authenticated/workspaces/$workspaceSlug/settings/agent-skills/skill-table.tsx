import { Pencil, Trash2 } from "lucide-react";
import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";
import { useAbility } from "@/contexts/ability-context.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { useAuthWorkspaceMemberContext } from "../../contexts/auth-workspace-member-context.js";
import type {
  DataTableProps,
  DataTableRowActionProps,
} from "@/components/thread-ui/data-table/index.js";
import type { WorkspaceAgentSkillsListQuery } from "@/gql/graphql.js";

export type Skill =
  WorkspaceAgentSkillsListQuery["agentSkills"]["edges"][number]["node"];
const columns = createDataTableColumnHelper<Skill>();

export function useSkillTable({
  busy,
  onDelete,
}: {
  busy: boolean;
  onDelete: (skill: Skill) => Promise<void>;
}): Omit<DataTableProps<Skill>, "data"> & {
  canManage: (skill: Skill) => boolean;
} {
  const { t } = useTranslation(["agent", "common"]);
  const member = useAuthWorkspaceMemberContext();
  const ability = useAbility();
  const navigate = useNavigate();
  const { slug: workspaceSlug } = useSelectedWorkspaceContext();
  const edit = (skill: Skill) => ({
    to: "/workspaces/$workspaceSlug/settings/agent-skills/$skillId" as const,
    params: { workspaceSlug, skillId: skill.id },
  });

  const canManage = (skill: Skill) =>
    skill.member
      ? skill.member.id === member.id
      : ability.can("manage", "AgentSkill");
  const canUpdate = ability.can("update", "AgentSkill");
  const canDelete = ability.can("delete", "AgentSkill");
  function actions(skill: Skill) {
    const items: Array<DataTableRowActionProps<Skill>> = [];
    if (canUpdate)
      items.push({
        label: t("common:action.edit"),
        icon: <Pencil />,
        disabled: busy || !canManage(skill),
        onClick: () => void navigate(edit(skill)),
      });
    if (canDelete && canManage(skill))
      items.push({
        label: t("common:action.delete"),
        icon: <Trash2 />,
        disabled: busy,
        onClick: () => onDelete(skill),
      });
    return items;
  }

  return {
    canManage,
    getRowId: (skill) => skill.id,
    columns: columns.columns([
      columns.column("title", {
        header: t("common:field.title"),
        listSlot: "title",
        render: (props, { row }) => (
          <span {...props}>
            <Link
              {...edit(row.original)}
              className="block truncate font-medium hover:underline"
              onClick={(event) => event.stopPropagation()}
            >
              {row.original.title}
            </Link>
          </span>
        ),
      }),
      columns.column("name", {
        header: t("common:field.slug"),
        render: (props) => <span {...props} className="wrap-anywhere" />,
      }),
      columns.column("visibility", {
        header: t("skills.visibility"),
        getValue: (skill) =>
          t(skill.member ? "skills.personal" : "skills.shared"),
        size: 100,
      }),
      columns.column("description", {
        header: t("common:field.description"),
        size: 320,
        render: (props) => (
          <span {...props} className="line-clamp-2 wrap-anywhere" />
        ),
      }),
    ]),
    rowActions:
      canUpdate || canDelete ? ({ original }) => actions(original) : undefined,
    onRowClick: ({ original }) => void navigate(edit(original)),
  };
}
