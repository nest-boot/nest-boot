interface FeatureSwitch {
  enabled?: boolean;
}

/** Synchronous feature switches shared by schema, entities and authentication. */
export interface AuthFeatureOptions {
  admin?: FeatureSwitch;
  workspace?: FeatureSwitch;
  apiKey?: FeatureSwitch & {
    user?: FeatureSwitch;
    workspace?: FeatureSwitch;
    system?: FeatureSwitch;
  };
}
