import { resolveAuthFeatures } from "./resolve-auth-features.util.js";

describe("resolveAuthFeatures", () => {
  it.each([
    {
      label: "defaults all optional features to false",
      options: {},
      expected: {
        admin: false,
        workspace: false,
        systemAccount: false,
        userApiKey: false,
        workspaceApiKey: false,
        systemApiKey: false,
        systemApiKeyManagement: false,
        apiKey: false,
        apiKeyGraphQL: false,
      },
    },
    {
      label:
        "keeps scope credentials off when apiKey.enabled is false or scopes are omitted",
      options: {
        admin: { enabled: false },
        workspace: { enabled: true },
        apiKey: {
          enabled: false,
          user: { enabled: true },
          workspace: { enabled: true },
          system: { enabled: true },
        },
      },
      expected: {
        admin: false,
        workspace: true,
        systemAccount: false,
        userApiKey: false,
        workspaceApiKey: false,
        systemApiKey: false,
        systemApiKeyManagement: false,
        apiKey: false,
        apiKeyGraphQL: false,
      },
    },
    {
      label:
        "keeps apiKey persistence and GraphQL off when apiKey.enabled has no active scope",
      options: {
        admin: { enabled: true },
        apiKey: { enabled: true, system: { enabled: false } },
      },
      expected: {
        admin: true,
        workspace: false,
        systemAccount: true,
        userApiKey: false,
        workspaceApiKey: false,
        systemApiKey: false,
        systemApiKeyManagement: false,
        apiKey: false,
        apiKeyGraphQL: false,
      },
    },
    {
      label: "requires workspace.enabled for workspaceApiKey",
      options: {
        workspace: { enabled: false },
        apiKey: { enabled: true, workspace: { enabled: true } },
      },
      expected: {
        admin: false,
        workspace: false,
        systemAccount: false,
        userApiKey: false,
        workspaceApiKey: false,
        systemApiKey: false,
        systemApiKeyManagement: false,
        apiKey: false,
        apiKeyGraphQL: false,
      },
    },
    {
      label:
        "enables user and workspace API keys independently of administration",
      options: {
        workspace: { enabled: true },
        apiKey: {
          enabled: true,
          user: { enabled: true },
          workspace: { enabled: true },
        },
      },
      expected: {
        admin: false,
        workspace: true,
        systemAccount: false,
        userApiKey: true,
        workspaceApiKey: true,
        systemApiKey: false,
        systemApiKeyManagement: false,
        apiKey: true,
        apiKeyGraphQL: true,
      },
    },
    {
      label:
        "enables system API-key authentication without GraphQL management when admin is disabled",
      options: {
        admin: { enabled: false },
        apiKey: { enabled: true, system: { enabled: true } },
      },
      expected: {
        admin: false,
        workspace: false,
        systemAccount: true,
        userApiKey: false,
        workspaceApiKey: false,
        systemApiKey: true,
        systemApiKeyManagement: false,
        apiKey: true,
        apiKeyGraphQL: false,
      },
    },
    {
      label:
        "enables system API-key management when both admin and system keys are enabled",
      options: {
        admin: { enabled: true },
        apiKey: { enabled: true, system: { enabled: true } },
      },
      expected: {
        admin: true,
        workspace: false,
        systemAccount: true,
        userApiKey: false,
        workspaceApiKey: false,
        systemApiKey: true,
        systemApiKeyManagement: true,
        apiKey: true,
        apiKeyGraphQL: true,
      },
    },
  ])("$label", ({ options, expected }) => {
    expect(resolveAuthFeatures(options)).toEqual(expected);
  });
});
