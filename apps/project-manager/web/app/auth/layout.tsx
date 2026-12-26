import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { graphql } from "@/gql";

const GET_CURRENT_USER_FROM_AUTH_LAYOUT = graphql(`
  query getCurrentUserFromAuthLayout {
    currentUser {
      id
    }
  }
`);

export const Route = createFileRoute("/auth")({
  component: () => <Outlet />,
  beforeLoad: async ({ context: { apolloClient, i18n } }) => {
    const [{ data }] = await Promise.all([
      apolloClient.query({
        query: GET_CURRENT_USER_FROM_AUTH_LAYOUT,
        fetchPolicy: "network-only",
        errorPolicy: "all",
      }),
      i18n.loadNamespaces("auth"),
    ]);

    if (data?.currentUser) {
      throw redirect({
        to: "/workspaces",
      });
    }
  },
});
