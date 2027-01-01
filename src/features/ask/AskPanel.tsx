import { ChevronLeft, History, Maximize2, Minimize2, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type CSSProperties, type HTMLAttributes } from 'react'
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { classroomPathFor } from '@/app/router/routeManifest'
import { Button, Composer, IconButton, PresenceDot } from '@/components/base'
import { focusFieldAt, openFieldToWrite } from '@/components/base/composerCursor'
import { COMPOSER } from '@/components/base/sizes'
import { conversationDisplayTitle, subjectDisplayLabel } from '@/components/chat/conversationTitle'
import { MathRenderer } from '@/components/ui/MathRenderer'
import { announcementText } from '@/components/ui/spokenAnnouncement'
import { UsagePeriodPausedNotice } from '@/components/usagePeriod/UsagePeriodRenewal'
import { GRADE_SECTION_ID } from '@/features/account/GradeGroup'
import { AskConversationList, AskEmptyState } from '@/features/ask/AskConversationList'
import { hasSections, quoteCaption, sectionsSpokenText, type AnswerStep } from '@/features/ask/AskAnswerSections'
import { AskJuniorBack } from '@/features/ask/AskJuniorAnswer'
import { AskLitCard } from '@/features/ask/AskLitCard'
import { AskMessage } from '@/features/ask/AskMessage'
import { AskQuickReplies, quickRepliesPlace } from '@/features/ask/AskQuickReplies'
import { AskTourBubble, AskTourStatus, useAskTour } from '@/features/ask/AskTour'
import { askExamples } from '@/features/ask/askExamples'
import { ASK_PANEL, DOCKED_COMPOSER } from '@/features/ask/askLayout'
import { leftAtStep, stepUp } from '@/features/ask/juniorSteps'
import { NO_PLACES, noteWaiting, setStepPlace, stepPlaces, useStepPlaces } from '@/features/ask/stepsSeen'
import { TeacherHelpAction, TeacherHelpStatusCard } from '@/features/ask/teacherHelp/TeacherHelp'
import { useTeacherHelp } from '@/features/ask/teacherHelp/useTeacherHelp'
import type { AskController } from '@/features/ask/useAskController'
import { useAskConversation } from '@/features/ask/useAskConversation'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { useAskQuestion } from '@/features/ask/question/useAskQuestion'
import { useLatestFirst } from '@/features/ask/latestFirst'
import {
  makeQuote,
  quoteBelongs,
  useAskQuoteStore,
  type AskPractice,
  type AskQuote,
} from '@/features/ask/practiceContext'
import { Attachments } from '@/features/uploads/Attachments'
import { useAttachments, type AttachmentBatch } from '@/features/uploads/useAttachments'
import { useConversationsQuery } from '@/hooks/chat/useConversationsQuery'
import { askRefusalWords, refusedForNow } from '@/hooks/chat/useStreamingChat'
import { useTeacherAvailabilityQuery } from '@/hooks/chat/useTeacherAvailabilityQuery'
import { useInterfaceTier, type InterfaceTier } from '@/features/interfaceTier/interfaceTier'
import { useRecommendationsQuery } from '@/hooks/learning/useWeakTopicsQuery'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { conversationGrade } from '@/lib/conversationGrade'
import { toUserFacingError } from '@/lib/userFacingText'
import { cn } from '@/lib/utils'
import { BeforeChange, MotionGlide } from '@/motion'
import { askFor, useAskStore } from '@/store/askStore'
import { useAuthStore } from '@/store/authStore'
import { useVoiceQuestionInput } from '@/hooks/student/useVoiceQuestionInput'
import { useGuideStore } from '@/store/guideStore'
import { litMomentsFor, useLitMoments, type LitMoment } from '@/store/litMomentsStore'
import { learningSubjectOptions } from '@/types/learningProfile'
import { QUOTE_MAX_LENGTH, type ChatMessage, type ConversationSummary } from '@/types/chat'

export type AskLayout = 'panel' | 'sheet'

/** The subject an id names, among those STOA teaches. */
function knownSubject(id: string | undefined) {
  return id ? learningSubjectOptions.find((option) => id.toLowerCase().includes(option.id))?.id : undefined
}

/**
 * The subject a new conversation keeps to: the one its place belongs to
 * (an exercise, a lesson), else none -- a question asked from the star map
 * is answered whatever subject it is about, not only the galaxy's on screen
 * (stoa-backend#729).
 */
export function conversationSubjectFor(subjectId: string | undefined): string | null {
  return knownSubject(subjectId) ?? null
}

/** The subject the questions offered on an empty list are about: the one at hand, else the student's first, else maths. */
function suggestionSubjectFor(subjectId: string | undefined, primarySubject: string | undefined) {
  return knownSubject(subjectId) ?? knownSubject(primarySubject) ?? learningSubjectOptions[0].id
}

/**
 * What Ask shows, in the desktop panel and in the phone sheet alike: the
 * conversation list while none is open (#12 point 1), or one conversation with
 * a back arrow to the list; the composer at the bottom either way. Sending
 * from the list starts a new conversation.
 */
export function AskPanel({
  controller,
  layout,
  subjectId,
  browsingSubjectId,
  headerHandle,
  cursor,
  practice,
  onExpand,
  fullScreen,
  column,
  place,
  pinned = false,
  pageHeading = false,
}: {
  controller: AskController
  layout: AskLayout
  /**
   * The subject a new conversation keeps to, where Ask belongs to one (the
   * practice stage, a lesson). Left out, a new conversation is for any
   * subject (stoa-backend#729).
   */
  subjectId?: string
  /**
   * The galaxy on screen behind Ask on the star map: only what the questions
   * offered on an empty list are about. A conversation is not kept to it.
   */
  browsingSubjectId?: string
  /** Pointer handlers that make the header the sheet's drag handle. */
  headerHandle?: HTMLAttributes<HTMLElement>
  /** Shared with the docked composer Ask opens from, so the cursor goes with the text. */
  cursor?: ComponentProps<typeof Composer>['cursor']
  /**
   * Beside the practice stage: the exercise on screen, whose ids go out with
   * the question as `practiceContext` (#56). Nothing of its wording does.
   */
  practice?: AskPractice
  /**
   * In the panel beside the map (#660): back over the map, where Ask rises
   * from the docked composer. A button in the header, beside the close.
   */
  onExpand?: () => void
  /**
   * Ask given the whole screen, and back (#676): risen over the map, or the
   * phone sheet from the planet. A button in the header, beside the close.
   */
  fullScreen?: { on: boolean; onToggle: () => void }
  /**
   * Full screen on a wide screen (#676): the conversation, the list and the
   * composer keep to one centred column this wide, so a long answer is not
   * read across the whole window; the back arrow and the title start on its
   * left edge. The panel's sky still fills the window.
   */
  column?: number
  /** Which of its places Ask is laid out in: in another, the thread is read on from the same line. */
  place?: string
  /** Ask is the page (`/ask`, #994): the map behind is inert, so its title is the page's h1. */
  pageHeading?: boolean
  /**
   * Held to the one conversation it opened on: the classroom's (#696), where
   * leaving for the list would leave the classroom. No back arrow.
   */
  pinned?: boolean
}) {
  const { t } = useTranslation('chat')
  const { conversationId, draft, setDraft, select, close } = controller
  const ownerId = useAuthStore((state) => state.user?.id ?? null)
  const voice = useVoiceQuestionInput()
  const conversationsQuery = useConversationsQuery()
  const availability = useTeacherAvailabilityQuery().data
  const teachersOnline = availability?.online
  const profileQuery = useStudentProfileQuery()
  const profile = profileQuery.data
  const ask = useAskConversation(conversationId)
  const { sendStreamingMessage, isStreaming, conversation } = ask
  const phone = layout === 'sheet'
  // The simple tier's Ask (ADR 0009, #905); the classroom keeps the full one.
  // Until it is known which, neither is drawn: no composer, and the thread and
  // the list say they are loading. Only a student already typing, whose first
  // key in the docked composer opened Ask, keeps the field they are typing in,
  // so no letter is lost; with text in it the simple tier shows a field too.
  const readTier = useInterfaceTier()
  const tier = pinned ? 'full' : readTier
  const simple = tier === 'simple'
  const reading = tier === 'reading'
  const [cameTyping] = useState(draft.trim() !== '')
  // Beside the practice stage (card 136) Ask opens on the conversation at hand,
  // or a fresh one; the list of earlier ones is behind a button in the header
  // rather than standing in the panel.
  const historyBehindIcon = controller.entry === 'stage' && !pinned
  const [historyOpen, setHistoryOpen] = useState(false)
  const showList = !conversationId && (!historyBehindIcon || historyOpen)
  const pick = (id: string) => {
    setHistoryOpen(false)
    select(id)
  }
  // Wide full screen with a conversation open (card 136): the conversations
  // stand in a column of their own at the left, the thread on the right.
  const sidebar = Boolean(column) && Boolean(conversationId) && !pinned
  const subject = conversationSubjectFor(subjectId)
  const suggestionSubject = suggestionSubjectFor(subjectId ?? browsingSubjectId, profile?.primarySubjects?.[0])
  // Where the question goes -- the open conversation, a new one, or the one a
  // refusal left behind -- and under which key, is the question module's (#562).
  const question = useAskQuestion({
    subject,
    grade: conversationGrade(profile?.grade),
    conversationId,
    sendStreamingMessage,
    isStreaming,
  })
  // The usage period has ended, or none was set (#615): the history stays
  // readable and an answer being written finishes, but nothing new is asked.
  const usagePeriod = useAskUsagePeriod()
  const paused = usagePeriod.paused
  // The open conversation could not be read at all (offline, gone, not this
  // student's): the thread says so with "Try again", and nothing is sent into
  // what could not be read (#788). A read again that fails over messages
  // already on screen keeps the composer: those are still there to answer.
  const unreadable = conversationId !== null && ask.conversationQuery.isError && !ask.conversationQuery.data

  // Whether this panel is still on screen when the conversation comes back,
  // and still on the list rather than in a conversation the student opened
  // meanwhile.
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const openConversation = useRef(conversationId)
  useEffect(() => {
    openConversation.current = conversationId
  }, [conversationId])

  // The list and a conversation take each other's place, and the row or the
  // back arrow that was pressed goes with them, so the keyboard was left on
  // the page (#408). It goes to the conversation's title, or back to the row
  // it left (else the list, else the title) -- only when it was lost, so a
  // question sent from the list keeps the cursor in the composer.
  const heading = useRef<HTMLHeadingElement>(null)
  const Heading = pageHeading ? 'h1' : 'h2'
  const listArea = useRef<HTMLDivElement>(null)
  const shown = useRef(conversationId)
  useEffect(() => {
    const left = shown.current
    shown.current = conversationId
    if (left === conversationId) return
    if (document.activeElement && document.activeElement !== document.body) return
    if (conversationId) {
      heading.current?.focus()
      return
    }
    const rows = Array.from(listArea.current?.querySelectorAll<HTMLElement>('[data-conversation-id]') ?? [])
    const row = rows.find((candidate) => candidate.dataset.conversationId === left)
    ;(row ?? listArea.current?.querySelector<HTMLElement>('[data-ask-list]') ?? heading.current)?.focus()
  }, [conversationId])

  // The passage 「问这段」 put aside, waiting to go out with the next question:
  // only where it was taken from (#263).
  const chosenQuote = useAskQuoteStore((state) => state.quote)
  const setQuote = useAskQuoteStore((state) => state.setQuote)
  const quote =
    chosenQuote &&
    quoteBelongs(chosenQuote, { challengeId: practice?.context.challengeId ?? null, conversationId })
      ? chosenQuote
      : null
  const clearQuote = () => setQuote(null)
  // "I don't get this step" (#506): the step goes out as a quote of that part
  // of the answer, with a question the student can change or send as it is.
  const composerArea = useRef<HTMLDivElement>(null)
  const { readDraft } = controller
  const askAboutStep = useCallback(
    ({ messageId, index, text }: AnswerStep) => {
      const write = () => {
        setQuote(makeQuote(text, { kind: 'message', id: messageId, part: { section: 'steps', index } }, conversationId))
        if (!readDraft().trim()) setDraft(t('ask.answer.stepQuestion'))
      }
      if (!simple) {
        write()
        composerArea.current?.querySelector('textarea')?.focus()
        return
      }
      // The question is what opens the field from under the three ways to ask,
      // and it takes no focus before that; a draft already waiting there does
      // not open it, so "Write" is pressed for it (#905).
      flushSync(write)
      const field = composerArea.current?.querySelector('textarea')
      if (field) openFieldToWrite(field)
    },
    [conversationId, readDraft, setDraft, setQuote, simple, t],
  )
  // Ask opened before the tier was known: the field was not there yet for the
  // keyboard `AskHost` puts in it on opening, or has just been replaced.
  const waitedForTier = useRef(reading)
  useEffect(() => {
    if (reading || !waitedForTier.current) return
    waitedForTier.current = false
    const field = composerArea.current?.querySelector('textarea')
    if (field && (!document.activeElement || document.activeElement === document.body)) focusFieldAt(field, cursor?.current ?? null)
  }, [cursor, reading])
  // The files chosen for the next question, uploaded as they are picked
  // (#125): from the chooser, the camera (#509) or a phone by QR (#514).
  const attachments = useAttachments({ camera: true, phone: conversationId })
  // Opened from the docked composer's +, where the student already chose: the
  // files picked there join this tray, through the same checks and upload as
  // any chosen here, and wait for the question; or the phone's code starts, as
  // this composer's own item starts it. Taken from the store once. The phone's
  // card has said where its start is by now: a child's effects run first.
  const added = useAskStore((state) => askFor(state, ownerId).added)
  const { add: addFiles } = attachments.view
  const startPhone = attachments.sources.usePhone
  useEffect(() => {
    if (!added || !ownerId) return
    const taken = useAskStore.getState().takeAdded(ownerId)
    if (taken?.kind === 'files') addFiles(taken.files)
    else if (taken?.kind === 'phone') startPhone?.()
  }, [added, ownerId, addFiles, startPhone])

  function send(content: string, files: AttachmentBatch) {
    // Sent is sent: the question leaves the composer now, so closing Ask while
    // the conversation is being made cannot leave it there to be sent twice.
    // It comes back only if it could not go out.
    setDraft('')
    // Into the open conversation it goes at once, and so does the passage.
    if (conversationId) clearQuote()
    void question.ask({ content, quote, files, practice }).then((outcome) => {
      if (outcome.kind === 'failed') {
        // Unless the student has started another question meanwhile.
        if (!controller.readDraft()) setDraft(content)
        return
      }
      // Gone with the question -- unless another was chosen meanwhile.
      if (quote && useAskQuoteStore.getState().quote === quote) clearQuote()
      // Started here: it does not make the student "not new" to Ask (#677).
      tour.started(outcome.conversationId)
      // Opened only in the panel that asked, and only if the student is still
      // on the list: a closed Ask stays closed, and a conversation the student
      // opened meanwhile stays open.
      if (mounted.current && openConversation.current === null) select(outcome.conversationId)
    })
  }

  function submit(value: string) {
    const content = value.trim()
    if (!content || paused || unreadable) return
    // Pressing send while a file is still going up is held by the composer's
    // `busy`, which says so; `take()` is the second lock, so a question can
    // never leave without the file it was written for. A file that waited past
    // its upload's 30 minutes is chosen again first.
    const files = attachments.take()
    if (!files) return
    if (!question.canAsk()) return
    send(content, files)
  }

  function askRecommended(recommended: string) {
    if (paused || !question.canAsk()) return
    // A file still going up, or one that waited past its upload's 30 minutes,
    // holds the question; the tray says which.
    const files = attachments.take()
    if (!files) return
    send(recommended, files)
  }

  // A quick reply under the latest answer (#682): its words go out as they
  // are, an ordinary follow-up into this conversation, through the same send
  // as the composer's. Nothing the student was writing goes with it: the
  // draft, a passage put aside and the files chosen stay for their own question.
  // Pressed from the keyboard, the keyboard goes on to the composer: the
  // buttons it was on go once the next answer starts. A tap leaves it, so a
  // phone does not raise its keyboard over the answer coming.
  const quickReply = useRef<(reply: string, keyboard: boolean) => void>(() => {})
  useEffect(() => {
    quickReply.current = (reply, keyboard) => {
      if (paused || !question.canAsk()) return
      void question.ask({ content: reply, files: NO_FILES, practice })
      const field = composerArea.current?.querySelector('textarea')
      if (keyboard && field) focusFieldAt(field, null)
    }
  })
  const onQuickReply = useCallback((reply: string, keyboard: boolean) => quickReply.current(reply, keyboard), [])

  // An example chosen on the star map ("Find my own star", #586) goes out as
  // soon as Ask is open on its list, once the student's year is known (the
  // conversation is made for it). Taken from the store once, so it is sent once.
  const pending = useAskStore((state) => askFor(state, ownerId).pending)
  const askPending = useRef(askRecommended)
  useEffect(() => {
    askPending.current = askRecommended
  })
  // Not while the period has ended: it waits in the store until it is renewed.
  const takesPending = controller.entry === 'planet' && conversationId === null && !profileQuery.isPending && !paused
  useEffect(() => {
    if (!pending || !takesPending || !ownerId) return
    const taken = useAskStore.getState().takePending(ownerId)
    if (taken) askPending.current(taken)
  }, [pending, takesPending, ownerId])

  // The first time Ask opens for a student new to it (#677): once the first
  // answer is there, Murmi points at "Ask a teacher" under it (`AskTour.tsx`).
  const root = useRef<HTMLDivElement>(null)
  // Not while Murmi's guide is up (#787), which has its own say about Ask: the tour waits for the next time.
  const guided = useGuideStore((state) => state.run !== null)
  const tour = useAskTour({ root, ownerId, conversations: conversationsQuery.data?.items, draft, off: paused || guided })
  // The room the thread or the list keeps at its end while Murmi's bubble
  // stands over it, so nothing in them is left under the bubble.
  const [bubbleRoom, setBubbleRoom] = useState(0)
  const tourRoom = tour.step ? bubbleRoom : 0

  // No conversation yet: examples for the exercise on screen or the subject; a tap sends one.
  const startState = (
    <StartEmptyState
      subject={suggestionSubject}
      exercise={practice !== undefined}
      voice={voice !== undefined}
      onAsk={askRecommended}
      disabled={question.starting || paused}
      simple={simple}
    />
  )

  // Named as the list names it until it is read itself, so the title the
  // keyboard lands on says which conversation opened, not "Ask" (#452).
  const named = conversation ?? conversationsQuery.data?.items.find((item) => item.id === conversationId)
  const conversationTitle = named ? conversationDisplayTitle(named, t) : ''
  const title = conversationId ? conversationTitle || t('ask.title') : t('ask.title')
  const subtitle = conversationId
    ? named
      ? subjectDisplayLabel(named.subject, t)
      : ''
    : practice
      ? t('ask.practice.subtitle')
      : t('ask.listSubtitle')

  return (
    <div ref={root} data-ask-tour={tour.step ?? undefined} data-motion-inner className="relative flex h-full min-h-0">
      {sidebar && (
        <AskSidebar
          conversations={conversationsQuery.data?.items ?? []}
          selectedId={conversationId}
          onSelect={pick}
          onNew={() => select(null)}
          large={simple}
        />
      )}
      <div data-ask-main className="relative flex min-w-0 flex-1 flex-col">
      <header
        {...headerHandle}
        data-motion-part="edge"
        data-motion-live="header"
        className={cn('flex shrink-0 items-center gap-2.5 border-b border-separator', phone && 'touch-none')}
        style={
          phone
            ? { padding: '6px 12px 8px 16px' }
            : { height: ASK_PANEL.headerHeight, ...columnPadding(column, 0, 18, 0, { right: 12 }) }
        }
      >
        {conversationId && !pinned && !historyBehindIcon && !sidebar && (
          <IconButton
            label={t('ask.back')}
            icon={ChevronLeft}
            size={30}
            hitSize={phone ? 44 : undefined}
            onClick={() => select(null)}
            className="-ml-2"
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <Heading
            ref={heading}
            tabIndex={-1}
            className={cn('truncate', simple ? 'text-[18px]' : 'text-[15px]', 'font-semibold leading-[1.3] text-ink outline-none', reading && 'opacity-0')}
          >
            {title}
          </Heading>
          {subtitle && <p className="truncate text-[12px] leading-[1.3] text-caption">{subtitle}</p>}
        </div>
        {!phone && availability && (
          <span role="status" className="inline-flex shrink-0 items-center gap-[7px] text-[13px] text-caption">
            <PresenceDot className={teachersOnline ? undefined : 'bg-tertiary'} />
            {teachersOnline
              ? t('ask.presence.online', { count: availability.availableTeachers })
              : t('ask.presence.offline')}
          </span>
        )}
        {historyBehindIcon && (
          <IconButton
            label={t('ask136.history')}
            icon={History}
            size={30}
            hitSize={phone ? 44 : undefined}
            variant="gray"
            aria-pressed={showList}
            data-ask-history-toggle
            onClick={() => {
              if (conversationId) {
                setHistoryOpen(true)
                select(null)
              } else {
                setHistoryOpen(!historyOpen)
              }
            }}
          />
        )}
        {onExpand && <IconButton label={t('ask.expand')} icon={Maximize2} size={30} variant="gray" onClick={onExpand} />}
        {fullScreen && (
          // One button whose name says what a press does, so the focus stays on it either way.
          <IconButton
            label={fullScreen.on ? t('ask.fullScreen.leave') : t('ask.fullScreen.enter')}
            icon={fullScreen.on ? Minimize2 : Maximize2}
            size={30}
            hitSize={phone ? 44 : undefined}
            variant="gray"
            onClick={fullScreen.onToggle}
            data-ask-full-screen-toggle
          />
        )}
        <IconButton label={t('ask.close')} icon={X} size={30} hitSize={phone ? 44 : undefined} variant="gray" onClick={close} />
      </header>

      {conversationId ? (
        <AskThread
          key={conversationId}
          conversationId={conversationId}
          ask={ask}
          paused={paused}
          tier={tier}
          layout={layout}
          column={column}
          place={place}
          room={tourRoom}
          // Nothing can be asked while the simple tier's composer is shut: no "Show me again" that leads nowhere.
          onAskAboutStep={simple && (paused || unreadable) ? undefined : askAboutStep}
          onQuickReply={onQuickReply}
          onNewConversation={() => select(null)}
        />
      ) : (
        <div
          ref={listArea}
          data-motion-part="start"
          data-motion-fade="words"
          className="flex min-h-0 flex-1 flex-col overflow-y-auto"
          style={{
            ...(phone
              ? { paddingTop: 8, paddingBottom: 8 + tourRoom, paddingLeft: 6, paddingRight: 6 }
              : columnPadding(column, 10, 8, 10 + tourRoom)),
            scrollPaddingBottom: tourRoom || undefined,
          }}
        >
          {/* A list on screen stays when a read behind it fails: the reads that
              follow a conversation (#405, #452), a language switch (#457). */}
          {conversationsQuery.isError && conversationsQuery.data && (
            <div className="flex flex-col items-start gap-2 px-3 py-2">
              <p role="alert" className="text-[13px] text-caption">
                {t('ask.list.refreshFailed')}
              </p>
              <Button variant="plain" size="small" onClick={() => void conversationsQuery.refetch()}>
                {t('ask.list.retry')}
              </Button>
            </div>
          )}
          {conversationsQuery.isLoading || reading ? (
            <p className="px-3 py-4 text-[13px] text-caption">{t('ask.list.loading')}</p>
          ) : conversationsQuery.isError && !conversationsQuery.data ? (
            <div className="flex flex-col items-start gap-2 px-3 py-4">
              <p role="alert" className="text-[13px] text-caption">
                {t('ask.list.failed')}
              </p>
              <Button variant="plain" size="small" onClick={() => void conversationsQuery.refetch()}>
                {t('ask.list.retry')}
              </Button>
            </div>
          ) : (conversationsQuery.data?.items.length ?? 0) === 0 ? (
            startState
          ) : showList ? (
            <>
              {historyBehindIcon && (
                <div className="px-1.5 pb-1">
                  <Button variant="plain" size="small" data-ask-new-conversation onClick={() => setHistoryOpen(false)}>
                    <Plus size={16} aria-hidden="true" />
                    {t('ask136.newConversation')}
                  </Button>
                </div>
              )}
              <AskConversationList conversations={conversationsQuery.data?.items ?? []} onSelect={pick} large={simple} />
            </>
          ) : (
            startState
          )}
          {/* Here before it has anything to say, so what it says is read (#408). */}
          <div role="status" data-ask-starting>
            {question.starting && (
              <p className="px-3 py-2 text-[13px] text-caption">{t('ask.thread.starting')}</p>
            )}
          </div>
          {question.startError && (
            <p role="alert" className="px-3 py-2 text-[13px] text-red">
              {toUserFacingError(question.startError, t('ask.thread.startFailed'), askRefusalWords)}
            </p>
          )}
        </div>
      )}

      <div
        ref={composerArea}
        data-ask-composer-area
        data-motion-part="anchor"
        data-motion-live="composer"
        className="shrink-0"
        // On a phone, as high off the bottom as the docked composer it opens
        // from (`DOCKED_COMPOSER.phone`): Ask's composer stands where that one
        // stood (src/motion). A safe-area bottom (#789) has to move both at once.
        style={phone ? { paddingTop: 0, paddingLeft: DOCKED_COMPOSER.phone.inset, paddingRight: DOCKED_COMPOSER.phone.inset, paddingBottom: DOCKED_COMPOSER.phone.bottom } : columnPadding(column, 0, 14, 16)}
      >
        {isStreaming && (
          <div className="flex justify-end pb-1">
            <Button variant="plain" size="small" onClick={ask.stopStreaming}>
              {t('ask.thread.stop')}
            </Button>
          </div>
        )}
        {/*
          A student with no year group gets answers pitched at nobody in
          particular. The old chat page said so; Ask replaced that page and
          the sentence did not come with it, so for months the only person
          who could fix it was never told (#154).
        */}
        {profile && !conversationGrade(profile.grade) && (
          <p id="ask-grade-missing" className="m-0 pb-1 text-[13px] text-[color:var(--on-sky-text-body)]">
            <Link to={`/me#${GRADE_SECTION_ID}`} className="text-[color:var(--on-sky-plain)] underline underline-offset-2">
              {t('gradeMissingHint')}
            </Link>
          </p>
        )}
        {paused && usagePeriod.entitlement && (
          <UsagePeriodPausedNotice
            id={USAGE_PERIOD_NOTICE_ID}
            entitlement={usagePeriod.entitlement}
          />
        )}
        {quote && <PendingQuote quote={quote} onRemove={clearQuote} />}
        <Attachments view={attachments.view} />
        {reading && !cameTyping ? <div data-ask-composer-room aria-hidden="true" style={{ height: COMPOSER.docked.height }} /> : (
        <Composer
          // Another composer for the simple tier: the one it takes over from says where its cursor was.
          key={simple ? 'simple' : 'full'}
          choices={simple}
          cursor={cursor}
          value={draft}
          onChange={setDraft}
          onSubmit={submit}
          onAttach={attachments.sources.pickFile}
          onCapture={attachments.sources.takePhoto}
          onPhone={attachments.sources.usePhone}
          dictation
          voice={voice}
          label={t('ask.composerLabel')}
          placeholder={practice ? t('ask.practice.placeholder') : t('ask.placeholder')}
          busy={isStreaming || question.starting || attachments.busy}
          disabled={paused || unreadable}
          disabledPlaceholder={paused ? t('ask.pausedPlaceholder') : unreadable ? t('ask.thread.unreadablePlaceholder') : undefined}
          describedBy={
            [
              paused && usagePeriod.entitlement ? USAGE_PERIOD_NOTICE_ID : null,
              profile && !conversationGrade(profile.grade) ? 'ask-grade-missing' : null,
            ]
              .filter(Boolean)
              .join(' ') || undefined
          }
        />
        )}
      </div>
      </div>
      <AskTourStatus step={tour.step} />
      {tour.step && <AskTourBubble root={root} step={tour.step} onDismiss={tour.dismiss} room={tourRoom} onRoom={setBubbleRoom} />}
    </div>
  )
}

/**
 * An area's padding on a wide screen: `top` and `bottom`, and `gutter` at
 * either side -- or, in the centred column of wide full screen (#676),
 * whatever is left either side of `column`, never less than `gutter`. `right`
 * keeps that side apart (the header's buttons stay at the window's edge).
 * A percentage in padding is of the panel's width, so each area still spans
 * the window: the thread's scrollbar stays at the window's edge, and the wheel
 * scrolls it from anywhere on the screen. Longhands, which jsdom reads too.
 */
function columnPadding(
  column: number | undefined,
  top: number,
  gutter: number,
  bottom = top,
  { right = gutter }: { right?: number } = {},
): CSSProperties {
  const side = column ? `max(${gutter}px, calc((100% - ${column}px) / 2))` : gutter
  return { paddingTop: top, paddingBottom: bottom, paddingLeft: side, paddingRight: right === gutter ? side : right }
}

/**
 * The conversations beside the open one in wide full screen (card 136, the
 * Ask board): a way to a new one on top, then the list grouped by when.
 */
function AskSidebar({
  conversations,
  selectedId,
  onSelect,
  onNew,
  large,
}: {
  conversations: readonly ConversationSummary[]
  selectedId: string | null
  onSelect: (conversationId: string) => void
  onNew: () => void
  large: boolean
}) {
  const { t } = useTranslation('chat')
  return (
    <div
      data-ask-sidebar
      data-motion-fade="sidebar"
      className="flex shrink-0 flex-col gap-1 overflow-y-auto border-r border-separator bg-[color:var(--ground)]"
      style={{ width: ASK_SIDEBAR_WIDTH, padding: '20px 16px' }}
    >
      <Button variant="gray" size="regular" fullWidth onClick={onNew} data-ask-new-conversation>
        <Plus size={18} aria-hidden="true" />
        {t('ask136.newConversation')}
      </Button>
      <AskConversationList conversations={conversations} onSelect={onSelect} selectedId={selectedId} grouped large={large} />
    </div>
  )
}

/** The conversations' column in wide full screen: the Ask board's 340. */
const ASK_SIDEBAR_WIDTH = 340

/** A quick reply carries no files (#682): those chosen wait for the student's own question. */
const NO_FILES = { references: [], attachments: [], sent: () => {} }

/** The line under which the composer is paused once the usage period has ended (#615). */
const USAGE_PERIOD_NOTICE_ID = 'ask-usage-period-paused'

/**
 * The passage waiting to go out with the next question, above the composer,
 * with the note that it had to be shortened to what the backend takes (#56).
 */
function PendingQuote({ quote, onRemove }: { quote: AskQuote; onRemove: () => void }) {
  const { t } = useTranslation('chat')
  return (
    <div
      data-ask-pending-quote={quote.source.kind}
      className="mb-1.5 flex items-start gap-2 rounded-[12px] border border-[color:var(--card-border)] bg-surface px-3 py-2"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[12px] font-semibold text-caption">{quoteCaption(quote, t)}</span>
        {/* A step of an answer carries its formulas: drawn, as on the bubble it came from (#506). */}
        <span className="truncate text-[13px] text-ink">
          <MathRenderer plain>{quote.text}</MathRenderer>
        </span>
        {quote.truncated && (
          <span role="status" className="text-[12px] text-caption">
            {t('ask.quote.truncated', { count: QUOTE_MAX_LENGTH })}
          </span>
        )}
      </div>
      <IconButton label={t('ask.quote.remove')} icon={X} size={24} variant="gray" onClick={onRemove} />
    </div>
  )
}

/**
 * No conversation yet: three examples for where Ask was opened from -- the
 * exercise on screen, else the subject, whose first example is the point
 * recommended now when there is one (`askExamples`).
 */
function StartEmptyState({
  subject,
  exercise,
  voice,
  onAsk,
  disabled,
  simple,
}: {
  subject: string
  exercise: boolean
  voice: boolean
  onAsk: (question: string) => void
  disabled: boolean
  simple: boolean
}) {
  const { t } = useTranslation('chat')
  const { recommendations } = useRecommendationsQuery(subject)
  const suggestions = askExamples(t, { exercise, subject, recommendedPoint: recommendations[0]?.label })
  return <AskEmptyState suggestions={suggestions} voice={voice} onAsk={onAsk} disabled={disabled} simple={simple} />
}

function AskThread({
  conversationId,
  ask,
  paused,
  tier,
  layout,
  column,
  place,
  room,
  onAskAboutStep,
  onQuickReply,
  onNewConversation,
}: {
  conversationId: string
  ask: ReturnType<typeof useAskConversation>
  /** The usage period has ended (#615): nothing is sent again either. */
  paused: boolean
  /** Which interface the student has (ADR 0009); nothing of the thread is drawn while it is being read. */
  tier: InterfaceTier | 'reading'
  layout: AskLayout
  /** The centred column of wide full screen (#676), as `AskPanel`'s. */
  column?: number
  place?: string
  /** Kept at the thread's end while Ask's tour stands over it (#677), so its newest answer scrolls clear of it. */
  room: number
  onAskAboutStep?: (step: AnswerStep) => void
  /** A quick reply under the latest answer pressed (#682), from the keyboard or not. */
  onQuickReply: (reply: string, keyboard: boolean) => void
  /** Back to the list, where the next question starts a new conversation. */
  onNewConversation: () => void
}) {
  const { t } = useTranslation('chat')
  const scroller = useRef<HTMLDivElement>(null)
  const { messages, isStreaming, retryMessage, conversationQuery } = ask
  const navigate = useNavigate()
  // Asking a teacher keeps the student here (#705); a classroom request is
  // entered from the card once a teacher has accepted it.
  const help = useTeacherHelp({ conversationId, messages, isStreaming })
  const { view, request, withdraw } = help

  const ownerId = useAuthStore((state) => state.user?.id)
  // The simple tier's answers, one step at a time (#905): which step each is
  // on. One is entered while this browser waits for it, before the paint, so
  // it is on its first step from the frame it is whole.
  const simple = tier === 'simple'
  const reading = tier === 'reading'
  const heldPlaces = useStepPlaces(ownerId)
  const places = simple ? heldPlaces : NO_PLACES
  const { localMessages } = ask
  useLayoutEffect(() => {
    if (tier === 'full' || !ownerId) return
    for (const message of localMessages) {
      if (message.role === 'assistant' && message.status === 'streaming') noteWaiting(ownerId, message.id)
    }
  }, [localMessages, ownerId, tier])
  // Only the moments of this conversation's subject that lit while it was open, or before it began (#267).
  const moments = litMomentsFor(useLitMoments(ownerId), {
    id: conversationId,
    subject: conversationQuery.data?.subject,
    startedAt: messages[0]?.createdAt,
  })
  const entries = threadEntries(messages, moments)
  // The same element from one render to the next, so the answer it sits under
  // is not drawn again at every key typed in the composer (#416).
  // Built from what it shows, not from the view: a new message is a new view.
  const offer = view.kind === 'offer' || view.kind === 'asking' ? view.offer : null
  const requesting = view.kind === 'asking'
  const offered = offer !== null
  const { teachersOnline, support, suggested, blockedKey, errorKey } = offer ?? {}
  const helpAction = useMemo(
    () =>
      offered ? (
        <TeacherHelpAction
          onRequest={request}
          requesting={requesting}
          teachersOnline={teachersOnline}
          support={support ?? null}
          suggested={suggested}
          blockedKey={blockedKey}
          errorKey={errorKey}
          large={simple}
        />
      ) : undefined,
    [blockedKey, errorKey, offered, request, requesting, simple, suggested, support, teachersOnline],
  )
  const card = 'card' in view ? view.card : null

  // What the latest answer offers to say next (#682), above "Ask a teacher":
  // they carry on with the answer, the teacher is the way out of it. Pressed
  // once, none can be pressed again until the follow-up is answered -- by then
  // it is the latest answer, with replies of its own or none.
  const replyPlace = useMemo(() => quickRepliesPlace(messages), [messages])
  // Kept by their words, so a conversation read again with the same answer
  // does not draw the answer again (#416).
  const replyWords = replyPlace ? JSON.stringify(replyPlace.replies) : null
  const repliesUnder = replyPlace?.underMessageId
  const sending = isStreaming || paused
  const helpUnder = offer?.underMessageId
  const quickAction = useMemo(
    () =>
      replyWords ? (
        <AskQuickReplies replies={JSON.parse(replyWords) as string[]} disabled={sending} onReply={onQuickReply} large={simple} />
      ) : null,
    [onQuickReply, replyWords, sending, simple],
  )
  // The same element under the same answer from one render to the next
  // (#416), and the replies in the same place in it whether "Ask a teacher"
  // is beside them or not: pressed, they stay the same buttons, now greyed,
  // while "Ask a teacher" steps away for the answer being written.
  const helpBeside = repliesUnder === helpUnder ? helpAction : undefined
  const underReplies = useMemo(
    () =>
      quickAction ? (
        <>
          {quickAction}
          {helpBeside}
        </>
      ) : null,
    [helpBeside, quickAction],
  )
  // Simple tier: "Ask a teacher" stands over the composer, always in sight,
  // and the replies wait until the answer has been gone through to its end.
  // Back to the step a "Show me again" was about, under what it brought.
  const left = useMemo(() => (simple ? leftAtStep(messages, places) : null), [messages, places, simple])
  const showStep = useRef<string | null>(null)
  const [shows, setShows] = useState(0)
  const onStep = useCallback(
    (messageId: string, step: number | null) => {
      if (!ownerId) return
      showStep.current = messageId
      setStepPlace(ownerId, messageId, step)
    },
    [ownerId],
  )
  const [announcement, setSpoken] = useState('')
  const { i18n } = useTranslation()
  const speechLanguage = i18n.resolvedLanguage ?? i18n.language
  // Read out as words: formulas said (#973), Markdown's marks gone (#974).
  // `plain`: a teacher's reply, drawn with no emphasis, keeps its asterisks.
  const setAnnouncement = useCallback(
    (words: string, plain = false) => setSpoken(announcementText(words, speechLanguage, { plain })),
    [speechLanguage],
  )
  const leftWords = left?.text
  const onBack = useCallback((messageId: string) => {
    showStep.current = messageId
    setAnnouncement(leftWords ?? '')
    setShows((count) => count + 1)
  }, [leftWords, setAnnouncement])
  const leftId = left?.messageId
  const leftAt = left?.at
  const repliesWait = messages.some((message) => message.id === repliesUnder && stepUp(message, places) !== null)
  // The same element from one render to the next, as above (#416).
  const simpleUnder = useMemo(
    () => (
      <>
        {leftId !== undefined && leftAt !== undefined && <AskJuniorBack at={leftAt} onBack={() => onBack(leftId)} />}
        {!repliesWait && quickAction}
      </>
    ),
    [leftAt, leftId, onBack, quickAction, repliesWait],
  )
  const simpleUnderId = left?.underMessageId ?? repliesUnder
  const under = (id: string) => {
    if (simple) return id === simpleUnderId ? simpleUnder : undefined
    if (underReplies && id === repliesUnder) return underReplies
    return id === helpUnder ? helpAction : undefined
  }

  // Keep the latest message in view as the thread grows -- unless the student
  // has scrolled up to read something earlier. "Ask a teacher" coming under
  // the answer, and room made for the tour's bubble, are the thread growing too.
  const atBottom = useRef(true)
  const keepAtEnd = () => {
    const node = scroller.current
    if (!node || !atBottom.current) return
    node.scrollTop = node.scrollHeight
    // A step longer than the thread is read from its start.
    const stepping = Array.from(node.querySelectorAll<HTMLElement>('[data-junior-answer="stepping"]')).pop()
    if (stepping && !stepping.closest('[data-message-role]')?.nextElementSibling) bringIntoView(node, stepping, 'start')
  }
  useLayoutEffect(() => {
    const node = scroller.current
    if (!node) return
    // A step the student went on to, or back to (#905): the thread moves only
    // as far as it takes to have it in view, and the keyboard goes onto it.
    const id = showStep.current
    showStep.current = null
    const answer = id ? answerIn(node, id) : null
    if (answer) {
      const target = answer.querySelector<HTMLElement>('[data-junior-focus]') ?? answer
      if (!bringIntoView(node, answer)) bringIntoView(node, target)
      target.focus({ preventScroll: true })
      atBottom.current = nearBottom(node)
      return
    }
    keepAtEnd()
    // `reading`: the thread is drawn only once the tier is known, often after its messages came.
  }, [messages, offered, places, quickAction, reading, room, shows])
  const onScroll = () => {
    const node = scroller.current
    if (node) atBottom.current = nearBottom(node)
  }
  // Ask laid out elsewhere, wider or narrower (full screen, beside the map):
  // the lines break elsewhere, and what is read stays the first in view.
  const lineRead = useRef<{ entry: Element; from: number } | null>(null)
  const laidOut = useRef(place)
  useLayoutEffect(() => {
    if (laidOut.current === place) return
    laidOut.current = place
    const node = scroller.current
    const read = lineRead.current
    lineRead.current = null
    if (!node) return
    if (atBottom.current) keepAtEnd()
    else if (read?.entry.isConnected) node.scrollTop += read.entry.getBoundingClientRect().top - node.getBoundingClientRect().top - read.from
  }, [place])
  const beforePlace = () => {
    const node = scroller.current
    if (!node || laidOut.current === place || atBottom.current) return
    const { top } = node.getBoundingClientRect()
    const entry = Array.from(node.querySelectorAll('[data-message-role]')).find((one) => one.getBoundingClientRect().bottom > top)
    lineRead.current = entry ? { entry, from: entry.getBoundingClientRect().top - top } : null
  }
  // Higher or lower with the sheet it is in, or a keyboard: still at its end.
  useEffect(() => {
    const node = scroller.current
    if (!node || typeof ResizeObserver === 'undefined') return
    let height = node.clientHeight
    const observer = new ResizeObserver(() => {
      if (node.clientHeight === height) return
      height = node.clientHeight
      if (atBottom.current) node.scrollTop = node.scrollHeight
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  // Opened again on a long conversation: the latest entries first, the
  // earlier ones once Ask has opened (`useLatestFirst`). After the effect
  // above, so it starts from the thread's end.
  const latest = useLatestFirst(scroller, entries.length)
  // The answer "back to step 2" leads to is there from the start, too.
  const leftIndex = left ? entries.findIndex((entry) => entry.kind === 'message' && entry.message.id === left.messageId) : -1
  const start = leftIndex < 0 ? latest : Math.min(latest, leftIndex)
  useFinishedReplyAnnouncement(messages, conversationQuery.isSuccess, {
    teacher: help.teacherName?.trim() || t('ask.thread.teacherFallback'),
    // Simple tier: only the step that is up, not the steps and the answer still to come.
    stepOf: (message) => {
      const up = simple ? stepUp(message, stepPlaces(ownerId)) : null
      return up && `${t('ask.junior.step', { n: up.at + 1, total: up.total })}: ${up.text}`
    },
    announce: setAnnouncement,
  })
  // The next step's words are read as it takes the last one's place, and the
  // answer's after the last: the focus on them says only which step it is.
  const announceStep = useCallback(
    (messageId: string, step: number | null) => {
      const structured = messages.find((message) => message.id === messageId)?.structured
      setAnnouncement((step === null ? structured?.answer?.trim() : structured?.steps?.[step]) ?? '')
      onStep(messageId, step)
    },
    [messages, onStep, setAnnouncement],
  )

  return (
    <>
      <BeforeChange take={beforePlace} />
      {card && (
        <div data-motion-live="card" className="shrink-0" style={layout === 'sheet' ? { padding: '10px 14px 0' } : columnPadding(column, 12, 18, 0)}>
          <TeacherHelpStatusCard
            request={card.request}
            teachersOnline={card.teachersOnline}
            withdraw={{ ...card.withdraw, onWithdraw: () => withdraw() }}
            onNewConversation={onNewConversation}
            onEnterClassroom={() => navigate(classroomPathFor(conversationId))}
          />
        </div>
      )}
      <div
        ref={scroller}
        data-motion-part="end"
        data-motion-fade="words"
        role="log"
        aria-label={t('ask.thread.label')}
        // An answer is written a few words at a time; read out whole, once
        // finished, by the announcer below -- not token by token.
        aria-live="off"
        onScroll={onScroll}
        // Positioned, so the words only screen readers get ("(Step N)",
        // `sr-only`, placed absolutely) are held and scrolled by the thread.
        // Otherwise they hung off the star map's shell at their unscrolled
        // place, made it taller than the screen, and anything brought into
        // view in the thread scrolled the whole page up (#636).
        className="relative flex min-h-0 flex-1 flex-col overflow-y-auto"
        style={{
          ...(layout === 'sheet'
            ? { gap: 10, paddingTop: 12, paddingBottom: 12 + room, paddingLeft: 14, paddingRight: 14 }
            : { gap: 12, ...columnPadding(column, 16, 18, 16 + room) }),
          // What is brought into view stops above the bubble, not under it.
          scrollPaddingBottom: room || undefined,
        }}
      >
        <div className="flex-1" />
        {/* Room made at its end for Murmi's bubble, and taken back: the thread goes there with the bubble. */}
        <MotionGlide id={String(room)} role="room" settle={keepAtEnd} className="flex shrink-0 flex-col" style={{ gap: layout === 'sheet' ? 10 : 12 }}>
          {conversationQuery.isLoading || reading ? (
            <p className="text-[13px] text-caption">{t('ask.thread.loading')}</p>
          ) : conversationQuery.isError ? (
            <div className="flex flex-col items-start gap-2">
              <p role="alert" className="text-[13px] text-caption">
                {t('ask.thread.failed')}
              </p>
              <Button variant="plain" size="small" onClick={() => void conversationQuery.refetch()}>
                {t('ask.thread.retry')}
              </Button>
            </div>
          ) : null}
          {!reading && entries.slice(start).map((entry) => entry.kind === 'lit' ? (
            <AskLitCard key={`lit:${entry.moment.unitId}`} moment={entry.moment} />
          ) : (
            <AskMessage
              key={entry.message.id}
              message={entry.message}
              teacherName={help.teacherName}
              onRetry={paused || refusedForNow(entry.message) ? undefined : retryMessage}
              onAskAboutStep={onAskAboutStep}
              after={under(entry.message.id)}
              simple={simple}
              stepAt={simple ? stepUp(entry.message, places)?.at : undefined}
              onStep={simple ? announceStep : undefined}
            />
          ))}
        </MotionGlide>
      </div>
      {simple && !card && (
        // Its row is kept while an answer is on its way, so nothing over it moves when it comes back.
        <div
          data-ask-help-row
          data-motion-live="help"
          className="flex max-h-[60%] min-h-[52px] shrink-0 flex-col justify-center overflow-y-auto"
          style={layout === 'sheet' ? { padding: '8px 14px 10px' } : columnPadding(column, 8, 18, 10)}
        >
          {helpAction}
        </div>
      )}
      <p className="sr-only" aria-live="polite" data-ask-announcer>
        {announcement}
      </p>
    </>
  )
}

/** How near the bottom still counts as reading the latest message. */
const STICK_TO_BOTTOM_PX = 48
const nearBottom = (node: HTMLElement) => node.scrollHeight - node.scrollTop - node.clientHeight < STICK_TO_BOTTOM_PX

/** Room left over or under what is brought into view. */
const VIEW_GAP = 8

/** An answer of the simple tier in the thread, by its message (#905). */
function answerIn(node: HTMLElement, messageId: string): HTMLElement | null {
  const bubble = Array.from(node.querySelectorAll<HTMLElement>('[data-quote-id]')).find((one) => one.dataset.quoteId === messageId)
  return bubble?.closest<HTMLElement>('[data-junior-answer]') ?? null
}

/**
 * Scrolls the thread, and only the thread, no further than it takes to have
 * `target` in view; one taller than the thread from its start. `false` when it
 * does not fit. `'start'`: moves only what would otherwise be cut at the top.
 */
function bringIntoView(node: HTMLElement, target: HTMLElement, only?: 'start'): boolean {
  const view = node.getBoundingClientRect()
  const box = target.getBoundingClientRect()
  const over = box.top - view.top - VIEW_GAP
  const under = box.bottom - view.bottom + VIEW_GAP
  if (over < 0 || box.height > view.height) node.scrollTop += over
  else if (under > 0 && !only) node.scrollTop += Math.min(under, over)
  return box.height <= view.height
}

/**
 * The reply to read out: an answer or a teacher's message once it is whole.
 * What was already there when the conversation opened is not announced.
 */
function useFinishedReplyAnnouncement(
  messages: readonly ChatMessage[],
  loaded: boolean,
  { teacher, stepOf, announce }: {
    teacher: string
    /** What an answer up on one of its steps reads as (#905); `null` for any other. */
    stepOf: (message: ChatMessage) => string | null
    announce: (words: string, plain?: boolean) => void
  },
) {
  const stepWords = useRef(stepOf)
  useEffect(() => {
    stepWords.current = stepOf
  })
  const seen = useRef<Set<string> | null>(null)
  useEffect(() => {
    if (!loaded) return
    const finished = messages.filter(
      (message) =>
        (message.role === 'assistant' || message.role === 'teacher') &&
        message.status !== 'streaming' &&
        message.content.length > 0,
    )
    if (seen.current === null) {
      seen.current = new Set(finished.map((message) => message.id))
      return
    }
    const known = seen.current
    const fresh = finished.filter((message) => !known.has(message.id))
    for (const message of fresh) known.add(message.id)
    const latest = fresh[fresh.length - 1]
    // A teacher's reply says who it is from; an answer is the assistant's, read
    // as it is shown: in sections, its steps and answer, not the hint (#506).
    if (latest) {
      if (latest.role === 'teacher') announce(`${teacher}: ${latest.content}`, true)
      else announce(stepWords.current(latest) ?? (hasSections(latest.structured) ? sectionsSpokenText(latest.structured) : latest.content))
    }
  }, [announce, loaded, messages, teacher])
}

type ThreadEntry = { kind: 'message'; message: ChatMessage } | { kind: 'lit'; moment: LitMoment }

/**
 * The thread's entries in time order: the messages, and the knowledge points
 * lit this session that are this conversation's (#51, #267), each after the messages sent before it was lit.
 */
export function threadEntries(messages: readonly ChatMessage[], moments: readonly LitMoment[]): ThreadEntry[] {
  const entries: ThreadEntry[] = []
  const lit = [...moments].sort((a, b) => Date.parse(a.litAt) - Date.parse(b.litAt))
  let next = 0
  for (const message of messages) {
    while (next < lit.length && Date.parse(lit[next].litAt) < Date.parse(message.createdAt)) entries.push({ kind: 'lit', moment: lit[next++] })
    entries.push({ kind: 'message', message })
  }
  while (next < lit.length) entries.push({ kind: 'lit', moment: lit[next++] })
  return entries
}
