import { SqlEntityRepository } from "@mikro-orm/sql";

export declare abstract class BaseEntity {
  id: string;
}

export declare function mixinSoftDelete<T extends typeof BaseEntity>(
  base: T,
): T;

export declare class EntityRepository<
  T extends object,
> extends SqlEntityRepository<T> {}
