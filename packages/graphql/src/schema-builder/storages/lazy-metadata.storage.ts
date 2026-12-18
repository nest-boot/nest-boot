import type { Abstract } from "@nestjs/common";

import { TypeMetadataStorage } from "./type-metadata.storage.js";

const DECLARATIONS = Symbol("graphql:declarations");

type Declaration = () => void;

/** Keep declarations with their owners. Union symbols cannot carry properties. */
class LazyMetadataStorageHost {
  private readonly unions = new WeakMap<symbol, Declaration>();

  store(owner: object | symbol, apply: Declaration) {
    if (typeof owner === "symbol") {
      this.unions.set(owner, apply);
      return;
    }
    let declarations: Declaration[] = Reflect.getOwnMetadata(
      DECLARATIONS,
      owner,
    );
    if (!declarations) {
      declarations = [];
      Reflect.defineMetadata(DECLARATIONS, declarations, owner);
    }
    declarations.push(apply);
  }

  /**
   * Mapped types need only their own declarations and those of their parents.
   * @param types Registered types.
   */
  load(types: readonly Abstract<object>[]) {
    for (let type of types) {
      while (type?.prototype) {
        this.loadClass(type);
        type = Object.getPrototypeOf(type);
      }
    }
  }

  /**
   * A Set serves as the work queue and visits each reachable type only once.
   * @param roots Root types for the schema.
   */
  loadSchema(roots: Iterable<unknown>) {
    const types = new Set(roots);
    for (const type of types) {
      if (typeof type === "symbol") {
        const apply = this.unions.get(type);
        if (apply) {
          TypeMetadataStorage.replay(apply);
        }
      } else if (typeof type === "function" && type.prototype) {
        types.add(Object.getPrototypeOf(type));
        if (!this.loadClass(type)) {
          continue;
        }
      } else {
        continue;
      }
      TypeMetadataStorage.collectReferences(type, types);
    }
  }

  private loadClass(type: Abstract<object>) {
    const declarations: Declaration[] = Reflect.getOwnMetadata(
      DECLARATIONS,
      type,
    );
    if (!declarations) {
      return false;
    }
    for (const apply of declarations) {
      TypeMetadataStorage.replay(apply);
    }
    return true;
  }
}

export const LazyMetadataStorage = new LazyMetadataStorageHost();
