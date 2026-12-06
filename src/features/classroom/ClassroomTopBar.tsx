import { ExternalLink, LogOut, Mic, MicOff, PanelRightClose, PanelRightOpen, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Button, IconButton } from '@/components/base'
import type { ClassroomVoice } from '@/features/classroom/useClassroomVoice'
import { cn } from '@/lib/utils'

/** Where the help request stands, as the bar says it. */
export type ClassroomStatus =
  | { kind: 'waiting' }
  | { kind: 'coming' | 'joined'; teacherName: string }
  | { kind: 'teaching'; studentName: string }
  | { kind: 'ended' }
  /** The request could not be read (#789): said as such, not guessed as "waiting". */
  | { kind: 'unknown' }
  /** There is no help request for this conversation (404, #789). */
  | { kind: 'missing' }

const DOT: Record<ClassroomStatus['kind'], string> = {
  waiting: 'bg-gold',
  coming: 'bg-gold',
  joined: 'bg-green',
  teaching: 'bg-green',
  ended: 'bg-tertiary',
  unknown: 'bg-red',
  missing: 'bg-tertiary',
}

function SpeakingBars({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className="inline-flex h-3.5 items-end gap-[2px]">
      {[0, 1, 2].map((bar) => (
        <span
          key={bar}
          className={cn('w-[3px] rounded-full bg-green', on ? 'animate-pulse' : 'opacity-40')}
          style={{ height: on ? [8, 14, 10][bar] : 4, animationDelay: `${bar * 120}ms` }}
        />
      ))}
    </span>
  )
}

/** Voice states the person has to hear about, on a phone too (#789). */
function voiceTrouble(status: ClassroomVoice['status']) {
  return status === 'micDenied' || status === 'failed'
}

/** Joins the voice room again: after it failed, or once the microphone is allowed (#789). */
function VoiceRetry({ voice, className }: { voice: ClassroomVoice; className?: string }) {
  const { t } = useTranslation('chat')
  return (
    <Button variant="gray" size="small" onClick={voice.retry} className={className} data-classroom-voice-retry>
      <RotateCcw size={14} aria-hidden="true" />
      {t('classroom.voice.retry')}
    </Button>
  )
}

/**
 * The bar over the classroom (#696; the stage and its control bar after
 * OpenMAIC): where the request stands, the voice -- whoever else is in it and
 * whether they are speaking, and the microphone -- the sidebar, and leaving.
 *
 * `compact` is the phone's bar (#789): no sidebar switch (the phone switches
 * between board and conversation with tabs instead), leaving as an icon, the
 * other side speaking as bars only, and a voice that failed or a microphone
 * the browser refused said in a strip under the bar, where it has the width
 * to be read, with the way to reconnect.
 */
export function ClassroomTopBar({
  status,
  voice,
  whiteboardUrl,
  sidebarOpen,
  onToggleSidebar,
  leaveTo,
  compact = false,
}: {
  status: ClassroomStatus
  voice: ClassroomVoice
  whiteboardUrl?: string
  sidebarOpen: boolean
  onToggleSidebar: () => void
  leaveTo: string
  compact?: boolean
}) {
  const { t } = useTranslation('chat')
  const statusText =
    status.kind === 'waiting'
      ? t('classroom.status.waiting')
      : status.kind === 'coming'
        ? t('classroom.status.coming', { name: status.teacherName })
        : status.kind === 'joined'
          ? t('classroom.status.joined', { name: status.teacherName })
          : status.kind === 'teaching'
            ? t('classroom.status.teaching', { name: status.studentName })
            : status.kind === 'unknown'
              ? t('classroom.status.unknown')
              : status.kind === 'missing'
                ? t('classroom.status.missing')
                : t('classroom.status.ended')

  const voiceText =
    voice.status === 'connecting'
      ? t('classroom.voice.connecting')
      : voice.status === 'failed'
        ? t('classroom.voice.failed')
        : voice.status === 'micDenied'
          ? t('classroom.voice.micDenied')
          : voice.remoteName
            ? voice.remoteSpeaking
              ? t('classroom.voice.speaking', { name: voice.remoteName })
              : t('classroom.voice.inRoom', { name: voice.remoteName })
            : voice.status === 'connected'
              ? t('classroom.voice.alone')
              : null

  const micUsable = voice.status === 'connected'
  const trouble = voiceTrouble(voice.status)
  const voiceInBar = Boolean(voiceText) && !compact
  return (
    <>
      <header
        data-classroom-bar
        data-compact={compact ? 'true' : undefined}
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-separator bg-surface text-ink',
          compact ? 'gap-2 px-3' : 'gap-3 px-4',
        )}
      >
        <div
          className={cn('flex items-center gap-2', compact ? 'min-w-0 flex-1' : 'max-w-[50%] shrink-0')}
          role="status"
          aria-live="polite"
          data-classroom-status={status.kind}
        >
          <span
            aria-hidden="true"
            className={cn('h-2.5 w-2.5 shrink-0 rounded-full', DOT[status.kind], status.kind === 'waiting' && 'animate-pulse')}
          />
          <p className={cn('truncate font-semibold', compact ? 'text-[14px]' : 'text-[15px]')}>{statusText}</p>
        </div>

        <div className={cn('flex items-center justify-end gap-2', compact ? 'shrink-0' : 'ml-auto min-w-0 flex-1')}>
          {voiceInBar && (
            <span
              role="status"
              data-classroom-voice={voice.status}
              data-remote-speaking={voice.remoteSpeaking ? 'true' : 'false'}
              title={voiceText ?? undefined}
              className={cn('inline-flex min-w-0 items-center gap-2 truncate text-[13px]', trouble ? 'text-red' : 'text-caption')}
            >
              {voice.remoteName && micUsable && <SpeakingBars on={voice.remoteSpeaking} />}
              <span className="truncate">{voiceText}</span>
            </span>
          )}
          {voiceInBar && trouble && <VoiceRetry voice={voice} className="shrink-0" />}
          {compact && voice.remoteName && micUsable && (
            <span
              data-classroom-voice={voice.status}
              data-remote-speaking={voice.remoteSpeaking ? 'true' : 'false'}
              title={voiceText ?? undefined}
              className="inline-flex"
            >
              <SpeakingBars on={voice.remoteSpeaking} />
              <span className="sr-only">{voiceText}</span>
            </span>
          )}
          <IconButton
            label={voice.micOn && micUsable ? t('classroom.mic.mute') : t('classroom.mic.unmute')}
            icon={voice.micOn && micUsable ? Mic : MicOff}
            variant={voice.micOn && micUsable ? 'tinted' : 'gray'}
            aria-pressed={voice.micOn && micUsable}
            disabled={!micUsable}
            onClick={voice.toggleMic}
            data-classroom-mic={voice.micOn ? 'on' : 'off'}
          />
          {whiteboardUrl && (
            <IconButton
              label={t('classroom.board.openInTab')}
              icon={ExternalLink}
              variant="gray"
              onClick={() => window.open(whiteboardUrl, '_blank', 'noopener,noreferrer')}
            />
          )}
          {!compact && (
            <IconButton
              label={sidebarOpen ? t('classroom.sidebar.hide') : t('classroom.sidebar.show')}
              icon={sidebarOpen ? PanelRightClose : PanelRightOpen}
              variant="gray"
              aria-expanded={sidebarOpen}
              onClick={onToggleSidebar}
              data-classroom-sidebar-toggle
            />
          )}
          <Button asChild variant="gray" size="small">
            <Link to={leaveTo} data-classroom-leave title={compact ? t('classroom.leave') : undefined}>
              <LogOut size={16} aria-hidden="true" />
              <span className={compact ? 'sr-only' : undefined}>{t('classroom.leave')}</span>
            </Link>
          </Button>
        </div>
      </header>
      {compact && trouble && voiceText && (
        <div
          role="status"
          data-classroom-voice={voice.status}
          data-classroom-voice-strip
          className="flex shrink-0 items-center gap-2 border-b border-separator bg-surface px-3 py-2 text-[13px] leading-[1.35] text-red"
        >
          <MicOff size={16} aria-hidden="true" className="shrink-0" />
          <p className="min-w-0 flex-1">{voiceText}</p>
          <VoiceRetry voice={voice} className="shrink-0" />
        </div>
      )}
    </>
  )
}
