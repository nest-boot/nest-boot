import type { Abstract } from "@nestjs/common";
import { ContextIdFactory } from "@nestjs/core";
import {
  ContextId,
  InstanceWrapper,
} from "@nestjs/core/injector/instance-wrapper.js";
import { Module } from "@nestjs/core/injector/module.js";
import { REQUEST_CONTEXT_ID } from "@nestjs/core/router/request/request-constants.js";

import type { ExploredResolverMetadata } from "../interfaces/explored-resolver-metadata.interface.js";
import type { ResolverMetadata } from "../interfaces/resolver-metadata.interface.js";

export class BaseExplorerService {
  flatMap<T = ResolverMetadata>(
    modules: Iterable<Module>,
    callback: (
      instance: InstanceWrapper,
      moduleRef: Module,
    ) => T | T[] | undefined,
  ): T[] {
    const collected: T[] = [];
    for (const moduleRef of modules) {
      for (const wrapper of moduleRef.providers.values()) {
        const result = callback(wrapper, moduleRef);
        if (Array.isArray(result)) {
          collected.push(...result.filter(Boolean));
        } else if (result) {
          collected.push(result);
        }
      }
    }
    return collected;
  }

  /**
   * Groups the handlers by type and field name. When two handlers are found
   * for one field, the one declared on the most derived class wins (then the
   * one found on the most derived class), whatever the order the modules are
   * scanned in, so that a subclass overriding a handler (e.g., to guard it)
   * is not replaced by the base resolver it extends. Two handlers of classes
   * that do not extend one another are refused: the order the modules are
   * scanned in would decide which one runs.
   * @param resolvers Resolver classes used by this schema.
   * @returns Resolver callbacks grouped by type and field.
   */
  groupMetadata(resolvers: ExploredResolverMetadata[]) {
    const registered = new Map<string, ExploredResolverMetadata>();
    return resolvers.reduce<
      Record<string, Record<string, ResolverMetadata["callback"]>>
    >((grouped, metadata) => {
      const key = `${metadata.type}.${metadata.name}`;
      const previous = registered.get(key);
      grouped[metadata.type] ??= Object.create(null);
      if (previous && this.keepsPrecedence(previous, metadata)) {
        return grouped;
      }
      grouped[metadata.type][metadata.name] = metadata.callback;
      registered.set(key, metadata);
      return grouped;
    }, Object.create(null));
  }

  /**
   * Returns the context id of the request a GraphQL context belongs to (the
   * one Nest middleware assigned to it, if any) and pins it on the context.
   * @param gqlContext GraphQL execution context.
   * @returns Nest context identifier for this operation.
   */
  getContextId(gqlContext: Record<string | symbol, any>): ContextId {
    const contextId = ContextIdFactory.getByRequest(gqlContext, ["req"]);
    if (!gqlContext[REQUEST_CONTEXT_ID as any]) {
      Object.defineProperty(gqlContext, REQUEST_CONTEXT_ID, {
        value: contextId,
        enumerable: false,
        configurable: false,
        writable: false,
      });
    }
    return contextId;
  }

  /**
   * Whether the handler registered first for a field is kept over the one
   * found after it. Handlers without class information keep the "last one
   * wins" behaviour.
   * @param registered Previously registered resolver.
   * @param incoming Resolver being considered.
   * @throws {Error} when neither handler takes precedence over the other.
   * @returns Whether the registered resolver takes precedence.
   */
  private keepsPrecedence(
    registered: ExploredResolverMetadata,
    incoming: ExploredResolverMetadata,
  ): boolean {
    const { declaredOn: registeredOwner, target: registeredHost } = registered;
    const { declaredOn: incomingOwner, target: incomingHost } = incoming;
    if (
      !registeredOwner ||
      !incomingOwner ||
      !registeredHost ||
      !incomingHost
    ) {
      return false;
    }
    if (this.isDerivedFrom(registeredOwner, incomingOwner)) {
      return true;
    }
    if (this.isDerivedFrom(incomingOwner, registeredOwner)) {
      return false;
    }
    if (this.isDerivedFrom(registeredHost, incomingHost)) {
      return true;
    }
    if (this.isDerivedFrom(incomingHost, registeredHost)) {
      return false;
    }
    if (
      registeredOwner === incomingOwner &&
      registered.methodName === incoming.methodName
    ) {
      // Either the same handler found twice (on two instances of a class, or
      // through an alias), which keeps the "last one wins" behaviour, or the
      // same method inherited by two sibling resolvers: the schema attributes
      // it to the one registered first, so keep that one
      return registeredHost !== incomingHost;
    }
    throw new Error(
      `"${incoming.type}.${incoming.name}" is resolved by both ` +
        `"${registeredHost.name}.${registered.methodName}" and ` +
        `"${incomingHost.name}.${incoming.methodName}", which do not override ` +
        `one another, so the order in which the modules are scanned would ` +
        `decide which one runs. Declare the field once, or have one resolver ` +
        `extend the other and override the method.`,
    );
  }

  private isDerivedFrom(derived: Abstract<object>, base: Abstract<object>) {
    let current = Object.getPrototypeOf(derived);
    while (current?.prototype) {
      if (current === base) {
        return true;
      }
      current = Object.getPrototypeOf(current);
    }
    return false;
  }
}
