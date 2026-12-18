import type { Abstract } from "@nestjs/common";
import { GraphQLNamedType } from "graphql";

export const targetsByType = new WeakMap<GraphQLNamedType, Abstract<object>>();
