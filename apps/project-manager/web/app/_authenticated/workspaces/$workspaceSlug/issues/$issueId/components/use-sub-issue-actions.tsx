import { useMutation } from "@apollo/client/react";
import { ArrowDown, ArrowUp, GripVertical, Unlink } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { graphql } from "@/gql/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { workspaceRequest } from "../../../components/workspace-form.js";
import { useSelectedWorkspaceContext } from "../../../contexts/selected-workspace-context.js";
import type {
  DataTableProps,
  DataTableRowActionProps,
} from "@/components/thread-ui/data-table/index.js";
import type { EmbeddedIssue } from "../../components/embedded-issue-queries.js";
import type { IssueMoveInput } from "@/gql/graphql.js";

export const subIssueParentMutation = graphql(`
  mutation SubIssueSetParent($id: ID!, $input: IssueUpdateInput!) {
    issueUpdate(id: $id, input: $input) {
      id
    }
  }
`);

const subIssueMoveMutation = graphql(`
  mutation SubIssueMove($id: ID!, $input: IssueMoveInput!) {
    subIssueMove(id: $id, input: $input) {
      id
    }
  }
`);

export function useSubIssueActions({
  rows,
  editable,
  manual,
  refresh,
  onChanged,
}: {
  rows: Array<EmbeddedIssue>;
  editable: boolean;
  manual: boolean;
  refresh: (options?: { firstPage?: boolean }) => Promise<void>;
  onChanged?: () => Promise<void>;
}) {
  const { t } = useTranslation("issue");
  const context = workspaceRequest(useSelectedWorkspaceContext().slug);
  const [unlink] = useMutation(subIssueParentMutation, { context });
  const [move] = useMutation(subIssueMoveMutation, { context });
  const [dragging, setDragging] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const canMove = editable && manual && rows.length > 1;

  async function change(id: string, position?: IssueMoveInput) {
    if (!editable || pending || (position && !canMove)) return;
    setFailed(false);
    setPending(true);
    try {
      if (position) {
        await move({ variables: { id, input: position } });
        await refreshAfterMutation(refresh);
      } else {
        await unlink({ variables: { id, input: { parentId: null } } });
        await refreshAfterMutation(() =>
          Promise.all([
            refresh({ firstPage: rows.length === 1 }),
            onChanged?.(),
          ]),
        );
      }
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  function handle(id: string) {
    return (
      canMove && (
        <span
          draggable={!pending}
          title={t("drag_issue_to_reorder")}
          className="text-muted-foreground shrink-0 cursor-grab active:cursor-grabbing"
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", id);
            setDragging(id);
          }}
          onDragEnd={() => setDragging(undefined)}
        >
          <GripVertical className="size-4" aria-hidden />
        </span>
      )
    );
  }

  const tableProps: Pick<
    DataTableProps<EmbeddedIssue>,
    "rowActions" | "onRowDragOver" | "onRowDrop"
  > = {};
  if (editable) {
    tableProps.rowActions = ({ original, index }) => {
      const { id, number } = original;
      const items: Array<DataTableRowActionProps<EmbeddedIssue>> = [];
      if (canMove) {
        const identifier = "#" + number;
        const previous = rows[index - 1];
        const next = rows[index + 1];
        items.push(
          {
            label: t("move_issue_up", { identifier }),
            icon: <ArrowUp />,
            disabled: pending || !previous,
            onClick: () => change(id, { beforeId: previous.id }),
          },
          {
            label: t("move_issue_down", { identifier }),
            icon: <ArrowDown />,
            disabled: pending || !next,
            onClick: () => change(id, { afterId: next.id }),
          },
        );
      }
      items.push({
        label: t("sub_issue.remove"),
        icon: <Unlink />,
        disabled: pending,
        onClick: () => change(id),
      });
      return items;
    };
  }
  if (canMove && dragging && !pending) {
    tableProps.onRowDragOver = (event, { original }) => {
      if (dragging !== original.id) event.preventDefault();
    };
    tableProps.onRowDrop = (event, { original }) => {
      if (dragging === original.id) return;
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      setDragging(undefined);
      void change(
        dragging,
        event.clientY < rect.top + rect.height / 2
          ? { beforeId: original.id }
          : { afterId: original.id },
      );
    };
  }
  return { tableProps, handle, failed, pending };
}
