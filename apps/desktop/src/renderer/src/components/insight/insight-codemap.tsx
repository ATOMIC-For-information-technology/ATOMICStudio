import React, { useState } from 'react'
import { Icon } from '../Icon'
import { InsightSection } from './insight-section'
import { InsightEmpty } from './insight-empty-state'
import { CrossRepoPanel } from '../CrossRepoPanel'
import { findUnusedFiles } from '../../../../shared/orphans'
import { rankFragile } from '../../../../shared/fragile'
import { findCycles } from '../../../../shared/tangles'
import type { ActionItem } from '../../../../shared/actionplan'
import type { ProjectBrain, ProjectInsight } from '../../../../shared/types'
import type { ArchView } from './derive'
import type { CodeMapData } from './types'
import { useTranslation } from '../../i18n'

interface Props {
  data: CodeMapData
  arch: ArchView | null
  brain: ProjectBrain | null
  insight: ProjectInsight | null
  canOpenFiles: boolean
  onOpenFile: (path: string) => void
  onFindRelated: (seed: string) => void
  onSetBaseline: () => void
  onFixWithAi: (item: ActionItem) => void
}

/**
 * Everything that can be rebuilt by reading the code and the git history.
 *
 * That is the line between this and Memory, and it is the reason they are separate destinations:
 * delete this whole screen and nothing is lost, because every fact on it is derivable. Memory holds
 * what re-reading the repository could never tell you.
 *
 * Four things are open by default — where the code starts, what it leans on, what it depends on,
 * and how to find related files. Everything else is a real analysis with real caveats that is
 * rarely why someone opened the screen, so it stays closed until asked for. That is also what keeps
 * the row count down: a closed section renders nothing.
 */
export function InsightCodeMap(props: Props): React.JSX.Element {
  const { data, arch } = props
  const { t, tf, tn, tr, codeDir } = useTranslation()
  const [seed, setSeed] = useState('')
  const pack = data.context.data

  const debtWords = (kinds: string[]): string => kinds.map((k) => t(`insight.fragile.debt.${k}`)).join(t('insight.comma'))

  const orphans = findUnusedFiles(data.arch.data)
  const fragile = rankFragile(props.brain?.hotspots ?? [], props.insight?.debt ?? [])
  const rawTangles = findCycles(data.arch.data?.edges ?? [])
  // A truncated graph can hide loops, so the card inherits the map's own incompleteness — otherwise
  // "no tangles" would be a clean bill of health issued on evidence we never had.
  const tangles = data.arch.data?.partial ? { ...rawTangles, partial: true } : rawTangles

  if (data.arch.phase === 'loading' && !arch) {
    return <p className="muted small" aria-live="polite">{t('insight.map.reading')}</p>
  }
  if (data.arch.phase === 'error') {
    return <InsightEmpty icon="ban" title={t('insight.map.error')} detail={data.arch.error} />
  }

  return (
    <div className="iv-codemap">
      {data.arch.caveat && <p className="iv-caveat muted small"><Icon name="alert" size={10} /> {data.arch.caveat}</p>}
      {/* Re-opening this destination now re-reads a stale graph, so this is the case that survives:
          the project changed while the reader was still LOOKING at the screen. Every card below is
          a statement about the imports — "nobody imports it", "no tangles" — and none of them may
          be read as current once the files underneath have moved. Say so, rather than let someone
          find out by deleting a file that something started importing a minute ago. */}
      {data.arch.stale && (
        <p className="iv-caveat muted small">
          <Icon name="alert" size={10} /> {t('insight.map.stale')}
        </p>
      )}

      {/* ── default content ─────────────────────────────────────────────────────────── */}
      <section className="iv-block">
        <h3 className="iv-h">{t('insight.map.starts')}</h3>
        {arch && arch.entries.length > 0 ? (
          <div className="iv-chips">
            {arch.entries.slice(0, 8).map((n) => (
              <button key={n.path} type="button" className="iv-chip arch-chip" title={n.path} onClick={() => props.onOpenFile(n.path)}>
                <Icon name="play" size={10} /> {tr.ltr(n.path.split('/').pop() ?? '')}
              </button>
            ))}
          </div>
        ) : (
          <InsightEmpty title={t('insight.map.noEntry')} detail={t('insight.map.noEntryDetail')} />
        )}
      </section>

      <section className="iv-block arch-map">
        <h3 className="iv-h arch-map-h">{t('insight.map.modules')} {arch && <span className="muted small">· {tn('insight.tile.files', arch.fileCount)} · {tn('insight.map.links', arch.edgeCount)}</span>}</h3>
        {arch && arch.modules.length > 0 ? (
          <ul className="iv-list">
            {arch.modules.map((n) => (
              <li key={n.path} className="iv-row arch-row">
                <span className={`iv-sev ws-badge lang-${n.language}`}>{n.language}</span>
                <span className="iv-row-text debt-detail" title={n.path}>{tr.ltr(n.path)} <span className="muted small">· {tn('insight.map.defs', n.symbols)} · {tn('insight.map.refs', n.refs)}</span></span>
                {props.canOpenFiles && <button type="button" className="btn btn-sm" onClick={() => props.onOpenFile(n.path)}>{t('insight.openFile')}</button>}
              </li>
            ))}
          </ul>
        ) : (
          <InsightEmpty title={t('insight.map.noGraph')} />
        )}
      </section>

      {arch && arch.deps.length > 0 && (
        <section className="iv-block">
          <h3 className="iv-h">{t('insight.map.dependsOn')}</h3>
          <div className="iv-chips">
            {arch.deps.map((d) => (
              <span key={d.name} className="iv-chip arch-chip iv-chip-static" title={tn('insight.map.imports', d.count)}>{tr.ltr(d.name)} <b>{d.count}</b></span>
            ))}
          </div>
        </section>
      )}

      <section className="iv-block">
        <h3 className="iv-h">{t('insight.map.find')}</h3>
        <div className="iv-find ctx-find">
          <input
            className="text-input"
            placeholder={t('insight.map.findPlaceholder')}
            dir={codeDir ? 'auto' : undefined}
            aria-label={t('insight.map.findAria')}
            value={seed}
            onChange={(e) => setSeed(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') props.onFindRelated(seed) }}
          />
          <button type="button" className="btn btn-sm" onClick={() => props.onFindRelated(seed)} disabled={!seed.trim()}>{t('insight.map.findButton')}</button>
        </div>
        {data.context.phase === 'loading' && <p className="muted small" aria-live="polite">{t('insight.map.searching')}</p>}
        {pack && (
          <>
            <p className="muted small">{tn('insight.map.relevant', pack.files.length, { seed: tr.ltr(pack.seed), kind: t(`insight.map.seedKind.${pack.seedKind}`) })}</p>
            <ul className="iv-list">
              {pack.files.map((f) => (
                <li key={f.path} className="iv-row ctx-row">
                  <span className={`iv-sev ws-badge ctx-${f.reason}`}>{t(`insight.map.reason.${f.reason}`)}</span>
                  <span className="iv-row-text debt-detail" title={f.symbols.join(', ')} dir={codeDir}>{f.path}</span>
                  {props.canOpenFiles && <button type="button" className="btn btn-sm" onClick={() => props.onOpenFile(f.path)}>{t('insight.openFile')}</button>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* ── advanced, closed until asked for ────────────────────────────────────────── */}
      <InsightSection
        title={t('insight.drift.title')}
        info={t('insight.drift.info')}
        hint={data.drift.data?.hasBaseline ? undefined : t('insight.drift.noBaselineHint')}
      >
        <div className="iv-actions">
          <button type="button" className="btn btn-sm" onClick={props.onSetBaseline} title={t('insight.drift.setTitle')}>
            {data.drift.data?.hasBaseline ? t('insight.drift.reset') : t('insight.drift.set')}
          </button>
        </div>
        {data.drift.caveat && <p className="iv-caveat muted small"><Icon name="alert" size={10} /> {data.drift.caveat}</p>}
        {!data.drift.data?.hasBaseline ? (
          <InsightEmpty title={t('insight.drift.none')} detail={t('insight.drift.noneDetail')} />
        ) : (
          (() => {
            const d = data.drift.data
            const total = d.modules.added.length + d.modules.removed.length + d.edges.added.length + d.edges.removed.length + d.externalDeps.added.length + d.externalDeps.removed.length
            if (total === 0) return <p className="ok-box">{t('insight.drift.clean')}</p>
            return (
              <ul className="iv-list">
                {d.modules.added.map((m) => <li key={`m+${m}`} className="iv-row"><span className="iv-sev drift-add">{t('insight.drift.moduleAdded')}</span><span className="iv-row-text debt-detail" dir={codeDir}>{m}</span></li>)}
                {d.modules.removed.map((m) => <li key={`m-${m}`} className="iv-row"><span className="iv-sev drift-rem">{t('insight.drift.moduleRemoved')}</span><span className="iv-row-text debt-detail" dir={codeDir}>{m}</span></li>)}
                {d.externalDeps.added.map((x) => <li key={`d+${x}`} className="iv-row"><span className="iv-sev drift-add">{t('insight.drift.depAdded')}</span><span className="iv-row-text debt-detail" dir={codeDir}>{x}</span></li>)}
                {d.externalDeps.removed.map((x) => <li key={`d-${x}`} className="iv-row"><span className="iv-sev drift-rem">{t('insight.drift.depRemoved')}</span><span className="iv-row-text debt-detail" dir={codeDir}>{x}</span></li>)}
                {d.edges.added.slice(0, 20).map((e, i) => <li key={`e+${i}`} className="iv-row"><span className="iv-sev drift-add">{t('insight.drift.linkAdded')}</span><span className="iv-row-text debt-detail" dir={codeDir}>{e.from} → {e.to}</span></li>)}
                {d.edges.removed.slice(0, 20).map((e, i) => <li key={`e-${i}`} className="iv-row"><span className="iv-sev drift-rem">{t('insight.drift.linkRemoved')}</span><span className="iv-row-text debt-detail" dir={codeDir}>{e.from} → {e.to}</span></li>)}
              </ul>
            )
          })()
        )}
      </InsightSection>

      <InsightSection
        bodyClass="fragile-card"
        title={t('insight.fragile.title')}
        info={t('insight.fragile.info')}
        hint={fragile.files.length ? String(fragile.files.length) : undefined}
      >
        {fragile.needsGit && <p className="muted small">{t('insight.fragile.needsGit')}</p>}
        {fragile.noOverlap && <p className="muted small">{t('insight.fragile.noOverlap')}</p>}
        {fragile.files.length === 0 ? (
          <InsightEmpty icon="check" title={t('insight.fragile.clean')} />
        ) : (
          <ul className="iv-list">
            {fragile.files.slice(0, 12).map((f) => (
              <li key={f.path} className="iv-row">
                <span className="iv-sev iv-sev-tag-medium">{t('insight.fragile.tag')}</span>
                <span className="iv-row-text debt-detail" title={f.path}>{tr.ltr(f.path)} <span className="muted small">· {debtWords(f.debt)}{f.commits ? ` · ${tn('insight.fragile.changes', f.commits)}` : ''}</span></span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => props.onFixWithAi({ severity: 'medium', kind: 'debt', title: tf('insight.fragile.fixTitle', { path: f.path }), detail: (debtWords(f.debt) || t('insight.fragile.churny')) + '.', file: f.path })}
                >
                  {t('insight.fixWithAi')}
                </button>
              </li>
            ))}
          </ul>
        )}
      </InsightSection>

      <InsightSection
        bodyClass="tangle-card"
        title={t('insight.tangle.title')}
        info={t('insight.tangle.info')}
        hint={tangles.cycles.length ? String(tangles.cycles.length) : undefined}
      >
        {tangles.cycles.length === 0 ? (
          <InsightEmpty
            icon={tangles.partial ? 'circle-dashed' : 'check'}
            title={tangles.partial ? t('insight.tangle.nonePartial') : t('insight.tangle.none')}
            detail={tangles.partial ? t('insight.tangle.partialDetail') : undefined}
          />
        ) : (
          <ul className="iv-list">
            {tangles.cycles.map((c, i) => (
              <li key={i} className="iv-row">
                <span className="iv-sev iv-sev-tag-medium">{t('insight.tangle.tag')}</span>
                <span className="iv-row-text debt-detail" dir={codeDir}>{c.files.join(' → ')} → {c.files[0]}</span>
              </li>
            ))}
          </ul>
        )}
      </InsightSection>

      <InsightSection
        bodyClass="orphans-card"
        title={t('insight.unused.title')}
        info={t('insight.unused.info')}
        hint={orphans.files.length ? String(orphans.files.length) : undefined}
      >
        {orphans.partial && <p className="iv-caveat muted small"><Icon name="alert" size={10} /> {t('insight.unused.partial')}</p>}
        {orphans.files.length === 0 ? (
          <InsightEmpty
            icon={orphans.partial ? 'circle-dashed' : 'check'}
            title={orphans.partial ? t('insight.unused.cannotJudge') : t('insight.unused.none')}
          />
        ) : (
          <ul className="iv-list">
            {orphans.files.slice(0, 20).map((f) => (
              <li key={f.path} className="iv-row">
                <span className="iv-sev ws-badge">{t('insight.unused.tag')}</span>
                <span className="iv-row-text debt-detail" title={f.path}>{tr.ltr(f.path)} <span className="muted small">· {orphans.partial ? t('insight.unused.noImporter') : t('insight.unused.nobody')}</span></span>
                {props.canOpenFiles && <button type="button" className="btn btn-sm" onClick={() => props.onOpenFile(f.path)}>{t('insight.openFile')}</button>}
              </li>
            ))}
          </ul>
        )}
      </InsightSection>

      <InsightSection
        title={t('insight.owners.title')}
        info={t('insight.owners.info')}
        hint={data.owners.data?.length ? String(data.owners.data.length) : undefined}
      >
        {!data.owners.data || data.owners.data.length === 0 ? (
          <InsightEmpty title={t('insight.owners.none')} detail={t('insight.owners.noneDetail')} />
        ) : (
          <ul className="iv-list">
            {data.owners.data.slice(0, 12).map((o) => (
              <li key={o.file} className="iv-row">
                <span className="iv-sev ws-badge" title={o.authors.map((a) => `${a.name} (${a.commits})`).join(', ')}>{o.authors[0]?.name ?? '—'}</span>
                <span className="iv-row-text debt-detail" dir={codeDir}>{o.file}</span>
                {props.canOpenFiles && <button type="button" className="btn btn-sm" onClick={() => props.onOpenFile(o.file)}>{t('insight.openFile')}</button>}
              </li>
            ))}
          </ul>
        )}
      </InsightSection>

      <InsightSection title={t('insight.across.title')} info={t('insight.across.info')}>
        <CrossRepoPanel />
      </InsightSection>
    </div>
  )
}
