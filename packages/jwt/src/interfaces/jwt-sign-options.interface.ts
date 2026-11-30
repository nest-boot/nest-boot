import type { JwtVerifyOptions } from "./jwt-verify-options.interface.js";

export interface JwtSignOptions extends JwtVerifyOptions {
  subject: string;
  expiresIn: number;
}
