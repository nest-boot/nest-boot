import type { BetterAuthCookies } from "better-auth/types";

export interface AuthCookie {
  name: string;
  attributes: BetterAuthCookies[keyof BetterAuthCookies]["attributes"];
}
