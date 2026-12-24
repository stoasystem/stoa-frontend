/** What `ExercisePassage` reads off a text (stoa-backend#807). */

/** How a text was left: which one, folded or not, and how far down it was read. */
export type PassagePlace = { text: string; open: boolean; top: number }

/** The text's paragraphs, each with the number of the section it opens, if it opens one. */
export function passageParagraphs(text: string): { section: string | null; body: string }[] {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => {
      const opened = /^\[(\d{1,2})\]\s*/.exec(paragraph)
      return { section: opened?.[1] ?? null, body: opened ? paragraph.slice(opened[0].length) : paragraph }
    })
}

const LANGUAGE_OF_SUBJECT: Record<string, string> = { german: 'de', english: 'en', french: 'fr', italian: 'it' }

/**
 * The language a subject's texts are written in, for a screen reader's voice
 * and for hyphenation; undefined for a subject that is not a language, whose
 * texts are taken to be in the page's.
 */
export const passageLanguage = (subjectId: string): string | undefined => LANGUAGE_OF_SUBJECT[subjectId]
