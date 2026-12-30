/**
 * What a pure fold needs in order to speak the chosen language — the shape of the renderer's
 * `Translator` (i18n/core.ts), declared here because `shared/` must not import from the renderer.
 * TYPES ONLY: every fold still answers in its own English when no speaker is given.
 */
export interface Speaker {
  /** A path / address / name made safe to place inside a sentence. */
  ltr(value: string): string
  t(key: string): string
  tf(key: string, vars: Record<string, string | number>): string
  tn(key: string, n: number, vars?: Record<string, string | number>): string
}
