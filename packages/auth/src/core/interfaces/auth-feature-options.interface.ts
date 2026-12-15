/** Features selected before Nest discovers Auth resolvers and persistence models. */
export interface AuthFeatureOptions {
  admin?: boolean;
  workspace?: boolean;
  /** Enable the workspace OAuth provider and its persistence models. */
  oauthProvider?: boolean;
  apiKey?: {
    enabled?: boolean;
    user?: boolean;
    workspace?: boolean;
    system?: boolean;
  };
}
