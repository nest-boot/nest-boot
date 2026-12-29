import { Button as HeaderButton } from "@base-ui/react/button";
import { ArrowDown, ArrowUp, ChevronRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { SelectionBar } from "@/components/thread-ui/data-table/selection-bar.js";
import { useIsMobile } from "@/hooks/use-mobile.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { Empty } from "@/components/thread-ui/empty/index.js";
import { toast } from "@/components/thread-ui/toast/index.js";
import { useListSort } from "@/hooks/use-list-sort.js";
import { useSelectedWorkspaceContext } from "../contexts/selected-workspace-context.js";
import { LabelColor, LabelInlineField } from "./label-inline-field.js";
import { labelBranches } from "./label-tree-model.js";
import type { SaveLabelField } from "./label-inline-field.js";
import type { Label } from "../hooks/use-label-catalog.js";
import type { DataFilterValue } from "@/components/thread-ui/data-filter/index.js";
import type { ReactNode } from "react";

const grid =
  "grid grid-cols-[minmax(0,1fr)_2rem] @2xl/labels:grid-cols-[minmax(17rem,2fr)_minmax(0,3fr)_7rem_2rem] items-center gap-x-2 px-2";
const reveal =
  "md:pointer-fine:opacity-0 group-hover/label:opacity-100 group-focus-within/label:opacity-100 has-[[aria-expanded=true]]:opacity-100";

export function LabelTree({
  labels,
  groups,
  selected,
  onSelect,
  onMove,
  busy,
  save,
  actions,
}: {
  labels: Array<Label>;
  groups: Array<Label>;
  selected: Array<string>;
  onSelect: (ids: Array<string>) => void;
  onMove: () => void;
  busy: boolean;
  save?: SaveLabelField;
  actions: (label: Label) => ReactNode;
}) {
  const { t, i18n } = useTranslation(["label", "common"]);
  const { timezone } = useSelectedWorkspaceContext();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const date = new Intl.DateTimeFormat(locale, {
    timeZone: timezone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const [view, setView] = useState<DataFilterValue>({
    query: "",
    filter: {},
    orderBy: { field: "NAME", direction: "ASC" },
  });
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const sort = useListSort(["NAME", "CREATED_AT"]);
  const branches = labelBranches(labels, view, locale);
  const mobile = useIsMobile();
  const chosen = new Set(selected);
  function selectAll(checked: boolean) {
    if (checked && visibleIds.length > 250) {
      toast.add({ type: "error", title: t("limit") });
      return;
    }
    onSelect(checked ? visibleIds : []);
  }

  const visibleIds = branches.flatMap(({ node, children }) =>
    node.isGroup ? children.map((child) => child.id) : [node.id],
  );
  function check(ids: Array<string>, name: string) {
    if (!save || !ids.length) return null;
    const some = ids.some((id) => chosen.has(id));
    const all = some && ids.every((id) => chosen.has(id));
    return (
      <Checkbox
        aria-label={name}
        checked={all}
        indeterminate={some && !all}
        disabled={busy}
        className="after:-inset-x-1"
        onCheckedChange={() => {
          const next = new Set(selected);
          for (const id of ids) {
            if (all) next.delete(id);
            else next.add(id);
          }
          if (next.size > 250) {
            toast.add({ type: "error", title: t("limit") });
            return;
          }
          onSelect([...next]);
        }}
      />
    );
  }
  function heading(field: "NAME" | "CREATED_AT", title: string) {
    const current = view.orderBy?.field === field;
    const ascending = view.orderBy?.direction === "ASC";
    return (
      <HeaderButton
        type="button"
        className="hover:text-foreground inline-flex w-fit items-center gap-1 rounded-sm text-start"
        onClick={() =>
          setView({
            ...view,
            orderBy: {
              field,
              direction: current
                ? ascending
                  ? "DESC"
                  : "ASC"
                : field === "NAME"
                  ? "ASC"
                  : "DESC",
            },
          })
        }
      >
        {title}
        {current &&
          (ascending ? (
            <ArrowUp className="size-3" />
          ) : (
            <ArrowDown className="size-3" />
          ))}
      </HeaderButton>
    );
  }
  function row(node: Label, children: Array<Label>, last = false) {
    const open = !collapsed.has(node.id);
    const ids = node.isGroup ? children.map((child) => child.id) : [node.id];
    const selectedRow = ids.length > 0 && ids.every((id) => chosen.has(id));
    const mode = node.groupType === "MULTI_SELECT" ? t("multi") : t("single");
    return (
      <li
        key={node.id}
        className={
          grid +
          " group/label hover:bg-muted/70 focus-within:bg-muted/70 data-[selected=true]:bg-muted has-[[aria-expanded=true][aria-haspopup=menu]]:bg-muted relative min-h-11 rounded-lg py-1 text-sm"
        }
        data-selected={selectedRow}
      >
        <div className="flex min-w-0 items-center">
          {save && (
            <div
              className={
                "grid w-6 shrink-0 place-items-center " +
                (selected.length ? "" : reveal)
              }
            >
              {check(
                ids,
                t(node.isGroup ? "select_group" : "choose", {
                  name: node.name,
                }),
              )}
            </div>
          )}
          <div className="grid size-6 shrink-0 place-items-center">
            {node.isGroup && children.length > 0 && (
              <HeaderButton
                type="button"
                className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring grid size-6 place-items-center rounded-md outline-none focus-visible:ring-2"
                aria-label={t(open ? "collapse" : "expand", {
                  name: node.name,
                })}
                aria-expanded={open}
                onClick={() => {
                  const next = new Set(collapsed);
                  if (open) next.add(node.id);
                  else next.delete(node.id);
                  setCollapsed(next);
                }}
              >
                <ChevronRight
                  className={open ? "size-3.5 rotate-90" : "size-3.5"}
                />
              </HeaderButton>
            )}
          </div>
          {node.parent && (
            <span aria-hidden className="w-6 shrink-0">
              <span
                className={
                  "absolute inset-y-0 " + (save ? "start-17" : "start-11")
                }
              >
                <span className="absolute top-0 h-5 w-3 rounded-es-lg border-s border-b @2xl/labels:h-1/2" />
                {!last && <span className="absolute inset-y-0 border-s" />}
              </span>
            </span>
          )}
          <LabelColor label={node} busy={busy} save={save} />
          <div className="flex min-w-0 flex-1 items-center font-medium">
            <LabelInlineField
              label={node}
              field="name"
              save={save}
              busy={busy}
            />
            {node.isGroup && (
              <span className="text-muted-foreground ms-1 hidden shrink-0 text-xs font-normal @md/labels:inline">
                {mode}
              </span>
            )}
            {node.retiredAt && (
              <span className="text-muted-foreground ms-1 shrink-0 text-xs font-normal">
                {t("retired")}
              </span>
            )}
          </div>
        </div>
        <div
          className={
            (node.description ? "flex " : "hidden @2xl/labels:flex ") +
            "text-muted-foreground col-start-1 row-start-2 min-w-0 items-center text-xs @2xl/labels:col-start-2 @2xl/labels:row-start-1 @2xl/labels:ps-0 @2xl/labels:text-sm " +
            (save
              ? node.parent
                ? "ps-24"
                : "ps-18"
              : node.parent
                ? "ps-18"
                : "ps-12")
          }
        >
          <LabelInlineField
            label={node}
            field="description"
            save={save}
            busy={busy}
          />
        </div>
        {node.createdAt && (
          <time
            className="text-muted-foreground hidden text-xs @2xl/labels:block"
            dateTime={node.createdAt}
          >
            {date.format(new Date(node.createdAt))}
          </time>
        )}
        <div
          className={
            "col-start-2 row-start-1 flex justify-end @2xl/labels:col-start-4 " +
            reveal
          }
        >
          {actions(node)}
        </div>
      </li>
    );
  }
  return (
    <div
      className={
        "@container/labels space-y-2" +
        (mobile && selected.length ? " pb-16" : "")
      }
    >
      <DataFilter
        size="sm"
        search={{ placeholder: t("search"), debounceMs: 0 }}
        filters={[
          {
            type: "select",
            field: "group",
            label: t("group"),
            operators: ["$in"],
            options: [
              { value: "none", label: t("ungrouped") },
              ...groups.map((group) => ({
                value: group.id,
                label: group.name,
              })),
            ],
          },
          {
            type: "select",
            field: "state",
            label: t("common:saved_views.archive_status"),
            operators: ["$in"],
            options: [
              { value: "active", label: t("common:saved_views.active") },
              { value: "archived", label: t("retired") },
            ],
          },
        ]}
        sort={sort}
        value={view}
        onChange={(next) => {
          if (
            view.query !== next.query ||
            JSON.stringify(view.filter) !== JSON.stringify(next.filter)
          ) {
            setCollapsed(new Set());
            onSelect([]);
          }
          setView(next);
        }}
      />
      {!branches.length ? (
        <Empty title={labels.length ? t("no_match") : t("empty")} />
      ) : (
        <div>
          {selected.length > 0 ? (
            <div
              className={
                mobile ? "" : "relative h-10 overflow-hidden rounded-lg"
              }
            >
              <SelectionBar
                isListLayout={mobile}
                selectedRowCount={selected.length}
                selectableRowCount={visibleIds.length}
                allRowsSelected={false}
                onPageSelectionChange={selectAll}
              >
                <Button
                  size={mobile ? "lg" : "sm"}
                  variant="secondary"
                  disabled={busy}
                  onClick={onMove}
                >
                  {t("move")}
                </Button>
              </SelectionBar>
            </div>
          ) : (
            <div
              className={
                grid +
                " text-muted-foreground group/label hidden min-h-10 text-sm @2xl/labels:grid"
              }
            >
              <div className="flex items-center">
                {save && (
                  <span className={"grid w-6 place-items-center " + reveal}>
                    {check(visibleIds, t("thread-ui:dataTable.selectAllRows"))}
                  </span>
                )}
                <div className="ps-7.5">
                  {heading("NAME", t("common:field.name"))}
                </div>
              </div>
              <span className="ps-1.5">{t("common:field.description")}</span>
              {heading("CREATED_AT", t("common:field.created_at"))}
            </div>
          )}
          <ul className="mt-1">
            {branches.flatMap(({ node, children }) => [
              row(node, children),
              ...(collapsed.has(node.id)
                ? []
                : children.map((child, index) =>
                    row(child, [], index === children.length - 1),
                  )),
            ])}
          </ul>
        </div>
      )}
    </div>
  );
}
