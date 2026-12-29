export const SOCIAL_PROVIDER_ENV_CONFIGS = {
  github: {
    displayName: "GitHub",
    clientId: "AUTH_GITHUB_CLIENT_ID",
    clientSecret: "AUTH_GITHUB_CLIENT_SECRET",
    disableSignUp: "AUTH_GITHUB_DISABLE_SIGN_UP",
    enabled: "AUTH_GITHUB_ENABLED",
  },
  google: {
    displayName: "Google",
    clientId: "AUTH_GOOGLE_CLIENT_ID",
    clientSecret: "AUTH_GOOGLE_CLIENT_SECRET",
    disableSignUp: "AUTH_GOOGLE_DISABLE_SIGN_UP",
    enabled: "AUTH_GOOGLE_ENABLED",
  },
  gitlab: {
    displayName: "GitLab",
    clientId: "AUTH_GITLAB_CLIENT_ID",
    clientSecret: "AUTH_GITLAB_CLIENT_SECRET",
    disableSignUp: "AUTH_GITLAB_DISABLE_SIGN_UP",
    enabled: "AUTH_GITLAB_ENABLED",
  },
  facebook: {
    displayName: "Facebook",
    clientId: "AUTH_FACEBOOK_CLIENT_ID",
    clientSecret: "AUTH_FACEBOOK_CLIENT_SECRET",
    disableSignUp: "AUTH_FACEBOOK_DISABLE_SIGN_UP",
    enabled: "AUTH_FACEBOOK_ENABLED",
  },
} as const;
