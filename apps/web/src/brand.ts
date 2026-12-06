import type { Locale } from './i18n'

export const productName = 'RetailForge Studio'

export const brand = {
  'en-US': {
    edition: 'Original Edition',
    tagline: 'From Business Complexity to Engineered Solutions.',
  },
  'zh-CN': {
    edition: '原版',
    tagline: '从复杂业务到工程化解决方案。',
  },
} satisfies Record<Locale, { edition: string; tagline: string }>
