import { Page } from "./thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "./thread-ui/page-layout/index.js";
import { ResourceCard } from "./resource-card.js";
import type { PageProps } from "./thread-ui/page/index.js";
import type { ResourceCardProps } from "./resource-card.js";

export type ResourcePageProps<Row extends object> = PageProps &
  Pick<
    ResourceCardProps<Row>,
    "view" | "empty" | "feedback" | "rowActions" | "onRowClick" | "getRowId"
  >;

/** Keep dialogs mounted through list retries. */
export function ResourcePage<Row extends object>({
  children,
  view,
  empty,
  feedback,
  rowActions,
  onRowClick,
  getRowId,
  ...page
}: ResourcePageProps<Row>) {
  return (
    <Page variant="full" {...page}>
      <PageLayout>
        <PageLayoutSection>
          {children}
          <ResourceCard
            label={typeof page.title === "string" ? page.title : undefined}
            view={view}
            empty={empty}
            feedback={feedback}
            rowActions={rowActions}
            onRowClick={onRowClick}
            getRowId={getRowId}
          />
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
