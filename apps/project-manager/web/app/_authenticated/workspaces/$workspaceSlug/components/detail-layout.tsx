import {
  PageLayout,
  PageLayoutSection,
} from "@/components/thread-ui/page-layout/index.js";
import type { ReactNode } from "react";

// Flatten the two columns only when stacked. Keep one mounted copy of each form and draft.
export function DetailLayout({
  editor,
  properties,
  related,
  discussion,
  children,
}: {
  editor?: ReactNode;
  properties?: ReactNode;
  related: ReactNode;
  discussion: ReactNode;
  children: ReactNode;
}) {
  return (
    <PageLayout>
      {editor && (
        <PageLayoutSection className="@max-3xl/page-layout:-order-2">
          {editor}
        </PageLayoutSection>
      )}
      <PageLayoutSection
        span={properties || related ? "2/3" : "full"}
        className="@max-3xl/page-layout:contents"
      >
        <div className="col-span-full space-y-4">{children}</div>
        {discussion && (
          <div className="col-span-full @max-3xl/page-layout:order-2">
            {discussion}
          </div>
        )}
      </PageLayoutSection>
      {(properties || related) && (
        <PageLayoutSection span="1/3" className="@max-3xl/page-layout:contents">
          {properties && (
            <div className="col-span-full @max-3xl/page-layout:-order-1">
              {properties}
            </div>
          )}
          <div className="col-span-full space-y-4 empty:hidden @max-3xl/page-layout:order-1">
            {related}
          </div>
        </PageLayoutSection>
      )}
    </PageLayout>
  );
}
