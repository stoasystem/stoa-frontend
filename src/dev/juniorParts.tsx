/*
 * The primary tier's two shared parts (#902), as they stand on a page: Murmi's
 * words, and the ways to ask docked under them. `?view=junior` on
 * components.html; `&lang=de|en|fr|it`, and `&case=` for one alone:
 *
 *   voice    the three ways to ask
 *   novoice  no voice permission: two
 *   photo    a picture waiting over them (the tray Ask draws)
 *   poses    Murmi's three poses
 *   long     long words, in the language asked for
 *
 * Writing is one press on the button. Loaded after the page is offline
 * (gallery.tsx); its words stand in for the pages' own and are not translated
 * through i18n.
 */
import { useRef, useState, type ReactNode } from 'react'
import { Composer } from '@/components/base'
import type { VoiceInput } from '@/components/base/useVoiceRecording'
import { MurmiSays } from '@/components/brand/MurmiSays'
import { Attachments } from '@/features/uploads/Attachments'
import type { AttachmentsView } from '@/features/uploads/useAttachments'

const CASES = ['voice', 'novoice', 'photo', 'poses', 'long'] as const
type Case = (typeof CASES)[number]
type Words = { title: string; line: string; go: string }

const WORDS: Record<string, { ask: string; placeholder: string; hello: Words; next: Words; steps: Words; long: Words }> = {
  en: {
    ask: 'Ask STOA',
    placeholder: 'What do you want to know?',
    hello: { title: 'Hi Lena!', line: 'Your fractions are waiting.', go: 'Keep going' },
    next: { title: 'Fractions is next!', line: '2 stars left on this planet.', go: 'Let’s go' },
    steps: { title: 'One step at a time', line: 'First cut both bars into pieces of the same size.', go: 'Show me' },
    long: {
      title: 'Multiplication and division is next!',
      line: 'You have lit seven of the twelve stars on this planet. The next one is about sharing things out fairly.',
      go: 'Keep going with multiplication',
    },
  },
  de: {
    ask: 'STOA fragen',
    placeholder: 'Was möchtest du wissen?',
    hello: { title: 'Hallo Lena!', line: 'Deine Brüche warten auf dich.', go: 'Weiterlernen' },
    next: { title: 'Als Nächstes: Brüche!', line: 'Noch 2 Sterne auf diesem Planeten.', go: 'Los geht’s' },
    steps: { title: 'Schritt für Schritt', line: 'Teile zuerst beide Balken in gleich grosse Stücke.', go: 'Zeig es mir' },
    long: {
      title: 'Als Nächstes: Flächenberechnung und Grössenvergleich!',
      line: 'Auf diesem Planeten leuchten schon sieben von zwölf Sternen. Beim nächsten geht es um Rechtecksflächen.',
      go: 'Mit Flächenberechnung weiterlernen',
    },
  },
  fr: {
    ask: 'Demander à STOA',
    placeholder: 'Que veux-tu savoir ?',
    hello: { title: 'Salut Lena !', line: 'Tes fractions t’attendent.', go: 'Continuer' },
    next: { title: 'Ensuite : les fractions !', line: 'Encore 2 étoiles sur cette planète.', go: 'C’est parti' },
    steps: { title: 'Une étape après l’autre', line: 'Coupe d’abord les deux barres en morceaux égaux.', go: 'Montre-moi' },
    long: {
      title: 'Ensuite : l’agrandissement proportionnel !',
      line: 'Sept des douze étoiles de cette planète brillent déjà. La prochaine parle de partages équitables.',
      go: 'Continuer avec l’agrandissement',
    },
  },
  it: {
    ask: 'Chiedi a STOA',
    placeholder: 'Che cosa vuoi sapere?',
    hello: { title: 'Ciao Lena!', line: 'Le tue frazioni ti aspettano.', go: 'Continua' },
    next: { title: 'Ora tocca alle frazioni!', line: 'Ancora 2 stelle su questo pianeta.', go: 'Andiamo' },
    steps: { title: 'Un passo alla volta', line: 'Prima taglia le due barre in pezzi uguali.', go: 'Fammi vedere' },
    long: {
      title: 'Ora tocca all’approssimazione dei numeri!',
      line: 'Sette delle dodici stelle di questo pianeta brillano già. La prossima parla di divisioni.',
      go: 'Continua con l’approssimazione',
    },
  },
}

const nothing = () => {}

function AskDock({ words, voice, picture = false }: { words: (typeof WORDS)[string]; voice?: VoiceInput; picture?: boolean }) {
  const [value, setValue] = useState('')
  const [drafts, setDrafts] = useState<AttachmentsView['drafts']>(
    picture ? [{ localId: 'demo', filename: 'IMG_2041.jpg', sizeBytes: 1_840_000, mimeType: 'image/jpeg', state: 'ready', uploadId: 'demo' }] : [],
  )
  const picker = useRef<HTMLInputElement>(null)
  const cameraInput = useRef<HTMLInputElement>(null)
  const [phoneStart] = useState(() => ({ current: null }))
  return (
    // The dock's place on the map: 640 wide at most, 12 from a phone's edges.
    <div className="mx-auto w-full max-w-[640px]" data-ask-docked data-surface="sky">
      <Attachments
        view={{
          drafts,
          overflow: false,
          imagesOnly: true,
          phone: false,
          camera: false,
          picker,
          cameraInput,
          phoneStart,
          add: nothing,
          adopt: () => false,
          remove: () => setDrafts([]),
        }}
      />
      <Composer
        choices
        label={words.ask}
        placeholder={words.placeholder}
        value={value}
        onChange={setValue}
        onSubmit={() => setValue('')}
        onAttach={nothing}
        onCapture={nothing}
        dictation
        voice={voice}
      />
    </div>
  )
}

export function JuniorParts({ language, only, voice }: { language: string; only: string | null; voice?: VoiceInput }) {
  const words = WORDS[language] ?? WORDS.en
  const says = (mood: 'waving' | 'pointing' | 'steps', { title, line, go }: Words) => (
    <MurmiSays mood={mood} title={title} line={line} action={{ label: go, onClick: nothing }} className="mx-auto max-w-[640px]" />
  )
  const shown: Record<Case, ReactNode> = {
    voice: <>{says('waving', words.hello)}<AskDock words={words} voice={voice} /></>,
    novoice: <>{says('pointing', words.next)}<AskDock words={words} /></>,
    photo: <>{says('steps', words.steps)}<AskDock words={words} voice={voice} picture /></>,
    poses: <>{says('waving', words.hello)}{says('pointing', words.next)}{says('steps', words.steps)}</>,
    long: <>{says('pointing', words.long)}<AskDock words={words} voice={voice} /></>,
  }
  const cases = CASES.filter((name) => !only || name === only)
  return (
    <div data-surface="sky" className="bg-sky text-on-sky">
      {cases.map((name) => (
        <section
          key={name}
          data-case={name}
          aria-label={name}
          className="flex min-h-dvh flex-col justify-end gap-6 px-3 pt-6 pb-[34px] sm:pb-[22px]"
        >
          {shown[name]}
        </section>
      ))}
    </div>
  )
}
