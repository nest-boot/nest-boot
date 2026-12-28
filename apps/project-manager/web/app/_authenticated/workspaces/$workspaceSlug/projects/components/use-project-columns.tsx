import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { createDataTableColumnHelper } from "@/components/thread-ui/data-table/index.js";
import { LabelCell } from "../../components/label-view.js";
import { useSelectedWorkspaceContext } from "../../contexts/selected-workspace-context.js";
import { ProjectStatusLabel } from "./project-status-label.js";
import type { WorkspaceProjectsQuery } from "@/gql/graphql.js";
import type { DisplayGroup } from "../../components/label-view.js";

export type ListedProject =
  WorkspaceProjectsQuery["projects"]["edges"][number]["node"];
const helper = createDataTableColumnHelper<ListedProject>();

export function useProjectColumns() {
  const { t } = useTranslation("project");
  const { slug: workspaceSlug } = useSelectedWorkspaceContext();

  return ({ column }: { column?: DisplayGroup }) =>
    helper.columns([
      helper.column("name", {
        listSlot: "title",
        header: t("name"),
        size: 220,
        render: (props, { row: { original: project } }) => (
          <span {...props}>
            <Link
              className="font-medium wrap-anywhere hover:underline"
              to="/workspaces/$workspaceSlug/projects/$projectId"
              params={{ workspaceSlug, projectId: project.id }}
            >
              {project.name}
            </Link>
          </span>
        ),
      }),
      helper.column("status", {
        header: t("common:field.status"),
        size: 130,
        render: (props, { row }) => (
          <span {...props} className="wrap-anywhere">
            <ProjectStatusLabel status={row.original.status} />
          </span>
        ),
      }),
      helper.column("description", {
        header: t("common:field.description"),
        size: 300,
        render: (props) => <span {...props} className="wrap-anywhere" />,
      }),
      helper.column("labelColumn", {
        field: null,
        header: column?.name ?? "",
        size: 160,
        hidden: !column,
        render: (props, { row }) => (
          <div {...props}>
            {column && <LabelCell row={row.original} column={column} />}
          </div>
        ),
      }),
    ]);
}
