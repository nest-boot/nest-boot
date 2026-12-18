import type { Abstract } from "@nestjs/common";
import { Type } from "@nestjs/common";
import { GraphQLScalarType } from "graphql";

export type GqlTypeReference<T = any> =
  | Type<T>
  | GraphQLScalarType
  | Abstract<object>
  | object
  | symbol
  | string;
