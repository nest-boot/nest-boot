import { bridgedKinds } from "../constants/type.constants.js";
import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import type { BridgeKind } from "../types/bridge-kind.type.js";

/**
 * Records that `target` was synthetically bridged for `kind`.
 * @param target - Unannotated ancestor class constructor.
 * @param kind - GraphQL type category registered on `target`.
 */
export function markBridged(
  target: AbstractClassConstructor,
  kind: BridgeKind,
): void {
  let kinds = bridgedKinds.get(target);
  if (!kinds) {
    kinds = new Set();
    bridgedKinds.set(target, kinds);
  }
  kinds.add(kind);
}
