import { Camera, Check, Image as ImageGlyph, Loader2 } from 'lucide-react'
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { ICON } from '@/components/base/sizes'
import { LanguageSwitcher } from '@/components/common/LanguageSwitcher'
import { Seo } from '@/components/common/Seo'
import { StoaLogo } from '@/components/common/StoaLogo'
import { usePhoneUpload, type PhoneUploadPhase } from '@/features/uploads/usePhoneUpload'
import {
  CAMERA_ACCEPT_ATTRIBUTE,
  IMAGE_SOURCE_MAX_BYTES,
  PHOTO_ACCEPT_ATTRIBUTE,
  megabytes,
} from '@/services/files/uploadLimits'

/**
 * The code, from after the `#` of the address the QR opened (#514). Read once:
 * the page then takes it out of the address bar, so it is not left in the
 * phone's history or in a screenshot of the page.
 */
function codeFromAddress() {
  return window.location.hash.replace(/^#/, '').trim()
}

/**
 * The page's own frame: the logo, which leads nowhere, and the language.
 *
 * Not the sign-in pages' frame. That one has the site's navigation and footer,
 * and the code has left the address by the time the page shows: a tap on any
 * of those links, then Back, came back to a page with no code, for good
 * (#791). Here there is nothing to leave by.
 */
function PhoneUploadShell({ children }: { children: ReactNode }) {
  return (
    <div className="premium-shell flex min-h-screen flex-col text-foreground" data-phone-upload-shell>
      <header
        className="flex items-center justify-between gap-3 px-5 py-3"
        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 12px)' }}
      >
        <StoaLogo size="sm" />
        <LanguageSwitcher compact />
      </header>
      <main className="flex flex-1 justify-center px-5 pt-4 pb-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  )
}

/**
 * What a phone opens from the QR in Ask on the computer (#514): take or choose
 * one photo, and it goes into that conversation. No sign-in: the code in the
 * address is what lets it in, once, for ten minutes.
 */
export function PhoneUploadPage() {
  const { t } = useTranslation('uploads')
  const [code] = useState(codeFromAddress)

  useEffect(() => {
    if (!window.location.hash) return
    // The router's own state is kept; only the fragment goes.
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search)
  }, [])

  return (
    <PhoneUploadShell>
      <Seo title={`${t('phone.title')} | STOA`} />
      <section
        aria-labelledby="phone-upload-title"
        className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-[20px] border border-[color:var(--card-border)] bg-surface p-6"
      >
        <h1 id="phone-upload-title" className="m-0 text-[22px] font-semibold leading-tight text-ink">
          {t('phone.title')}
        </h1>
        {code ? <PhoneUpload code={code} /> : (
          <p role="alert" className="m-0 text-[15px] text-red">
            {t('phone.noCode')}
          </p>
        )}
      </section>
    </PhoneUploadShell>
  )
}

function PhoneUpload({ code }: { code: string }) {
  const { t } = useTranslation('uploads')
  const { phase, choose, retry, cancel } = usePhoneUpload(code)
  const camera = useRef<HTMLInputElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const preview = usePreview()
  const takeButton = useRef<HTMLButtonElement>(null)
  const stopMessage = useRef<HTMLParagraphElement>(null)
  /** Set by Cancel: once the page has settled where it stopped, focus goes there and it is said. */
  const [cancelled, setCancelled] = useState(false)

  const offerChoice = phase.step === 'choose' || (phase.step === 'stopped' && phase.next === 'choose')
  // The photo on its way, so the student sees which one went (#791). A photo
  // refused before it was sent is not shown: another is to be chosen.
  const showPreview = preview.url !== null && !offerChoice

  function pick(file: File | undefined) {
    if (file) preview.show(file)
    void choose(file)
  }

  // Stopped before the code was spent, the page is back to choosing, with the
  // photo gone; spent, the photo stays, as the one trying again would send.
  function stop() {
    const next = cancel()
    if (next === 'none') return
    if (next === 'choose') preview.hide()
    setCancelled(true)
  }

  // After Cancel the button is gone and focus would fall to the page (review
  // of #794): it goes to what is next -- the message once the code is spent,
  // the way to another photo when it is not -- and the status line says it stopped.
  const settledAfterCancel = cancelled && phase.step !== 'sending'
  useEffect(() => {
    if (!settledAfterCancel) return
    if (phase.step === 'stopped') stopMessage.current?.focus()
    else if (phase.step === 'choose') takeButton.current?.focus()
  }, [settledAfterCancel, phase.step])
  // A new photo or a retry starts afresh.
  if (cancelled && phase.step === 'sending' && phase.stage !== 'stopping') setCancelled(false)
  const sendingCopy =
    phase.step === 'sending'
      ? phase.stage === 'stopping'
        ? t('phone.stopping')
        : phase.stage === 'finishing'
          ? t('phone.finishing')
          : t('phone.sending')
      : null
  const cancellable = phase.step === 'sending' && phase.stage !== 'stopping' && phase.stage !== 'finishing'

  return (
    <>
      {phase.step !== 'sent' && <p className="m-0 text-[15px] text-caption">{t('phone.intro')}</p>}
      {showPreview && (
        <img
          src={preview.url ?? undefined}
          // The status line says what happens to it; the picture repeats it.
          alt=""
          data-phone-preview
          onError={preview.hide}
          className="max-h-64 w-full rounded-[12px] border border-[color:var(--card-border)] object-contain"
        />
      )}
      <p role="status" className="m-0 flex items-center gap-2 text-[15px] text-ink">
        {phase.step === 'sending' && (
          <>
            <Loader2
              aria-hidden="true"
              data-phone-sending
              size={ICON.rowLeading}
              strokeWidth={ICON.stroke}
              className="shrink-0 animate-spin text-accent motion-reduce:animate-none"
            />
            {sendingCopy}
          </>
        )}
        {phase.step === 'choose' && settledAfterCancel && t('phone.cancelledChoose')}
      </p>
      {cancellable && (
        <Button fullWidth variant="gray" data-phone-cancel onClick={stop}>
          {t('phone.cancel')}
        </Button>
      )}
      {phase.step === 'sent' && <Sent />}
      {phase.step === 'stopped' && <Stopped phase={phase} messageRef={stopMessage} />}
      {offerChoice && (
        <div className="flex flex-col gap-2">
          <Button ref={takeButton} fullWidth onClick={() => camera.current?.click()}>
            <Camera size={ICON.rowLeading} strokeWidth={ICON.stroke} aria-hidden="true" />
            {t('phone.take')}
          </Button>
          <Button fullWidth variant="tinted" onClick={() => picker.current?.click()}>
            <ImageGlyph size={ICON.rowLeading} strokeWidth={ICON.stroke} aria-hidden="true" />
            {t('phone.choose')}
          </Button>
        </div>
      )}
      {phase.step === 'stopped' && phase.next === 'retry' && (
        <Button fullWidth onClick={() => void retry()}>
          {t('phone.retry')}
        </Button>
      )}
      <input
        ref={camera}
        type="file"
        accept={CAMERA_ACCEPT_ATTRIBUTE}
        capture="environment"
        data-phone-camera
        className="hidden"
        onChange={(event) => {
          pick(event.target.files?.[0])
          event.target.value = ''
        }}
      />
      <input
        ref={picker}
        type="file"
        accept={PHOTO_ACCEPT_ATTRIBUTE}
        data-phone-picker
        className="hidden"
        onChange={(event) => {
          pick(event.target.files?.[0])
          event.target.value = ''
        }}
      />
    </>
  )
}

/**
 * A picture of the chosen photo, from the file itself. A browser that cannot
 * draw the file (a HEIC outside Safari) shows nothing rather than a broken
 * image.
 */
function usePreview() {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])
  return {
    url,
    show(file: File) {
      if (typeof URL.createObjectURL !== 'function') return
      setUrl(URL.createObjectURL(file))
    },
    hide() {
      setUrl(null)
    },
  }
}

function Sent() {
  const { t } = useTranslation('uploads')
  return (
    <div data-phone-sent className="flex items-start gap-3">
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-accent">
        <Check size={ICON.rowLeading} strokeWidth={ICON.stroke} />
      </span>
      <p className="m-0 text-[15px] text-ink">{t('phone.sent')}</p>
    </div>
  )
}

function Stopped({
  phase,
  messageRef,
}: {
  phase: Extract<PhoneUploadPhase, { step: 'stopped' }>
  messageRef: RefObject<HTMLParagraphElement | null>
}) {
  const { t } = useTranslation('uploads')
  return (
    // Focusable from code only: Cancel moves focus here once the code is spent.
    <p ref={messageRef} tabIndex={-1} role="alert" data-phone-stop={phase.stop} className="m-0 text-[15px] text-red outline-none">
      {t(`phone.stops.${phase.stop}`, { limit: megabytes(IMAGE_SOURCE_MAX_BYTES) })}
    </p>
  )
}
