import { ClassType } from "../enums/class-type.enum.js";
import { LazyMetadataStorage } from "../schema-builder/storages/lazy-metadata.storage.js";
import { TypeMetadataStorage } from "../schema-builder/storages/type-metadata.storage.js";
import { addClassTypeMetadata } from "../utils/add-class-type-metadata.util.js";

/**
 * Marks a resolver arguments class. Its name is metadata only, as the
 * arguments are flattened into individual fields.
 * @publicApi
 */
export function ArgsType(): ClassDecorator;
export function ArgsType(options: { isAbstract?: boolean }): ClassDecorator;
export function ArgsType(name: string): ClassDecorator;
export function ArgsType(
  nameOrOptions?: string | { isAbstract?: boolean },
): ClassDecorator {
  const name = typeof nameOrOptions === "string" ? nameOrOptions : undefined;
  const options = typeof nameOrOptions === "object" ? nameOrOptions : {};
  return (target) => {
    LazyMetadataStorage.store(target, () =>
      TypeMetadataStorage.addArgsMetadata({
        name: name || target.name,
        target,
        ...options,
      }),
    );
    addClassTypeMetadata(target, ClassType.ARGS);
  };
}
