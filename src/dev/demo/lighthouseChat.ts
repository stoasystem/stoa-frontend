/*
 * A stand-in for Murmi's lighthouse chat (#834) while stoa-backend#756 is not
 * built: for the design preview and the tests.
 *
 *   murmiReply        a keyword answer to the conversation: an interest the
 *                     student names gives one or two lighthouses from the
 *                     candidates; nothing recognisable asks back once, then
 *                     suggests the first candidates anyway (as #756 asks: pick
 *                     the nearest, do not dig into topics off the map).
 *   fakeLighthouseServer  a whole `LighthouseServer` in memory, with the
 *                     chat answering, refusing for quota or failing, and the
 *                     lighthouses kept to two as stoa-backend#757 keeps them.
 *
 * Its words are in the four languages, keyed by language: the reply is the
 * fake model's text and comes back in the screen's language (the request's
 * `Accept-Language`).
 */
import {
  LIGHTHOUSE_MAX,
  readChatResponse,
  type ChatOutcome,
  type LighthouseChatRequest,
  type LighthouseChatResponse,
  type SaveOutcome,
} from '@/features/starmap/lighthouse/contract'
import type { LighthouseServer } from '@/features/starmap/lighthouse/lighthouseServer'
import { activeLanguage } from '@/i18n/languages'

type Lang = 'de' | 'en' | 'fr' | 'it'
type Words = Record<Lang, string>

type Interest = { words: string[]; targets: [string, string]; topic: Words; why: Record<string, Words> }

const INTERESTS: Interest[] = [
  {
    words: ['music', 'musik', 'musique', 'musica', 'song', 'lied', 'chanson', 'canzone', 'guitar', 'gitarre', 'guitare', 'chitarra', 'sound'],
    targets: ['physics-waves-sound-light', 'math-trig-functions'],
    topic: { de: 'Musik', en: 'music', fr: 'la musique', it: 'la musica' },
    why: {
      'physics-waves-sound-light': {
        de: 'Jeder Ton ist eine Schwingung – hier lernst du, wie Klang entsteht.',
        en: 'Every note is a vibration – this is where you learn how sound works.',
        fr: 'Chaque note est une vibration : ici, tu apprends comment naît le son.',
        it: 'Ogni nota è una vibrazione: qui impari come nasce il suono.',
      },
      'math-trig-functions': {
        de: 'Mit Sinuskurven kann man Töne genau beschreiben.',
        en: 'Sine curves describe a musical note exactly.',
        fr: 'Les sinusoïdes décrivent exactement une note.',
        it: 'Le sinusoidi descrivono esattamente una nota.',
      },
    },
  },
  {
    words: ['space', 'weltall', 'espace', 'spazio', 'rocket', 'rakete', 'fusée', 'razzo', 'planet', 'star', 'stern', 'étoile', 'stella'],
    targets: ['math-vectors', 'physics-motion-energy'],
    topic: { de: 'das Weltall', en: 'space', fr: 'l’espace', it: 'lo spazio' },
    why: {
      'math-vectors': {
        de: 'Mit Vektoren rechnet man aus, wohin eine Rakete fliegt.',
        en: 'Vectors are how you work out where a rocket goes.',
        fr: 'Les vecteurs disent où va une fusée.',
        it: 'Con i vettori si calcola dove va un razzo.',
      },
      'physics-motion-energy': {
        de: 'Wie viel Energie braucht ein Start? Das steht hier.',
        en: 'How much energy does a launch take? It starts here.',
        fr: 'Combien d’énergie faut-il pour décoller ? C’est ici.',
        it: 'Quanta energia serve per un lancio? Si parte da qui.',
      },
    },
  },
  {
    words: ['game', 'spiel', 'jeu', 'gioco', 'gaming', 'minecraft', 'zocken'],
    targets: ['math-probability', 'math-vectors'],
    topic: { de: 'Spiele', en: 'games', fr: 'les jeux', it: 'i giochi' },
    why: {
      'math-probability': {
        de: 'Würfel, Loot und Glück: das ist Wahrscheinlichkeit.',
        en: 'Dice, loot and luck: that is probability.',
        fr: 'Dés, butin et chance : c’est des probabilités.',
        it: 'Dadi, bottino e fortuna: è probabilità.',
      },
      'math-vectors': {
        de: 'Jede Spielfigur bewegt sich mit Vektoren.',
        en: 'Every character in a game moves by vectors.',
        fr: 'Chaque personnage d’un jeu bouge avec des vecteurs.',
        it: 'Ogni personaggio di un gioco si muove con i vettori.',
      },
    },
  },
  {
    words: ['draw', 'zeichn', 'dessin', 'disegn', 'art', 'kunst', 'arte', 'build', 'bauen', 'construire', 'costruire'],
    targets: ['math-analytic-geometry', 'math-circles-similarity-trig'],
    topic: { de: 'Zeichnen und Bauen', en: 'drawing and building', fr: 'le dessin et la construction', it: 'il disegno e le costruzioni' },
    why: {
      'math-analytic-geometry': {
        de: 'Ellipsen und Parabeln stecken in Brücken und Bildern.',
        en: 'Ellipses and parabolas hide in bridges and pictures.',
        fr: 'Ellipses et paraboles se cachent dans les ponts et les images.',
        it: 'Ellissi e parabole si nascondono in ponti e quadri.',
      },
      'math-circles-similarity-trig': {
        de: 'Mit ähnlichen Dreiecken misst man, was man nicht erreicht.',
        en: 'Similar triangles measure what you cannot reach.',
        fr: "Les triangles semblables mesurent ce qu'on ne peut atteindre.",
        it: 'I triangoli simili misurano ciò che non si raggiunge.',
      },
    },
  },
  {
    words: ['phone', 'handy', 'téléphone', 'telefono', 'robot', 'roboter', 'robots', 'computer', 'ordinateur', 'electronic', 'elektronik'],
    targets: ['physics-circuits-magnetism', 'physics-fields-modern'],
    topic: { de: 'Technik', en: 'technology', fr: 'la technique', it: 'la tecnologia' },
    why: {
      'physics-circuits-magnetism': {
        de: 'In jedem Handy stecken Stromkreise.',
        en: 'There are circuits inside every phone.',
        fr: 'Il y a des circuits dans chaque téléphone.',
        it: 'In ogni telefono ci sono circuiti.',
      },
      'physics-fields-modern': {
        de: 'Funk und Chips beruhen auf elektrischen Feldern.',
        en: 'Radio and chips rest on electric fields.',
        fr: 'La radio et les puces reposent sur les champs électriques.',
        it: 'Radio e chip si basano sui campi elettrici.',
      },
    },
  },
]

const ASK_BACK: Words = {
  de: 'Erzähl mir ein bisschen mehr: Was machst du in deiner Freizeit am liebsten?',
  en: 'Tell me a bit more: what do you love doing in your free time?',
  fr: 'Raconte-moi un peu plus : qu’est-ce que tu préfères faire pendant ton temps libre ?',
  it: 'Raccontami un po’ di più: che cosa ti piace fare nel tempo libero?',
}
const FOUND: Words = {
  de: 'Ah, du magst {topic}! Weit draussen im Nebel gibt es dazu diese Leuchttürme:',
  en: 'Oh, you like {topic}! Far out in the nebula, these lighthouses go with it:',
  fr: 'Ah, tu aimes {topic} ! Loin dans la nébuleuse, ces phares vont avec :',
  it: 'Ah, ti piace {topic}! Lontano nella nebulosa ci sono questi fari:',
}
const ANYWAY: Words = {
  de: 'Ich bin noch nicht ganz sicher – schau dir mal diese an:',
  en: 'I’m not quite sure yet – have a look at these:',
  fr: 'Je ne suis pas encore sûr – regarde ceux-ci :',
  it: 'Non sono ancora sicuro – guarda questi:',
}
const SAY_WHY: Words = {
  de: 'Liegt weit vorne auf deinem Weg.',
  en: 'Far ahead on your way.',
  fr: 'Loin devant sur ton chemin.',
  it: 'Lontano, più avanti sul tuo cammino.',
}

function langOf(locale: string = activeLanguage()): Lang {
  return locale === 'de' || locale === 'fr' || locale === 'it' ? locale : 'en'
}

/** Subject and name are the server's to fill; the client shows its own names. */
function recommendation(id: string, why: string) {
  return { kind: 'zone', id, subjectId: id.split('-')[0], name: id, why }
}

/** The fake model's answer to a conversation, from `candidates` only. */
export function murmiReply(request: LighthouseChatRequest, candidates: readonly string[]): LighthouseChatResponse {
  const lang = langOf()
  const said = request.messages.filter((line) => line.role === 'student')
  const last = (said[said.length - 1]?.text ?? '').toLowerCase()
  const hits = INTERESTS.filter((interest) => interest.words.some((word) => last.includes(word)))
  const ok = new Set(candidates)
  for (const interest of hits) {
    const targets = interest.targets.filter((id) => ok.has(id)).slice(0, LIGHTHOUSE_MAX)
    if (targets.length === 0) continue
    return {
      reply: FOUND[lang].replace('{topic}', interest.topic[lang]),
      recommendations: targets.map((id) => recommendation(id, interest.why[id]?.[lang] ?? SAY_WHY[lang])),
      source: 'model',
    }
  }
  if (said.length < 2 || candidates.length === 0) return { reply: ASK_BACK[lang], recommendations: [], source: 'model' }
  return {
    reply: ANYWAY[lang],
    recommendations: candidates.slice(0, LIGHTHOUSE_MAX).map((id) => recommendation(id, SAY_WHY[lang])),
    source: 'model',
  }
}

export type FakeChatMode = 'reply' | 'over_quota' | 'failed'

export type FakeLighthouseServer = LighthouseServer & {
  chatMode: FakeChatMode
  saveFails: boolean
  lighthouses: string[]
  requests: LighthouseChatRequest[]
  /** Replace the fake model's answer (for a test). */
  answer?: (request: LighthouseChatRequest, candidates: readonly string[]) => unknown
}

/** A whole lighthouse server in memory. */
export function fakeLighthouseServer(start: string[] = []): FakeLighthouseServer {
  const server: FakeLighthouseServer = {
    chatMode: 'reply',
    saveFails: false,
    lighthouses: [...start],
    requests: [],
    async chat(request, candidates): Promise<ChatOutcome> {
      server.requests.push(request)
      if (server.chatMode !== 'reply') return { kind: server.chatMode }
      const body = server.answer ? server.answer(request, [...candidates]) : murmiReply(request, [...candidates])
      return readChatResponse(body, candidates)
    },
    async save(lighthouses): Promise<SaveOutcome> {
      if (server.saveFails) return { kind: 'failed' }
      if (lighthouses.length > LIGHTHOUSE_MAX) return { kind: 'limit' }
      server.lighthouses = [...lighthouses]
      return { kind: 'saved', lighthouses: [...lighthouses] }
    },
  }
  return server
}

/*
 * The design preview's stored lighthouses: the profile's `lighthouses`
 * (stoa-backend#757), kept for the tab so a reload shows them again.
 */
const PREVIEW_KEY = 'stoa:design-preview:lighthouses'

export function demoLighthouses(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(PREVIEW_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return []
  }
}

export function saveDemoLighthouses(lighthouses: string[]) {
  try {
    window.sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(lighthouses))
  } catch {
    // The preview forgets them on reload, nothing worse.
  }
}
