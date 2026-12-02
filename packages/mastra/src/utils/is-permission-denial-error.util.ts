import {
  ForbiddenException,
  HttpException,
  UnauthorizedException,
} from "@nestjs/common";

/**
 * Checks whether an error thrown during permission evaluation represents an HTTP 401/403 denial.
 * @param error - Thrown error value
 * @returns `true` when the error is a 401 Unauthorized or 403 Forbidden HTTP exception
 */
export function isPermissionDenialError(error: unknown): boolean {
  if (
    error instanceof ForbiddenException ||
    error instanceof UnauthorizedException
  ) {
    return true;
  }
  if (error instanceof HttpException) {
    const status = error.getStatus();
    return status === 401 || status === 403;
  }
  return false;
}
