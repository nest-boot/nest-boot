import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";
import { useActiveWorkspaceMembers } from "../../hooks/use-active-workspace-members";

export function IssueAssigneeSelect({
  assignee,
  onChange,
}: {
  assignee?: { id: string; name: string } | null;
  onChange: (assigneeId: string | null) => void;
}) {
  const { t } = useTranslation("issue");
  const { members, loading, failed, loadMore } = useActiveWorkspaceMembers();
  const [value, setValue] = useState(assignee?.id ?? "none");
  const options = new Map([
    ["none", t("unassigned")],
    ...(assignee ? [[assignee.id, assignee.name] as const] : []),
    ...members.map((node) => [node.id, node.name] as const),
  ]);

  return (
    <div className="space-y-2">
      <Select<string>
        label={t("assignee")}
        value={value}
        items={[...options].map(([id, name]) => ({ value: id, label: name }))}
        onValueChange={(id) => {
          if (id) {
            setValue(id);
            onChange(id === "none" ? null : id);
          }
        }}
      />
      {failed && <p role="alert">{t("assignees_load_failed")}</p>}
      {loadMore && (
        <Button
          size="sm"
          type="button"
          variant="outline"
          disabled={loading}
          onClick={() => void loadMore()}
        >
          {t("load_more_assignees")}
        </Button>
      )}
    </div>
  );
}
