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
      label: "keeps apiKey off when scopes are omitted or false",
      options: {
        features: {
          admin: true,
          workspace: false,
          apiKey: { system: false },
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
        apiKeyGraphQL: false,
      },
    },
    {
      label:
        "enables user and workspace API keys independently of administration",
      options: {
        features: {
          workspace: true,
          apiKey: { user: true, workspace: true },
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
        features: {
          admin: false,
          apiKey: { system: true },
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
        apiKeyGraphQL: false,
      },
    },
    {
      label:
        "enables system API-key management when both admin and system keys are enabled",
      options: {
        features: {
          admin: true,
          apiKey: { system: true },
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
        apiKeyGraphQL: true,
      },
    },
  ])("$label", ({ options, expected }) => {
    expect(resolveAuthFeatures(options)).toEqual(expected);
  });

  it("rejects features.apiKey.workspace without features.workspace", () => {
    expect(() =>
      resolveAuthFeatures({
        features: { workspace: false, apiKey: { workspace: true } },
      }),
    ).toThrow("features.apiKey.workspace requires features.workspace: true");
  });
});
