import React from 'react'
import { Icon } from '../Icon'
import { useTranslation } from '../../i18n'
import { hostLabel } from './wording'
import type { GitView, RemoteView } from './derive'

interface Props {
  view: GitView
  remote: RemoteView
  busy: string | null
  pickerOpen: boolean
  onBranch: () => void
  onRefresh: () => void
  onFetch: () => void
  onPull: () => void
  onPush: () => void
  onPublish: () => void
  onOverflow: () => void
  overflowOpen: boolean
  /** Stamped by the panel so the button element can anchor the overflow menu. */
  children?: React.ReactNode
}

/**
 * The sticky Source Control header: identity on the left, verbs on the right, 22px tall.
 *
 * Every verb is an icon button with an accessible name AND a tooltip, and a verb that cannot
 * work right now is disabled with the reason in its tooltip rather than hidden — the no-dead-
 * controls rule cuts both ways. Push becomes Publish when the branch has no upstream, because
 * plain `git push` fails there and a button that reliably errors is worse than none.
 */
export function ScmHeader(p: Props): React.JSX.Element {
  const { t, tf, tn, tr } = useTranslation()
  const v = p.view
  const host = hostLabel(tr, p.remote.host)
  const anyBusy = !!p.busy
  const noRemote = p.remote.state === 'no-remote'
  const canPull = !noRemote && !!v.upstream && !v.merging && !v.rebasing
  const publish = !noRemote && !v.upstream && !v.detached

  const branchLabel = v.detached ? t('scm.head.detached') : v.branch ? tr.ltr(v.branch) : v.initial ? t('scm.head.noCommits') : tr.ltr('HEAD')
  return (
    <div className="scm-head">
      <button
        type="button"
        className="scm-branch"
        aria-haspopup="dialog"
        aria-expanded={p.pickerOpen}
        title={v.detached ? t('scm.head.detachedTitle') : tf('scm.head.branchTitle', { branch: branchLabel })}
        disabled={anyBusy || v.merging}
        onClick={p.onBranch}
      >
        <Icon name="git-branch" size={12} />
        <span className="scm-branch-name">{branchLabel}</span>
        <Icon name="chevron-down" size={10} />
      </button>

      {v.upstream ? (
        <span className="scm-track" title={tf('scm.head.tracking', { branch: tr.ltr(v.upstream) })}>
          {v.ahead > 0 && <span className="scm-track-ahead"><Icon name="arrow-up" size={10} />{v.ahead}</span>}
          {v.behind > 0 && <span className="scm-track-behind"><Icon name="arrow-down" size={10} />{v.behind}</span>}
          {v.ahead === 0 && v.behind === 0 && <span className="muted">{t('scm.head.upToDate')}</span>}
        </span>
      ) : (
        <span className="scm-track muted" title={noRemote ? t('scm.head.noRemoteTitle') : t('scm.head.noUpstreamTitle')}>
          {v.initial ? '' : noRemote ? t('scm.head.noRemote') : v.detached ? '' : t('scm.head.noUpstream')}
        </span>
      )}

      <span className="spacer" />

      <button type="button" className="scm-icon-btn" aria-label={t('scm.head.refresh')} title={t('scm.head.refreshTitle')} disabled={p.busy === 'refresh'} onClick={p.onRefresh}>
        <Icon name="refresh" size={12} />
      </button>
      <button
        type="button"
        className="scm-icon-btn"
        aria-label={t('scm.head.fetch')}
        title={noRemote ? t('scm.head.fetchNoRemote') : tf('scm.head.fetchTitle', { host })}
        disabled={anyBusy || noRemote}
        onClick={p.onFetch}
      >
        <Icon name="download" size={12} />
      </button>
      <button
        type="button"
        className="scm-icon-btn"
        aria-label={t('scm.head.pull')}
        title={noRemote ? t('scm.head.pullNoRemote') : !v.upstream ? t('scm.head.pullNoUpstream') : v.merging ? t('scm.head.pullMerging') : v.behind ? tn('scm.head.pullNew', v.behind, { host }) : tf('scm.head.pullLatest', { host })}
        disabled={anyBusy || !canPull}
        onClick={p.onPull}
      >
        <Icon name="arrow-down" size={12} />
      </button>
      {publish ? (
        <button
          type="button"
          className="scm-icon-btn scm-icon-accent"
          aria-label={t('scm.head.publish')}
          title={tf('scm.head.publishTitle', { branch: tr.ltr(v.branch), host })}
          disabled={anyBusy}
          onClick={p.onPublish}
        >
          <Icon name="upload" size={12} />
        </button>
      ) : (
        <button
          type="button"
          className={`scm-icon-btn${v.ahead > 0 ? ' scm-icon-accent' : ''}`}
          aria-label={t('scm.head.push')}
          title={noRemote ? t('scm.head.pushNoRemote') : v.detached ? t('scm.head.pushDetached') : v.ahead ? tn('scm.head.pushNew', v.ahead, { host }) : tf('scm.head.pushTitle', { host })}
          disabled={anyBusy || noRemote || v.detached}
          onClick={p.onPush}
        >
          <Icon name="arrow-up" size={12} />
        </button>
      )}
      <div className="scm-menu-wrap">
        <button
          type="button"
          className="scm-icon-btn"
          aria-label={t('scm.head.more')}
          aria-haspopup="menu"
          aria-expanded={p.overflowOpen}
          title={t('scm.head.more')}
          onClick={p.onOverflow}
        >
          <Icon name="ellipsis" size={12} />
        </button>
        {p.children}
      </div>
    </div>
  )
}
