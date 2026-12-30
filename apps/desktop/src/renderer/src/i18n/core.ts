/**
 * The pure half of the wording system: look a key up, fill in its blanks, pick the right plural.
 *
 * Nothing here touches React, the window or storage, so the same code runs in the app, in the pure
 * view-model folds (`components/agent-panel/derive.ts`) and in the headless checks. `index.ts` adds the
 * "which language is chosen right now" state and the React hook on top of this file.
 */
import { en, type Locale } from './locales/en'
import { ar } from './locales/ar'

export interface Dictionaries {
  en: unknown
  ar: unknown
}

const DEFAULT_DICTIONARIES: Dictionaries = { en, ar }

/** Safely traverse a dot-delimited path in a dictionary. */
export function getNestedValue(obj: unknown, path: string): string | undefined {
  if (!obj || typeof obj !== 'object') return undefined
  const segments = path.split('.')
  let curr: any = obj
  for (const seg of segments) {
    if (curr && typeof curr === 'object' && seg in curr) {
      curr = curr[seg]
    } else {
      return undefined
    }
  }
  return typeof curr === 'string' ? curr : undefined
}

/**
 * Pure translation resolver:
 * 1. Checks active dictionary.
 * 2. If missing, null, or empty string, falls back to English.
 * 3. If missing in English, returns the raw key path.
 */
export function resolveTranslation(locale: Locale, key: string, dictionaries: Dictionaries = DEFAULT_DICTIONARIES): string {
  const activeDict = dictionaries[locale]
  const val = getNestedValue(activeDict, key)
  if (typeof val === 'string' && val.trim().length > 0) {
    return val
  }

  // Fallback to canonical English
  const fallbackVal = getNestedValue(dictionaries.en, key)
  if (typeof fallbackVal === 'string' && fallbackVal.trim().length > 0) {
    return fallbackVal
  }

  // Safety fallback: return key name itself
  return key
}

/** The values dropped into a sentence's `{blanks}`. */
export type Vars = Record<string, string | number>

/**
 * Fill the `{name}` blanks of a sentence. One pass only, so a value that itself contains "{x}" (a file
 * called `{id}.tsx`, say) is printed as it is and never treated as another blank. A blank with no
 * value is left visible rather than silently dropped.
 */
export function format(template: string, vars?: Vars): string {
  if (!vars) return template
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : whole))
}

export type PluralCategory = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'

/**
 * Which plural form a number takes in a language. English has two ("1 file", "3 files"); Arabic has
 * six (ملف واحد، ملفان، 3 ملفات، 11 ملفاً، 100 ملف) — so "add an s" cannot be written in the screens.
 */
export function pluralCategory(locale: Locale, n: number): PluralCategory {
  try {
    return new Intl.PluralRules(locale).select(n) as PluralCategory
  } catch {
    return n === 1 ? 'one' : 'other'
  }
}

/**
 * Resolve a counted sentence. `key` names a group of forms (`one`, `other`, and in Arabic `two`, `few`,
 * `many`); the form for `n` is used, else the group's `other`, else the English group, else the key.
 */
export function resolvePlural(locale: Locale, key: string, n: number, dictionaries: Dictionaries = DEFAULT_DICTIONARIES): string {
  const order: Locale[] = locale === 'en' ? ['en'] : [locale, 'en']
  for (const lang of order) {
    const dict = dictionaries[lang]
    for (const form of [pluralCategory(lang, n), 'other']) {
      const val = getNestedValue(dict, `${key}.${form}`)
      if (typeof val === 'string' && val.trim().length > 0) return val
    }
  }
  return key
}

/** U+2066 LEFT-TO-RIGHT ISOLATE / U+2069 POP DIRECTIONAL ISOLATE — the same invisible marks keys.ts uses. */
const LRI = '\u2066'
const PDI = '\u2069'

/**
 * Keep a file path, a web address or a model name reading left-to-right when it is dropped into an
 * Arabic sentence. Without this ".env" is drawn as "env." and "src/app.js)" loses its bracket to the
 * other side, because dots, slashes and brackets have no direction of their own and take the
 * sentence's. In English the value is returned untouched — not one character is added.
 */
export function isolate(locale: Locale, value: string): string {
  if (locale !== 'ar' || !value) return value
  return `${LRI}${value}${PDI}`
}

/** Everything a screen or a view-model needs to speak one language. */
export interface Translator {
  locale: Locale
  /** A path / address / name made safe to place inside a sentence (see `isolate`). */
  ltr(value: string): string
  /** A fixed sentence. */
  t(key: string): string
  /** A sentence with `{blanks}`. */
  tf(key: string, vars: Vars): string
  /** A counted sentence; `{n}` is filled with the number, plus any other blanks given. */
  tn(key: string, n: number, vars?: Vars): string
}

export function makeTranslator(locale: Locale, dictionaries: Dictionaries = DEFAULT_DICTIONARIES): Translator {
  return {
    locale,
    ltr: (value) => isolate(locale, value),
    t: (key) => resolveTranslation(locale, key, dictionaries),
    tf: (key, vars) => format(resolveTranslation(locale, key, dictionaries), vars),
    tn: (key, n, vars) => format(resolvePlural(locale, key, n, dictionaries), { n, ...vars })
  }
}
