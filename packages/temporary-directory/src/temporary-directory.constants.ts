/**
 * Current request's module-owned temporary root.
 * @internal
 */
export const TEMPORARY_DIRECTORY_ROOT = Symbol("TEMPORARY_DIRECTORY_ROOT");

/** Internal singleton service exposed by the public module under its class token. */
export const TEMPORARY_DIRECTORY_SERVICE = Symbol(
  "TEMPORARY_DIRECTORY_SERVICE",
);
