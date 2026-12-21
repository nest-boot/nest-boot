import { createFileRoute, Outlet } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useFumadocsLoader } from "fumadocs-core/source/client";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { z } from "zod";
import { i18n } from "../lib/i18n.js";
import { baseOptions } from "../lib/layout.shared.js";
import { source } from "../lib/source.js";

const loadTree = createServerFn({ method: "GET" })
  .validator(z.enum(i18n.languages))
  .handler(async ({ data: lang }) => ({
    pageTree: await source.serializePageTree(source.getPageTree(lang)),
  }));

export const Route = createFileRoute("/$lang/docs")({
  loader: ({ params }) => loadTree({ data: params.lang }),
  staleTime: Infinity,
  component: Layout,
});

function Layout() {
  const { lang } = Route.useParams();
  const { pageTree } = useFumadocsLoader(Route.useLoaderData());
  return (
    <DocsLayout {...baseOptions(lang)} tree={pageTree}>
      <Outlet />
    </DocsLayout>
  );
}
