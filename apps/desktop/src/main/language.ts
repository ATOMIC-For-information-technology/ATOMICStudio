import { makeTranslator, type Translator } from '../renderer/src/i18n/core'
import type { Locale } from '../renderer/src/i18n/locales/en'

/**
 * The language of the few things the main process draws itself: the application menu and the system
 * dialogs. The window owns the choice and pushes it here (see `menuState`); until it does, English.
 */
let current: Translator = makeTranslator('en')

export const mainTranslator = (): Translator => current

/** Returns true when the language really changed. Anything that is not a known language is ignored. */
export function setMainLocale(next: unknown): boolean {
  if ((next !== 'en' && next !== 'ar') || next === current.locale) return false
  current = makeTranslator(next as Locale)
  return true
}
