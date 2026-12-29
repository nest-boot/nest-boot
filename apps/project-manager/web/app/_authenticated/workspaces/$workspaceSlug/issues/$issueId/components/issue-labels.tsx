import { Plus, X } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { QueryReadError } from "@/components/query-feedback.js";
import { Button } from "@/components/thread-ui/button/index.js";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { Checkbox } from "@/components/thread-ui/checkbox/index.js";
import { dropdownItemVariants } from "@/components/thread-ui/common/index.js";
import { DataFilter } from "@/components/thread-ui/data-filter/index.js";
import { Label as FieldLabel } from "@/components/thread-ui/label/index.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/thread-ui/popover/index.js";
import { graphql } from "@/gql/index.js";
import { labelGroups, withLabel } from "../../../components/label-selection.js";
import { useLabelCatalog } from "../../../hooks/use-label-catalog.js";
import type { Label } from "../../../hooks/use-label-catalog.js";

const issueLabelChoicesQuery = graphql(`
  query IssueLabelChoices($after: String) {
    labels: issueLabels(first: 20, after: $after) {
      edges {
        node {
          id
          name
          color
          isGroup
          retiredAt
          groupType
          parent {
            id
            name
            groupType
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

type Selection = {
  labels: Array<Label>;
  disabled: boolean;
  onChange: (labels: Array<Label>) => void;
};

export function IssueLabels({
  editable,
  ...selection
}: Selection & { editable: boolean }) {
  const { t } = useTranslation("label");
  const { labels, onChange, disabled } = selection;
  const title = t("title");
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {editable && (
          <CardAction>
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    type="button"
                    size="icon-sm"
                    aria-label={t("add")}
                    disabled={disabled}
                  />
                }
              >
                <Plus aria-hidden />
              </PopoverTrigger>
              <PopoverContent
                align="end"
                aria-label={title}
                className="max-w-[calc(100vw-1.5rem)]"
              >
                <LabelPicker {...selection} />
              </PopoverContent>
            </Popover>
          </CardAction>
        )}
      </CardHeader>
      {!!labels.length && (
        <CardContent>
          <ul className="flex flex-wrap gap-1.5" aria-label={title}>
            {labels.map((label) => {
              const name = label.parent
                ? `${label.parent.name} / ${label.name}`
                : label.name;
              return (
                <li
                  key={label.id}
                  className="group/chip bg-muted hover:bg-foreground/10 relative inline-flex min-h-6 max-w-full min-w-9 items-center rounded-lg px-2 text-sm"
                >
                  <span
                    title={name}
                    className={
                      editable
                        ? "truncate pointer-coarse:pe-5 pointer-fine:group-focus-within/chip:[clip-path:inset(0_1rem_0_0)] pointer-fine:group-hover/chip:[clip-path:inset(0_1rem_0_0)]"
                        : "truncate"
                    }
                  >
                    {name}
                  </span>
                  {editable && (
                    <span className="absolute end-0 group-focus-within/chip:pointer-events-auto group-focus-within/chip:opacity-100 group-hover/chip:pointer-events-auto group-hover/chip:opacity-100 pointer-fine:pointer-events-none pointer-fine:opacity-0">
                      <Button
                        variant="ghost"
                        type="button"
                        size="icon-xs"
                        aria-label={t("remove", { name })}
                        disabled={disabled}
                        onClick={() =>
                          onChange(
                            labels.filter((item) => item.id !== label.id),
                          )
                        }
                      >
                        <X aria-hidden />
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      )}
    </Card>
  );
}

function LabelPicker({ labels, disabled, onChange }: Selection) {
  const { t } = useTranslation("label");
  const id = useId();
  const catalog = useLabelCatalog(issueLabelChoicesQuery);
  const [query, setQuery] = useState("");
  const ids = new Set(labels.map((label) => label.id));
  const choices = catalog.labels.filter(
    (label) => !label.isGroup && (!label.retiredAt || ids.has(label.id)),
  );
  const groups = labelGroups(choices, query);
  const term = query.trim();
  return (
    <div className="-m-4 flex max-h-[min(25rem,var(--available-height))] min-h-0 flex-col overflow-hidden">
      <div className="border-b px-3 py-2">
        <DataFilter
          size="sm"
          filters={[]}
          search={{ placeholder: t("search") }}
          loading={catalog.loading}
          onChange={({ query }) => setQuery(query)}
        />
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
        {catalog.error ? (
          <QueryReadError title={t("load_failed")} retry={catalog.refetch} />
        ) : catalog.loading ? (
          <p role="status" className="p-2">
            {t("loading")}
          </p>
        ) : !groups.size ? (
          <p className="text-muted-foreground p-2">
            {term ? t("no_match") : t("empty")}
          </p>
        ) : (
          [...groups].map(([group, items]) => (
            <div key={group}>
              {group && (
                <div className="text-muted-foreground px-2 py-1 text-xs">
                  {group} ·{" "}
                  {items[0].parent?.groupType === "SINGLE_SELECT"
                    ? t("single")
                    : t("multi")}
                </div>
              )}
              {items.map((label) => {
                const checked = ids.has(label.id);
                const next = checked
                  ? labels.filter((item) => item.id !== label.id)
                  : withLabel(labels, label);
                const controlId = id + label.id;
                return (
                  <div
                    key={label.id}
                    className="hover:bg-muted focus-within:bg-muted rounded-lg"
                  >
                    <FieldLabel htmlFor={controlId}>
                      <span
                        className={dropdownItemVariants({
                          className:
                            "flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1.5",
                        })}
                      >
                        <Checkbox
                          id={controlId}
                          checked={checked}
                          disabled={
                            disabled ||
                            (!checked &&
                              (next.length > 100 || !!label.retiredAt))
                          }
                          onCheckedChange={() => onChange(next)}
                        />
                        <span
                          className="min-w-0 truncate leading-5 font-normal"
                          title={label.name}
                        >
                          {label.name}
                        </span>
                        {label.retiredAt && t("retired")}
                      </span>
                    </FieldLabel>
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
