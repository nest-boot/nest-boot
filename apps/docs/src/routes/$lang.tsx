import { createFileRoute, notFound, Outlet } from "@tanstack/react-router";
import { defineI18nUI } from "fumadocs-ui/i18n";
import { RootProvider } from "fumadocs-ui/provider/tanstack";
import { i18n } from "../lib/i18n.js";

const { provider } = defineI18nUI(i18n, {
  en: { displayName: "English" },
  "zh-Hans": {
    displayName: "简体中文",
    "Search(search trigger)": "搜索文档",
    "Search(search dialog)": "搜索文档",
    "Open Search(search trigger)(aria-label)": "打开搜索",
    "Close Search(search dialog)(aria-label)": "关闭搜索",
    "Toggle Theme(theme switcher)(aria-label)": "切换主题",
    "Collapse Sidebar(sidebar)(aria-label)": "收起侧边栏",
    "Open Sidebar(sidebar)(aria-label)": "打开侧边栏",
    "Choose a language(language switcher)": "选择语言",
    "No results found(search dialog)": "未找到结果",
    "On this page(table of contents)": "本页目录",
    "Previous Page(pagination)": "上一页",
    "Next Page(pagination)": "下一页",
    "Copy Markdown(page actions)": "复制 Markdown",
    "Copied Markdown(page actions)": "已复制 Markdown",
    "Open(page actions)": "打开",
    "Open in GitHub(page actions)": "在 GitHub 中编辑/查看",
    "View as Markdown(page actions)": "查看 Markdown 源码",
    "Open in ChatGPT(page actions)": "在 ChatGPT 中打开",
    "Open in Claude(page actions)": "在 Claude 中打开",
    "Open in Scira AI(page actions)": "在 Scira AI 中打开",
    "Open in Cursor(page actions)": "在 Cursor 中打开",
    "Read {url}, I want to ask questions about it.(page actions)":
      "请阅读 {url}，我想就此提问。",
  },
});

export const Route = createFileRoute("/$lang")({
  params: {
    parse: ({ lang }) => {
      const locale = i18n.languages.find((value) => value === lang);
      if (!locale) throw notFound();
      return { lang: locale };
    },
  },
  component: LocaleLayout,
});

function LocaleLayout() {
  const { lang } = Route.useParams();
  return (
    <RootProvider i18n={provider(lang)}>
      <Outlet />
    </RootProvider>
  );
}
