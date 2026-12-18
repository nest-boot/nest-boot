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
      },
    },
    {
      label: "keeps scope credentials off when all owners are disabled",
      options: {
        features: {
          admin: { enabled: false },
          workspace: { enabled: true },
          apiKey: {
            user: { enabled: false },
            workspace: { enabled: false },
            system: { enabled: false },
          },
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
      },
    },
    {
      label:
        "keeps apiKey persistence and GraphQL off when the only configured owner is disabled",
      options: {
        features: {
          admin: { enabled: true },
          apiKey: { system: { enabled: false } },
        },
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
      },
    },
    {
      label: "requires features.workspace for workspaceApiKey",
      options: {
        features: {
          workspace: { enabled: false },
          apiKey: { workspace: { enabled: true } },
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
      },
    },
    {
      label:
        "enables user and workspace API keys independently of administration",
      options: {
        features: {
          workspace: { enabled: true },
          apiKey: { user: { enabled: true }, workspace: { enabled: true } },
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
      },
    },
    {
      label:
        "enables system API-key authentication without GraphQL management when admin is disabled",
      options: {
        features: {
          admin: { enabled: false },
          apiKey: { system: { enabled: true } },
        },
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
      },
    },
    {
      label:
        "enables system API-key management when both admin and system keys are enabled",
      options: {
        features: {
          admin: { enabled: true },
          apiKey: { system: { enabled: true } },
        },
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
      },
    },
  ])("$label", ({ options, expected }) => {
    expect(resolveAuthFeatures(options.features)).toEqual(expected);
  });
});
