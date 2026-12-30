import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Icon } from './Icon'
import type { MediaKind, MediaProviderInfo, MediaReceipt, MediaUsage } from '../../../shared/types'
import { isUsableSourceImage, mediaModelLabel, mediaPlanNote } from '../../../shared/media'
import { EN, speak, type Said, type Translator } from '../../../shared/say'
import { useTranslation } from '../i18n'

interface Props {
  projectPath: string
  onMsg: (type: 'ok' | 'err', text: string) => void
  /** Opens Settings on the AI-keys section — the panel's own fix for its most common blocker. */
  onOpenSettings: () => void
}

/** Bytes as something a person reads, not a number they have to divide. */
function human(bytes: number, tr: Translator = EN): string {
  if (bytes < 1024) return tr.tf('tools.media.size.b', { n: bytes })
  if (bytes < 1024 * 1024) return tr.tf('tools.media.size.kb', { n: Math.round(bytes / 1024) })
  return tr.tf('tools.media.size.mb', { n: (bytes / (1024 * 1024)).toFixed(1) })
}

/**
 * Create — images and video, on YOUR account.
 *
 * Studio does not resell generation. Whoever uses this brings the service they already pay for, and
 * every picture is billed to them by that provider. That is why the panel leads with the account
 * situation (which provider, is there a key, what does this cost) instead of burying it: the first
 * question a non-coder has about an AI image button is "who is paying for this", and the answer has
 * to be visible before the button is pressed, not after.
 *
 * The model box is a dropdown AND a text field on purpose. Image/video model names change constantly
 * (see the `kimi-latest` scar in providers.ts); a curated list that goes stale must never become a
 * dead end, so anything the provider accepts can be typed in.
 */
export function MediaPanel({ projectPath, onMsg, onOpenSettings }: Props): React.JSX.Element {
  const { t, tf, tn, tr, codeDir } = useTranslation()
  const [providers, setProviders] = useState<MediaProviderInfo[]>([])
  const [kind, setKind] = useState<MediaKind>('image')
  const [providerId, setProviderId] = useState('')
  const [model, setModel] = useState('')
  const [prompt, setPrompt] = useState('')
  const [size, setSize] = useState('')
  const [seconds, setSeconds] = useState<number | ''>('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ note: string; said?: Said[] } | null>(null)
  const [items, setItems] = useState<MediaReceipt[]>([])
  const [thumbs, setThumbs] = useState<Record<string, string>>({})
  const [usage, setUsage] = useState<MediaUsage | null>(null)

  const [sourceFile, setSourceFile] = useState('')

  /** Pictures already in this project that could be a starting point — the gallery, images only. */
  const sourceCapable = useMemo(() => items.filter((m) => m.kind === 'image' && isUsableSourceImage(m.file)), [items])

  /* "Start from a photo" only offers models that DECLARE they take one, so the picker can never
     produce a pairing the provider would reject. With a photo chosen, the service and model lists
     narrow to the capable ones rather than failing at submit time. */
  const usable = useMemo(
    () => providers.filter((p) => p.models.some((m) => m.kind === kind && (!sourceFile || m.acceptsSourceImage))),
    [providers, kind, sourceFile]
  )
  const provider = useMemo(() => usable.find((p) => p.id === providerId) ?? usable[0], [usable, providerId])
  const models = useMemo(
    () => provider?.models.filter((m) => m.kind === kind && (!sourceFile || m.acceptsSourceImage)) ?? [],
    [provider, kind, sourceFile]
  )
  const modelDef = useMemo(() => models.find((m) => m.id === model), [models, model])

  const refresh = useCallback(async () => {
    setProviders(await window.studio.mediaProviders())
    setUsage(await window.studio.mediaUsage())
    if (projectPath) setItems(await window.studio.mediaList(projectPath))
  }, [projectPath])

  useEffect(() => {
    void refresh()
  }, [refresh])

  // A long video render is minutes of nothing. Main narrates; the panel repeats it verbatim rather
  // than inventing a fake percentage.
  useEffect(() => window.studio.onMediaProgress((ev) => setNote(ev)), [])

  // Keep provider/model/size coherent whenever the kind or provider changes, so the form can never
  // sit in a combination that would be rejected on submit.
  useEffect(() => {
    if (!provider) return
    if (provider.id !== providerId) setProviderId(provider.id)
    const list = provider.models.filter((m) => m.kind === kind && (!sourceFile || m.acceptsSourceImage))
    if (!list.some((m) => m.id === model)) {
      const first = list[0]
      setModel(first?.id ?? '')
      setSize(first?.sizes?.[0] ?? '')
      setSeconds(first?.durations?.[0] ?? '')
    }
  }, [provider, providerId, kind, model, sourceFile])

  /* Thumbnails are read on demand, and only for what is on screen. Base64-ing every video in a busy
     project into the renderer would cost more memory than the gallery is worth. */
  useEffect(() => {
    let cancelled = false
    void (async () => {
      for (const it of items.slice(0, 24)) {
        if (thumbs[it.file] !== undefined) continue
        const r = await window.studio.mediaDataUrl(projectPath, it.file)
        if (cancelled) return
        setThumbs((prev) => ({ ...prev, [it.file]: r.ok && r.dataUrl ? r.dataUrl : '' }))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [items, projectPath, thumbs])

  const pickModel = (id: string): void => {
    setModel(id)
    const def = models.find((m) => m.id === id)
    setSize(def?.sizes?.[0] ?? '')
    setSeconds(def?.durations?.[0] ?? '')
  }

  const generate = async (): Promise<void> => {
    if (!provider || busy) return
    setBusy(true)
    setNote(null)
    try {
      const res = await window.studio.mediaGenerate({
        projectPath,
        kind,
        providerId: provider.id,
        model: model.trim(),
        prompt: prompt.trim(),
        ...(size ? { size } : {}),
        ...(seconds ? { seconds: Number(seconds) } : {}),
        ...(sourceFile ? { sourceFile } : {})
      })
      if (!res.ok || !res.receipt) {
        onMsg('err', speak(tr, res.said, res.error ?? t('tools.media.failed')))
        return
      }
      onMsg('ok', tf('tools.media.saved', { file: tr.ltr(res.receipt.file) }))
      await refresh()
    } finally {
      setBusy(false)
      setNote(null)
    }
  }

  const remove = async (file: string): Promise<void> => {
    const res = await window.studio.mediaDelete(projectPath, file)
    if (!res.ok) {
      onMsg('err', speak(tr, res.said, res.error ?? t('tools.media.deleteFailed')))
      return
    }
    setThumbs((prev) => {
      const next = { ...prev }
      delete next[file]
      return next
    })
    await refresh()
  }

  const promptOf = (it: MediaReceipt): string => (it.promptUnknown ? t('tools.media.noPrompt') : it.prompt)
  const cost = modelDef ? tf('tools.media.about', { usd: tr.ltr(`$${modelDef.approxUsd.toFixed(3)}`) }) : t('tools.media.unknownCost')

  return (
    <div className="media-panel" data-testid="media-panel" dir={codeDir ? 'rtl' : undefined}>
      <div className="settings-subhead">
        <Icon name="image" size={14} /> {t('tools.media.title')}
      </div>
      <p className="muted small">
        {t('tools.media.introA')}<strong>{t('tools.media.introYour')}</strong>{t('tools.media.introB')}<code dir={codeDir}>assets/generated</code>{t('tools.media.introC')}
      </p>

      <div className="media-kind" role="group" aria-label={t('tools.media.kindGroup')}>
        <button
          type="button"
          className={`btn btn-sm ${kind === 'image' ? 'btn-primary' : ''}`}
          onClick={() => setKind('image')}
          aria-pressed={kind === 'image'}
          data-testid="media-kind-image"
        >
          {t('tools.media.photo')}
        </button>
        <button
          type="button"
          className={`btn btn-sm ${kind === 'video' ? 'btn-primary' : ''}`}
          onClick={() => setKind('video')}
          aria-pressed={kind === 'video'}
          data-testid="media-kind-video"
        >
          {t('tools.media.video')}
        </button>
      </div>

      <div className="media-form">
        <label className="media-field">
          <span className="muted small">{t('tools.media.service')}</span>
          <select
            className="text-input"
            value={provider?.id ?? ''}
            onChange={(e) => setProviderId(e.target.value)}
            aria-label={t('tools.media.serviceAria')}
            data-testid="media-provider"
          >
            {usable.map((p) => (
              <option key={p.id} value={p.id}>
                {tr.ltr(p.label)}
                {p.hasKey ? '' : t('tools.media.noKeyYet')}
              </option>
            ))}
          </select>
        </label>

        <label className="media-field">
          <span className="muted small">{t('tools.media.model')}</span>
          <select className="text-input" value={models.some((m) => m.id === model) ? model : ''} onChange={(e) => pickModel(e.target.value)} aria-label={t('tools.media.model')}>
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {mediaModelLabel(m, tr)}
              </option>
            ))}
            <option value="">{t('tools.media.otherModel')}</option>
          </select>
        </label>

        {/* Always editable: a model name we ship can go stale between releases, and the person using
            Studio should never have to wait for us to fix that. */}
        <label className="media-field">
          <span className="muted small">{tf('tools.media.modelIdFor', { name: provider ? tr.ltr(provider.label) : t('tools.media.theService') })}</span>
          <input className="text-input" value={model} onChange={(e) => setModel(e.target.value)} aria-label={t('tools.media.modelId')} dir={codeDir} data-testid="media-model" spellCheck={false} />
        </label>

        {!!modelDef?.sizes?.length && (
          <label className="media-field">
            <span className="muted small">{t('tools.media.shape')}</span>
            <select className="text-input" value={size} onChange={(e) => setSize(e.target.value)} aria-label={t('tools.media.shapeAria')}>
              {modelDef.sizes.map((s) => (
                <option key={s} value={s}>
                  {tr.ltr(s)}
                </option>
              ))}
            </select>
          </label>
        )}

        {kind === 'video' && !!modelDef?.durations?.length && (
          <label className="media-field">
            <span className="muted small">{t('tools.media.length')}</span>
            <select className="text-input" value={seconds} onChange={(e) => setSeconds(Number(e.target.value))} aria-label={t('tools.media.lengthAria')}>
              {modelDef.durations.map((d) => (
                <option key={d} value={d}>
                  {tn('tools.media.seconds', d)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Start from a photo. The list is what this project already has, because the overwhelmingly
          common case is "change the picture you just made" — and it keeps the whole flow inside the
          project with no file dialog and no upload of anything the user didn't generate here. */}
      {sourceCapable.length > 0 && (
        <label className="media-field media-source">
          <span className="muted small">{t('tools.media.sourceOptional')}</span>
          <select
            className="text-input"
            value={sourceFile}
            onChange={(e) => setSourceFile(e.target.value)}
            aria-label={t('tools.media.source')}
            data-testid="media-source"
          >
            <option value="">{t('tools.media.sourceNone')}</option>
            {sourceCapable.map((m) => (
              <option key={m.file} value={m.file}>
                {tr.ltr(m.file.split('/').pop() ?? '')}
              </option>
            ))}
          </select>
        </label>
      )}

      {!!sourceFile && (
        <div className="media-source-preview" data-testid="media-source-preview">
          {thumbs[sourceFile] ? <img className="media-source-thumb" src={thumbs[sourceFile]} alt={t('tools.media.sourceAlt')} /> : null}
          <div>
            <p className="small">
              {t(kind === 'video' ? 'tools.media.sourceFrame' : 'tools.media.sourceEdit')}
            </p>
            <button className="btn btn-sm" onClick={() => setSourceFile('')}>
              {t('tools.media.sourceClear')}
            </button>
          </div>
        </div>
      )}

      <textarea
        className="text-input media-prompt"
        rows={3}
        placeholder={
          sourceFile
            ? kind === 'video'
              ? t('tools.media.hintMove')
              : t('tools.media.hintChange')
            : kind === 'video'
              ? t('tools.media.hintShot')
              : t('tools.media.hintPicture')
        }
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        aria-label={t('tools.media.promptAria')}
        data-testid="media-prompt"
      />

      {/* The account situation, stated before the money is spent rather than after. */}
      {provider && !provider.hasKey && (
        <div className="media-nokey" data-testid="media-nokey">
          <p className="small">
            {tf('tools.media.noKey', { name: tr.ltr(provider.label), plan: mediaPlanNote(provider, tr) })}
          </p>
          <div className="media-nokey-actions">
            <button className="btn btn-sm btn-primary" onClick={onOpenSettings}>
              {t('tools.media.addKey')}
            </button>
            {!!provider.keyUrl && (
              <button className="btn btn-sm" onClick={() => void window.studio.openExternal(provider.keyUrl)}>
                {t('tools.media.whereKey')}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="media-actions">
        <button
          className="btn btn-primary"
          onClick={() => void generate()}
          disabled={busy || !prompt.trim() || !model.trim() || !provider?.hasKey || !projectPath}
          data-testid="media-generate"
        >
          {t(busy ? 'tools.media.creating' : sourceFile ? (kind === 'video' ? 'tools.media.animate' : 'tools.media.edit') : kind === 'video' ? 'tools.media.createVideo' : 'tools.media.createPhoto')}
        </button>
        <span className="muted small">
          {provider ? tf('tools.media.charged', { name: tr.ltr(provider.label), cost }) : t('tools.media.pickService')}
        </span>
      </div>

      {busy && !!note?.note && (
        <p className="muted small media-note" data-testid="media-note">
          {speak(tr, note.said, note.note)}
        </p>
      )}

      {!!usage && usage.generations > 0 && (
        <p className="muted small" data-testid="media-usage">
          {tf('tools.media.session', { n: usage.generations, usd: tr.ltr(`$${usage.estUsd.toFixed(2)}`) })}
          {usage.capUsd > 0 ? tf('tools.media.budget', { usd: tr.ltr(`$${usage.capUsd.toFixed(2)}`) }) : ''}
        </p>
      )}

      <div className="settings-subhead">{t('tools.media.inProject')}</div>
      {items.length === 0 && <p className="muted small">{t('tools.media.empty')}</p>}
      <div className="media-grid">
        {items.map((it) => (
          <figure key={it.file} className="media-tile" data-testid="media-tile">
            {thumbs[it.file] ? (
              it.kind === 'video' ? (
                <video className="media-thumb" src={thumbs[it.file]} controls preload="metadata" />
              ) : (
                <img className="media-thumb" src={thumbs[it.file]} alt={promptOf(it)} />
              )
            ) : (
              <div className="media-thumb media-thumb-empty" aria-hidden="true">
                <Icon name={it.kind === 'video' ? 'play' : 'image'} size={20} />
              </div>
            )}
            <figcaption>
              <span className="media-prompt-line" title={promptOf(it)}>
                {promptOf(it)}
              </span>
              <span className="muted small">
                {it.providerId ? tr.ltr(it.providerLabel) : t('tools.media.unknown')}
                {it.model ? ` · ${tr.ltr(it.model)}` : ''} · {human(it.bytes, tr)}
                {it.approxUsd !== null ? ` · ${tr.ltr(`~$${it.approxUsd.toFixed(3)}`)}` : ''}
              </span>
              {/* Filename only. The full path wrapped over five lines in the sidebar and buried the
                  facts above it; it is still one hover (or one "Copy path") away. */}
              <span className="muted small media-path" title={it.file} dir={codeDir}>
                {it.file.split('/').pop()}
              </span>
            </figcaption>
            <div className="media-tile-actions">
              <button className="btn btn-sm" onClick={() => void navigator.clipboard.writeText(it.file)} title={t('tools.media.copyPathTitle')}>
                {t('tools.media.copyPath')}
              </button>
              <button className="btn btn-sm" onClick={() => void remove(it.file)} title={t('tools.media.deleteTitle')}>
                {t('tools.media.delete')}
              </button>
            </div>
          </figure>
        ))}
      </div>
    </div>
  )
}
