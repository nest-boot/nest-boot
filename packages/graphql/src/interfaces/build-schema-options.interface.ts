import { GraphQLDirective } from "graphql";

import type { DateScalarMode } from "../types/date-scalar-mode.type.js";
import type { NumberScalarMode } from "../types/number-scalar-mode.type.js";
import type { ScalarsTypeMap } from "./scalars-type-map.interface.js";

export interface BuildSchemaOptions {
  /**
   * Date scalar mode
   * @default 'isoDate'
   */
  dateScalarMode?: DateScalarMode;

  /**
   * Number scalar mode
   * @default 'float'
   */
  numberScalarMode?: NumberScalarMode;

  /**
   * Scalars map
   */
  scalarsMap?: ScalarsTypeMap[];

  /**
   * Disable checking on build the correctness of a schema
   */
  skipCheck?: boolean;

  /**
   * GraphQL directives
   */
  directives?: GraphQLDirective[];

  /**
   * Set to true if it should throw an error when the same Query / Mutation field is defined more than once
   */
  noDuplicatedFields?: boolean;

  /**
   * Add new line at the end of the generated GraphQL SDL file
   */
  addNewlineAtEnd?: boolean;
}
