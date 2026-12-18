import { AsyncLocalStorage } from "node:async_hooks";

import type { Abstract } from "@nestjs/common";
import { isUndefined } from "@nestjs/common/utils/shared.utils.js";

import { RESOLVER_TYPE_METADATA } from "../../graphql.constants.js";
import { createResolverHostLookup } from "../../utils/create-resolver-host-lookup.util.js";
import { CannotDetermineHostTypeError } from "../errors/cannot-determine-host-type.error.js";
import { UndefinedResolverTypeError } from "../errors/undefined-resolver-type.error.js";
import { UndefinedTypeError } from "../errors/undefined-type.error.js";
import type { BaseResolverMetadata } from "../interfaces/base-resolver-metadata.interface.js";
import type { ClassMetadata } from "../interfaces/class-metadata.interface.js";
import type { DirectiveMetadata } from "../interfaces/directive-metadata.interface.js";
import type { FieldResolverMetadata } from "../interfaces/field-resolver-metadata.interface.js";
import type { ObjectTypeMetadata } from "../interfaces/object-type-metadata.interface.js";
import type { PropertyMetadata } from "../interfaces/property-metadata.interface.js";
import type { ResolverTypeMetadata } from "../interfaces/resolver-type-metadata.interface.js";
import { getBoundArgs } from "../utils/get-bound-args.util.js";
import { getInterfacesArray } from "../utils/get-interfaces-array.util.js";
import { ResolverImplementationMap } from "./resolver-implementation.map.js";
import { SchemaDeclarations } from "./schema-declarations.js";
export class TypeMetadataStorageHost extends SchemaDeclarations {
  private fieldResolversByHost = new Map<
    ClassMetadata,
    Map<string, FieldResolverMetadata>
  >();
  private findFieldResolverHost?: (
    type: ClassMetadata,
    fieldName: string,
  ) => ClassMetadata | undefined;
  private static readonly scope =
    new AsyncLocalStorage<TypeMetadataStorageHost>();
  static run<T>(build: () => T): T {
    return this.scope.run(new TypeMetadataStorageHost(), build);
  }
  static current() {
    return this.scope.getStore();
  }
  /**
   * Compiles the metadata registered so far for one schema.
   * @param resolvers the classes the schema is built for (`GraphQLSchemaFactory` passes the
   * providers the resolvers explorer binds). Defaults to every registered concrete resolver.
   */
  compile(resolvers?: Abstract<object>[]) {
    const classMetadata = [
      ...this.objects.values(),
      ...this.inputs.values(),
      ...this.args.values(),
      ...this.interfaces.values(),
    ];
    this.compileClassMetadata(classMetadata);
    const servingResolvers = this.getServingResolvers(resolvers);
    this.compileFieldResolverMetadata(this.fieldResolvers, servingResolvers);

    const resolversMetadata = [
      ...this.queries,
      ...this.mutations,
      ...this.subscriptions,
    ];
    this.compileResolversMetadata(resolversMetadata);
    this.compiledResolvers =
      this.compileExtendedResolversMetadata(servingResolvers);
  }

  clear() {
    Object.assign(
      this,
      new TypeMetadataStorageHost(!TypeMetadataStorageHost.current()),
    );
  }

  private compileResolversMetadata(metadata: BaseResolverMetadata[]) {
    metadata.forEach((item) => {
      item.classMetadata = this.resolvers.get(item.target);
      // With the "@Args()" an override inherits, as they stay bound at run time
      item.methodArgs = getBoundArgs(
        item.target,
        item.methodName,
        (classRef) =>
          this.membersOf(classRef).params.get(item.methodName) ?? [],
      );
      item.directives =
        this.membersOf(item.target).fieldDirectives.get(item.methodName) ?? [];
      item.extensions = (
        this.membersOf(item.target).fieldExtensions.get(item.methodName) ?? []
      ).reduce((curr, acc) => ({ ...curr, ...acc.value }), {});
    });
  }

  /**
   * Places every `@ResolveField()` on the types its handler is bound on in this schema.
   *
   * The resolvers explorer reads a handler from the prototype of each provider and binds it on that
   * provider's `@Resolver()` type, so a handler is bound once per serving resolver class that
   * declares or inherits it, and an override further down the chain is a declaration of its own.
   * Each such type gets its own copy of the field, so the declaration the handler resolves (on the
   * type, an ancestor or an implemented interface) and the other types sharing it are left as they
   * are.
   * @param metadata Declaration metadata.
   * @param servingResolvers Resolvers active in this schema.
   */
  private compileFieldResolverMetadata(
    metadata: FieldResolverMetadata[],
    servingResolvers: Abstract<object>[],
  ) {
    this.compileResolversMetadata(metadata);

    const resolversByBaseClass =
      this.groupResolversByBaseClass(servingResolvers);
    const handlersByHost = new Map<
      ClassMetadata,
      Map<string, FieldResolverMetadata>
    >();
    metadata
      .filter((item) => item.kind === "external")
      .forEach((item) => {
        const resolvers = (resolversByBaseClass.get(item.target) ?? []).filter(
          (resolver) => this.isHandlerServedBy(item, resolver),
        );
        resolvers.forEach((resolver) => {
          const host = this.getResolverHostMetadata(resolver, item);
          if (!host) {
            return;
          }
          let handlers = handlersByHost.get(host);
          if (!handlers) {
            handlers = new Map();
            handlersByHost.set(host, handlers);
          }
          // As at run time, the most derived declaration of a field wins.
          const current = handlers.get(item.schemaName);
          if (
            !current ||
            !Object.prototype.isPrototypeOf.call(item.target, current.target)
          ) {
            handlers.set(item.schemaName, item);
          }
        });
      });

    handlersByHost.forEach((handlers, host) => {
      const properties = [...(host.properties ?? [])];
      handlers.forEach((item, schemaName) => {
        const declaredField = this.findDeclaredField(host.target, schemaName);
        const field = declaredField
          ? this.mergeFieldResolverMetadata(declaredField, item)
          : this.createFieldResolverProperty(item, host.target);

        const index = properties.findIndex(
          (property) => property.schemaName === schemaName,
        );
        if (index === -1) {
          properties.push(field);
        } else {
          properties[index] = field;
        }
      });
      host.properties = properties;
    });

    this.fieldResolversByHost = handlersByHost;
    this.findFieldResolverHost = createResolverHostLookup<ClassMetadata>(
      (type) => this.getSupertypesMetadata(type),
      (type, fieldName) => !!handlersByHost.get(type)?.has(fieldName),
    );
  }

  /**
   * The `field` that `type` serves, with the metadata of the `@ResolveField()` handler of a
   * supertype that the field resolver binder binds on it (see `createResolverHostLookup()`).
   *
   * The binder runs that handler whichever declaration of the field the type ends up with (its
   * own, or the one of another interface it lists later), so the handler's arguments apply, and its
   * extensions, directives and complexity fill what that declaration leaves unset. The type,
   * nullability, description and deprecation of the declaration are kept, as are the values it
   * sets itself. The host type of the handler already serves it (see
   * `compileFieldResolverMetadata()`).
   * @param type GraphQL type of the value.
   * @param field Field being compiled.
   * @returns Field metadata with the matching resolver applied.
   */
  withBoundFieldResolver(
    type: ClassMetadata,
    field: PropertyMetadata,
  ): PropertyMetadata {
    const host = this.findFieldResolverHost?.(type, field.schemaName);
    if (!host || host === type) {
      return field;
    }
    const item = this.fieldResolversByHost.get(host)?.get(field.schemaName);
    if (!item) {
      return field;
    }
    const directives = field.directives ?? [];
    const directiveNames = new Set(directives.map(getDirectiveName));
    return {
      ...field,
      complexity: field.complexity ?? item.complexity,
      methodArgs: item.methodArgs?.length ? item.methodArgs : field.methodArgs,
      directives: [
        ...directives,
        ...(item.directives ?? []).filter(
          (directive) => !directiveNames.has(getDirectiveName(directive)),
        ),
      ],
      extensions: { ...item.extensions, ...field.extensions },
    };
  }

  /**
   * Bind the same handler whose metadata was used to compile this field.
   * @param target Class or prototype declaring the member.
   * @param fieldName Name of the field to match.
   * @returns Type that supplies the field resolver, if any.
   */
  getFieldResolverHost(target: Abstract<object>, fieldName: string) {
    const type = this.getObjectOrInterfaceMetadata(target);
    return type && this.findFieldResolverHost?.(type, fieldName)?.name;
  }

  private getSupertypesMetadata(type: ClassMetadata): ClassMetadata[] {
    const supertypes = getInterfacesArray(
      (type as ObjectTypeMetadata).interfaces,
    )
      .map((ref) => this.getObjectOrInterfaceMetadata(ref))
      .filter((item) => item !== undefined);
    // Abstract parents can own handlers even though they have no schema type.
    for (
      let parent = Object.getPrototypeOf(type.target);
      parent?.prototype;
      parent = Object.getPrototypeOf(parent)
    ) {
      const metadata = this.getObjectOrInterfaceMetadata(parent);
      if (metadata) {
        supertypes.push(metadata);
        break;
      }
    }
    return supertypes;
  }

  /**
   * A copy of the declared `field` for one host type, with the handler's own metadata applied over
   * the declaration's. The declaration is shared with every type that inherits it (and with an
   * `@InputType()` on the same class), so it is never written to.
   * @param field Field being compiled.
   * @param item Declaration being compiled.
   * @returns Field metadata combined with resolver options.
   */
  private mergeFieldResolverMetadata(
    field: PropertyMetadata,
    item: FieldResolverMetadata,
  ): PropertyMetadata {
    const directives = field.directives ?? [];
    const nullable = item.typeOptions?.nullable;
    if (!isUndefined(nullable)) {
      // An explicit type function records "isArray" on its options the first time it is called.
      field.typeFn();
    }
    return {
      ...field,
      options: isUndefined(nullable)
        ? field.options
        : { ...field.options, nullable },
      description: item.description ?? field.description,
      deprecationReason: item.deprecationReason ?? field.deprecationReason,
      complexity: item.complexity ?? field.complexity,
      methodArgs: item.methodArgs?.length ? item.methodArgs : field.methodArgs,
      directives: [
        ...directives,
        ...(item.directives ?? []).filter(
          (directive) => !directives.some(({ sdl }) => sdl === directive.sdl),
        ),
      ],
      extensions: { ...field.extensions, ...item.extensions },
    };
  }

  /**
   * A field that only the handler declares.
   * @param item Declaration being compiled.
   * @param host Class that owns the field.
   * @returns Property metadata for a field supplied by a resolver.
   */
  private createFieldResolverProperty(
    item: FieldResolverMetadata,
    host: Abstract<object>,
  ): PropertyMetadata {
    if (!item.typeFn || !item.typeOptions) {
      throw new UndefinedTypeError(item.target.name, item.methodName);
    }
    return {
      name: item.methodName,
      schemaName: item.schemaName,
      deprecationReason: item.deprecationReason,
      description: item.description,
      typeFn: item.typeFn,
      target: host,
      options: item.typeOptions,
      methodArgs: item.methodArgs,
      directives: item.directives,
      extensions: item.extensions,
      complexity: item.complexity,
    };
  }

  /**
   * The field `schemaName` as declared on `target`, an ancestor class or an implemented interface,
   * nearest first.
   * @param target Class or prototype declaring the member.
   * @param schemaName Name exposed in the schema.
   * @param visited Types already inspected.
   * @returns Matching field declaration, if found.
   */
  private findDeclaredField(
    target: Abstract<object>,
    schemaName: string,
    visited = new Set<Abstract<object>>(),
  ): PropertyMetadata | undefined {
    for (
      let classRef = target;
      classRef?.prototype && !visited.has(classRef);
      classRef = Object.getPrototypeOf(classRef)
    ) {
      visited.add(classRef);
      const typeMetadata = this.getObjectOrInterfaceMetadata(classRef);
      if (!typeMetadata) {
        continue;
      }
      const field = Array.from(this.membersOf(classRef).fields.values()).find(
        (property) => property.schemaName === schemaName,
      );
      if (field) {
        return field;
      }
      for (const interfaceRef of getInterfacesArray(
        (typeMetadata as ObjectTypeMetadata).interfaces,
      )) {
        const interfaceField = this.findDeclaredField(
          interfaceRef,
          schemaName,
          visited,
        );
        if (interfaceField) {
          return interfaceField;
        }
      }
    }
    return undefined;
  }

  /**
   * The object or interface type `resolver` binds its field resolvers on. As in the resolvers
   * explorer, that is the `@Resolver()` type of the nearest class in its chain that declares one.
   * @param resolver Resolver declaration.
   * @param item Declaration being compiled.
   * @returns Metadata for the resolver’s parent type.
   */
  private getResolverHostMetadata(
    resolver: Abstract<object>,
    item: FieldResolverMetadata,
  ): ClassMetadata | undefined {
    let classRef = resolver;
    while (
      classRef?.prototype &&
      !Reflect.hasOwnMetadata(RESOLVER_TYPE_METADATA, classRef)
    ) {
      classRef = Object.getPrototypeOf(classRef);
    }
    const typeName: string | undefined = classRef?.prototype
      ? Reflect.getOwnMetadata(RESOLVER_TYPE_METADATA, classRef)
      : undefined;
    if (!typeName) {
      // A bare `@Resolver()`: the resolvers explorer binds none of its field resolvers.
      if (resolver === item.target) {
        throw new UndefinedResolverTypeError(resolver.name);
      }
      return undefined;
    }

    // A resolver typed by name (e.g. `@Resolver('Cat')`) records no type function.
    const typeFn = this.resolvers.get(classRef)?.typeFn;
    const typeRef = typeFn?.();
    const typeMetadata = typeRef
      ? this.getObjectOrInterfaceMetadata(typeRef)
      : this.getObjectOrInterfaceMetadataByName(typeName);
    if (!typeMetadata) {
      throw new CannotDetermineHostTypeError(
        item.schemaName,
        typeRef?.name ?? typeName,
      );
    }
    return typeMetadata;
  }

  private getObjectOrInterfaceMetadata(
    target: Abstract<object>,
  ): ClassMetadata | undefined {
    return this.objects.get(target) ?? this.interfaces.get(target);
  }

  private getObjectOrInterfaceMetadataByName(
    name: string,
  ): ClassMetadata | undefined {
    return (
      this.getObjectTypesMetadata().find(
        (metadata) => metadata.name === name,
      ) ??
      this.getInterfacesMetadata().find((metadata) => metadata.name === name)
    );
  }

  /**
   * The classes a schema is built for: the ones passed to `compile()`, else every registered
   * resolver that is not abstract.
   * @param resolvers Resolver classes used by this schema.
   * @returns Resolvers used by this schema.
   */
  private getServingResolvers(
    resolvers?: Abstract<object>[],
  ): Abstract<object>[] {
    const classes =
      resolvers ??
      Array.from(this.resolvers.values())
        .filter((resolver) => !resolver.isAbstract)
        .map((resolver) => resolver.target);
    return [...new Set(classes.filter(Boolean))];
  }

  /**
   * Maps every class to the serving resolvers that are, or extend, that class.
   * @param resolvers Resolver classes used by this schema.
   * @returns Resolver implementations indexed by their base class.
   */
  private groupResolversByBaseClass(resolvers: Abstract<object>[]) {
    const resolversByBaseClass = new Map<
      Abstract<object>,
      Abstract<object>[]
    >();
    resolvers.forEach((resolver) => {
      for (
        let classRef = resolver;
        classRef?.prototype;
        classRef = Object.getPrototypeOf(classRef)
      ) {
        const group = resolversByBaseClass.get(classRef);
        if (group) {
          group.push(resolver);
        } else {
          resolversByBaseClass.set(classRef, [resolver]);
        }
      }
    });
    return resolversByBaseClass;
  }

  /**
   * True when `resolver` runs the method `handler` is declared on, i.e. no class in between
   * overrides it. The resolvers explorer reads handlers from the instance's prototype, so the most
   * derived declaration is the only one it binds.
   * @param handler Resolver method declaration.
   * @param resolver Resolver declaration.
   * @returns Whether this implementation serves the handler.
   */
  private isHandlerServedBy(
    handler: BaseResolverMetadata,
    resolver: Abstract<object>,
  ) {
    return (
      Reflect.get(resolver.prototype, handler.methodName) ===
      Reflect.get(handler.target.prototype, handler.methodName)
    );
  }

  /**
   * Reassigns every handler declared on a base class to the resolver class that implements it. See
   * {@link ResolverImplementationMap} for why that is necessary. The resolvers explorer binds a
   * handler on every serving resolver that runs it (i.e. does not override it), so when the
   * resolver at the end of the chain overrides it, it goes to the first other serving resolver that
   * runs it, typed by name or not decorated with `@Resolver()` at all. A handler that no serving
   * resolver runs keeps its own class. The class that declares a reassigned handler is kept as
   * `declaredOn`, so that the most derived declaration of a field wins (see `RootTypeFactory`).
   * @param servingResolvers Resolvers active in this schema.
   * @returns Resolver metadata including inherited handlers.
   */
  private compileExtendedResolversMetadata(
    servingResolvers: Abstract<object>[],
  ) {
    const servingResolverSet = new Set(servingResolvers);
    const implementations = new ResolverImplementationMap(
      Array.from(this.resolvers.values()).filter((resolver) =>
        servingResolverSet.has(resolver.target),
      ),
      [this.queries, this.mutations, this.subscriptions, this.fieldResolvers],
    );
    const resolversByBaseClass =
      this.groupResolversByBaseClass(servingResolvers);

    const findServingResolver = (handler: ResolverTypeMetadata) => {
      const implementation =
        implementations.getResolverImplementationForBaseClass(handler.target);
      if (
        implementation &&
        this.isHandlerServedBy(handler, implementation.target)
      ) {
        return implementation.target;
      }
      if (servingResolverSet.has(handler.target)) {
        return undefined;
      }
      return resolversByBaseClass
        .get(handler.target)
        ?.find((resolver) => this.isHandlerServedBy(handler, resolver));
    };

    const collectAllMetadata = (handlers: ResolverTypeMetadata[]) =>
      handlers.map((handler) => {
        const resolver = findServingResolver(handler);
        return resolver
          ? {
              ...handler,
              declaredOn: handler.target,
              target: resolver,
              // A resolver typed by name or not decorated has none
              classMetadata: this.resolvers.get(resolver),
            }
          : handler;
      });

    return {
      queries: collectAllMetadata(this.queries),
      mutations: collectAllMetadata(this.mutations),
      subscriptions: collectAllMetadata(this.subscriptions),
    };
  }
}

/**
 * The name of a directive, e.g. "auth" for `@auth(role: "admin")`.
 * @param directive Directive metadata.
 * @param directive.sdl Directive in GraphQL syntax.
 * @returns Name without the directive prefix or arguments.
 */
function getDirectiveName({ sdl }: DirectiveMetadata): string {
  return /^\s*@(\w+)/.exec(sdl)?.[1] ?? sdl;
}

// Existing decorators can keep using their original storage import.
export const TypeMetadataStorage = new Proxy(
  new TypeMetadataStorageHost(true),
  {
    get(fallback, key) {
      const host = TypeMetadataStorageHost.current() ?? fallback;
      const value = Reflect.get(host, key);
      return typeof value === "function" ? value.bind(host) : value;
    },
  },
);
