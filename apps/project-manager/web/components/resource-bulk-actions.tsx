import {
  Archive,
  ArchiveRestore,
  ChartNoAxesColumn,
  MoreHorizontal,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  priorityFromSelection,
  usePriorityOptions,
} from "@/hooks/use-priority-options.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { alertDialog } from "./thread-ui/alert-dialog/index.js";
import { Button } from "./thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./thread-ui/dropdown-menu/index.js";
import { toast } from "./thread-ui/toast/index.js";
import type { JobStatus } from "@/gql/graphql.js";
import type {
  IdentifiableResource,
  ResourceSelection,
} from "./resource-table.js";

const icons = {
  archive: Archive,
  restore: ArchiveRestore,
  update: ChartNoAxesColumn,
  trash: Trash2,
  delete: Trash2,
};
type Action = keyof typeof icons;

export interface ResourceJob {
  id: string;
  status: JobStatus;
}

export type ResourceBulkAction = (options: {
  criteria: MatchingTargets["variables"];
  signal: AbortSignal;
  priority?: number | null;
}) => Promise<ResourceJob>;

export interface ResourceBulkActions<Resource> {
  actions: Partial<Record<Action, ResourceBulkAction>>;
  getJob?: (id: string, signal: AbortSignal) => Promise<ResourceJob>;
  disabled?: boolean;
  onPendingChange?: (pending: boolean) => void;
  canSelect?: (resource: Resource) => boolean;
  description?: (
    action: Action,
    resources: Array<Resource>,
    all: boolean,
  ) => string | undefined;
}

export interface MatchingTargets {
  key: string;
  variables: { query?: string | null; filter?: unknown; customViewId?: string };
}

export function useResourceBulkActions<Resource extends IdentifiableResource>(
  bulk: ResourceBulkActions<Resource>,
  refresh: (options?: { firstPage?: boolean }) => Promise<void>,
  scope: string,
  matching?: MatchingTargets,
) {
  const { t } = useTranslation("common");
  const [pending, setPending] = useState(false);
  const { onPendingChange } = bulk;
  useEffect(() => {
    if (!pending || !onPendingChange) return;
    onPendingChange(true);
    return () => onPendingChange(false);
  }, [pending, onPendingChange]);

  // A cursor change keeps the scope. Changing the view or criteria invalidates it.
  const [selectedScope, setSelectedScope] = useState<string>();
  const allResourcesSelected = !!matching && selectedScope === scope;
  if (selectedScope && !allResourcesSelected) setSelectedScope(undefined);
  const request = useRef<AbortController | null>(null);
  const watches = useRef(new Set<AbortController>());
  const priority = usePriorityOptions();
  useEffect(() => {
    const active = watches.current;
    return () => {
      for (const controller of active) controller.abort();
      active.clear();
      request.current?.abort();
      request.current = null;
      setPending(false);
    };
  }, [scope]);

  const actions = (Object.keys(icons) as Array<Action>).filter(
    (key) => bulk.actions[key],
  );
  const labels = {
    archive: t("action.archive"),
    restore: t("action.restore"),
    update: priority.label,
    trash: t("trash.move"),
    delete: t("action.delete"),
  };

  async function apply(
    key: Action,
    selection: ResourceSelection<Resource>,
    choice?: string,
  ) {
    const operation = bulk.actions[key];
    if (!operation || bulk.disabled || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    const { allResourcesSelected: all, selectedResources: resources } =
      selection;
    let submitted: string | undefined;
    const count = resources.length;
    const title = all
      ? t("bulk.all", { action: labels[key] })
      : {
          archive: t("bulk.archive", { count }),
          restore: t("bulk.restore", { count }),
          trash: t("bulk.trash", { count }),
          delete: t("bulk.delete", { count }),
          update: t("bulk.update", { count }),
        }[key];
    const value =
      choice === undefined ? undefined : priorityFromSelection(choice);
    try {
      if (!all && !count) return;
      const confirmed = await alertDialog({
        title,
        description:
          value === undefined
            ? bulk.description?.(key, resources, all)
            : priority.format(value),
        confirmText: value === undefined ? labels[key] : t("action.save"),
        cancelText: t("action.cancel"),
        variant:
          key === "delete" || key === "trash" ? "destructive" : "default",
      });
      if (!confirmed || signal.aborted) return;
      setPending(true);
      const criteria =
        all && matching
          ? matching.variables
          : { filter: { id: { $in: resources.map(({ id }) => id) } } };
      let job = await operation({ criteria, signal, priority: value });
      if (signal.aborted) return;
      selection.clearSelection();
      // Once accepted, only the status read is in flight. The list is usable again.
      request.current = null;
      setPending(false);
      watches.current.add(controller);
      if (job.status !== "COMPLETED" && job.status !== "FAILED") {
        submitted = toast.add({
          type: "info",
          title: t("bulk.submitted"),
        });
      }
      const deadline = Date.now() + 15000;
      while (
        bulk.getJob &&
        job.status !== "COMPLETED" &&
        job.status !== "FAILED" &&
        Date.now() < deadline
      ) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        if (signal.aborted) return;
        job = await bulk.getJob(job.id, signal);
        if (signal.aborted) return;
      }
      if (job.status === "COMPLETED" || job.status === "FAILED") {
        const failed = job.status === "FAILED";
        toast.add({
          id: submitted,
          type: failed ? "error" : "success",
          title: failed ? t("bulk.failed") : t("bulk.completed"),
        });
      }
    } catch {
      if (!signal.aborted) {
        toast.add({
          id: submitted,
          type: "error",
          title: t("bulk.unconfirmed"),
        });
      }
    } finally {
      watches.current.delete(controller);
      if (!signal.aborted && request.current === controller) {
        setPending(false);
        request.current = null;
      }
    }
    if (!signal.aborted)
      await refreshAfterMutation(() => refresh({ firstPage: true }), {
        retryInPage: true,
      });
  }

  function render(selection: ResourceSelection<Resource>) {
    const { isListLayout } = selection;
    const first = actions[0] === "update" ? undefined : actions[0];
    const menu = isListLayout || !first ? actions : actions.slice(1);
    const disabled = pending || bulk.disabled;
    return (
      <>
        {!isListLayout && first && (
          <Button
            size="sm"
            variant={
              first === "delete" || first === "trash"
                ? "destructive"
                : "secondary"
            }
            disabled={disabled}
            onClick={() => void apply(first, selection)}
          >
            {pending ? t("bulk.pending") : labels[first]}
          </Button>
        )}
        {menu.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  size={isListLayout ? "lg" : "icon-sm"}
                  variant="secondary"
                  disabled={disabled}
                  aria-label={t("bulk.actions")}
                >
                  {isListLayout ? (
                    pending ? (
                      t("bulk.pending")
                    ) : (
                      t("bulk.actions")
                    )
                  ) : (
                    <MoreHorizontal />
                  )}
                </Button>
              }
            />
            <DropdownMenuContent
              align="end"
              side={isListLayout ? "top" : "bottom"}
              className={isListLayout ? "dark w-max min-w-44" : "w-max"}
            >
              {menu.map((key) => {
                const Icon = icons[key];
                if (key === "update")
                  return (
                    <DropdownMenuSub key={key}>
                      <DropdownMenuSubTrigger>
                        <Icon />
                        {priority.label}
                      </DropdownMenuSubTrigger>
                      <DropdownMenuSubContent>
                        {priority.options.map(({ value, label }) => (
                          <DropdownMenuItem
                            key={value}
                            onClick={() => void apply(key, selection, value)}
                          >
                            {label}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuSubContent>
                    </DropdownMenuSub>
                  );
                return (
                  <DropdownMenuItem
                    key={key}
                    variant={
                      key === "delete" || key === "trash"
                        ? "destructive"
                        : "default"
                    }
                    onClick={() => void apply(key, selection)}
                  >
                    <Icon />
                    {labels[key]}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </>
    );
  }

  return {
    pending,
    render: actions.length ? render : undefined,
    allResourcesSelected,
    setAllResourcesSelected: (selected: boolean) =>
      setSelectedScope(selected ? scope : undefined),
  };
}
