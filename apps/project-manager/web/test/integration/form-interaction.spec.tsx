import { MockedProvider } from "@apollo/client/testing/react";
import { GraphQLError } from "graphql";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { cleanup } from "vitest-browser-react";
import { LoginForm } from "@/app/auth/components/login-form";
import { ApiKeyFormPage } from "@/components/api-key-form-page";
import { SystemAccountFormPage } from "@/components/system-account-form-page";
import { WorkspaceServiceAccountForm } from "@/components/workspace-service-account-form";
import { Permission, WorkspaceRole } from "@/gql/graphql";
import { graphql } from "@/gql";
import { createAbility, createAbilitySubject } from "@/lib/ability";
import { ensureTestI18n, renderWithRouter } from "./test-providers";
import type { MockedResponse } from "@apollo/client/testing";

const GET_SOCIAL_PROVIDERS = graphql(`
  query getSocialProvidersFromLoginForm {
    authEmailPasswordEnabled
    socialProviders {
      id
      name
    }
  }
`);

const GET_PASSWORD_POLICY = graphql(`
  query getPasswordPolicy {
    passwordPolicy {
      minLength
      maxLength
    }
  }
`);

const AUTH_SIGN_IN_FROM_LOGIN_FORM = graphql(`
  mutation authSignInFromLoginForm($input: AuthSignInInput!) {
    authSignIn(input: $input) {
      user {
        id
      }
    }
  }
`);

const WORKSPACE_MEMBER_ADD_FROM_WORKSPACE_MEMBERS_ROUTE = graphql(`
  mutation workspaceMemberAddFromWorkspaceMembersRoute(
    $input: WorkspaceMemberAddInput!
  ) {
    workspaceMemberAdd(input: $input) {
      id
    }
  }
`);

vi.mock("@/app/_authenticated/contexts/created-api-key-context", () => ({
  useCreatedApiKey: () => ({ secret: undefined }),
}));

vi.mock("@/app/_authenticated/contexts/auth-user-context", () => ({
  useAuthUserContext: () => ({ id: "administrator" }),
}));

afterEach(async () => {
  await cleanup();
  await ensureTestI18n("en");
});

describe("LoginForm, WorkspaceServiceAccountForm, ApiKeyFormPage, and SystemAccountFormPage browser integration", () => {
  it("offers only configured providers when email login is disabled", async () => {
    const socialProviders = [
      { id: "gitlab", name: "GitLab" },
      { id: "github", name: "GitHub" },
      { id: "google", name: "Google" },
      { id: "facebook", name: "Facebook" },
      { id: "oidc", name: "SSO" },
    ];
    const mocks = [
      {
        request: { query: GET_SOCIAL_PROVIDERS },
        result: { data: { authEmailPasswordEnabled: false, socialProviders } },
      },
    ];
    await renderWithRouter(
      () => (
        <MockedProvider mocks={mocks}>
          <LoginForm mode="login" />
        </MockedProvider>
      ),
      "/auth/login",
    );
    for (const { name } of socialProviders) {
      await expect
        .element(page.getByRole("button", { name: "Continue with " + name }))
        .toBeVisible();
    }
    await expect.element(page.getByRole("tablist")).not.toBeInTheDocument();
    await expect.element(page.getByLabelText("Email")).not.toBeInTheDocument();
    await expect
      .element(page.getByLabelText("Password"))
      .not.toBeInTheDocument();
  });

  it("validates LoginForm registration password bounds, focuses invalid login inputs, and retries after server failure", async () => {
    const registerMocks: Array<MockedResponse> = [
      {
        request: { query: GET_SOCIAL_PROVIDERS },
        result: {
          data: { authEmailPasswordEnabled: true, socialProviders: [] },
        },
      },
      {
        request: { query: GET_PASSWORD_POLICY },
        result: {
          data: { passwordPolicy: { minLength: 6, maxLength: 10 } },
        },
      },
    ];

    const registerView = await renderWithRouter(
      () => (
        <MockedProvider mocks={registerMocks}>
          <LoginForm mode="register" />
        </MockedProvider>
      ),
      "/auth/register",
    );

    await page.getByLabelText("Name").fill("Ada");
    await page.getByLabelText("Email").fill("ada@example.com");
    const registerPassword = page.getByLabelText("Password");
    await registerPassword.fill("12345");
    await page
      .getByRole("button", { name: "Create account", exact: true })
      .click();

    await expect
      .element(page.getByText("Password must contain at least 6 characters."))
      .toBeVisible();
    await registerPassword.fill("12345678901");
    await expect
      .element(page.getByText("Password must contain at most 10 characters."))
      .toBeVisible();
    await registerView.unmount();

    let loginAttempts = 0;
    const loginMocks: Array<MockedResponse> = [
      {
        request: { query: GET_SOCIAL_PROVIDERS },
        result: {
          data: { authEmailPasswordEnabled: true, socialProviders: [] },
        },
      },
      {
        request: {
          query: AUTH_SIGN_IN_FROM_LOGIN_FORM,
          variables: {
            input: {
              email: "retry@example.com",
              password: "short",
              rememberMe: true,
            },
          },
        },
        result: () => {
          loginAttempts++;
          return {
            errors: [new GraphQLError("Temporary sign-in failure")],
          };
        },
      },
      {
        request: {
          query: AUTH_SIGN_IN_FROM_LOGIN_FORM,
          variables: {
            input: {
              email: "retry@example.com",
              password: "short",
              rememberMe: true,
            },
          },
        },
        result: () => {
          loginAttempts++;
          return {
            errors: [new GraphQLError("Invalid credentials")],
          };
        },
      },
    ];

    await renderWithRouter(
      () => (
        <MockedProvider mocks={loginMocks}>
          <LoginForm mode="login" />
        </MockedProvider>
      ),
      "/auth/login",
    );

    const emailInput = page.getByLabelText("Email");
    const passwordInput = page.getByLabelText("Password");
    const signInButton = page.getByRole("button", {
      name: "Sign in",
      exact: true,
    });

    await signInButton.click();
    await expect.element(emailInput).toHaveAttribute("aria-invalid", "true");
    await expect.poll(() => document.activeElement).toBe(emailInput.element());
    expect(loginAttempts).toBe(0);

    await emailInput.fill("retry@example.com");
    await passwordInput.fill("short");
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => loginAttempts).toBe(1);
    await expect
      .element(page.getByText("Temporary sign-in failure").first())
      .toBeVisible();

    // Blurring must keep the form-level request error visible
    emailInput.element().focus();
    (emailInput.element() as HTMLElement).blur();
    await expect
      .element(page.getByText("Temporary sign-in failure").first())
      .toBeVisible();

    await signInButton.click();
    await expect.poll(() => loginAttempts).toBe(2);
    await expect
      .element(page.getByText("Invalid credentials").first())
      .toBeVisible();
  });

  it("validates WorkspaceServiceAccountForm names across languages, preserves grants on failure, and navigates after retry", async () => {
    let attempts = 0;
    const mocks: Array<MockedResponse> = [
      {
        request: {
          query: WORKSPACE_MEMBER_ADD_FROM_WORKSPACE_MEMBERS_ROUTE,
          variables: {
            input: {
              type: "SERVICE_ACCOUNT",
              name: "CI Runner",
              roles: [WorkspaceRole.MEMBER],
              permissions: [Permission.WORKSPACE__READ],
            },
          },
        },
        result: () => {
          attempts++;
          return {
            errors: [new GraphQLError("Temporary service account failure")],
          };
        },
      },
      {
        request: {
          query: WORKSPACE_MEMBER_ADD_FROM_WORKSPACE_MEMBERS_ROUTE,
          variables: {
            input: {
              type: "SERVICE_ACCOUNT",
              name: "CI Runner",
              roles: [WorkspaceRole.MEMBER],
              permissions: [Permission.WORKSPACE__READ],
            },
          },
        },
        result: () => {
          attempts++;
          return {
            data: {
              workspaceMemberAdd: {
                __typename: "WorkspaceMember",
                id: "member-42",
              },
            },
          };
        },
      },
    ];

    const { router, i18n } = await renderWithRouter(
      () => (
        <MockedProvider mocks={mocks}>
          <WorkspaceServiceAccountForm
            workspaceSlug="ws-9"
            roleOptions={[
              {
                role: WorkspaceRole.MEMBER,
                grantable: true,
              },
            ]}
            permissionOptions={[
              {
                permission: Permission.WORKSPACE__READ,
                grantable: true,
              },
            ]}
          />
        </MockedProvider>
      ),
      "/workspaces/ws-9/settings/members/create-service-account",
    );

    const nameInput = page.getByLabelText("Name");
    await nameInput.fill("   ");
    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect.element(nameInput).toHaveAttribute("aria-invalid", "true");
    expect(attempts).toBe(0);

    // Bypass native maxlength to exercise localized Zod max-length validation
    await i18n.changeLanguage("zh");
    const zhNameEl = page.getByLabelText("名称").element() as HTMLInputElement;
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!.call(zhNameEl, "a".repeat(256));
    zhNameEl.dispatchEvent(new Event("input", { bubbles: true }));
    await expect
      .element(page.getByText("最多输入 255 个字符。", { exact: true }))
      .toBeVisible();

    await i18n.changeLanguage("en");
    await page.getByLabelText("Name").fill("CI Runner");
    await page.getByRole("checkbox", { name: "Member", exact: true }).click();
    await page.getByRole("checkbox", { name: /Read Workspace/i }).click();
    await userEvent.keyboard("{Enter}");

    await expect.poll(() => attempts).toBe(1);
    await expect
      .element(page.getByText("Temporary service account failure"))
      .toBeVisible();
    await expect
      .element(page.getByRole("checkbox", { name: "Member", exact: true }))
      .toBeChecked();

    await page.getByRole("button", { name: "Create", exact: true }).click();
    await expect.poll(() => attempts).toBe(2);
    await expect
      .poll(() => router.state.location.pathname)
      .toBe("/workspaces/ws-9/settings/members/member-42");
  });

  it("syncs incoming server snapshots in ApiKeyFormPage, confirms revocation via AlertDialog, and enforces SystemAccountFormPage field abilities", async () => {
    let releaseFirstSave!: () => void;
    const onSave = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            releaseFirstSave = resolve;
          }),
      )
      .mockResolvedValue(undefined);
    const onRevoke = vi.fn().mockResolvedValue(undefined);

    const baseKey = {
      id: "key-1",
      name: "Initial key",
      permissions: [Permission.ADMIN__USER__READ] as Array<Permission>,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      revokedAt: null,
      start: "sys_abc",
      prefix: "sys_",
      lastUsedAt: null,
      expiresAt: null,
    };

    const ability = createAbility([
      {
        actions: ["write"],
        subjects: ["SystemApiKey"],
        fields: ["name", "permissions", "revokedAt"],
        inverted: false,
      },
    ]);
    const subject = createAbilitySubject("SystemApiKey", baseKey);

    let updateServerKey!: (next: typeof baseKey) => void;
    function StatefulKeyEditor() {
      const [keyState, setKeyState] = useState(baseKey);
      updateServerKey = setKeyState;
      return (
        <ApiKeyFormPage
          apiKey={keyState}
          listPath="/admin/api-keys"
          permissionOptions={[
            {
              value: Permission.ADMIN__USER__READ,
              name: "Read Users",
              description: "",
            },
            {
              value: Permission.ADMIN__USER__UPDATE,
              name: "Update Users",
              description: "",
            },
          ]}
          canWrite={ability.can("write", subject)}
          canEditName={ability.can("write", subject, "name")}
          canEditPermissions={ability.can("write", subject, "permissions")}
          canRevoke={ability.can("write", subject, "revokedAt")}
          onSave={onSave}
          onRevoke={onRevoke}
        />
      );
    }

    const keyView = await renderWithRouter(
      () => <StatefulKeyEditor />,
      "/admin/api-keys/key-1",
    );

    const nameInput = page.getByLabelText("Name");
    await nameInput.fill("Draft key name");

    updateServerKey({
      ...baseKey,
      permissions: [
        Permission.ADMIN__USER__READ,
        Permission.ADMIN__USER__UPDATE,
      ],
      updatedAt: "2026-01-02T00:00:00.000Z",
    });

    await expect.element(nameInput).toHaveValue("Draft key name");
    await expect
      .element(page.getByRole("checkbox", { name: "Update Users" }))
      .toBeChecked();

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => onSave.mock.calls.length).toBe(1);
    await expect.element(nameInput).toBeDisabled();
    releaseFirstSave();
    await expect.element(nameInput).toBeEnabled();

    // Cancel and then confirm Revoke in real AlertDialog
    await page.getByRole("button", { name: "Revoke", exact: true }).click();
    const dialog = page.getByRole("alertdialog");
    await expect.element(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect
      .poll(() => document.querySelectorAll('[role="alertdialog"]').length)
      .toBe(0);
    expect(onRevoke).not.toHaveBeenCalled();

    await page.getByRole("button", { name: "Revoke", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Revoke", exact: true })
      .click();
    await expect.poll(() => onRevoke).toHaveBeenCalledOnce();
    await keyView.unmount();

    const onToggle = vi.fn().mockResolvedValue(undefined);
    const onSystemSave = vi.fn().mockResolvedValue(undefined);
    await renderWithRouter(
      () => (
        <SystemAccountFormPage
          account={{
            id: "acc-1",
            name: "Automation",
            enabled: true,
            updatedAt: "2026-01-01T00:00:00.000Z",
            permissions: [],
          }}
          canWrite={true}
          canEditName={false}
          canEditPermissions={false}
          canToggle={true}
          options={[]}
          onSave={onSystemSave}
          onToggle={onToggle}
        />
      ),
      "/admin/system-accounts/acc-1",
    );

    await expect.element(page.getByLabelText("Name")).toBeDisabled();
    expect(document.querySelector('button[type="submit"]')).toBeNull();
    await page.getByRole("button", { name: "Disable", exact: true }).click();
    await expect.poll(() => onToggle).toHaveBeenCalledOnce();
    expect(onSystemSave).not.toHaveBeenCalled();
  });
});
