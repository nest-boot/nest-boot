# Find or adapt a registry item

1. Look at installed exports, nearby usage and the app's `components.json`. Check [setup](https://github.com/xudongcc/thread-ui/blob/main/apps/docs/content/docs/index.mdx) for Base UI and the registry URL.
2. Search before building. From the app directory, `pnpm dlx shadcn@latest search @thread-ui --query navigation` finds matching items. The registry also includes hooks, libraries and themes.
3. For a missing component, install the specific item, for example `pnpm dlx shadcn@latest add @thread-ui/data-filter`. Follow the generated aliases for imports. Inspect dependencies and the diff. Applying a preset can reinstall components and change theme variables.
4. For an installed item, compare local edits with upstream before updating. Preserve customization and cover it with a regression case. Prefer existing slots or render callbacks for app-specific presentation.

For example, a status tag can use the [custom value story](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-filter-custom-value.tsx). For a custom editor see [custom item](https://github.com/xudongcc/thread-ui/blob/main/apps/storybook/stories/examples/data-filter-custom-item.tsx). Check both the open editor and collapsed tag. Keep business vocabulary in the caller and generic defaults for other screens.

Install `@thread-ui/default-theme` only when the application needs those shared tokens. It updates the configured stylesheet. Check existing overrides and light and dark appearance. Internal `@repo/*` imports belong to the upstream workspace.

## Component styles

Define each component’s base classes once at module scope with `cva()`. Apply this to primitives, composite components and their styled parts. For a single appearance, pass just the base classes. Keep caller overrides last in `cn()`.

```tsx
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils.js";

const bodyVariants = cva("min-w-0 px-3 md:px-4");

function Body({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn(bodyVariants(), className)} {...props} />;
}
```

For real options such as Button’s `variant` and `size`, use `variants`, `defaultVariants` and `VariantProps<typeof buttonVariants>`. Keep responsive and state selectors in the class strings. Preserve existing public props and defaults. A single appearance needs no empty configuration, artificial variant or extra prop.

Check that the application declares `class-variance-authority` before importing it. Screens that only consume a component can continue passing `className` directly.
