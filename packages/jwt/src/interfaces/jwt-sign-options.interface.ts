import type { JwtVerifyOptions } from "./jwt-verify-options.interface.js";

export interface JwtSignOptions extends JwtVerifyOptions {
  preserveClaims?: false;
  subject: string;
  expiresIn: number;
}
