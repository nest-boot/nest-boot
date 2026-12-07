import type { ConfigService } from "@nest-boot/config";

import { OIDC_PROMPTS } from "../constants/oidc.constants.js";
import { GenericOAuthProviderConfig } from "../types/generic-oauth-provider-config.type.js";
import { OidcPrompt } from "../types/oidc-prompt.type.js";

/**
 * Returns validated OIDC prompt, or undefined when not configured.
 * @param configService - Nest Boot ConfigService instance.
 * @returns Validated OIDC prompt, or undefined when not configured.
 */
export function resolveOidcPrompt(
  configService: ConfigService,
): GenericOAuthProviderConfig["prompt"] {
  const prompt = configService.get<string>("AUTH_OIDC_PROMPT");

  if (!prompt) {
    return undefined;
  }

  if (!OIDC_PROMPTS.includes(prompt as OidcPrompt)) {
    throw new Error(
      "AUTH_OIDC_PROMPT is invalid.\n" +
        `Set AUTH_OIDC_PROMPT to one of: ${OIDC_PROMPTS.join(", ")}.`,
    );
  }

  return prompt as OidcPrompt;
}
