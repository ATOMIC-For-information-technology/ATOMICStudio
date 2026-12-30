import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execStream } from './terminal'
import { binOverride } from './util'
import { message, type Said } from '../shared/say'
import type { LogLine } from '../shared/types'

/**
 * Docker integration v1: detect a compose file in the project and drive the
 * common lifecycle (up/down/ps) through the user's own docker CLI, streamed
 * into the Terminal panel. Degrades gracefully when docker isn't installed.
 *
 * STUDIO_DOCKER_BIN overrides the binary so tests run against a local fake.
 */

const DOCKER = (): string => binOverride('STUDIO_DOCKER_BIN', 'docker')

const COMPOSE_FILES = ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml']

export function composeFile(projectPath: string): string | null {
  for (const f of COMPOSE_FILES) if (existsSync(join(projectPath, f))) return f
  return null
}

export async function dockerAvailable(): Promise<boolean> {
  const res = await execStream(`${DOCKER()} --version`, homedir(), () => {}, 10_000).done
  return res.code === 0
}

export type ComposeAction = 'up' | 'down' | 'ps'

/** Why nothing was run, in the place the command's output would have been, with its note for the screen. */
const refuse = (code: string): { ok: false; output: string; said: Said[] } => {
  const { message: output, said } = message(`@tools.err.${code}`)
  return { ok: false, output, said }
}

/** Run a compose action in the project, streaming output lines to the caller. */
export async function composeRun(
  projectPath: string,
  action: ComposeAction,
  onLine: (line: LogLine) => void
): Promise<{ ok: boolean; output: string; said?: Said[] }> {
  if (!composeFile(projectPath)) return refuse('noCompose')
  if (!(await dockerAvailable())) {
    return refuse('noDocker')
  }
  const args = action === 'up' ? 'compose up -d' : action === 'down' ? 'compose down' : 'compose ps'
  const res = await execStream(`${DOCKER()} ${args}`, projectPath, onLine, 300_000).done
  return { ok: res.code === 0, output: res.output.slice(-8_000) }
}
