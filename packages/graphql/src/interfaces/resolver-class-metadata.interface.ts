export interface ResolverClassMetadata {
  target: unknown;
  typeFn?: () => unknown;
  isAbstract?: boolean;
}
