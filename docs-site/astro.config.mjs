import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

const base = '/Retail-Solution-Workbench';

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
  markdown: { rehypePlugins: [focusableTables] },
  integrations: [
    starlight({
      title: 'Retail Solution Workbench',
      description: 'Public preview documentation for the local retail ERP presales workbench.',
      customCss: ['@fontsource-variable/inter', './src/styles/showcase.css'],
      social: [{ icon: 'github', label: 'GitHub project', href: 'https://github.com/kurikiwoods-coder/Retail-Solution-Workbench' }],
      defaultLocale: 'root',
      locales: {
        root: { label: 'English', lang: 'en' },
        zh: { label: '简体中文', lang: 'zh-CN' },
      },
      sidebar: [
        { label: 'Getting started', translations: { 'zh-CN': '入门' }, items: [{ slug: 'start/installation' }] },
        { label: 'Tutorials', translations: { 'zh-CN': '教程' }, items: [
          { slug: 'tutorial/first-workflow' },
          { slug: 'tutorial/requirements' },
          { slug: 'tutorial/financial-evaluation' },
          { slug: 'tutorial/backup-recovery' },
        ] },
        { label: 'How-to guides', items: [{ slug: 'guides/workbench' }, { slug: 'guides/recovery' }] },
        { label: 'Reference', items: [{ slug: 'reference/operations' }, { slug: 'reference/api' }, { slug: 'reference/database' }] },
        { label: 'Explanation', items: [{ slug: 'explanation/methods' }, { slug: 'architecture/system' }, { slug: 'architecture/decisions' }] },
        { label: 'Developer guide', items: [{ slug: 'developer/contributing' }] },
        { label: 'Project', items: [{ slug: 'project/preview' }] },
      ],
    }),
  ],
});
