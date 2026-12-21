import { createFileRoute } from "@tanstack/react-router";
import Link from "fumadocs-core/link";
import { HomeLayout } from "fumadocs-ui/layouts/home";
import { baseOptions } from "../lib/layout.shared.js";

export const Route = createFileRoute("/$lang/")({ component: HomePage });

const copy = {
  en: {
    badge: "Nest Boot v8 · NestJS 12 · Node.js 24+ · Native ESM",
    title: "Production Architecture for NestJS & AI Agents",
    subtitle:
      "Build a Nest Express API with Vite, run it on Node.js and add TanStack Start when you need a React frontend. Choose modules for data access, authentication, GraphQL, queues and AI agents.",
    getStarted: "Read the Docs →",
    architecture: "Architecture Guide",
    skillsHeading: "Install Official AI Agent Skills",
    llmsText: "LLM Index (/llms.txt)",
    llmsFullText: "Full Corpus (/llms-full.txt)",
    pillars: [
      {
        title: "PostgreSQL RLS & MikroORM 7.2",
        body: "UUIDv7 BaseEntity, typed EntityRepository, fail-closed tenant sessions, fractional ordering, soft-delete, full-text search, pgvector, and AES-256-GCM encrypted columns.",
        href: "/en/docs/database",
      },
      {
        title: "Code-First GraphQL & Connections",
        body: "GraphQL Yoga, Zod v4 DTO validation, snake_case cursor pagination, standalone bounded counts, and leaky-bucket query cost rate limiting.",
        href: "/en/docs/graphql",
      },
      {
        title: "Multi-Workspace Auth & CASL",
        body: "Better Auth email/OAuth/OIDC, workspaces & invitations, three-tier API keys (User, Workspace, SystemAccount), and defense-in-depth CASL + RLS enforcement.",
        href: "/en/docs/auth",
      },
      {
        title: "Typed Queues, Schedules & Mastra AI",
        body: "Zod-validated BullMQ 6 queues, optional GraphQL job history, distributed cron/interval workers, and permission-filtered Mastra AI agents & UI streams.",
        href: "/en/docs/mastra",
      },
    ],
  },
  "zh-Hans": {
    badge: "Nest Boot v8 · NestJS 12 · Node.js 24+ · 原生 ESM",
    title: "面向人类与 AI Agent 的生产级 NestJS 框架",
    subtitle:
      "用 Vite 开发和构建 Nest Express API，在 Node.js 上运行。需要 React 前端时可接入 TanStack Start，按需选用数据访问、认证、GraphQL、队列和 AI 智能体模块。",
    getStarted: "开始阅读文档 →",
    architecture: "架构与分层规范",
    skillsHeading: "安装官方 AI Agent Skills",
    llmsText: "LLM 索引 (/llms.txt)",
    llmsFullText: "全量文档库 (/llms-full.txt)",
    pillars: [
      {
        title: "PostgreSQL RLS 与 MikroORM 7.2",
        body: "UUIDv7 BaseEntity、强类型 EntityRepository、默认拒绝（fail-closed）多租户会话、分数排序、软删除、全文检索、pgvector 与 AES-256-GCM 加密列。",
        href: "/zh-Hans/docs/database",
      },
      {
        title: "Code-First GraphQL 与游标分页",
        body: "GraphQL Yoga、Zod v4 输入校验、snake_case ConnectionBuilder 游标分页、独立有界计数与漏桶成本限流。",
        href: "/zh-Hans/docs/graphql",
      },
      {
        title: "多工作区认证、API Key 与 CASL",
        body: "Better Auth 邮箱/OAuth/OIDC 登录、工作区与成员邀请、三级 API Key（个人、工作区、系统账号）以及 CASL + RLS 纵深防御。",
        href: "/zh-Hans/docs/auth",
      },
      {
        title: "强类型队列、分布式调度与 Mastra AI",
        body: "Zod 校验的 BullMQ 6 队列、可选任务历史 GraphQL 查询、分布式定时任务以及按 CASL 权限动态过滤能力的 Mastra AI Agent。",
        href: "/zh-Hans/docs/mastra",
      },
    ],
  },
} as const;

function HomePage() {
  const { lang: locale } = Route.useParams();
  const t = copy[locale];

  return (
    <HomeLayout {...baseOptions(locale)}>
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16">
        <div className="mx-auto flex w-full max-w-4xl flex-col items-center text-center">
          <span className="mb-4 rounded-full border bg-fd-secondary px-3.5 py-1 text-xs font-medium text-fd-secondary-foreground">
            {t.badge}
          </span>
          <h1 className="mb-4 text-3xl font-bold tracking-tight sm:text-5xl">
            {t.title}
          </h1>
          <p className="mb-8 max-w-2xl text-base text-fd-muted-foreground sm:text-lg">
            {t.subtitle}
          </p>

          <div className="mb-10 flex flex-wrap items-center justify-center gap-3">
            <Link
              href={`/${locale}/docs`}
              className="rounded-lg bg-fd-primary px-5 py-2.5 text-sm font-medium text-fd-primary-foreground transition-opacity hover:opacity-90"
            >
              {t.getStarted}
            </Link>
            <Link
              href={`/${locale}/docs/architecture`}
              className="rounded-lg border bg-fd-background px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent"
            >
              {t.architecture}
            </Link>
          </div>

          <div className="mb-12 w-full max-w-xl rounded-xl border bg-fd-card p-4 text-left">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-fd-muted-foreground">
              <span className="font-medium">{t.skillsHeading}</span>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/llms.txt"
                  className="underline hover:text-fd-foreground"
                >
                  {t.llmsText}
                </a>
                <a
                  href="/llms-full.txt"
                  className="underline hover:text-fd-foreground"
                >
                  {t.llmsFullText}
                </a>
              </div>
            </div>
            <pre className="overflow-x-auto text-xs sm:text-sm">
              <code>
                npx skills add https://github.com/nest-boot/nest-boot --agent
                universal --copy -y
              </code>
            </pre>
          </div>

          <div className="grid w-full gap-4 text-left sm:grid-cols-2">
            {t.pillars.map((pillar) => (
              <Link
                key={pillar.href}
                href={pillar.href}
                className="rounded-xl border bg-fd-card p-5 transition-colors hover:bg-fd-accent/50"
              >
                <h2 className="mb-1.5 text-base font-semibold">
                  {pillar.title}
                </h2>
                <p className="text-sm text-fd-muted-foreground">
                  {pillar.body}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </main>
    </HomeLayout>
  );
}
