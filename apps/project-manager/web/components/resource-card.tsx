import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "./thread-ui/card/index.js";
import { ResourceTable } from "./resource-table.js";
import type {
  IdentifiableResource,
  ResourceTableProps,
} from "./resource-table.js";
import type { ReactNode } from "react";

export type ResourceCardProps<Resource extends IdentifiableResource> =
  ResourceTableProps<Resource> & {
    title?: ReactNode;
    actions?: ReactNode;
    label?: string;
    /** Collapse an unfiltered empty collection without hiding search results or errors. */
    hideWhenEmpty?: boolean;
  };

export function ResourceCard<Resource extends IdentifiableResource>({
  title,
  actions,
  label,
  hideWhenEmpty,
  ...table
}: ResourceCardProps<Resource>) {
  const { view } = table;
  const collapsed =
    hideWhenEmpty &&
    !view.filtered &&
    !view.tableProps.data.length &&
    !view.tableProps.pagination &&
    !view.error &&
    !table.feedback;
  return (
    <Card aria-busy={view.initialLoading}>
      {(title || actions) && (
        <CardHeader>
          {title && (
            <CardTitle>
              <h2>{title}</h2>
            </CardTitle>
          )}
          {actions && <CardAction>{actions}</CardAction>}
        </CardHeader>
      )}
      {!collapsed && (
        <CardContent>
          <section aria-label={label} className="space-y-3">
            <ResourceTable {...table} />
          </section>
        </CardContent>
      )}
    </Card>
  );
}
