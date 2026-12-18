import { validateAuthOptions } from "./validate-auth-options.util.js";

describe("workspace OAuth resource validation", () => {
  const validate = (resource: string) => {
    validateAuthOptions({
      features: {
        workspace: { enabled: true },
        oauthProvider: {
          enabled: true,
          allowedPermissions: ["workspace:read"],
        },
      },
      oauthProvider: {
        resources: [{ identifier: resource }],
        consentPage: "https://app.example/consent",
      },
    });
  };

  it.each([
    "https://api.example/resource",
    "http://localhost:4000/api/resource",
    "http://127.0.0.1:4000/api/resource",
    "http://[::1]:4000/api/resource",
  ])("accepts %s", (resource) => {
    expect(() => {
      validate(resource);
    }).not.toThrow();
  });

  it.each([
    "http://api.example/resource",
    "http://127.0.0.1.example/resource",
    "https://user@api.example/resource",
    "https://api.example/resource?",
    "https://api.example/resource#",
    "https://api.example/resource/",
  ])("rejects %s", (resource) => {
    expect(() => {
      validate(resource);
    }).toThrow("HTTPS resource URL");
  });
});
