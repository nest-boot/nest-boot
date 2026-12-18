import type { Abstract } from "@nestjs/common";
import { GraphQLSchema } from "graphql";

import type { ObjectTypeDefinition } from "./interfaces/object-type-definition.interface.js";

/**
 * The object types generated for one schema, by class. The "resolveType"
 * functions of a schema read them at run time, when the storage may already
 * have been cleared to generate another schema.
 */
export class GeneratedObjectTypes {
  private readonly definitions = new Map<
    Abstract<object>,
    ObjectTypeDefinition
  >();
  private schemaDefinitions?: ObjectTypeDefinition[];

  add(definition: ObjectTypeDefinition) {
    this.definitions.set(definition.target, definition);
  }

  /**
   * Records which of the generated object types are part of the schema built
   * from them. A generated type that no field references and that implements
   * no referenced interface is left out of the schema, and may share its name
   * with a type that is in the schema.
   * @param schema Schema for this application.
   */
  bindSchema(schema: GraphQLSchema) {
    this.schemaDefinitions = Array.from(this.definitions.values()).filter(
      ({ type }) => schema.getType(type.name) === type,
    );
  }

  getName(target: Abstract<object>): string | undefined {
    return this.definitions.get(target)?.type.name;
  }

  /**
   * Returns the generated object types that are part of the schema, or all of
   * them if the schema has not been built yet.
   * @returns Object types generated for this schema.
   */
  getAll(): ObjectTypeDefinition[] {
    return this.schemaDefinitions ?? Array.from(this.definitions.values());
  }
}
