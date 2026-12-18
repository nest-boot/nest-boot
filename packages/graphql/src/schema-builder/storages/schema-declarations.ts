import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";
import { isUndefined } from "@nestjs/common/utils/shared.utils.js";

import { RESOLVER_TYPE_METADATA } from "../../graphql.constants.js";
import { TargetMetadataCollection } from "../collections/target-metadata.collection.js";
import type { ClassMetadata } from "../interfaces/class-metadata.interface.js";
import type { FieldResolverMetadata } from "../interfaces/field-resolver-metadata.interface.js";
import type { InterfaceMetadata } from "../interfaces/interface-metadata.interface.js";
import type { ObjectTypeMetadata } from "../interfaces/object-type-metadata.interface.js";
import type { PropertyDirectiveMetadata } from "../interfaces/property-directive-metadata.interface.js";
import type { PropertyExtensionsMetadata } from "../interfaces/property-extensions-metadata.interface.js";
import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";
import type { ResolverClassMetadata } from "../interfaces/resolver-class-metadata.interface.js";
import type { ResolverTypeMetadata } from "../interfaces/resolver-type-metadata.interface.js";
import type { UnionMetadata } from "../interfaces/union-metadata.interface.js";
import type { ClassDirectiveMetadata } from "../types/class-directive-metadata.type.js";
import type { ClassExtensionsMetadata } from "../types/class-extensions-metadata.type.js";
import type { MethodArgsMetadata } from "../types/method-args-metadata.type.js";
import { getInterfacesArray } from "../utils/get-interfaces-array.util.js";

export class SchemaDeclarations {
  constructor(private readonly allowReflectedTypes = false) {}
  protected queries = new Array<ResolverTypeMetadata>();
  protected mutations = new Array<ResolverTypeMetadata>();
  protected subscriptions = new Array<ResolverTypeMetadata>();
  protected compiledResolvers?: {
    queries: ResolverTypeMetadata[];
    mutations: ResolverTypeMetadata[];
    subscriptions: ResolverTypeMetadata[];
  };
  protected fieldResolvers = new Array<FieldResolverMetadata>();
  private readonly unions = new Array<UnionMetadata>();
  protected readonly objects = new Map<Abstract<object>, ObjectTypeMetadata>();
  protected readonly interfaces = new Map<
    Abstract<object>,
    InterfaceMetadata
  >();
  protected readonly inputs = new Map<Abstract<object>, ClassMetadata>();
  protected readonly args = new Map<Abstract<object>, ClassMetadata>();
  protected readonly resolvers = new Map<
    Abstract<object>,
    ResolverClassMetadata
  >();
  private readonly members = new Map<
    Abstract<object>,
    TargetMetadataCollection
  >();

  protected membersOf(target: Abstract<object>) {
    let entry = this.members.get(target);
    if (!entry) {
      entry = new TargetMetadataCollection();
      this.members.set(target, entry);
    }
    return entry;
  }

  private readonly replayed = new WeakSet<Abstract<object>>();

  hasCompiledSchema() {
    return !!this.compiledResolvers;
  }

  replay(apply: () => void) {
    if (this.replayed.has(apply)) {
      return;
    }
    apply();
    this.replayed.add(apply);
  }

  collectReferences(
    target: Abstract<object> | symbol,
    references: Set<unknown>,
  ) {
    if (typeof target === "symbol") {
      for (const union of this.unions) {
        if (union.id === target) {
          for (const member of union.typesFn()) {
            references.add(member);
          }
        }
      }
      return;
    }
    const entry = this.membersOf(target);
    const name = Reflect.getOwnMetadata(RESOLVER_TYPE_METADATA, target);
    if (name) {
      references.add(this.resolvers.get(target)?.typeFn?.() ?? name);
    }
    for (const parent of getInterfacesArray(
      (this.objects.get(target) ?? this.interfaces.get(target))?.interfaces,
    )) {
      references.add(parent);
    }
    for (const field of [
      ...entry.fields.values(),
      ...Array.from(entry.params.values()).flat(),
    ]) {
      references.add(field.typeFn?.());
    }
    for (const handler of this.handlersByTarget.get(target) ?? []) {
      references.add(handler.typeFn?.());
    }
  }

  private readonly handlersByTarget = new Map<
    Abstract<object>,
    (ResolverTypeMetadata | FieldResolverMetadata)[]
  >();

  private recordHandler(handler: ResolverTypeMetadata | FieldResolverMetadata) {
    const handlers = this.handlersByTarget.get(handler.target) ?? [];
    handlers.push(handler);
    this.handlersByTarget.set(handler.target, handlers);
  }

  addMutationMetadata(metadata: ResolverTypeMetadata) {
    this.recordHandler(metadata);
    this.mutations.push(metadata);
  }

  getMutationsMetadata(): ResolverTypeMetadata[] {
    return this.compiledResolvers?.mutations ?? this.mutations;
  }

  addQueryMetadata(metadata: ResolverTypeMetadata) {
    this.recordHandler(metadata);
    this.queries.push(metadata);
  }

  getQueriesMetadata(): ResolverTypeMetadata[] {
    return this.compiledResolvers?.queries ?? this.queries;
  }

  addSubscriptionMetadata(metadata: ResolverTypeMetadata) {
    this.recordHandler(metadata);
    this.subscriptions.push(metadata);
  }

  getSubscriptionsMetadata(): ResolverTypeMetadata[] {
    return this.compiledResolvers?.subscriptions ?? this.subscriptions;
  }

  addResolverPropertyMetadata(metadata: FieldResolverMetadata) {
    this.recordHandler(metadata);
    this.fieldResolvers.push(metadata);
  }

  getFieldResolversMetadata(): FieldResolverMetadata[] {
    return this.fieldResolvers;
  }

  addArgsMetadata(metadata: ClassMetadata) {
    this.args.set(metadata.target, metadata);
  }

  getArgumentsMetadata(): ClassMetadata[] {
    return Array.from(this.args.values());
  }

  getArgumentsMetadataByTarget(
    target: Type<unknown>,
  ): ClassMetadata | undefined {
    return this.args.get(target);
  }

  addInterfaceMetadata(metadata: InterfaceMetadata) {
    this.interfaces.set(metadata.target, metadata);
  }

  getInterfacesMetadata(): InterfaceMetadata[] {
    return [...this.interfaces.values()];
  }

  getInterfaceMetadataByTarget(
    target: Abstract<object>,
  ): InterfaceMetadata | undefined {
    return (
      this.interfaces.get(target) ??
      (this.allowReflectedTypes && target
        ? Reflect.getOwnMetadata("graphql:interfaceDeclaration", target)
        : undefined)
    );
  }

  addInputTypeMetadata(metadata: ClassMetadata) {
    this.inputs.set(metadata.target, metadata);
  }

  getInputTypesMetadata(): ClassMetadata[] {
    return Array.from(this.inputs.values());
  }

  getInputTypeMetadataByTarget(
    target: Type<unknown>,
  ): ObjectTypeMetadata | undefined {
    return this.inputs.get(target);
  }

  addObjectTypeMetadata(metadata: ObjectTypeMetadata) {
    this.objects.set(metadata.target, metadata);
  }

  getObjectTypesMetadata(): ObjectTypeMetadata[] {
    return Array.from(this.objects.values());
  }

  getObjectTypeMetadataByTarget(
    target: Type<unknown>,
  ): ObjectTypeMetadata | undefined {
    return (
      this.objects.get(target) ??
      (this.allowReflectedTypes && target
        ? Reflect.getOwnMetadata("graphql:objectDeclaration", target)
        : undefined)
    );
  }

  addUnionMetadata(metadata: UnionMetadata) {
    this.unions.push(metadata);
  }

  getUnionsMetadata(): UnionMetadata[] {
    return this.unions;
  }

  addDirectiveMetadata(metadata: ClassDirectiveMetadata) {
    const classMetadata = this.membersOf(metadata.target);
    const isDuplicate = classMetadata.classDirectives.some(
      (directive) => directive.sdl === metadata.sdl,
    );
    if (!isDuplicate) {
      // Class decorators are applied bottom-up: prepend to keep source order.
      classMetadata.classDirectives.unshift(metadata);
    }
  }

  addDirectivePropertyMetadata(metadata: PropertyDirectiveMetadata) {
    const directives = this.membersOf(metadata.target).fieldDirectives.forName(
      metadata.fieldName,
    );
    if (!directives.some((directive) => directive.sdl === metadata.sdl)) {
      directives.push(metadata);
    }
  }

  addExtensionsMetadata(metadata: ClassExtensionsMetadata) {
    // Class decorators are applied bottom-up: prepend to keep source order.
    this.membersOf(metadata.target).classExtensions.unshift(metadata);
  }

  addExtensionsPropertyMetadata(metadata: PropertyExtensionsMetadata) {
    this.membersOf(metadata.target)
      .fieldExtensions.forName(metadata.fieldName)
      .push(metadata);
  }

  addResolverMetadata(metadata: ResolverClassMetadata) {
    this.resolvers.set(metadata.target, metadata);
  }

  addClassFieldMetadata(metadata: PropertyMetadata) {
    const existingMetadata = this.membersOf(metadata.target).fields.get(
      metadata.name,
    );

    if (existingMetadata) {
      const options = existingMetadata.options;
      if (isUndefined(options.nullable) && isUndefined(options.defaultValue)) {
        options.nullable = metadata.options.nullable;
      }
      existingMetadata.description ??= metadata.description;
      existingMetadata.deprecationReason ??= metadata.deprecationReason;
    } else {
      this.membersOf(metadata.target).fields.set(metadata.name, metadata);
    }
  }

  addMethodParamMetadata(metadata: MethodArgsMetadata) {
    this.membersOf(metadata.target)
      .params.forName(metadata.methodName)
      .unshift(metadata);
  }

  compileClassMetadata(metadata: ClassMetadata[]) {
    metadata.forEach((item) => {
      item.properties = this.getClassFieldsByPredicate(item);
      item.directives ??= this.getInheritedClassDirectives(item.target);
      item.extensions ??= this.getInheritedClassExtensions(item.target);
    });
  }

  /**
   * Class-level extensions of `target` and its ancestors, like class directives. A key the class
   * (or a nearer ancestor) sets again overrides the inherited value.
   * @param target Class or prototype declaring the member.
   * @returns Combined extensions with derived values taking precedence.
   */
  private getInheritedClassExtensions(
    target: Abstract<object>,
  ): Record<string, unknown> {
    const classRefs: Abstract<object>[] = [];
    for (
      let current = target;
      current && current !== Function.prototype;
      current = Object.getPrototypeOf(current)
    ) {
      classRefs.unshift(current);
    }
    return classRefs.reduce<Record<string, unknown>>(
      (extensions, classRef) =>
        this.membersOf(classRef).classExtensions.reduce(
          (curr, acc) => ({ ...curr, ...acc.value }),
          extensions,
        ),
      {},
    );
  }

  private getInheritedClassDirectives(
    target: Abstract<object>,
  ): ClassDirectiveMetadata[] {
    const ownDirectives = this.membersOf(target).classDirectives;

    const inherited: ClassDirectiveMetadata[] = [];
    const seenSdls = new Set<string>(ownDirectives.map((d) => d.sdl));

    let current: Abstract<object> | null = Object.getPrototypeOf(target);
    while (current && current !== Function.prototype) {
      this.membersOf(current).classDirectives.forEach((directive) => {
        if (!seenSdls.has(directive.sdl)) {
          seenSdls.add(directive.sdl);
          inherited.push(directive);
        }
      });
      current = Object.getPrototypeOf(current);
    }

    // Preserve the shared-reference semantic when nothing is inherited:
    // `item.directives` is expected to stay in sync with the per-target
    // `classDirectives` array, which directives registered later are
    // prepended to. Only produce a fresh array when we actually have to
    // combine directives from an abstract parent.
    return inherited.length === 0
      ? ownDirectives
      : [...ownDirectives, ...inherited];
  }

  private getClassFieldsByPredicate(item: ClassMetadata) {
    const fields = Array.from(this.membersOf(item.target).fields.values());
    fields.forEach((field) => {
      field.methodArgs =
        this.membersOf(item.target).params.get(field.name) ?? [];
      field.directives =
        this.membersOf(item.target).fieldDirectives.get(field.name) ?? [];
      field.extensions = (
        this.membersOf(item.target).fieldExtensions.get(field.name) ?? []
      ).reduce((curr, acc) => ({ ...curr, ...acc.value }), {});
    });
    return fields;
  }
}
