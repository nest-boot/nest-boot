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
        "keeps scope credentials off when features.apiKey.enabled is false or scopes are omitted",
      options: {
        features: {
          admin: false,
          workspace: true,
          apiKey: { enabled: false, user: true, workspace: true, system: true },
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
        "keeps apiKey persistence and GraphQL off when features.apiKey.enabled has no active scope",
      options: {
        features: { admin: true, apiKey: { enabled: true, system: false } },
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
      label: "requires features.workspace for workspaceApiKey",
      options: {
        features: {
          workspace: false,
          apiKey: { enabled: true, workspace: true },
        },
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
        features: {
          workspace: true,
          apiKey: { enabled: true, user: true, workspace: true },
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
        features: { admin: false, apiKey: { enabled: true, system: true } },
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
        features: { admin: true, apiKey: { enabled: true, system: true } },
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
    expect(resolveAuthFeatures(options.features)).toEqual(expected);
  });
});
