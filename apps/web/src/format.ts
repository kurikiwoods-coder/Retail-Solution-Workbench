import type { Locale } from './i18n'

export function formatDate(locale: Locale, value: string, withTime = false) {
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return value
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    ...(withTime && { timeStyle: 'short' }),
  }).format(date)
}

export function numberFormat(locale: Locale, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale, options)
}

export function percentFormat(locale: Locale, maximumFractionDigits = 1) {
  return numberFormat(locale, { style: 'percent', maximumFractionDigits, roundingMode: 'halfEven' })
}

export function currencyFormat(locale: Locale, currency: string) {
  return numberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 20 })
}
