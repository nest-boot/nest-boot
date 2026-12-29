import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BulkHistoryDialog } from "./bulk-history-dialog.js";
import { Page } from "./thread-ui/page/index.js";
import {
  PageLayout,
  PageLayoutSection,
} from "./thread-ui/page-layout/index.js";
import { useResourceBulkActions } from "./resource-bulk-actions.js";
import { ResourceCard } from "./resource-card.js";
import type {
  MatchingTargets,
  ResourceBulkActions,
} from "./resource-bulk-actions.js";
import type { PageProps } from "./thread-ui/page/index.js";
import type { ResourceCardProps } from "./resource-card.js";

export type ResourcePageProps<Resource extends { id: string }> = PageProps & {
  bulk?: ResourceBulkActions<Resource>;
  view: ResourceCardProps<Resource>["view"] & {
    matching?: MatchingTargets;
  };
} & Pick<
    ResourceCardProps<Resource>,
    "empty" | "feedback" | "resourceActions" | "onResourceClick"
  >;

/** Keep dialogs mounted through list retries. */
export function ResourcePage<Resource extends { id: string }>({
  children,
  view,
  empty,
  feedback,
  resourceActions,
  onResourceClick,
  bulk,
  ...page
}: ResourcePageProps<Resource>) {
  const { t } = useTranslation("common");
  const [history, setHistory] = useState(false);
  const showHistory = () => setHistory(true);
  const { pending, render, allResourcesSelected, setAllResourcesSelected } =
    useResourceBulkActions(bulk, view.refresh, view.matching, showHistory);
  return (
    <Page
      variant="full"
      {...page}
      secondaryActions={
        bulk && view.matching
          ? [
              ...(page.secondaryActions ?? []),
              { label: t("bulk.history"), onAction: showHistory },
            ]
          : page.secondaryActions
      }
      inert={pending || page.inert}
      aria-busy={pending || page["aria-busy"]}
    >
      <PageLayout>
        <PageLayoutSection>
          {children}
          {history && bulk && view.matching && (
            <BulkHistoryDialog
              workspace={view.matching.workspace}
              onClose={() => setHistory(false)}
            />
          )}
          <ResourceCard
            label={typeof page.title === "string" ? page.title : undefined}
            view={view}
            empty={empty}
            feedback={feedback}
            bulkActions={
              !allResourcesSelected &&
              bulk?.canSelect &&
              !view.tableProps.data.some(bulk.canSelect)
                ? undefined
                : render
            }
            allResourcesSelected={allResourcesSelected}
            onAllResourcesSelectedChange={
              view.matching &&
              (view.tableProps.pagination || allResourcesSelected)
                ? setAllResourcesSelected
                : undefined
            }
            isResourceSelectable={bulk?.canSelect}
            resourceActions={resourceActions}
            onResourceClick={onResourceClick}
          />
        </PageLayoutSection>
      </PageLayout>
    </Page>
  );
}
