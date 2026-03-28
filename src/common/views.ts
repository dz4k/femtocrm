import vento from "ventojs";
import { printError } from "ventojs/core/errors.js"
import { readFileSync } from 'node:fs'
import path from "node:path";

import { format } from "date-fns/format";
import { formatDistanceToNow } from "date-fns/formatDistanceToNow";
import { formatDistanceToNowStrict } from "date-fns/formatDistanceToNowStrict";
import type { Locale } from "date-fns/locale"
import { tr } from "date-fns/locale/tr"

export const getIcon = (name: string) =>
  readFileSync(`node_modules/lucide-static/icons/${name}.svg`, { encoding: 'utf-8' })

export const vto = vento({
  includes: path.join(import.meta.dirname, "../views/"),
  autoescape: true,
});

vto.filters.log = (...args) => {
  console.log(...args)
  return args[0]
}

vto.filters.icon = getIcon

const defaultLocale = tr
vto.filters.date = (date, fmt = "PPp", { locale = defaultLocale, ...options } = {}) =>
    date && format(date, fmt, { locale, ...options })
vto.filters.ago = (date, { locale = defaultLocale, ...options } = {}) =>
    date && formatDistanceToNow(date, { locale, ...options })
vto.filters.agoStrict = (date, { locale = defaultLocale, ...options } = {}) =>
    date && formatDistanceToNowStrict(date, { locale, ...options })

vto.filters.moneyInputValue = (amt: number) => {
  if (amt === undefined || amt === null) return ''
  const str = amt.toString()
  const floor = str.slice(0, -2)
  const fractional = str.slice(-2)
  return floor + '.' + fractional
}

const chunkFromEnd = (str: string, len: number): string[] => {
  if (str.length <= len) return [str]
  return chunkFromEnd(str.slice(0, -len), len).concat(str.slice(-len))
}
vto.filters.money = (amt: number) => {
  const str = amt.toString()
  const [sign, digits] = str.startsWith('-') ? ['-', str.slice(1)] : ['', str]
  const floor = digits.slice(0, -2)
  const segments = floor.length <= 4 ? [floor] : chunkFromEnd(floor, 3)
  const fractional = digits.slice(-2)
  return sign + segments.join('.') + ',' + fractional
}
vto.filters.currency = (currency: string) =>
  currency === 'TRY' ? '₺' : currency

export default (
  filePath: string,
  options: object,
  callback: (e: any, rendered?: string) => void
) => vto
    // @ts-expect-error 2345
    .run(filePath, options)
    .then(({ content }) => callback(null, content))
    .catch((err) => {
      printError(err)
      callback(err)
    })
