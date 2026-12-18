import { Injectable } from "@nestjs/common";
import {
  ConstDirectiveNode,
  EnumTypeDefinitionNode,
  EnumValueDefinitionNode,
  FieldDefinitionNode,
  GraphQLInputType,
  GraphQLOutputType,
  InputObjectTypeDefinitionNode,
  InputValueDefinitionNode,
  InterfaceTypeDefinitionNode,
  Kind,
  ObjectTypeDefinitionNode,
  parse,
  UnionTypeDefinitionNode,
} from "graphql";

import { DirectiveParsingError } from "../errors/directive-parsing.error.js";
import type { DirectiveMetadata } from "../interfaces/directive-metadata.interface.js";

@Injectable()
export class AstDefinitionNodeFactory {
  /**
   * The implementation of this class has been heavily inspired by the folllowing code:
   * @see https://github.com/MichalLytek/type-graphql/blob/master/src/schema/definition-node.ts
   * implemented in this PR https://github.com/MichalLytek/type-graphql/pull/369 by Jordan Stous (https://github.com/j)
   */

  createObjectTypeNode(
    name: string,
    directiveMetadata?: DirectiveMetadata[],
  ): ObjectTypeDefinitionNode | undefined {
    if (!directiveMetadata?.length) {
      return;
    }
    return {
      kind: Kind.OBJECT_TYPE_DEFINITION,
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directiveMetadata.map((item) =>
        this.createDirectiveNode(item),
      ),
    };
  }

  createInputObjectTypeNode(
    name: string,
    directiveMetadata?: DirectiveMetadata[],
  ): InputObjectTypeDefinitionNode | undefined {
    if (!directiveMetadata?.length) {
      return;
    }

    return {
      kind: Kind.INPUT_OBJECT_TYPE_DEFINITION,
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directiveMetadata.map((item) =>
        this.createDirectiveNode(item),
      ),
    };
  }

  createInterfaceTypeNode(
    name: string,
    directiveMetadata?: DirectiveMetadata[],
  ): InterfaceTypeDefinitionNode | undefined {
    if (!directiveMetadata?.length) {
      return;
    }

    return {
      kind: Kind.INTERFACE_TYPE_DEFINITION,
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directiveMetadata.map((item) =>
        this.createDirectiveNode(item),
      ),
    };
  }

  createFieldNode(
    name: string,
    type: GraphQLOutputType,
    directiveMetadata?: DirectiveMetadata[],
  ): FieldDefinitionNode | undefined {
    if (!directiveMetadata?.length) {
      return;
    }

    return {
      kind: Kind.FIELD_DEFINITION,
      type: {
        kind: Kind.NAMED_TYPE,
        name: {
          kind: Kind.NAME,
          value: type.toString(),
        },
      },
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directiveMetadata.map((item) =>
        this.createDirectiveNode(item),
      ),
    };
  }

  createInputValueNode(
    name: string,
    type: GraphQLInputType,
    directiveMetadata?: DirectiveMetadata[],
  ): InputValueDefinitionNode | undefined {
    if (!directiveMetadata?.length) {
      return;
    }

    return {
      kind: Kind.INPUT_VALUE_DEFINITION,
      type: {
        kind: Kind.NAMED_TYPE,
        name: {
          kind: Kind.NAME,
          value: type.toString(),
        },
      },
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directiveMetadata.map((item) =>
        this.createDirectiveNode(item),
      ),
    };
  }

  createArgNode(
    name: string,
    type: GraphQLInputType,
    directiveMetadata?: DirectiveMetadata[],
  ): InputValueDefinitionNode | undefined {
    if (!directiveMetadata?.length) {
      return;
    }

    return {
      kind: Kind.INPUT_VALUE_DEFINITION,
      type: {
        kind: Kind.NAMED_TYPE,
        name: {
          kind: Kind.NAME,
          value: type.toString(),
        },
      },
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directiveMetadata.map((item) =>
        this.createDirectiveNode(item),
      ),
    };
  }

  createEnumTypeNode(
    name: string,
    directives?: string[],
  ): EnumTypeDefinitionNode | undefined {
    if (!directives?.length) {
      return;
    }
    return {
      kind: Kind.ENUM_TYPE_DEFINITION,
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directives.map((sdl) => this.createDirectiveNode({ sdl })),
    };
  }

  createEnumValueNode(
    name: string,
    directives?: string[],
  ): EnumValueDefinitionNode | undefined {
    if (!directives?.length) {
      return;
    }
    return {
      kind: Kind.ENUM_VALUE_DEFINITION,
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directives.map((sdl) => this.createDirectiveNode({ sdl })),
    };
  }

  createUnionTypeNode(
    name: string,
    directives?: string[],
  ): UnionTypeDefinitionNode | undefined {
    if (!directives?.length) {
      return;
    }
    return {
      kind: Kind.UNION_TYPE_DEFINITION,
      name: {
        kind: Kind.NAME,
        value: name,
      },
      directives: directives.map((sdl) => this.createDirectiveNode({ sdl })),
    };
  }

  private createDirectiveNode(
    directive: Pick<DirectiveMetadata, "sdl">,
  ): ConstDirectiveNode {
    const parsed = parse(`type String ${directive.sdl}`);
    const definitions = parsed.definitions as ObjectTypeDefinitionNode[];
    const directives = definitions.flatMap((item) => item.directives ?? []);

    if (directives.length !== 1) {
      throw new DirectiveParsingError(directive.sdl);
    }
    return directives[0];
  }
}
