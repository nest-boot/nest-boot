import { PipeTransform, Type } from "@nestjs/common";
import { isObject, isString } from "@nestjs/common/utils/shared.utils.js";

import { GqlParamtype } from "../enums/gql-paramtype.enum.js";
import { ARGS_TYPE_METADATA } from "../graphql.constants.js";
import type { ArgsTypeMetadata } from "../interfaces/args-type-metadata.interface.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import type { ArgsOptions } from "../types/args-options.type.js";
import { addPipesMetadata } from "../utils/add-pipes-metadata.util.js";
import { isPipe } from "../utils/is-pipe.util.js";
import { reflectTypeFromMetadata } from "../utils/reflect-type-from-metadata.util.js";

/**
 * Resolver method parameter decorator. Extracts the arguments
 * object from the underlying platform and populates the decorated
 * parameter with the value of either all arguments or a single specified argument.
 * @param propertyOrOptionsOrPipe Argument name, options or first pipe.
 * @param optionsOrPipe Argument options or next pipe.
 * @param pipes Pipes applied to the selected value.
 * @returns Parameter decorator binding the selected arguments.
 */
export function Args(
  propertyOrOptionsOrPipe?:
    | string
    | (Type<PipeTransform> | PipeTransform)
    | ArgsOptions,
  optionsOrPipe?: ArgsOptions | (Type<PipeTransform> | PipeTransform),
  ...pipes: (Type<PipeTransform> | PipeTransform)[]
): ParameterDecorator {
  const [property, argOptions, argPipes] = getArgsOptions(
    propertyOrOptionsOrPipe,
    optionsOrPipe,
    pipes,
  );

  return (target, name, index) => {
    const key = String(name);
    addPipesMetadata(GqlParamtype.ARGS, property, argPipes, target, key, index);

    // Arguments arrive keyed by their schema names. Record what each parameter
    // expects so that the resolvers explorer can map them back to the property
    // names declared by the `@ArgsType()`/`@InputType()` class before any pipe
    // (global ones included) gets to see the value.
    const argsTypes: ArgsTypeMetadata[] =
      Reflect.getOwnMetadata(ARGS_TYPE_METADATA, target.constructor, key) ?? [];
    Reflect.defineMetadata(
      ARGS_TYPE_METADATA,
      argsTypes.concat({
        index,
        property: isString(property) ? property : undefined,
        typeFn: argOptions.type,
      }),
      target.constructor,
      key,
    );

    LazyMetadataStorage.store(target.constructor, () => {
      const { typeFn: reflectedTypeFn, options } = reflectTypeFromMetadata({
        metadataKey: "design:paramtypes",
        prototype: target,
        propertyKey: key,
        index: index,
        explicitTypeFn: argOptions.type,
        typeOptions: argOptions,
      });

      const metadata = {
        target: target.constructor,
        methodName: key,
        typeFn: reflectedTypeFn,
        index,
        options,
      };

      if (property && isString(property)) {
        TypeMetadataStorage.addMethodParamMetadata({
          kind: "arg",
          name: property,
          description: argOptions.description,
          deprecationReason: argOptions.deprecationReason,
          ...metadata,
        });
      } else {
        TypeMetadataStorage.addMethodParamMetadata({
          kind: "args",
          ...metadata,
        });
      }
    });
  };
}

/**
 * @param propertyOrOptionsOrPipe Argument name, options or first pipe.
 * @param optionsOrPipe Argument options or next pipe.
 * @param pipes Pipes applied to the selected value.
 * @returns Resolved argument name, options and pipes.
 */
function getArgsOptions(
  propertyOrOptionsOrPipe?:
    | string
    | (Type<PipeTransform> | PipeTransform)
    | ArgsOptions,
  optionsOrPipe?: ArgsOptions | (Type<PipeTransform> | PipeTransform),
  pipes: (Type<PipeTransform> | PipeTransform)[] = [],
): [string | undefined, ArgsOptions, (Type<PipeTransform> | PipeTransform)[]] {
  if (!propertyOrOptionsOrPipe || isString(propertyOrOptionsOrPipe)) {
    const propertyKey = propertyOrOptionsOrPipe;

    let options = {};
    let argPipes = [];
    if (isPipe(optionsOrPipe)) {
      argPipes = [optionsOrPipe].concat(pipes);
    } else {
      options = optionsOrPipe ?? {};
      argPipes = pipes;
    }
    return [propertyKey, options, argPipes];
  }

  const isArgsOptionsObject =
    isObject(propertyOrOptionsOrPipe) &&
    typeof (propertyOrOptionsOrPipe as PipeTransform).transform !== "function";
  if (isArgsOptionsObject) {
    const argOptions = propertyOrOptionsOrPipe as ArgsOptions;
    const propertyKey = argOptions.name;
    const argPipes = optionsOrPipe ? [optionsOrPipe].concat(pipes) : pipes;

    return [
      propertyKey,
      argOptions,
      argPipes as (Type<PipeTransform> | PipeTransform)[],
    ];
  }

  // concatenate all pipes
  let argPipes = [propertyOrOptionsOrPipe];
  if (optionsOrPipe) {
    argPipes = argPipes.concat(optionsOrPipe);
  }
  argPipes = argPipes.concat(pipes);

  return [undefined, {}, argPipes as (Type<PipeTransform> | PipeTransform)[]];
}
