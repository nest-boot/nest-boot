import { useState } from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { refreshAfterMutation } from "@/lib/refresh-after-mutation";
import { PageLayoutSection } from "@/components/thread-ui/page-layout";
import { toast } from "@/components/thread-ui/toast";
import { alertDialog } from "@/components/thread-ui/alert-dialog";
import { Button } from "@/components/thread-ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/thread-ui/card/index.js";
import { graphql } from "@/gql";

const GET_ACCOUNTS_FROM_USER_SECURITY = graphql(`
  query getAccountsFromUserSecurity($after: String) {
    currentUser {
      id
      accounts(
        first: 20
        after: $after
        orderBy: { field: CREATED_AT, direction: DESC }
      ) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            id
            accountId
            providerId
            scopes
            createdAt
          }
        }
      }
    }
  }
`);

const GET_SOCIAL_PROVIDERS_FROM_USER_SECURITY = graphql(`
  query getSocialProvidersFromUserSecurity {
    socialProviders {
      id
      name
    }
  }
`);

const CURRENT_USER_ACCOUNT_UNLINK_FROM_USER_SECURITY = graphql(`
  mutation currentUserAccountUnlinkFromUserSecurity($id: ID!) {
    currentUserAccountUnlink(id: $id)
  }
`);

const CURRENT_USER_ACCOUNT_LINK_FROM_USER_SECURITY = graphql(`
  mutation currentUserAccountLinkFromUserSecurity(
    $input: CurrentUserAccountLinkInput!
  ) {
    currentUserAccountLink(input: $input) {
      url
      redirect
    }
  }
`);

export function LinkedAccounts() {
  const { t } = useTranslation();
  const {
    data: accountData,
    loading: accountsLoading,
    fetchMore: fetchMoreAccounts,
    refetch: refetchAccounts,
  } = useQuery(GET_ACCOUNTS_FROM_USER_SECURITY);
  const { data: socialProviderData } = useQuery(
    GET_SOCIAL_PROVIDERS_FROM_USER_SECURITY,
  );
  const [currentUserAccountUnlink] = useMutation(
    CURRENT_USER_ACCOUNT_UNLINK_FROM_USER_SECURITY,
  );
  const [currentUserAccountLink] = useMutation(
    CURRENT_USER_ACCOUNT_LINK_FROM_USER_SECURITY,
  );
  const [unlinkingAccountId, setUnlinkingAccountId] = useState<string>();
  const [linkingProviderId, setLinkingProviderId] = useState<string>();
  const accounts =
    accountData?.currentUser?.accounts.edges.map(({ node }) => node) ?? [];
  const socialProviders = socialProviderData?.socialProviders ?? [];
  const linkableProviders =
    accountData && !accountData.currentUser?.accounts.pageInfo.hasNextPage
      ? socialProviders.filter(
          (provider) =>
            !accounts.some((account) => account.providerId === provider.id),
        )
      : [];
  const handleUnlinkAccount = async (accountId: string) => {
    const confirmed = await alertDialog({
      title: t("user:security.accounts.unlink_confirm_title"),
      description: t("user:security.accounts.unlink_confirm_description"),
      confirmText: t("user:security.accounts.unlink"),
      cancelText: t("action.cancel"),
      variant: "destructive",
    });
    if (!confirmed) return;

    setUnlinkingAccountId(accountId);
    try {
      const result = await currentUserAccountUnlink({
        variables: { id: accountId },
      });
      if (!result.data?.currentUserAccountUnlink) {
        throw new Error(t("user:security.accounts.unlink_failed"));
      }
      await refreshAfterMutation(() => refetchAccounts());
      toast.add({
        type: "success",
        title: t("user:security.accounts.unlinked"),
      });
    } catch (cause) {
      toast.add({
        type: "error",
        title:
          cause instanceof Error
            ? cause.message
            : t("user:security.accounts.unlink_failed"),
      });
    } finally {
      setUnlinkingAccountId(undefined);
    }
  };

  const handleLinkAccount = async (providerId: string) => {
    setLinkingProviderId(providerId);
    try {
      const callbackURL = new URL("/user/security", window.location.origin);
      const result = await currentUserAccountLink({
        variables: {
          input: {
            provider: providerId,
            callbackURL: callbackURL.toString(),
            errorCallbackURL: callbackURL.toString(),
          },
        },
      });
      const url = result.data?.currentUserAccountLink.url;
      if (!url) throw new Error(t("user:security.accounts.link_failed"));
      window.location.assign(url);
    } catch (cause) {
      toast.add({
        type: "error",
        title:
          cause instanceof Error
            ? cause.message
            : t("user:security.accounts.link_failed"),
      });
      setLinkingProviderId(undefined);
    }
  };

  return (
    <>
      <PageLayoutSection>
        <Card>
          <CardHeader>
            <CardTitle>{t("user:security.accounts.title")}</CardTitle>
            <CardDescription>
              {t("user:security.accounts.description")}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {accountsLoading ? (
              <p className="text-muted-foreground text-sm">
                {t("user:security.accounts.loading")}
              </p>
            ) : (
              <div className="divide-y">
                {accounts.map((account) => {
                  const credential = account.providerId === "credential";
                  return (
                    <div
                      key={account.id}
                      className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="font-medium capitalize">
                          {socialProviders.find(
                            (provider) => provider.id === account.providerId,
                          )?.name ?? account.providerId}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {account.accountId}
                        </p>
                      </div>
                      {!credential &&
                      (accountData?.currentUser?.accounts.edges.length ?? 0) >
                        1 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          loading={unlinkingAccountId === account.id}
                          onClick={() => handleUnlinkAccount(account.id)}
                        >
                          {t("user:security.accounts.unlink")}
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
          {linkableProviders.length > 0 && (
            <CardFooter>
              <div className="flex flex-wrap gap-2">
                {linkableProviders.map((provider) => (
                  <Button
                    key={provider.id}
                    type="button"
                    variant="outline"
                    disabled={linkingProviderId !== undefined}
                    loading={linkingProviderId === provider.id}
                    onClick={() => handleLinkAccount(provider.id)}
                  >
                    {t("user:security.accounts.link", {
                      provider: provider.name,
                    })}
                  </Button>
                ))}
              </div>
            </CardFooter>
          )}
        </Card>
      </PageLayoutSection>

      {accountData?.currentUser?.accounts.pageInfo.hasNextPage && (
        <PageLayoutSection>
          <Button
            variant="outline"
            loading={accountsLoading}
            onClick={() =>
              fetchMoreAccounts({
                variables: {
                  after: accountData.currentUser?.accounts.pageInfo.endCursor,
                },
                updateQuery: (previous, { fetchMoreResult }) => {
                  if (!previous.currentUser || !fetchMoreResult.currentUser)
                    return fetchMoreResult;
                  return {
                    ...fetchMoreResult,
                    currentUser: {
                      ...fetchMoreResult.currentUser,
                      accounts: {
                        ...fetchMoreResult.currentUser.accounts,
                        edges: [
                          ...previous.currentUser.accounts.edges,
                          ...fetchMoreResult.currentUser.accounts.edges,
                        ],
                      },
                    },
                  };
                },
              })
            }
          >
            {t("action.load_more")}
          </Button>
        </PageLayoutSection>
      )}
    </>
  );
}
