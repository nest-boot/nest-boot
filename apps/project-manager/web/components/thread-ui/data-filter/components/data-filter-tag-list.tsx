import { Plus } from "lucide-react";

import { useTranslation } from "react-i18next";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/thread-ui/dropdown-menu/index.js";
import { useDataFilterContext } from "./data-filter-context.js";
import { DataFilterTagItem } from "./data-filter-tag-item.js";
import type { FC } from "react";

export const DataFilterTagList: FC = () => {
  const { t } = useTranslation("thread-ui");
  const { visibleFilters, hiddenFilters, setFilterVisible } =
    useDataFilterContext();

  return (
    <div className="flex flex-wrap gap-1" data-slot="data-filter-tag-list">
      {visibleFilters.map((item) => {
        return <DataFilterTagItem key={item.field} item={item} />;
      })}

      {hiddenFilters.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button size="xs" type="button" variant="secondary">
                <span>{t("dataFilter.addFilter")}</span>
                <Plus />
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
};
