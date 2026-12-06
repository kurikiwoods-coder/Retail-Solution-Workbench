import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

const base = '/Retail-Solution-Workbench';
const sections = [
  ['Getting started', '入门', ['start/downloads', 'start/installation']],
  ['Tutorials', '教程', [
    'tutorial/first-workflow', 'tutorial/maturity-assessment', 'tutorial/requirements',
    'tutorial/fit-gap', 'tutorial/financial-evaluation', 'tutorial/solution-proposal',
    'tutorial/report-export', 'tutorial/backup-recovery',
  ]],
  ['How-to guides', '操作指南', ['guides/workbench', 'guides/recovery']],
  ['Reference', '技术参考', ['reference/operations', 'reference/api', 'reference/database']],
  ['Explanation', '原理与架构', [
    'explanation/methods', 'architecture/system', 'architecture/decisions',
  ]],
  ['Developer guide', '开发指南', ['developer/contributing', 'developer/glossary']],
  ['Project', '项目', ['project/preview', 'project/versions']],
];
const legacySlugs = ['', ...sections.flatMap(([, , slugs]) => slugs)];

function focusableTables() {
  return (tree) => {
    function visit(node) {
      if (node.tagName === 'table') node.properties.tabIndex = 0;
      for (const child of node.children ?? []) visit(child);
    }
    visit(tree);
  };
}

export default defineConfig({
  site: 'https://kurikiwoods-coder.github.io',
  base,
  trailingSlash: 'always',
  redirects: Object.fromEntries(legacySlugs.map((slug) => [
    slug ? '/zh/' + slug : '/zh', base + (slug ? '/' + slug + '/' : '/'),
  ])),
  markdown: { rehypePlugins: [focusableTables] },
  integrations: [
    starlight({
      title: { 'zh-CN': '零售解决方案工作台', en: 'Retail Solution Workbench' },
      customCss: ['@fontsource-variable/inter', './src/styles/showcase.css'],
      social: [{ icon: 'github', label: 'GitHub project', href: 'https://github.com/kurikiwoods-coder/Retail-Solution-Workbench' }],
      defaultLocale: 'root',
      locales: {
        root: { label: '简体中文', lang: 'zh-CN' },
        en: { label: 'English', lang: 'en' },
      },
      sidebar: sections.map(([label, chinese, slugs]) => ({
        label,
        translations: { 'zh-CN': chinese },
        items: slugs.map((slug) => ({ slug })),
      })),
    }),
  ],
});
