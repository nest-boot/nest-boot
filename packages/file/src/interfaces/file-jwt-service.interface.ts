import type { FileJwtPayload } from "./file-jwt-payload.interface.js";

/**
 * Package-local structural contract matching `@nest-boot/jwt`'s `JwtService`
 * so public TypeScript declarations never require the optional peer dependency.
 */
export interface FileJwtService {
  /** Signs a scoped download JWT payload. */
  sign(
    payload: FileJwtPayload,
    options: {
      audience: string;
      expiresIn: number;
      subject: string;
      type: string;
    },
  ): Promise<string>;
  /** Verifies a scoped download JWT token and returns its claims. */
  verify(
    token: string,
    options: {
      audience: string;
      type: string;
    },
  ): Promise<FileJwtPayload>;
}
