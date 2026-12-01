import type { AbstractClassConstructor } from "../types/abstract-class-constructor.type.js";
import type { BridgeKind } from "../types/bridge-kind.type.js";

export const fieldHostClasses = new WeakSet<AbstractClassConstructor>();

export const bridgedKinds = new WeakMap<
  AbstractClassConstructor,
  Set<BridgeKind>
>();
