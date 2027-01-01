/*
 * The demo knowledge point's chapter (#116): three lessons, thirteen exercises,
 * enough to walk a wrong answer, a right one, a finished lesson and a lit
 * star. In the shapes the chapter and the practice stage read
 * (`useChapter`, `useLessonQuery`, `useLessonRun`): the curriculum catalog,
 * the topic roadmap, the lessons with their exercises, and the answers the
 * backend's check, hint and completion would give.
 *
 * Ids, lesson titles and how many lessons are done when the preview opens
 * come from the star map's demo sky (`DEMO_KNOWLEDGE_POINT`), so the star and
 * its chapter cannot disagree.
 */
import { DEMO_KNOWLEDGE_POINT, demoPracticeSets, demoSky, localize, type Localized } from '@/dev/demo/sky/demoSky'
import type { LearningState } from '@/features/starmap/model/starMap'
import type { SupportedLanguage } from '@/i18n/languages'
import type {
  CurriculumCatalog,
  PracticeAnswer,
  PracticeAnswerResult,
  PracticeChallenge,
  PracticeChallengeType,
  PracticeHintResponse,
  PracticeLesson,
  PracticeLessonResult,
  PracticeRoadmap,
} from '@/types/practice'

const L = (en: string, de: string, fr: string, it: string): Localized => ({ en, de, fr, it })
const all = (text: string): Localized => L(text, text, text, text)

type ExerciseSpec = {
  type: PracticeChallengeType
  prompt: Localized
  /** Multiple choice, multi select and ordering: the choices, as shown. */
  options?: Localized[]
  /** The question's drawing (#504), in each language where it has words. */
  figure?: Localized
  /** One drawing per option, `''` where an option has none (#504). */
  optionFigures?: string[]
  /**
   * The option index (multiple choice), the order of option indexes (ordering),
   * the set of option indexes (multi select, stoa-backend#593), or the text.
   */
  answer: number | number[] | Localized
  /** Other spellings of a text answer that count as right. */
  accepted?: string[]
  hint: Localized
  explanation: Localized
}

const SIDES = [
  L('The hypotenuse', 'Die Hypotenuse', "L'hypoténuse", "L'ipotenusa"),
  L('The opposite side', 'Die Gegenkathete', 'Le côté opposé', 'Il cateto opposto'),
  L('The adjacent side', 'Die Ankathete', 'Le côté adjacent', 'Il cateto adiacente'),
]

const RATIOS = [
  L('opposite ÷ hypotenuse', 'Gegenkathete ÷ Hypotenuse', 'opposé ÷ hypoténuse', 'opposto ÷ ipotenusa'),
  L('adjacent ÷ hypotenuse', 'Ankathete ÷ Hypotenuse', 'adjacent ÷ hypoténuse', 'adiacente ÷ ipotenusa'),
  L('opposite ÷ adjacent', 'Gegenkathete ÷ Ankathete', 'opposé ÷ adjacent', 'opposto ÷ adiacente'),
]

/*
 * Figures as the backend sends them (#504, stoa-backend#127): one <svg> each,
 * within its allowlist, ink in currentColor. A figure with words comes in the
 * reader's language; one with only letters is the same in all four.
 */
const svg = (viewBox: string, body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`
const triangleWith = (hypotenuse: string) =>
  svg(
    '0 0 240 150',
    '<polygon points="20,130 220,130 20,30" fill="#e8eefc" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>' +
      '<path d="M20,116 L34,116 L34,130" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<path d="M188,130 A32,32 0 0 1 191.4,115.7" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
      '<text x="174" y="125" font-size="15" font-style="italic" text-anchor="middle">α</text>' +
      `<text x="128" y="72" font-size="14">${hypotenuse}</text>`,
  )
const RIGHT_TRIANGLE = L(triangleWith('Hypotenuse'), triangleWith('Hypotenuse'), triangleWith('hypoténuse'), triangleWith('ipotenusa'))
const outline = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"'
const TRIANGLES = [
  svg('0 0 120 100', `<polygon points="10,90 110,90 70,12" ${outline}/>`),
  svg('0 0 120 100', `<polygon points="15,90 105,90 15,15" ${outline}/><path d="M15,78 L27,78 L27,90" fill="none" stroke="currentColor" stroke-width="1.5"/>`),
  svg('0 0 120 100', `<polygon points="10,90 75,90 115,30" ${outline}/>`),
]

/*
 * The two samples of stoa-backend#593 (`tests/fixtures/multi_select_samples_593.json`),
 * as the backend has them: a set of text options, and a set picked in the
 * figure, whose hotspots carry `data-choice` (A is the first option).
 */
const choiceDot = (letter: string, x: number, y: number) =>
  `<g data-choice="${letter}"><circle cx="${x}" cy="${y}" r="3" fill="currentColor"/><text x="${x + 4}" y="${y - 3}" font-size="8">${letter}</text></g>`
const POINTS_AND_CIRCLE = svg(
  '0 0 120 100',
  '<circle cx="60" cy="50" r="35" fill="none" stroke="currentColor" stroke-width="1.5"/>' +
    choiceDot('A', 50, 40) +
    choiceDot('B', 104, 18) +
    choiceDot('C', 18, 86) +
    choiceDot('D', 72, 66) +
    choiceDot('E', 108, 82),
)

const PYTHAGORAS = L('Use $a^2 + b^2 = c^2$.', 'Nutze $a^2 + b^2 = c^2$.', 'Utilise $a^2 + b^2 = c^2$.', 'Usa $a^2 + b^2 = c^2$.')
const SOHCAHTOA = L(
  'Sine: the side facing the angle, over the hypotenuse.',
  'Sinus: die Seite gegenüber dem Winkel, geteilt durch die Hypotenuse.',
  "Sinus : le côté en face de l'angle, divisé par l'hypoténuse.",
  "Seno: il lato di fronte all'angolo, diviso per l'ipotenusa.",
)
const COSINE = L(
  'Cosine: the side at the angle, over the hypotenuse.',
  "Kosinus: die Seite am Winkel, geteilt durch die Hypotenuse.",
  "Cosinus : le côté qui touche l'angle, divisé par l'hypoténuse.",
  "Coseno: il lato che tocca l'angolo, diviso per l'ipotenusa.",
)

/** Exercises per practice set, in the order of `demoPracticeSets()`: the core, then the extension. */
const EXERCISES: ExerciseSpec[][] = [
  [
    {
      type: 'multiple_choice',
      prompt: L(
        'In a right triangle, which side lies opposite the right angle?',
        'Welche Seite liegt im rechtwinkligen Dreieck dem rechten Winkel gegenüber?',
        "Dans un triangle rectangle, quel côté est opposé à l'angle droit ?",
        "In un triangolo rettangolo, quale lato è opposto all'angolo retto?",
      ),
      options: SIDES,
      answer: 0,
      hint: L('It is the longest side.', 'Es ist die längste Seite.', "C'est le côté le plus long.", 'È il lato più lungo.'),
      explanation: L(
        'The hypotenuse faces the right angle and is always the longest side.',
        'Die Hypotenuse liegt dem rechten Winkel gegenüber und ist immer die längste Seite.',
        "L'hypoténuse fait face à l'angle droit ; c'est toujours le côté le plus long.",
        "L'ipotenusa è opposta all'angolo retto ed è sempre il lato più lungo.",
      ),
    },
    {
      type: 'multiple_choice',
      prompt: L(
        'Which side touches the angle $\\alpha$ but is not the hypotenuse?',
        'Welche Seite liegt am Winkel $\\alpha$ an, ist aber nicht die Hypotenuse?',
        "Quel côté touche l'angle $\\alpha$ sans être l'hypoténuse ?",
        "Quale lato tocca l'angolo $\\alpha$ ma non è l'ipotenusa?",
      ),
      options: SIDES,
      answer: 2,
      hint: L('It lies next to the angle.', 'Sie liegt neben dem Winkel.', "Il est à côté de l'angle.", "Sta accanto all'angolo."),
      explanation: L(
        'The adjacent side and the hypotenuse meet at $\\alpha$.',
        'Ankathete und Hypotenuse treffen sich im Winkel $\\alpha$.',
        "Le côté adjacent et l'hypoténuse se rejoignent en $\\alpha$.",
        "Il cateto adiacente e l'ipotenusa si incontrano in $\\alpha$.",
      ),
    },
    {
      type: 'text_input',
      prompt: L(
        'The hypotenuse is 10 cm and one leg is 6 cm. How long is the other leg, in cm?',
        'Die Hypotenuse ist 10 cm, eine Kathete 6 cm lang. Wie lang ist die andere Kathete in cm?',
        "L'hypoténuse mesure 10 cm et un côté de l'angle droit 6 cm. Combien mesure l'autre, en cm ?",
        "L'ipotenusa misura 10 cm e un cateto 6 cm. Quanto misura l'altro cateto, in cm?",
      ),
      answer: all('8'),
      accepted: ['8 cm'],
      hint: PYTHAGORAS,
      explanation: all('$\\sqrt{10^2 - 6^2} = \\sqrt{64} = 8$'),
    },
  ],
  [
    {
      type: 'multiple_choice',
      prompt: L(
        'What is $\\sin\\alpha$ in a right triangle?',
        'Was ist $\\sin\\alpha$ im rechtwinkligen Dreieck?',
        'Que vaut $\\sin\\alpha$ dans un triangle rectangle ?',
        'Quanto vale $\\sin\\alpha$ in un triangolo rettangolo?',
      ),
      figure: RIGHT_TRIANGLE,
      options: RATIOS,
      answer: 0,
      hint: SOHCAHTOA,
      explanation: SOHCAHTOA,
    },
    {
      type: 'multiple_choice',
      prompt: L('What is $\\cos\\alpha$?', 'Was ist $\\cos\\alpha$?', 'Que vaut $\\cos\\alpha$ ?', 'Quanto vale $\\cos\\alpha$?'),
      options: RATIOS,
      answer: 1,
      hint: COSINE,
      explanation: COSINE,
    },
    {
      type: 'text_input',
      prompt: L(
        'The opposite side is 3 and the hypotenuse is 5. What is $\\sin\\alpha$, as a decimal?',
        'Die Gegenkathete ist 3, die Hypotenuse 5. Wie gross ist $\\sin\\alpha$ als Dezimalzahl?',
        "Le côté opposé mesure 3 et l'hypoténuse 5. Que vaut $\\sin\\alpha$, en nombre décimal ?",
        "Il cateto opposto misura 3 e l'ipotenusa 5. Quanto vale $\\sin\\alpha$, come numero decimale?",
      ),
      answer: L('0.6', '0,6', '0,6', '0,6'),
      accepted: ['0.6', '0,6', '3/5', '.6'],
      hint: SOHCAHTOA,
      explanation: L('$3 \\div 5 = 0.6$', '$3 : 5 = 0{,}6$', '$3 \\div 5 = 0{,}6$', '$3 : 5 = 0{,}6$'),
    },
    {
      type: 'ordering',
      prompt: L('Order from smallest to largest.', 'Ordne vom kleinsten zum grössten Wert.', 'Range du plus petit au plus grand.', 'Ordina dal più piccolo al più grande.'),
      options: [all('$\\sin 90^\\circ$'), all('$\\sin 30^\\circ$'), all('$\\sin 60^\\circ$')],
      answer: [1, 2, 0],
      hint: L(
        'The sine grows from 0° to 90°.',
        'Der Sinus wächst von 0° bis 90°.',
        'Le sinus croît de 0° à 90°.',
        'Il seno cresce da 0° a 90°.',
      ),
      explanation: all('$0.5 < 0.87 < 1$'),
    },
    {
      type: 'multiple_choice',
      prompt: L(
        'Which triangle has a right angle?',
        'Welches Dreieck hat einen rechten Winkel?',
        'Quel triangle a un angle droit ?',
        'Quale triangolo ha un angolo retto?',
      ),
      // The options are drawings; their text is the drawing's label, and the answer is judged by it.
      options: [all('A'), all('B'), all('C')],
      optionFigures: TRIANGLES,
      answer: 1,
      hint: L(
        'A right angle is marked with a small square.',
        'Ein rechter Winkel wird mit einem kleinen Quadrat markiert.',
        "Un angle droit est marqué d'un petit carré.",
        'Un angolo retto è segnato con un piccolo quadrato.',
      ),
      explanation: L(
        'Triangle B has a right angle, marked with the square.',
        'Dreieck B hat einen rechten Winkel, markiert mit dem Quadrat.',
        'Le triangle B a un angle droit, marqué par le carré.',
        'Il triangolo B ha un angolo retto, segnato dal quadrato.',
      ),
    },
    // stoa-backend#593's hotspot sample: the points are picked in the figure or in the list.
    {
      type: 'multi_select',
      prompt: L(
        'Which marked points lie inside the circle? Tap them in the figure.',
        'Welche markierten Punkte liegen innerhalb des Kreises? Tippe sie in der Abbildung an.',
        'Quels points marqués se trouvent à l’intérieur du cercle ? Touche-les dans la figure.',
        'Quali punti segnati si trovano all’interno del cerchio? Toccali nella figura.',
      ),
      figure: all(POINTS_AND_CIRCLE),
      options: [all('A'), all('B'), all('C'), all('D'), all('E')],
      answer: [0, 3],
      hint: L(
        'A point inside is closer to the centre than the circle line.',
        'Ein Punkt innen liegt näher beim Mittelpunkt als die Kreislinie.',
        'Un point à l’intérieur est plus proche du centre que le cercle.',
        'Un punto interno è più vicino al centro della circonferenza.',
      ),
      explanation: L(
        'Only A and D are closer to the centre than the radius; B, C and E lie outside.',
        'Nur A und D sind näher beim Mittelpunkt als der Radius; B, C und E liegen ausserhalb.',
        'Seuls A et D sont plus proches du centre que le rayon ; B, C et E sont à l’extérieur.',
        'Solo A e D sono più vicini al centro del raggio; B, C ed E sono all’esterno.',
      ),
    },
    // stoa-backend#593's text sample: a set of options in a list.
    {
      type: 'multi_select',
      prompt: L(
        'Which of these numbers are prime? Select all.',
        'Welche dieser Zahlen sind Primzahlen? Wähle alle aus.',
        'Lesquels de ces nombres sont premiers ? Sélectionne-les tous.',
        'Quali di questi numeri sono primi? Selezionali tutti.',
      ),
      options: [all('2'), all('9'), all('11'), all('15'), all('17')],
      answer: [0, 2, 4],
      hint: L(
        'A prime has exactly two divisors: 1 and itself.',
        'Eine Primzahl hat genau zwei Teiler: 1 und sich selbst.',
        'Un nombre premier a exactement deux diviseurs : 1 et lui-même.',
        'Un numero primo ha esattamente due divisori: 1 e sé stesso.',
      ),
      explanation: L(
        '2, 11 and 17 are divisible only by 1 and themselves. 9 = 3 · 3 and 15 = 3 · 5.',
        '2, 11 und 17 haben nur die Teiler 1 und sich selbst. 9 = 3 · 3 und 15 = 3 · 5.',
        '2, 11 et 17 n’ont que 1 et eux-mêmes comme diviseurs. 9 = 3 · 3 et 15 = 3 · 5.',
        '2, 11 e 17 sono divisibili solo per 1 e per sé stessi. 9 = 3 · 3 e 15 = 3 · 5.',
      ),
    },
  ],
  [
    {
      type: 'text_input',
      prompt: L(
        'The hypotenuse is 12 and $\\alpha = 30^\\circ$. How long is the opposite side?',
        'Die Hypotenuse ist 12 und $\\alpha = 30^\\circ$. Wie lang ist die Gegenkathete?',
        "L'hypoténuse mesure 12 et $\\alpha = 30^\\circ$. Combien mesure le côté opposé ?",
        "L'ipotenusa misura 12 e $\\alpha = 30^\\circ$. Quanto misura il cateto opposto?",
      ),
      answer: all('6'),
      hint: L(
        'Opposite = hypotenuse × $\\sin\\alpha$.',
        'Gegenkathete = Hypotenuse × $\\sin\\alpha$.',
        'Opposé = hypoténuse × $\\sin\\alpha$.',
        'Opposto = ipotenusa × $\\sin\\alpha$.',
      ),
      explanation: all('$12 \\cdot \\sin 30^\\circ = 12 \\cdot \\tfrac{1}{2} = 6$'),
    },
    {
      type: 'multiple_choice',
      prompt: L(
        'The adjacent side is 4 and $\\cos\\alpha = 0.8$. How long is the hypotenuse?',
        'Die Ankathete ist 4 und $\\cos\\alpha = 0{,}8$. Wie lang ist die Hypotenuse?',
        "Le côté adjacent mesure 4 et $\\cos\\alpha = 0{,}8$. Combien mesure l'hypoténuse ?",
        "Il cateto adiacente misura 4 e $\\cos\\alpha = 0{,}8$. Quanto misura l'ipotenusa?",
      ),
      options: [L('3.2', '3,2', '3,2', '3,2'), all('5'), L('4.8', '4,8', '4,8', '4,8')],
      answer: 1,
      hint: L(
        'Hypotenuse = adjacent ÷ $\\cos\\alpha$.',
        'Hypotenuse = Ankathete ÷ $\\cos\\alpha$.',
        'Hypoténuse = adjacent ÷ $\\cos\\alpha$.',
        'Ipotenusa = adiacente ÷ $\\cos\\alpha$.',
      ),
      explanation: L('$4 \\div 0.8 = 5$', '$4 : 0{,}8 = 5$', '$4 \\div 0{,}8 = 5$', '$4 : 0{,}8 = 5$'),
    },
    {
      type: 'text_input',
      prompt: L(
        'The hypotenuse is 20 and $\\cos\\alpha = 0.5$. How long is the adjacent side?',
        'Die Hypotenuse ist 20 und $\\cos\\alpha = 0{,}5$. Wie lang ist die Ankathete?',
        "L'hypoténuse mesure 20 et $\\cos\\alpha = 0{,}5$. Combien mesure le côté adjacent ?",
        "L'ipotenusa misura 20 e $\\cos\\alpha = 0{,}5$. Quanto misura il cateto adiacente?",
      ),
      answer: all('10'),
      hint: COSINE,
      explanation: L('$20 \\cdot 0.5 = 10$', '$20 \\cdot 0{,}5 = 10$', '$20 \\cdot 0{,}5 = 10$', '$20 \\cdot 0{,}5 = 10$'),
    },
  ],
  // The extension practice set (#501): reasoning about what the core practised.
  [
    {
      type: 'multiple_choice',
      prompt: L(
        'Why can $\\sin\\alpha$ never be greater than 1 in a right triangle?',
        'Warum ist $\\sin\\alpha$ im rechtwinkligen Dreieck nie grösser als 1?',
        'Pourquoi $\\sin\\alpha$ ne peut-il jamais dépasser 1 dans un triangle rectangle ?',
        'Perché $\\sin\\alpha$ non può mai superare 1 in un triangolo rettangolo?',
      ),
      options: [
        L(
          'The opposite side is never longer than the hypotenuse.',
          'Die Gegenkathete ist nie länger als die Hypotenuse.',
          "Le côté opposé n'est jamais plus long que l'hypoténuse.",
          "Il cateto opposto non è mai più lungo dell'ipotenusa.",
        ),
        L('The angle $\\alpha$ is less than 90°.', 'Der Winkel $\\alpha$ ist kleiner als 90°.', "L'angle $\\alpha$ est inférieur à 90°.", "L'angolo $\\alpha$ è minore di 90°."),
        L('The hypotenuse is always 1.', 'Die Hypotenuse ist immer 1.', "L'hypoténuse vaut toujours 1.", "L'ipotenusa vale sempre 1."),
      ],
      answer: 0,
      hint: SOHCAHTOA,
      explanation: L(
        'A ratio of a part to something at least as long is at most 1.',
        'Ein Teil geteilt durch etwas, das mindestens so lang ist, ergibt höchstens 1.',
        "Une longueur divisée par une longueur au moins aussi grande donne au plus 1.",
        'Una lunghezza divisa per una almeno altrettanto lunga dà al massimo 1.',
      ),
    },
    {
      type: 'multiple_choice',
      prompt: L(
        'Which statement holds for every angle $\\alpha$ of a right triangle?',
        'Welche Aussage gilt für jeden Winkel $\\alpha$ eines rechtwinkligen Dreiecks?',
        "Quelle affirmation est vraie pour tout angle $\\alpha$ d'un triangle rectangle ?",
        'Quale affermazione vale per ogni angolo $\\alpha$ di un triangolo rettangolo?',
      ),
      options: [all('$\\sin^2\\alpha + \\cos^2\\alpha = 1$'), all('$\\sin\\alpha + \\cos\\alpha = 1$'), all('$\\sin\\alpha = \\cos\\alpha$')],
      answer: 0,
      hint: PYTHAGORAS,
      explanation: L(
        'Divide $a^2 + b^2 = c^2$ by $c^2$.',
        'Teile $a^2 + b^2 = c^2$ durch $c^2$.',
        'Divise $a^2 + b^2 = c^2$ par $c^2$.',
        'Dividi $a^2 + b^2 = c^2$ per $c^2$.',
      ),
    },
  ],
]

const RIGHT = L('Right.', 'Richtig.', 'Juste.', 'Giusto.')
const NOT_YET = L(
  'Not yet. Look at the triangle again.',
  'Noch nicht. Schau dir das Dreieck noch einmal an.',
  'Pas encore. Regarde à nouveau le triangle.',
  'Non ancora. Guarda di nuovo il triangolo.',
)

const { unitId, subjectId, topicId, gradeLevel } = DEMO_KNOWLEDGE_POINT
const ESTIMATED_MINUTES = 10

const PRACTICE_SETS = demoPracticeSets()

const challengeId = (lesson: number, exercise: number) => `${PRACTICE_SETS[lesson].lessonId}-e${exercise + 1}`

function challengeOf(spec: ExerciseSpec, lesson: number, exercise: number, language: SupportedLanguage): PracticeChallenge {
  const options = spec.options?.map((option) => localize(option, language))
  // A set of options is written as the backend's `standardAnswer` says it: the texts, joined with "; ".
  const correctAnswer =
    typeof spec.answer === 'number'
      ? options![spec.answer]
      : Array.isArray(spec.answer)
        ? spec.type === 'multi_select'
          ? spec.answer.map((index) => options![index]).join('; ')
          : spec.answer.map((index) => options![index])
        : localize(spec.answer, language)
  return {
    challengeId: challengeId(lesson, exercise),
    lessonId: PRACTICE_SETS[lesson].lessonId,
    unitId,
    subjectId,
    gradeLevel,
    topicId,
    topic: localize(DEMO_KNOWLEDGE_POINT.name, language),
    type: spec.type,
    prompt: localize(spec.prompt, language),
    ...(options ? { options } : {}),
    ...(spec.figure ? { figure: localize(spec.figure, language) } : {}),
    ...(spec.optionFigures ? { optionFigures: spec.optionFigures } : {}),
    hintAvailable: true,
    correctAnswer,
    hint: localize(spec.hint, language),
    explanation: localize(spec.explanation, language),
    correctFeedback: localize(RIGHT, language),
    incorrectFeedback: localize(NOT_YET, language),
  }
}

/**
 * The explanation cards a lesson opens with (#692), read before its first
 * exercise and again from the stage (#788). Only the first level of
 * calculating has them, so the preview shows a lesson with cards (`lesson`)
 * and one without (`lesson-first`).
 */
const SECTIONS: Record<string, { id: string; title: Localized; body: Localized }[]> = {
  'demo-sine-cosine--rechnen--1': [
    {
      id: 'rechnen-1-card-1',
      title: L('Sine and cosine as ratios', 'Sinus und Kosinus als Verhältnisse', 'Sinus et cosinus comme rapports', 'Seno e coseno come rapporti'),
      body: L(
        'In a right triangle, take an acute angle $\\alpha$.\n$\\sin\\alpha = \\dfrac{\\text{opposite}}{\\text{hypotenuse}}$ and $\\cos\\alpha = \\dfrac{\\text{adjacent}}{\\text{hypotenuse}}$.',
        'Nimm im rechtwinkligen Dreieck einen spitzen Winkel $\\alpha$.\n$\\sin\\alpha = \\dfrac{\\text{Gegenkathete}}{\\text{Hypotenuse}}$ und $\\cos\\alpha = \\dfrac{\\text{Ankathete}}{\\text{Hypotenuse}}$.',
        'Dans un triangle rectangle, prends un angle aigu $\\alpha$.\n$\\sin\\alpha = \\dfrac{\\text{opposé}}{\\text{hypoténuse}}$ et $\\cos\\alpha = \\dfrac{\\text{adjacent}}{\\text{hypoténuse}}$.',
        'In un triangolo rettangolo, prendi un angolo acuto $\\alpha$.\n$\\sin\\alpha = \\dfrac{\\text{opposto}}{\\text{ipotenusa}}$ e $\\cos\\alpha = \\dfrac{\\text{adiacente}}{\\text{ipotenusa}}$.',
      ),
    },
    {
      id: 'rechnen-1-card-2',
      title: L('Finding a side', 'Eine Seite berechnen', 'Calculer un côté', 'Calcolare un lato'),
      body: L(
        'Pick the ratio that holds the side you know and the side you want, then solve for it.\nWith hypotenuse $10$ and $\\alpha = 30^\\circ$: opposite $= 10 \\cdot \\sin 30^\\circ = 5$.',
        'Wähle das Verhältnis, in dem die bekannte und die gesuchte Seite vorkommen, und löse danach auf.\nMit Hypotenuse $10$ und $\\alpha = 30^\\circ$: Gegenkathete $= 10 \\cdot \\sin 30^\\circ = 5$.',
        'Choisis le rapport qui contient le côté connu et le côté cherché, puis isole-le.\nAvec une hypoténuse de $10$ et $\\alpha = 30^\\circ$ : opposé $= 10 \\cdot \\sin 30^\\circ = 5$.',
        'Scegli il rapporto che contiene il lato noto e quello cercato, poi ricavalo.\nCon ipotenusa $10$ e $\\alpha = 30^\\circ$: opposto $= 10 \\cdot \\sin 30^\\circ = 5$.',
      ),
    },
  ],
}

/** Lesson ids done when the preview opens. */
export const DEMO_COMPLETED_LESSONS: readonly string[] = DEMO_KNOWLEDGE_POINT.lessons
  .slice(0, DEMO_KNOWLEDGE_POINT.lessonsDone)
  .map((lesson) => lesson.lessonId)

export function demoLessons(language: SupportedLanguage = 'en', completed: readonly string[] = DEMO_COMPLETED_LESSONS): PracticeLesson[] {
  return PRACTICE_SETS.map((lesson, index) => ({
    id: lesson.lessonId,
    unitId,
    subjectId,
    gradeLevel,
    topicId,
    title: localize(lesson.title, language),
    topic: localize(DEMO_KNOWLEDGE_POINT.name, language),
    difficulty: index === 0 ? 'intro' : 'practice',
    status: completed.includes(lesson.lessonId) ? 'completed' : 'available',
    estimatedMinutes: ESTIMATED_MINUTES,
    sections: (SECTIONS[lesson.lessonId] ?? []).map((section) => ({
      id: section.id,
      title: localize(section.title, language),
      body: localize(section.body, language),
    })),
    challenges: EXERCISES[index].map((spec, exercise) => challengeOf(spec, index, exercise, language)),
  }))
}

const topicName = (language: SupportedLanguage) =>
  demoSky(10, language).nebulae.find((nebula) => nebula.topicId === topicId)?.name ?? topicId
const subjectName = (language: SupportedLanguage) =>
  demoSky(10, language).galaxies.find((galaxy) => galaxy.subjectId === subjectId)?.name ?? subjectId

/** `GET /practice/curriculum/catalog`, as far as the demo knowledge point goes. */
export function demoCatalog(language: SupportedLanguage = 'en'): CurriculumCatalog {
  return {
    subjects: [
      {
        id: subjectId,
        name: subjectName(language),
        description: '',
        gradeLevels: [{ id: gradeLevel, label: gradeLevel, order: Number(gradeLevel) }],
        language,
        rolloutState: 'active',
        order: 1,
      },
    ],
    topics: [{ id: topicId, subjectId, gradeLevel, title: topicName(language), description: '', rolloutState: 'active', order: 1 }],
    units: [
      { id: unitId, subjectId, gradeLevel, topicId, title: localize(DEMO_KNOWLEDGE_POINT.name, language), description: '', rolloutState: 'active', order: 1 },
    ],
    lessons: PRACTICE_SETS.map((lesson, index) => ({
      id: lesson.lessonId,
      subjectId,
      gradeLevel,
      unitId,
      topicId,
      title: localize(lesson.title, language),
      objective: '',
      difficulty: index === 0 ? 'intro' : 'practice',
      estimatedMinutes: ESTIMATED_MINUTES,
      rolloutState: 'active',
      exerciseCount: EXERCISES[index].length,
      source: 'demo',
      ...(DEMO_KNOWLEDGE_POINT.extensionLessons.some((set) => set.lessonId === lesson.lessonId) ? { extension: true } : {}),
    })),
    rolloutSubjects: [subjectId],
    includePreview: false,
    source: 'demo',
  }
}

/**
 * `GET /practice/math/trigonometry/roadmap` after `completed`: those lessons
 * completed, the first other one current, the rest open.
 */
export function demoRoadmap(completed: readonly string[] = DEMO_COMPLETED_LESSONS, language: SupportedLanguage = 'en'): PracticeRoadmap {
  const lessons = PRACTICE_SETS
  const current = lessons.find((lesson) => !completed.includes(lesson.lessonId))?.lessonId
  const progress = lessons.filter((lesson) => completed.includes(lesson.lessonId)).length / lessons.length
  return {
    subjectId,
    topicId,
    gradeLevel,
    topic: { id: topicId, subjectId, gradeLevel, title: topicName(language), description: '', progress, ...(current ? { currentLessonId: current } : {}) },
    progress,
    ...(current ? { currentLessonId: current } : {}),
    units: [
      {
        id: unitId,
        title: localize(DEMO_KNOWLEDGE_POINT.name, language),
        description: '',
        order: 1,
        lessons: lessons.map((lesson, index) => ({
          id: lesson.lessonId,
          title: localize(lesson.title, language),
          order: index + 1,
          status: completed.includes(lesson.lessonId) ? 'completed' : lesson.lessonId === current ? 'current' : 'available',
          estimatedMinutes: ESTIMATED_MINUTES,
          subjectId,
          gradeLevel,
          topicId,
          unitId,
          challengeCount: EXERCISES[index].length,
          ...(DEMO_KNOWLEDGE_POINT.extensionLessons.some((set) => set.lessonId === lesson.lessonId) ? { extension: true as const } : {}),
        })),
      },
    ],
  }
}

/** The demo knowledge point's learning state after `completed`: lit once every core lesson is done (#501). */
export function demoKnowledgePointState(completed: readonly string[] = DEMO_COMPLETED_LESSONS): LearningState {
  const done = DEMO_KNOWLEDGE_POINT.lessons.filter((lesson) => completed.includes(lesson.lessonId)).length
  return done === DEMO_KNOWLEDGE_POINT.lessons.length ? 'lit' : done > 0 ? 'in_progress' : 'ready'
}

const normal = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ').replace(',', '.')

function findSpec(id: string): { spec: ExerciseSpec; lesson: number; exercise: number } | null {
  for (let lesson = 0; lesson < EXERCISES.length; lesson += 1) {
    const exercise = EXERCISES[lesson].findIndex((_, index) => challengeId(lesson, index) === id)
    if (exercise >= 0) return { spec: EXERCISES[lesson][exercise], lesson, exercise }
  }
  return null
}

/**
 * Whether the backend would refuse this answer to a demo exercise as no answer
 * at all (422 `practice_answer_invalid`, stoa-backend#593): for a set of
 * options, anything but a list of whole option numbers, each once, at least
 * one. Other kinds take any answer.
 */
export function demoAnswerInvalid(id: string, answer: unknown): boolean {
  const found = findSpec(id)
  if (!found || found.spec.type !== 'multi_select') return false
  const count = found.spec.options?.length ?? 0
  return (
    !Array.isArray(answer) ||
    answer.length === 0 ||
    answer.some((item) => typeof item !== 'number' || !Number.isInteger(item) || item < 0 || item >= count) ||
    new Set(answer).size !== answer.length
  )
}

/** `POST /practice/challenges/:id/answer`: the backend's check, for the demo exercises. Null for any other id. */
export function checkDemoAnswer(id: string, answer: PracticeAnswer, language: SupportedLanguage = 'en'): PracticeAnswerResult | null {
  const found = findSpec(id)
  if (!found) return null
  const challenge = challengeOf(found.spec, found.lesson, found.exercise, language)
  const expected = challenge.correctAnswer
  // A set is judged as a set: any order, every right option and nothing else (stoa-backend#593).
  const key = found.spec.type === 'multi_select' && Array.isArray(found.spec.answer) ? [...found.spec.answer].sort((a, b) => a - b) : null
  const correct = key
    ? Array.isArray(answer) &&
      answer.length === key.length &&
      [...answer].sort((a, b) => Number(a) - Number(b)).every((item, index) => item === key[index])
    : Array.isArray(expected)
      ? Array.isArray(answer) && answer.length === expected.length && answer.every((item, index) => item === expected[index])
      : typeof answer === 'string' && [expected, ...(found.spec.accepted ?? [])].some((right) => normal(right) === normal(answer))
  return {
    challengeId: id,
    correct,
    feedback: correct ? challenge.correctFeedback! : challenge.incorrectFeedback!,
    ...(correct ? { explanation: challenge.explanation } : { hint: challenge.hint }),
    attemptsRemaining: correct ? 0 : 2,
    // As the backend: the right options' numbers for a set, null for every other kind.
    correctOptions: key,
    canAskLearningAssistant: true,
    canAskTeacher: true,
  }
}

/** `POST /practice/hint` for a demo exercise. Null for any other id. */
export function demoHint(id: string, language: SupportedLanguage = 'en'): PracticeHintResponse | null {
  const found = findSpec(id)
  if (!found) return null
  return { challengeId: id, hintAvailable: true, hint: localize(found.spec.hint, language) }
}

/** `POST /practice/lessons/:id/complete` for a demo lesson. Null for any other id. */
export function demoLessonResult(lessonId: string, correctCount?: number): PracticeLessonResult | null {
  const index = PRACTICE_SETS.findIndex((lesson) => lesson.lessonId === lessonId)
  if (index < 0) return null
  const totalCount = EXERCISES[index].length
  return {
    lessonId,
    subjectId,
    gradeLevel,
    topicId,
    correctCount: correctCount ?? totalCount,
    totalCount,
    progressPoints: 10 * totalCount,
    studyStreak: 5,
    timeSpentSeconds: 60 * ESTIMATED_MINUTES,
    mistakes: [],
  }
}

export type DemoChapter = {
  unitId: string
  subjectId: string
  topicId: string
  gradeLevel: string
  /** Lessons done when the preview opens. */
  completed: readonly string[]
  catalog: CurriculumCatalog
  roadmap: PracticeRoadmap
  lessons: PracticeLesson[]
}

export function demoChapterFor(language: SupportedLanguage): DemoChapter {
  return {
    unitId,
    subjectId,
    topicId,
    gradeLevel,
    completed: DEMO_COMPLETED_LESSONS,
    catalog: demoCatalog(language),
    roadmap: demoRoadmap(DEMO_COMPLETED_LESSONS, language),
    lessons: demoLessons(language),
  }
}
