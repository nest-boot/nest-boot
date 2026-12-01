import { Kind, ValueNode } from "graphql";

/**
 * Returns javaScript value represented by the GraphQL literal.
 * @param ast - GraphQL value node to parse.
 * @returns JavaScript value represented by the GraphQL literal.
 */
export function parseLiteralValue(ast: ValueNode): unknown {
  switch (ast.kind) {
    case Kind.STRING:
    case Kind.ENUM:
      return ast.value;
    case Kind.OBJECT: {
      const obj: Record<string, unknown> = {};
      for (const field of ast.fields) {
        obj[field.name.value] = parseLiteralValue(field.value);
      }
      return obj;
    }
    case Kind.LIST:
      return ast.values.map(parseLiteralValue);
    case Kind.INT:
      return parseInt(ast.value, 10);
    case Kind.FLOAT:
      return parseFloat(ast.value);
    case Kind.BOOLEAN:
      return ast.value;
    case Kind.NULL:
      return null;
    default:
      throw new Error(`Unexpected AST kind: ${ast.kind}`);
  }
}
