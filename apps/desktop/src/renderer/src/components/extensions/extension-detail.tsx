import React, { useState } from 'react'
import { Icon } from '../Icon'
import type { ExtItem } from './types'
import { tileStyle } from './extension-row'
import { useTranslation } from '../../i18n'

interface Props {
  item: ExtItem
  onClose: () => void
  onEnable: (item: ExtItem, on: boolean) => void
  onUninstall: (item: ExtItem) => void
  onApproveTool: (connectorId: string, tool: string, approved: boolean) => void
  onApplyTheme: (themeId: string) => void
  airGapped: boolean
  busy: boolean
}

type Tab = 'details' | 'features'

/**
 * The extension detail page — VS Code opens this in the editor area, not the sidebar, and so does
 * this: the sidebar is 300px of list, and a tool list with per-tool approval genuinely needs the
 * width.
 *
 * The FEATURES tab is where this product's safety model becomes visible rather than described. A
 * connector's tools are listed one per row with their own checkbox, because that is literally how
 * approval works here — the agent can call an approved tool and nothing else. A connector that is
 * off says so and offers the one action that changes it, rather than showing an empty list that
 * looks like a broken extension.
 */
export function ExtensionDetail({
  item,
  onClose,
  onEnable,
  onUninstall,
  onApproveTool,
  onApplyTheme,
  airGapped,
  busy
}: Props): React.JSX.Element {
  const { t, tf, codeDir } = useTranslation()
  const [tab, setTab] = useState<Tab>('details')
  const c = item.connector
  const tools = c?.tools ?? []
  const approved = tools.filter((x) => x.approved).length

  return (
    <div className="ext-detail" dir={codeDir ? 'rtl' : undefined}>
      <header className="ext-detail-head">
        <span className={`ext-tile ext-tile-lg ext-tile-${item.kind}`} style={tileStyle(item)} aria-hidden="true">
          {item.initials}
        </span>
        <div className="ext-detail-meta">
          <h2 className="ext-detail-name">{item.name}</h2>
          <div className="ext-detail-sub">
            <span className="ext-publisher">{item.publisher}</span>
            {item.version && <span className="ext-version">{item.version}</span>}
            {item.state && <span className={`ext-state ext-state-${item.tone ?? 'neutral'}`}>{item.state}</span>}
          </div>
          <p className="ext-detail-desc">{item.description || t('tools.ext.noDescription')}</p>
          <div className="ext-detail-actions">
            {item.kind === 'connector' && c && (
              <>
                <button
                  className={`btn btn-sm ${c.enabled ? '' : 'btn-primary'}`}
                  disabled={busy || airGapped}
                  onClick={() => onEnable(item, !c.enabled)}
                  title={airGapped ? t('tools.ext.detail.airGapTitle') : undefined}
                >
                  {busy ? '…' : t(c.enabled ? 'tools.ext.disable' : 'tools.ext.enable')}
                </button>
                <button className="btn btn-sm btn-danger-ghost" disabled={busy} onClick={() => onUninstall(item)}>
                  {t('tools.ext.detail.uninstall')}
                </button>
              </>
            )}
            {item.kind === 'theme' && item.theme && (
              <button className="btn btn-sm btn-primary" onClick={() => onApplyTheme(item.theme!.id)}>
                {t('tools.ext.detail.setTheme')}
              </button>
            )}
            {item.kind === 'builtin' && item.toggle && !item.toggle.core && (
              <button
                className={`btn btn-sm ${item.toggle.on ? '' : 'btn-primary'}`}
                onClick={() => item.toggle!.set(!item.toggle!.on)}
              >
                {t(item.toggle.on ? 'tools.ext.disable' : 'tools.ext.enable')}
              </button>
            )}
          </div>
        </div>
        <button className="panel-close" onClick={onClose} title={t('tools.ext.detail.close')} aria-label={t('tools.ext.detail.closeAria')}>
          <Icon name="close" size={14} />
        </button>
      </header>

      <div className="ext-detail-tabs" role="tablist" aria-label={t('tools.ext.detail.tabs')}>
        <button
          role="tab"
          aria-selected={tab === 'details'}
          className={`ext-detail-tab ${tab === 'details' ? 'active' : ''}`}
          onClick={() => setTab('details')}
        >
          {t('tools.ext.detail.details')}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'features'}
          className={`ext-detail-tab ${tab === 'features' ? 'active' : ''}`}
          onClick={() => setTab('features')}
        >
          {t('tools.ext.detail.features')}{tools.length > 0 ? ` (${tools.length})` : ''}
        </button>
      </div>

      <div className="ext-detail-body">
        {tab === 'details' ? (
          <dl className="ext-facts">
            <dt>{t('tools.ext.detail.kind')}</dt>
            <dd>
              {item.kind === 'connector'
                ? t('tools.ext.detail.kindConnector')
                : item.kind === 'theme'
                  ? t('tools.ext.detail.kindTheme')
                  : item.kind === 'builtin'
                    ? t('tools.ext.detail.kindBuiltin')
                    : t('tools.ext.detail.kindRegistry')}
            </dd>
            {c && (
              <>
                <dt>{t('tools.ext.detail.runs')}</dt>
                <dd>
                  <code className="run-cmd" dir={codeDir}>{c.command}</code>
                </dd>
                <dt>{t('tools.ext.detail.source')}</dt>
                <dd>{t(`tools.ext.source.${c.source}`)}</dd>
                <dt>{t('tools.ext.detail.toolsApproved')}</dt>
                <dd>
                  {tf('tools.ext.detail.ofTotal', { approved, total: tools.length || '—' })}
                </dd>
              </>
            )}
            {item.theme && (
              <>
                <dt>{t('tools.ext.detail.family')}</dt>
                <dd>{t(`tools.ext.themeKind.${item.theme.kind}`)}</dd>
                <dt>{t('tools.ext.detail.accent')}</dt>
                <dd>
                  <span className="ext-swatch" style={{ background: item.theme.tokens.accent }} aria-hidden="true" />
                  <code className="run-cmd" dir={codeDir}>{item.theme.tokens.accent}</code>
                </dd>
              </>
            )}
            {item.kind === 'connector' && (
              <>
                <dt>{t('tools.ext.detail.safety')}</dt>
                <dd>
                  {t('tools.ext.detail.safetyBody')}
                </dd>
              </>
            )}
          </dl>
        ) : item.kind !== 'connector' ? (
          <p className="muted small">
            {t(item.kind === 'theme' ? 'tools.ext.detail.themeNoTools' : 'tools.ext.detail.noTools')}
          </p>
        ) : !c?.enabled ? (
          <p className="muted small">
            <Icon name="ban" size={11} /> {t('tools.ext.detail.off')}
          </p>
        ) : tools.length === 0 ? (
          <p className="muted small">{t('tools.ext.detail.offeredNone')}</p>
        ) : (
          <>
            <p className="muted small">
              {t('tools.ext.detail.tickNote')}
            </p>
            <ul className="ext-tools">
              {tools.map((tool) => (
                <li key={tool.name}>
                  <label className="settings-toggle">
                    <input
                      type="checkbox"
                      checked={tool.approved}
                      onChange={(e) => onApproveTool(c.id, tool.name, e.target.checked)}
                    />
                    <span>
                      <b dir={codeDir}>{tool.name}</b>{' '}
                      <span className="muted small">— {tool.description || t('tools.ext.detail.toolNoDescription')}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
