import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

const base = '/Retail-Solution-Workbench';
const site = 'https://kurikiwoods-coder.github.io';
const socialImage = site + base + '/brand/retailforge-social.png';
const sections = [
  ['Getting started', '入门', ['start/downloads', 'start/installation']],
  ['Tutorials', '教程', [
    'tutorial/first-workflow', 'tutorial/maturity-assessment', 'tutorial/requirements',
    'tutorial/fit-gap', 'tutorial/financial-evaluation', 'tutorial/solution-proposal',
    'tutorial/report-export', 'tutorial/backup-recovery',
  ]],
  ['User guide', '使用指南', ['guides/workbench', 'guides/recovery']],
  ['Feature and API reference', '功能与 API 参考', ['reference/operations', 'reference/api', 'reference/database']],
  ['Architecture', '架构与原理', [
    'explanation/methods', 'architecture/system', 'architecture/decisions',
  ]],
  ['Developer guide', '开发指南', ['developer/contributing', 'developer/glossary']],
  ['Project', '项目', ['project/preview', 'project/versions', 'project/faq']],
];
const legacySlugs = ['', ...sections.flatMap(([, , slugs]) => slugs.filter((slug) => slug !== 'project/faq'))];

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
  site,
  base,
  trailingSlash: 'always',
  redirects: Object.fromEntries(legacySlugs.map((slug) => [
    slug ? '/zh/' + slug : '/zh', base + (slug ? '/' + slug + '/' : '/'),
  ])),
  markdown: { rehypePlugins: [focusableTables] },
  integrations: [
    starlight({
      title: 'RetailForge Studio',
      logo: { src: './src/assets/retailforge-icon.svg', alt: 'Modular F' },
      components: { Footer: './src/components/BrandFooter.astro' },
      customCss: ['@fontsource-variable/inter', './src/styles/showcase.css'],
      head: [
        { tag: 'meta', attrs: { property: 'og:image', content: socialImage } },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1280' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '640' } },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'RetailForge Studio · Public Preview' } },
        { tag: 'meta', attrs: { name: 'twitter:image', content: socialImage } },
      ],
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
