import { Menu } from "@base-ui/react/menu";
import {
  ChevronsUpDown,
  Copy,
  Ellipsis,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { tv } from "tailwind-variants";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import type { ViewAction } from "./data-filter-view-dialog.js";
import type { DataFilterView } from "../types/index.js";
import type { ResolvedDataFilterViews } from "../use-data-filter-views.js";

const styles = tv({
  slots: {
    trigger:
      "h-7 group-data-[size=sm]/filter:h-6 group-data-[size=sm]/filter:px-1.5 max-w-[36%] gap-1 rounded-full px-2 text-sm hover:bg-foreground/10 aria-expanded:bg-foreground/13 @3xl:max-w-48",
    label: "truncate",
    menu: "max-h-[min(308px,var(--available-height))] overscroll-contain w-48 max-w-[calc(100vw-2rem)] rounded-2xl shadow-[0_1px_3px_#0002,0_8px_20px_#0001] ring-foreground/10",
    row: "group/view relative flex items-center rounded-xl has-[:focus-visible]:bg-muted hover:bg-muted",
    choice:
      "min-w-0 flex-1 gap-1 py-1 pr-8 pl-8 text-sm data-checked:font-semibold [&>[data-slot=dropdown-menu-radio-item-indicator]]:right-auto [&>[data-slot=dropdown-menu-radio-item-indicator]]:left-1.5",
    more: "absolute right-0 flex size-7 cursor-pointer items-center justify-center rounded-lg outline-none hover:bg-foreground/10 focus-visible:bg-foreground/10 data-popup-open:bg-foreground/10 [@media(hover:hover)]:opacity-0 group-hover/view:opacity-100 group-focus-within/view:opacity-100 data-popup-open:opacity-100 data-current:opacity-100",
    icon: "size-4",
    actions: "min-w-36 ring-foreground/10",
  },
})();

export function DataFilterViewPicker({
  views,
  onAction,
}: {
  views: ResolvedDataFilterViews;
  onAction: (action: ViewAction, item: DataFilterView) => void;
}) {
  const { t } = useTranslation("thread-ui");
  const { selected } = views;
  const label = selected?.name ?? t("dataFilter.views.choose");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            className={styles.trigger()}
            disabled={views.disabled}
            aria-label={t("dataFilter.views.current", { name: label })}
          >
            <span className={styles.label()}>{label}</span>
            <ChevronsUpDown />
          </Button>
        }
      />
      <DropdownMenuContent className={styles.menu()} sideOffset={5}>
        <DropdownMenuRadioGroup
          value={views.selectedId}
          onValueChange={(id) => {
            const item = views.items.find((view) => view.id === id);
            if (item && !item.disabled && item !== selected)
              views.onSelect(item);
          }}
        >
          {views.items.map((item) => {
            const editable = !item.readOnly;
            const hasActions =
              !item.disabled &&
              (views.onCreate ||
                (editable &&
                  (views.onRename || views.onDelete || views.onShare)));
            return (
              <div key={item.id} className={styles.row()}>
                <DropdownMenuRadioItem
                  className={styles.choice()}
                  value={item.id}
                  disabled={item.disabled}
                >
                  <span className={styles.label()} title={item.name}>
                    {item.name}
                  </span>
                  {item.shared && (
                    <Users aria-label={t("dataFilter.views.shared")} />
                  )}
                </DropdownMenuRadioItem>
                {hasActions && (
                  <DropdownMenuSub>
                    <Menu.SubmenuTrigger
                      openOnHover={false}
                      className={styles.more()}
                      data-current={item === selected ? "" : undefined}
                      aria-label={t("dataFilter.views.actions", {
                        name: item.name,
                      })}
                    >
                      <Ellipsis className={styles.icon()} />
                    </Menu.SubmenuTrigger>
                    <DropdownMenuSubContent
                      className={styles.actions()}
                      sideOffset={4}
                    >
                      {editable && views.onRename && (
                        <DropdownMenuItem
                          onClick={() => onAction("rename", item)}
                        >
                          <Pencil />
                          {t("dataFilter.views.rename")}
                        </DropdownMenuItem>
                      )}
                      {views.onCreate && (
                        <DropdownMenuItem
                          onClick={() => onAction("duplicate", item)}
                        >
                          <Copy />
                          {t("dataFilter.views.duplicate")}
                        </DropdownMenuItem>
                      )}
                      {editable && views.onShare && (
                        <DropdownMenuItem
                          onClick={() => onAction("share", item)}
                        >
                          <Users />
                          {item.shared
                            ? t("dataFilter.views.unshare")
                            : t("dataFilter.views.share")}
                        </DropdownMenuItem>
                      )}
                      {editable && views.onDelete && (
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => onAction("delete", item)}
                        >
                          <Trash2 />
                          {t("dataFilter.views.delete")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
              </div>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
