import { isolate, makeTranslator, type Translator } from '../renderer/src/i18n/core'

/**
 * Sentences that can be said in either language after they were built.
 *
 * The main process does not know which language the window is showing, and must not have to. So it
 * writes its English sentence exactly as before, and beside it leaves a language-neutral note of WHAT
 * it said: a wording code plus the counts and names that went into it. The screen speaks that note in
 * the chosen language, and falls back to the English sentence when there is no note.
 *
 * Counts and names only, never a secret value: the note is made from the same parts as the sentence.
 * The wording itself lives in one place, `i18n/locales/parts/review.*.ts`, for both languages.
 */
export type SaidVar =
  /** A count. The one called `n` also picks the plural form. */
  | number
  /** A path, a name, a command: kept left-to-right inside Arabic. */
  | string
  /** Several names: "a and b". */
  | { all: string[] }
  /** Text that is already in the reader's language. */
  | { text: string }
  /** Smaller sentences, joined with commas. */
  | Said[]

export interface Said {
  /** The wording key, below `review.`; a code starting with `@` is a full key (`@scm.err.noRepo`). */
  code: string
  vars?: Record<string, SaidVar>
}

export type { Translator }

/** The speaker used when nobody asked for a language: English, unchanged. */
export const EN: Translator = makeTranslator('en')

const keyOf = (code: string): string => (code.startsWith('@') ? code.slice(1) : `review.${code}`)

const sayOne = (tr: Translator, s: Said): string | null => {
  const key = keyOf(s.code)
  const vars: Record<string, string | number> = {}
  for (const [name, v] of Object.entries(s.vars ?? {})) {
    if (typeof v === 'number') vars[name] = v
    else if (typeof v === 'string') vars[name] = isolate(tr.locale, v)
    else if (Array.isArray(v)) vars[name] = v.map((x) => sayOne(tr, x) ?? '').filter(Boolean).join(tr.locale === 'ar' ? '، ' : ', ')
    else if ('all' in v) vars[name] = v.all.map((x) => isolate(tr.locale, x)).join(tr.locale === 'ar' ? ' و' : ' and ')
    else vars[name] = v.text
  }
  const fixed = tr.tf(key, vars)
  if (fixed !== key) return fixed
  const counted = tr.tn(key, typeof vars.n === 'number' ? vars.n : 0, vars)
  return counted === key ? null : counted
}

/** One sentence, now, in the given language. */
export function say(tr: Translator, code: string, vars?: Record<string, SaidVar>): string {
  return sayOne(tr, { code, vars }) ?? keyOf(code)
}

/** Say a stored note in the given language; the stored English sentence when there is nothing better. */
export function speak(tr: Translator, said: Said[] | undefined, english: string): string {
  if (tr.locale === 'en' || !Array.isArray(said) || !said.length) return english
  const parts = said.map((s) => sayOne(tr, s))
  return parts.some((p) => p === null) ? english : parts.join(' ')
}

/** The English sentence for a note: what the main process puts in its plain-text fields. */
export const inEnglish = (said: Said[]): string => said.map((s) => say(EN, s.code, s.vars)).join(' ')

/** A finding's `message` and its note, together, so the two can never disagree. */
export function message(code: string, vars?: Record<string, SaidVar>): { message: string; said: Said[] } {
  const said: Said[] = [{ code, ...(vars ? { vars } : {}) }]
  return { message: inEnglish(said), said }
}
