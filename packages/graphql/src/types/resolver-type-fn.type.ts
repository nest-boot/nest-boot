import type { Abstract } from "@nestjs/common";

export type ResolverTypeFn = (of?: undefined) => Abstract<object>;
