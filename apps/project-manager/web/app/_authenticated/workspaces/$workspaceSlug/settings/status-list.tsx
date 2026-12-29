import { Button as StatusNameButton } from "@base-ui/react/button";
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Ellipsis,
  GripVertical,
  Pencil,
  Plus,
  SquareCheck,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@/components/link.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { Card, CardContent } from "@/components/thread-ui/card/index.js";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation.js";
import { StatusIcon } from "../components/status-icon.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { StatusEditor } from "./status-editor.js";
import type {
  CountPrecision,
  IssueStatusType,
  ProjectStatusType,
} from "@/gql/graphql.js";
import type { StatusFields } from "./status-editor.js";

type Category = IssueStatusType | ProjectStatusType;
type Usage = { count: number; precision: CountPrecision };
type Status<T extends Category> = StatusFields & {
  type: T;
  id: string;
  label: string;
  usage?: Usage;
  archivedAt?: string | null;
  indefinite?: boolean;
};
type Kind = "issue" | "project";
type StatusListProps<T extends Category> = {
  kind: Kind;
  canEdit: boolean;
  categories: Array<{ value: T; label: string }>;
  defaultType?: T;
  defaultStatusId?: string;
  onMakeDefault?: (id: string) => Promise<unknown>;
  statuses: Array<Status<T>>;
  refetch: () => Promise<unknown>;
  onSave: (
    id: string | null,
    type: T,
    fields: StatusFields,
    indefinite: boolean,
  ) => Promise<void>;
  onMove: (
    id: string,
    input: { beforeId: string } | { afterId: string },
  ) => Promise<unknown>;
  onArchive: (id: string, archived: boolean) => Promise<unknown>;
};

function UsageLink({
  kind,
  id,
  usage: { count, precision },
}: {
  kind: Kind;
  id: string;
  usage: Usage;
}) {
  const { slug: workspaceSlug } = useSelectedWorkspaceContext();
  const { t, i18n } = useTranslation(["common", kind]);
  const formatted = new Intl.NumberFormat(i18n.resolvedLanguage).format(count);
  return (
    <Link
      to={
        kind === "issue"
          ? "/workspaces/$workspaceSlug/issues"
          : "/workspaces/$workspaceSlug/projects"
      }
      params={{ workspaceSlug }}
      search={{ filter: { status_id: { $in: [id] } } }}
      className="hover:text-foreground hover:underline"
    >
      {kind === "issue"
        ? precision === "AT_LEAST"
          ? t("issue:list.result_count_at_least", { formatted })
          : t("issue:list.result_count", { count, formatted })
        : precision === "AT_LEAST"
          ? t("project:list.result_count_at_least", { formatted })
          : t("project:list.result_count", { count, formatted })}
    </Link>
  );
}

export function StatusList<T extends Category>({
  kind,
  canEdit,
  categories,
  defaultType,
  defaultStatusId,
  onMakeDefault,
  statuses,
  refetch,
  onSave,
  onMove,
  onArchive,
}: StatusListProps<T>) {
  const { t } = useTranslation(["common", kind]);
  const project = kind === "project";
  const [editing, setEditing] = useState<{
    type: T;
    title: string;
    status?: Status<T>;
  }>();
  const [dragging, setDragging] = useState<Status<T>>();
  const [target, setTarget] = useState<{ id: string; before: boolean }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const archived = statuses.filter((status) => status.archivedAt);
  const active = statuses.filter((status) => !status.archivedAt);
  const defaultId = project
    ? active.find((status) => status.type === defaultType)?.id
    : defaultStatusId;

  async function run(action: () => Promise<unknown>, archive = false) {
    if (pending) return;
    setPending(true);
    setError(undefined);
    try {
      await action();
      setEditing(undefined);
      await refreshAfterMutation(refetch, { retryInPage: true });
    } catch {
      setError(
        archive
          ? project
            ? t("project:status_settings.archive_failed")
            : t("issue:status_settings.archive_failed")
          : t("workflow.save_failed"),
      );
    } finally {
      setPending(false);
    }
  }

  function edit(type: T, title: string, status?: Status<T>) {
    setError(undefined);
    setEditing({ type, title, status });
  }

  function endDrag() {
    setDragging(undefined);
    setTarget(undefined);
  }

  function row(status: Status<T>, index: number, group: Array<Status<T>>) {
    const { id, label, description, color, type, usage } = status;
    const previous = group[index - 1];
    const next = group[index + 1];
    const isArchived = !!status.archivedAt;
    const movable = canEdit && !isArchived && group.length > 1;
    const canReorderByKey = !project && movable;
    const validDrop =
      dragging &&
      dragging.type === type &&
      dragging.id !== id &&
      !isArchived &&
      !pending;
    return (
      <li
        key={id}
        className="group/status relative flex min-h-12 items-center gap-3 px-1 py-1.5"
        onDragOver={(event) => {
          if (!validDrop) return;
          event.preventDefault();
          const rect = event.currentTarget.getBoundingClientRect();
          setTarget({ id, before: event.clientY < rect.top + rect.height / 2 });
        }}
        onDragLeave={(event) => {
          if (
            !(
              event.relatedTarget instanceof Node &&
              event.currentTarget.contains(event.relatedTarget)
            )
          )
            setTarget(undefined);
        }}
        onDrop={(event) => {
          if (!validDrop || target?.id !== id) return;
          event.preventDefault();
          endDrag();
          void run(() =>
            onMove(
              dragging.id,
              target.before ? { beforeId: id } : { afterId: id },
            ),
          );
        }}
      >
        {target?.id === id && (
          <div
            className={
              target.before
                ? "bg-primary absolute inset-x-0 top-0 h-0.5"
                : "bg-primary absolute inset-x-0 bottom-0 h-0.5"
            }
          />
        )}
        <div
          className="relative grid size-8 shrink-0 place-items-center rounded-lg bg-(--status-bg)"
          style={{ "--status-bg": color + "1a" } as React.CSSProperties}
        >
          <StatusIcon status={status} project={project} />
          {movable && (
            <span
              draggable={!pending}
              title={t("workflow.drag_to_reorder")}
              className="bg-muted absolute inset-0 grid cursor-grab place-items-center rounded-lg opacity-0 hover:opacity-100 active:cursor-grabbing"
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", id);
                event.dataTransfer.setDragImage(event.currentTarget, 16, 16);
                setDragging(status);
              }}
              onDragEnd={endDrag}
            >
              <GripVertical className="text-muted-foreground size-4" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1 wrap-anywhere">
          <div className="font-medium">
            {canEdit && !isArchived ? (
              <StatusNameButton
                type="button"
                className="focus-visible:outline-ring max-w-full cursor-pointer rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-haspopup="dialog"
                focusableWhenDisabled={canReorderByKey}
                aria-keyshortcuts={
                  canReorderByKey ? "Alt+ArrowUp Alt+ArrowDown" : undefined
                }
                onKeyDown={(event) => {
                  if (!canReorderByKey || !event.altKey || pending) return;
                  if (event.key === "ArrowUp" && previous) {
                    event.preventDefault();
                    void run(() => onMove(id, { beforeId: previous.id }));
                  } else if (event.key === "ArrowDown" && next) {
                    event.preventDefault();
                    void run(() => onMove(id, { afterId: next.id }));
                  }
                }}
                disabled={pending}
                onClick={() => edit(type, t("workflow.edit"), status)}
              >
                {label}
              </StatusNameButton>
            ) : (
              label
            )}
            {id === defaultId && (
              <span className="text-muted-foreground font-normal">
                {" "}
                · {t("workflow.default")}
              </span>
            )}
          </div>
          {((usage && usage.count > 0) || description) && (
            <div className="text-muted-foreground text-xs leading-4">
              {usage && usage.count > 0 && (
                <UsageLink kind={kind} id={id} usage={usage} />
              )}
              {usage && usage.count > 0 && description && " · "}
              {description && <span>{description}</span>}
            </div>
          )}
        </div>
        {canEdit && (
          <div className="text-muted-foreground shrink-0 group-focus-within/status:opacity-100 group-hover/status:opacity-100 has-data-popup-open:opacity-100 pointer-fine:opacity-0">
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={pending}
                render={
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("workflow.actions", { name: label })}
                  />
                }
              >
                <Ellipsis />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {!isArchived &&
                  onMakeDefault &&
                  id !== defaultId &&
                  (type === "BACKLOG" || type === "UNSTARTED") && (
                    <DropdownMenuItem
                      onClick={() => void run(() => onMakeDefault(id))}
                    >
                      <SquareCheck />
                      {t("issue:status_settings.make_default")}
                    </DropdownMenuItem>
                  )}
                {!isArchived && (
                  <DropdownMenuItem
                    onClick={() => edit(type, t("workflow.edit"), status)}
                  >
                    <Pencil />
                    {t("action.edit")}
                  </DropdownMenuItem>
                )}
                {project && movable && (
                  <>
                    <DropdownMenuItem
                      disabled={!previous}
                      onClick={() =>
                        void run(() => onMove(id, { beforeId: previous.id }))
                      }
                    >
                      <ArrowUp />
                      {t("workflow.move_up")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!next}
                      onClick={() =>
                        void run(() => onMove(id, { afterId: next.id }))
                      }
                    >
                      <ArrowDown />
                      {t("workflow.move_down")}
                    </DropdownMenuItem>
                  </>
                )}
                {(isArchived ||
                  (movable &&
                    (project || id !== defaultId) &&
                    type !== "TRIAGE" &&
                    type !== "DUPLICATE")) && (
                  <DropdownMenuItem
                    onClick={() =>
                      void run(() => onArchive(id, isArchived), !isArchived)
                    }
                  >
                    {isArchived ? <ArchiveRestore /> : <Archive />}
                    {t(isArchived ? "action.restore" : "action.archive")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </li>
    );
  }

  return (
    <Card>
      <CardContent>
        {error && !editing && (
          <p role="alert" className="text-destructive mb-2">
            {error}
          </p>
        )}
        {categories.map(({ value: type, label }) => {
          const group = active.filter((s) => s.type === type);
          const addable = canEdit && type !== "DUPLICATE" && type !== "TRIAGE";
          if (!group.length && !addable) return null;
          const addLabel = t("workflow.create_in", { category: label });
          return (
            <section aria-label={label} key={type}>
              <div className="bg-muted text-muted-foreground flex h-9 items-center justify-between rounded-md pr-1 pl-4">
                <h2 className="font-medium">{label}</h2>
                {addable && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={addLabel}
                    aria-haspopup="dialog"
                    title={addLabel}
                    disabled={pending || statuses.length >= 50}
                    onClick={() => edit(type, addLabel)}
                  >
                    <Plus />
                  </Button>
                )}
              </div>
              <ul className="py-1">{group.map(row)}</ul>
            </section>
          );
        })}
        {archived.length > 0 && (
          <section aria-label={t("workflow.archived")}>
            <h2 className="bg-muted text-muted-foreground flex h-9 items-center rounded-md pl-4 font-medium">
              {t("workflow.archived")}
            </h2>
            <ul className="py-1">{archived.map(row)}</ul>
          </section>
        )}
      </CardContent>
      {editing && (
        <StatusEditor
          project={project}
          type={editing.type}
          title={editing.title}
          status={editing.status}
          pending={pending}
          error={error}
          onCancel={() => {
            setEditing(undefined);
            setError(undefined);
          }}
          onSubmit={(fields, indefinite) =>
            void run(() =>
              onSave(
                editing.status?.id ?? null,
                editing.type,
                fields,
                indefinite,
              ),
            )
          }
        />
      )}
    </Card>
  );
}
