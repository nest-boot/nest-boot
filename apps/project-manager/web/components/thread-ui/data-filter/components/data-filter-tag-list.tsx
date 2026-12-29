import { tv } from "tailwind-variants";
import { CirclePlus } from "lucide-react";

import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { useDataFilterContext } from "./data-filter-context.js";
import {
  DataFilterFixedTags,
  DataFilterTagItem,
} from "./data-filter-tag-item.js";
import type { DataFilterTagsProps } from "./data-filter-tag-item.js";

const tagList = tv({
  base: "flex h-8 group-data-[size=sm]/filter:h-6 min-w-0 items-center gap-1 overflow-x-auto overscroll-x-contain px-1 [scrollbar-width:none] [&>button]:shrink-0",
});

export function DataFilterTagList({ tags, fixedFilters }: DataFilterTagsProps) {
  const { t } = useTranslation("thread-ui");
  const { hiddenFilters, setFilterVisible } = useDataFilterContext();

  return (
    <div className={tagList()} data-slot="data-filter-tag-list">
      <DataFilterFixedTags fixedFilters={fixedFilters} />
      {tags.map((item) => {
        return <DataFilterTagItem key={item.field} item={item} inline />;
      })}

      {hiddenFilters.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button size="xs" type="button" variant="ghost">
                <span>{t("dataFilter.addFilter")}</span>
                <CirclePlus />
              </Button>
            }
          />

          <DropdownMenuContent className="w-64">
            {hiddenFilters.map(({ field, label }) => {
              return (
                <DropdownMenuItem
                  key={field}
                  onClick={() => {
                    setFilterVisible(field, true);
                  }}
                >
                  {label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
