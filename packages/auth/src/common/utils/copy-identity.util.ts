/**
 * Copies an existing identity for authorization or callbacks without running
 * constructors, generating IDs or carrying over non-enumerable ORM state.
 * @template T - Public shape of the existing identity.
 * @param identity - Source of the enumerable fields and model prototype.
 * @returns Detached shallow copy preserving the CASL subject type.
 */
export function copyIdentity<T extends object>(identity: T): T {
  return Object.assign(
    Object.create(Object.getPrototypeOf(identity)) as T,
    identity,
  );
}
