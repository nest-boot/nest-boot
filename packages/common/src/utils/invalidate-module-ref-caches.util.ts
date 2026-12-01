import { ModuleRef, ModulesContainer } from "@nestjs/core";

/**
 * Clears any prematurely initialized `InstanceLinksHost` caches across module `ModuleRef`
 * providers so post-bootstrap `ModuleRef.get()` sees replaced or removed controllers.
 * @param modulesContainer - Active Nest modules container
 */
export function invalidateModuleRefCaches(
  modulesContainer: ModulesContainer,
): void {
  for (const candidate of modulesContainer.values()) {
    const ref = candidate.providers.get(ModuleRef)?.instance as
      | { _instanceLinksHost?: unknown }
      | undefined;
    if (ref) {
      delete ref._instanceLinksHost;
    }
  }
}
