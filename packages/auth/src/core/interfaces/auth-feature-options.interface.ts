/** Features selected before Nest discovers Auth resolvers and persistence models. */
export interface AuthFeatureOptions {
  admin?: boolean;
  workspace?: boolean;
  apiKey?: {
    enabled?: boolean;
    user?: boolean;
    workspace?: boolean;
    system?: boolean;
  };
}
