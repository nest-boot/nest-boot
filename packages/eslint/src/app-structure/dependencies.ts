import type { Rule } from "eslint";
import boundaries from "eslint-plugin-boundaries";

import { withProjectResolution } from "../structure/project-resolution.js";

const plugin = boundaries as unknown as {
  rules: { dependencies: Rule.RuleModule };
};
const rule = plugin.rules.dependencies;

export const dependencies: Rule.RuleModule = {
  meta: {
    ...rule.meta,
    type: "problem",
    schema: rule.meta?.schema,
    defaultOptions: [{ default: "allow" }],
  },
  create(context) {
    return rule.create(withProjectResolution(context));
  },
};
