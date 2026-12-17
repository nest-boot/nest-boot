import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { ThemeProvider } from "next-themes";
import { afterEach } from "vitest";
import { cleanup, render } from "vitest-browser-react";
import { AppProvider } from "@/components/thread-ui/app-provider";
import i18n from "@/lib/i18n";
import type { ReactNode } from "react";

await i18n.loadNamespaces([
  "auth",
  "admin",
  "sidebar",
  "api-key",
  "permission",
  "workspace",
  "workspace-member",
  "user",
  "thread-ui",
]);

export async function ensureTestI18n(language: "en" | "zh" = "en") {
  if (i18n.language !== language) {
    await i18n.changeLanguage(language);
  }
  return i18n;
}

afterEach(async () => {
  await cleanup();
});

export async function renderWithRouter(
  renderContent: () => ReactNode,
  initialEntry = "/",
) {
  await cleanup();
  await ensureTestI18n("en");
  const rootRoute = createRootRoute({
    component: () => (
      <ThemeProvider attribute="class" defaultTheme="light">
        <AppProvider i18n={i18n}>
          <Outlet />
        </AppProvider>
      </ThemeProvider>
    ),
  });
  const catchAllRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "$",
    component: () => <>{renderContent()}</>,
  });
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => <>{renderContent()}</>,
  });
  const routeTree = rootRoute.addChildren([indexRoute, catchAllRoute]);
  const history = createMemoryHistory({ initialEntries: [initialEntry] });
  const router = createRouter({ routeTree, history });
  await router.load();
  const view = await render(<RouterProvider router={router} />);
  return {
    ...view,
    unmount: async () => {
      await view.unmount();
      view.container.remove();
    },
    router,
    history,
    i18n,
  };
}
