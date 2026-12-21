export declare abstract class BaseEntity {
  id: string;
}

export declare function mixinSoftDelete<T extends typeof BaseEntity>(
  base: T,
): T;

export declare class EntityRepository<T> {
  create(data: Partial<T>, options?: { persist?: boolean }): T;
}
