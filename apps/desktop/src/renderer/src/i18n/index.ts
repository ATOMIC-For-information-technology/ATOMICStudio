import { useMemo, useSyncExternalStore } from 'react'
import { en, type TranslationSchema, type Locale, type Direction } from './locales/en'
import { ar } from './locales/ar'
import { makeTranslator, resolveTranslation, type Translator, type Vars } from './core'

export * from './locales/en'
export { ar } from './locales/ar'

type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & (string | number)]: ObjectType[Key] extends object
    ? `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : `${Key}`
}[keyof ObjectType & (string | number)]

export type TranslationKey = NestedKeyOf<TranslationSchema> | (string & {})

export const STORAGE_KEY = 'studio.language'
export const DEFAULT_LOCALE: Locale = 'en'

export interface StorageAdapter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** Check if value is a supported locale. */
export function isValidLocale(val: unknown): val is Locale {
  return val === 'en' || val === 'ar'
}

/** Parse an unknown stored value safely into a valid locale, defaulting to English. */
export function parseLocale(val: unknown): Locale {
  return isValidLocale(val) ? val : DEFAULT_LOCALE
}

/** Map locale to CSS layout direction. */
export function getDirection(locale: Locale): Direction {
  return locale === 'ar' ? 'rtl' : 'ltr'
}

// The pure half (key lookup, {blanks}, plural forms) lives in core.ts so non-React code can use it.
export { getNestedValue, resolveTranslation, format, pluralCategory, resolvePlural, makeTranslator, isolate } from './core'
export type { Translator, Vars, PluralCategory, Dictionaries } from './core'

function createDefaultStorage(): StorageAdapter {
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage
  }
  const mem: Record<string, string> = {}
  return {
    getItem: (k: string) => mem[k] ?? null,
    setItem: (k: string, v: string) => {
      mem[k] = v
    }
  }
}

let storageAdapter: StorageAdapter = createDefaultStorage()
let activeLocale: Locale = DEFAULT_LOCALE

// Try initial load from storage
try {
  const saved = storageAdapter.getItem(STORAGE_KEY)
  activeLocale = parseLocale(saved)
} catch {
  activeLocale = DEFAULT_LOCALE
}

const listeners = new Set<() => void>()

export function getLocale(): Locale {
  return activeLocale
}

export function setLocale(next: Locale): void {
  if (!isValidLocale(next)) return
  if (activeLocale === next) return
  activeLocale = next
  try {
    storageAdapter.setItem(STORAGE_KEY, next)
  } catch {
    /* ignore storage failure */
  }
  listeners.forEach((listener) => listener())
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setStorageAdapter(adapter: StorageAdapter): void {
  storageAdapter = adapter
  const saved = adapter.getItem(STORAGE_KEY)
  activeLocale = parseLocale(saved)
  listeners.forEach((listener) => listener())
}

/** Look up a key for the current or specified locale. */
export function t(key: TranslationKey, locale: Locale = activeLocale): string {
  return resolveTranslation(locale, key, { en, ar })
}

/** A sentence with `{blanks}` filled in: `tf('agent.diff.proposed', { n: 3 })`. */
export function tf(key: TranslationKey, vars: Vars, locale: Locale = activeLocale): string {
  return makeTranslator(locale).tf(key, vars)
}

/** A counted sentence in the right plural form: `tn('count.files', 3)` → "3 files" / "3 ملفات". */
export function tn(key: TranslationKey, n: number, vars?: Vars, locale: Locale = activeLocale): string {
  return makeTranslator(locale).tn(key, n, vars)
}

/** The whole speaker for one language — what the pure view-model folds take as an argument. */
export function translator(locale: Locale = activeLocale): Translator {
  return makeTranslator(locale)
}

/** React hook for UI components to read translations and react to language changes. */
export function useTranslation() {
  // The third argument is what React uses when a component is rendered to a string instead of into
  // a window. The app never does that (it is client-only), but the headless check in
  // scripts/test-i18n.mjs does — and it must see the language that was actually chosen, not English.
  const locale = useSyncExternalStore(subscribeLocale, getLocale, getLocale)
  // One stable object per language, so it can sit in a dependency list without re-running the memo.
  const tr = useMemo(() => makeTranslator(locale), [locale])

  return {
    t: (key: TranslationKey) => tr.t(key),
    tf: (key: TranslationKey, vars: Vars) => tr.tf(key, vars),
    tn: (key: TranslationKey, n: number, vars?: Vars) => tr.tn(key, n, vars),
    tr,
    locale,
    setLocale,
    dir: getDirection(locale),
    /**
     * Put on an element that holds a path, a command or code: `dir={codeDir}`. It pins the element
     * left-to-right on the Arabic screen and is `undefined` in English, so the English page is not
     * changed by a single attribute.
     */
    codeDir: (locale === 'ar' ? 'ltr' : undefined) as 'ltr' | undefined
  }
}
