import type { SOCIAL_PROVIDER_ENV_CONFIGS } from "../constants/social-provider.constants.js";

export type SocialProviderId = keyof typeof SOCIAL_PROVIDER_ENV_CONFIGS;
