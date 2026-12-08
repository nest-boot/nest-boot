import tsParser from "@typescript-eslint/parser";
import {
  AST_NODE_TYPES,
  TSESLint,
  type TSESTree,
} from "@typescript-eslint/utils";
import * as ts from "typescript";

import {
  collectLeafTypes,
  getOptionalParserServices,
  isBoundImportedSymbol,
} from "./database.js";
import {
  findTsRepositoryDecoratorCall,
  isMikroOrmEntityManagerMethod,
  isRepositoryClassReference,
  resolveCanonicalClassSymbol,
  resolveReferencedClassName,
} from "./database-repository.js";

/**
 * Parses a TypeScript snippet with `@typescript-eslint/parser` and returns its ESLint `SourceCode`.
 * @param code - TypeScript source string to parse.
 * @returns Parsed `TSESLint.SourceCode` instance without TypeScript program services.
 */
function parseSource(code: string): TSESLint.SourceCode {
  let captured: TSESLint.SourceCode | undefined;
  const linter = new TSESLint.Linter();
  linter.verify(code, [
    {
      languageOptions: { parser: tsParser },
      plugins: {
        test: {
          rules: {
            capture: {
              meta: { type: "problem", schema: [], messages: {} },
              create(context) {
                captured = context.sourceCode;
                return {};
              },
            },
          },
        },
      },
      rules: { "test/capture": "error" },
    },
  ]);
  if (!captured) {
    throw new Error("Failed to capture SourceCode");
  }
  return captured;
}

describe("database ESLint utilities", () => {
  it("returns null parser services and null canonical symbols without a TypeScript program", () => {
    const source = parseSource("const x = 1;");
    expect(getOptionalParserServices(source)).toBeNull();
    expect(resolveCanonicalClassSymbol(source.ast.body[0], null)).toBeNull();
  });

  it("flattens nested union and intersection types", () => {
    const leafA = { isUnion: () => false, flags: 0 } as unknown as ts.Type;
    const leafB = { isUnion: () => false, flags: 0 } as unknown as ts.Type;
    const leafC = { isUnion: () => false, flags: 0 } as unknown as ts.Type;
    const intersection = {
      isUnion: () => false,
      flags: ts.TypeFlags.Intersection,
      types: [leafB, leafC],
    } as unknown as ts.Type;
    const union = {
      isUnion: () => true,
      flags: ts.TypeFlags.Union,
      types: [leafA, intersection],
    } as unknown as ts.Type;

    expect(collectLeafTypes(union)).toEqual([leafA, leafB, leafC]);
  });

  it("handles namespace and non-namespace references in scope and class name helpers", () => {
    const source = parseSource(
      [
        'import * as ns from "./ns.js";',
        "const obj = { User: class {} };",
        "const ref = obj.User;",
        "type Qualified = obj.User;",
        "const literal = 123;",
        "const nsRef = ns.User;",
        "type NsQualified = ns.User;",
        "const aliasToLiteral = literal;",
        "void UnboundClass;",
        "void ref; void literal; void nsRef; void aliasToLiteral;",
      ].join("\n"),
    );

    const refDecl = source.ast.body[2] as TSESTree.VariableDeclaration;
    const memberExpr = refDecl.declarations[0]
      .init as TSESTree.MemberExpression;
    const typeAlias = source.ast.body[3] as TSESTree.TSTypeAliasDeclaration;
    const qualifiedName = (typeAlias.typeAnnotation as TSESTree.TSTypeReference)
      .typeName;
    const litDecl = source.ast.body[4] as TSESTree.VariableDeclaration;
    const literalExpr = litDecl.declarations[0].init as TSESTree.Literal;
    const nsRefDecl = source.ast.body[5] as TSESTree.VariableDeclaration;
    const nsMemberExpr = nsRefDecl.declarations[0]
      .init as TSESTree.MemberExpression;
    const nsTypeAlias = source.ast.body[6] as TSESTree.TSTypeAliasDeclaration;
    const nsQualifiedName = (
      nsTypeAlias.typeAnnotation as TSESTree.TSTypeReference
    ).typeName;
    const aliasDecl = source.ast.body[7] as TSESTree.VariableDeclaration;
    const localVarIdent = aliasDecl.declarations[0].init as TSESTree.Identifier;
    const unboundStmt = source.ast.body[8] as TSESTree.ExpressionStatement;
    const unboundIdent = (unboundStmt.expression as TSESTree.UnaryExpression)
      .argument as TSESTree.Identifier;

    expect(
      isBoundImportedSymbol(source, literalExpr, "@nest-boot/database", "User"),
    ).toBe(false);
    expect(
      isRepositoryClassReference(memberExpr, source, "sample.ts", null),
    ).toBe(false);
    expect(resolveReferencedClassName(memberExpr, source, null)).toBeNull();
    expect(resolveReferencedClassName(qualifiedName, source, null)).toBeNull();
    expect(resolveReferencedClassName(literalExpr, source, null)).toBeNull();
    expect(resolveReferencedClassName(localVarIdent, source, null)).toBeNull();
    expect(resolveReferencedClassName(unboundIdent, source, null)).toBe(
      "UnboundClass",
    );
    expect(resolveReferencedClassName(nsMemberExpr, source, null)).toBe("User");
    expect(resolveReferencedClassName(nsQualifiedName, source, null)).toBe(
      "User",
    );
    expect(qualifiedName.type).toBe(AST_NODE_TYPES.TSQualifiedName);
  });

  it("rejects non-EntityManager declarations and non-call decorators", () => {
    const sf = ts.createSourceFile(
      "sample.ts",
      [
        "function standalone() {}",
        "class Helper { find() {} }",
        "@Repository",
        "class BareDecorated {}",
      ].join("\n"),
      ts.ScriptTarget.Latest,
      true,
    );

    const fnDecl = sf.statements[0] as ts.FunctionDeclaration;
    const classDecl = sf.statements[1] as ts.ClassDeclaration;
    const helperMethod = classDecl.members[0];
    const decoratedClass = sf.statements[2] as ts.ClassDeclaration;
    const bareDecorator = ts.getDecorators(decoratedClass)?.[0];

    expect(isMikroOrmEntityManagerMethod(fnDecl)).toBe(false);
    expect(isMikroOrmEntityManagerMethod(helperMethod)).toBe(false);
    expect(bareDecorator).toBeDefined();
    if (!bareDecorator) {
      throw new Error("Expected decorator on BareDecorated");
    }
    expect(
      findTsRepositoryDecoratorCall(bareDecorator, sf, {} as ts.TypeChecker),
    ).toBeNull();
  });
});
