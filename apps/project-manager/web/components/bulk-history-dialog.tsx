import { useQuery } from "@apollo/client/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { workspaceRequest } from "@/app/_authenticated/workspaces/$workspaceSlug/components/workspace-form.js";
import { bulkHistory } from "@/graphql/bulk.js";
import { Label } from "./thread-ui/label/index.js";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./thread-ui/dialog/index.js";
import { Button } from "./thread-ui/button/index.js";
import { Checkbox } from "./thread-ui/checkbox/index.js";
import { ListReadError, QueryLoading } from "./query-feedback.js";

export function BulkHistoryDialog({
  workspace,
  onClose,
}: {
  workspace: string;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("common");
  const [failed, setFailed] = useState(false);
  const [pages, setPages] = useState<Array<string>>([]);
  const { data, error, loading, refetch } = useQuery(bulkHistory, {
    context: workspaceRequest(workspace),
    fetchPolicy: "no-cache",
    variables: {
      after: pages.at(-1),
      filter: {
        queue: { $eq: "bulk" },
        ...(failed && { status: { $eq: "failed" } }),
      },
    },
  });
  const { edges = [], pageInfo } = data?.workspaceJobs ?? {};
  const dates = new Intl.DateTimeFormat(i18n.resolvedLanguage, {
    dateStyle: "medium",
    timeStyle: "medium",
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        size="lg"
        className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)_auto]"
      >
        <DialogHeader>
          <DialogTitle>{t("bulk.history")}</DialogTitle>
          <Label className="mt-3">
            <Checkbox
              checked={failed}
              onCheckedChange={(checked) => {
                setFailed(checked);
                setPages([]);
              }}
            />
            {t("bulk.only_failed")}
          </Label>
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto">
          {error ? (
            <ListReadError error={error} retry={() => refetch()} />
          ) : loading ? (
            <QueryLoading />
          ) : !edges.length ? (
            <p className="text-muted-foreground">{t("bulk.empty")}</p>
          ) : (
            <ul className="divide-y">
              {edges.map(({ node }) => (
                <li
                  key={node.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0"
                >
                  <time dateTime={node.createdAt} title={node.id}>
                    {dates.format(new Date(node.createdAt))}
                  </time>
                  <span
                    className={
                      node.status === "FAILED"
                        ? "text-destructive"
                        : "text-muted-foreground"
                    }
                  >
                    <span>
                      {node.status === "FAILED"
                        ? t("bulk.failure")
                        : node.status === "COMPLETED"
                          ? t("bulk.success")
                          : t("bulk.pending")}
                    </span>{" "}
                    {node.progress != null && (
                      <span className="ml-1 tabular-nums">
                        {node.progress}%
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={loading}
            onClick={() => void refetch()}
          >
            {t("bulk.refresh")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={loading || !pages.length}
            onClick={() => setPages(pages.slice(0, -1))}
          >
            {t("pagination.previous")}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={loading || !pageInfo?.hasNextPage}
            onClick={() => {
              if (pageInfo?.endCursor) setPages([...pages, pageInfo.endCursor]);
            }}
          >
            {t("pagination.next")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
