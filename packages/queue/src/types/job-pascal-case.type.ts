/** Converts hyphen-separated job names to their handler suffix. */
export type JobPascalCase<S extends string> =
  S extends `${infer Head}-${infer Tail}`
    ? `${Capitalize<Head>}${JobPascalCase<Tail>}`
    : Capitalize<S>;
