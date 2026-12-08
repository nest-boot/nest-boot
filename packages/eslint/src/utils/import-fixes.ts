import {
  AST_NODE_TYPES,
  AST_TOKEN_TYPES,
  ASTUtils,
  type TSESTree,
} from "@typescript-eslint/utils";
import {
  type RuleFix,
  type RuleFixer,
  Scope,
  type SourceCode,
} from "@typescript-eslint/utils/ts-eslint";

import {
  findVisibleImport,
  getLocalImportBinding,
  matchesDirectModule,
  type ModuleMatcher,
  resolveEffectiveReference,
} from "./imports.js";

/**
 * Removes a `type` modifier token while preserving adjacent comments.
 * @param fixer - ESLint `RuleFixer`.
 * @param source - The ESLint source code for the current file.
 * @param typeToken - The `type` keyword token to remove.
 * @returns `RuleFix` removing `type` and trailing whitespace up to the next token or comment.
 */
function removeTypeKeywordToken(
  fixer: RuleFixer,
  source: Readonly<SourceCode>,
  typeToken: TSESTree.Token,
): RuleFix {
  const nextTokenOrComment = source.getTokenAfter(typeToken, {
    includeComments: true,
  });
  return fixer.removeRange([
    typeToken.range[0],
    nextTokenOrComment ? nextTokenOrComment.range[0] : typeToken.range[1],
  ]);
}

/**
 * Builds `RuleFix` operations promoting selected type-only imports to value imports.
 * @param fixer - ESLint `RuleFixer`.
 * @param source - The ESLint source code for the current file.
 * @param promotions - Map of import declarations to local binding names to promote.
 * @returns Array of `RuleFix` edits.
 */
function buildPromotionFixes(
  fixer: RuleFixer,
  source: Readonly<SourceCode>,
  promotions: Map<TSESTree.ImportDeclaration, Set<string>>,
): RuleFix[] {
  const fixes: RuleFix[] = [];
  for (const [declaration, promotedNames] of promotions) {
    if (declaration.importKind === "type") {
      const typeToken = source.getFirstToken(
        declaration,
        ASTUtils.isTypeKeyword,
      );
      if (typeToken) {
        fixes.push(removeTypeKeywordToken(fixer, source, typeToken));
      }
      for (const specifier of declaration.specifiers.filter(
        ASTUtils.isNodeOfType(AST_NODE_TYPES.ImportSpecifier),
      )) {
        if (!promotedNames.has(specifier.local.name)) {
          fixes.push(fixer.insertTextBefore(specifier, "type "));
        }
      }
    } else {
      for (const specifier of declaration.specifiers.filter(
        ASTUtils.isNodeOfType(AST_NODE_TYPES.ImportSpecifier),
      )) {
        if (
          specifier.importKind === "type" &&
          promotedNames.has(specifier.local.name)
        ) {
          const typeToken = source.getFirstToken(
            specifier,
            ASTUtils.isTypeKeyword,
          );
          if (typeToken) {
            fixes.push(removeTypeKeywordToken(fixer, source, typeToken));
          }
        }
      }
    }
  }
  return fixes;
}

const isAttachedAnchorComment = (comment: TSESTree.Comment): boolean => {
  if (comment.type === AST_TOKEN_TYPES.Block && comment.value.startsWith("*")) {
    return !/@(?:license|preserve|file(?:overview)?)\b|copyright/i.test(
      comment.value,
    );
  }
  const trimmed = comment.value.trim();
  return (
    /^@ts-(?:expect-error|ignore)\b/.test(trimmed) ||
    /^eslint-disable-next-line\b/.test(trimmed) ||
    /^(?:istanbul|c8|v8)\s+ignore\s+(?:next|start)\b/.test(trimmed)
  );
};

/**
 * Produces `RuleFix` edits ensuring `names` are imported from `modules` (promoting
 * type-only imports when `valueImport` is true).
 * @param fixer - ESLint `RuleFixer`.
 * @param source - The ESLint source code for the current file.
 * @param modules - Candidate module specifier(s).
 * @param names - Exported symbol names to import.
 * @param valueImport - Whether runtime value imports are required.
 * @param location - AST node where the bindings will be referenced.
 * @param _filename - Optional file path (retained for call-site compatibility).
 * @returns Array of `RuleFix` edits.
 */
export function ensureNamedImportFixes(
  fixer: RuleFixer,
  source: Readonly<SourceCode>,
  modules: ModuleMatcher,
  names: readonly string[],
  valueImport = true,
  location: TSESTree.Node = source.ast,
  _filename?: string,
): RuleFix[] {
  const allImports = source.ast.body.filter(
    ASTUtils.isNodeOfType(AST_NODE_TYPES.ImportDeclaration),
  );
  const matchingDecls = allImports.filter((stmt) =>
    matchesDirectModule(modules, stmt.source.value),
  );
  const missingSpecs: string[] = [];
  const promotions = new Map<TSESTree.ImportDeclaration, Set<string>>();

  for (const name of new Set(names)) {
    const existing = findVisibleImport(source, modules, name, location);
    if (!existing) {
      const local = getLocalImportBinding(source, modules, name, location);
      missingSpecs.push(local === name ? name : `${name} as ${local}`);
    } else if (
      valueImport &&
      (existing.declaration.importKind === "type" ||
        existing.specifier.importKind === "type")
    ) {
      const set = promotions.get(existing.declaration) ?? new Set<string>();
      set.add(existing.specifier.local.name);
      promotions.set(existing.declaration, set);
    }
  }

  const fixes = buildPromotionFixes(fixer, source, promotions);
  if (missingSpecs.length === 0) {
    return fixes;
  }

  const targetDecl = matchingDecls.find(
    (decl) =>
      (!valueImport || decl.importKind !== "type" || promotions.has(decl)) &&
      decl.specifiers.some(
        ASTUtils.isNodeOfType(AST_NODE_TYPES.ImportSpecifier),
      ),
  );
  const lastSpecifier = targetDecl?.specifiers.at(-1);
  if (targetDecl && lastSpecifier) {
    const separator = ASTUtils.isTokenOnSameLine(targetDecl, lastSpecifier)
      ? ", "
      : ",\n  ";
    fixes.push(
      fixer.insertTextAfter(
        lastSpecifier,
        separator + missingSpecs.join(separator),
      ),
    );
    return fixes;
  }

  const firstImport = allImports[0];
  const firstStatement = source.ast.body.find(
    (stmt) =>
      stmt.type !== AST_NODE_TYPES.ExpressionStatement || !stmt.directive,
  );
  const anchor = firstImport ?? firstStatement;
  let attachedComment: TSESTree.Comment | undefined;
  if (anchor) {
    const leadingComments = source.getCommentsBefore(anchor);
    for (let index = leadingComments.length - 1; index >= 0; index--) {
      if (!isAttachedAnchorComment(leadingComments[index])) {
        break;
      }
      attachedComment = leadingComments[index];
    }
  }
  const insertPos =
    attachedComment?.range[0] ?? anchor?.range[0] ?? source.text.length;
  const lineStart = source.text.lastIndexOf("\n", insertPos - 1) + 1;
  const prefix = source.text.slice(lineStart, insertPos);
  const indent = /^[ \t]*/.exec(prefix)?.[0] ?? "";
  const leadingBreak = prefix.trim() ? `\n${indent}` : "";
  const targetModule =
    matchingDecls[0]?.source.value ??
    (typeof modules === "string" ? modules : modules[0]);

  fixes.push(
    fixer.insertTextBeforeRange(
      [insertPos, insertPos],
      `${leadingBreak}import { ${missingSpecs.join(", ")} } from ${JSON.stringify(targetModule)};\n${indent}`,
    ),
  );
  return fixes;
}

/**
 * Promotes type-only imports referenced at runtime by `nodes` to value imports.
 * @param fixer - ESLint `RuleFixer`.
 * @param source - The ESLint source code for the current file.
 * @param nodes - Runtime reference AST nodes.
 * @returns Array of `RuleFix` edits.
 */
export function promoteTypeImportFixes(
  fixer: RuleFixer,
  source: Readonly<SourceCode>,
  nodes: readonly TSESTree.Node[],
): RuleFix[] {
  const promotions = new Map<TSESTree.ImportDeclaration, Set<string>>();
  for (const node of nodes) {
    const resolved = resolveEffectiveReference(source, node);
    for (const def of resolved?.variable?.defs ?? []) {
      if (
        def.type === Scope.DefinitionType.ImportBinding &&
        def.parent.type === AST_NODE_TYPES.ImportDeclaration &&
        def.node.type !== AST_NODE_TYPES.TSImportEqualsDeclaration &&
        (def.parent.importKind === "type" ||
          (def.node.type === AST_NODE_TYPES.ImportSpecifier &&
            def.node.importKind === "type"))
      ) {
        const set = promotions.get(def.parent) ?? new Set<string>();
        set.add(def.node.local.name);
        promotions.set(def.parent, set);
      }
    }
  }
  return buildPromotionFixes(fixer, source, promotions);
}
