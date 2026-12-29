/*
 * `choices.grade` as the backend sends it in English (stoa-backend#310): the
 * year groups in its order, each named by its `message_catalog`. The client
 * keeps no copy of this list; tests stand in for the backend with it.
 */
// No `@/` import: the dist e2e (tsconfig.node.json) reads this file too. The shape of `ProfileChoice`.
export const GRADES: { code: string; label: string }[] = [
  { code: 'grade_1_primary', label: 'Year 1 (primary school)' },
  { code: 'grade_2_primary', label: 'Year 2 (primary school)' },
  { code: 'grade_3_primary', label: 'Year 3 (primary school)' },
  { code: 'grade_4_primary', label: 'Year 4 (primary school)' },
  { code: 'grade_5_primary', label: 'Year 5 (primary school)' },
  { code: 'grade_6_primary', label: 'Year 6 (primary school)' },
  { code: 'grade_7_secondary', label: 'Year 7 (lower secondary)' },
  { code: 'grade_8_secondary', label: 'Year 8 (lower secondary)' },
  { code: 'grade_9_secondary', label: 'Year 9 (lower secondary)' },
  { code: 'grade_secondary_i', label: 'Lower secondary, not sure which year' },
  { code: 'grade_secondary_ii', label: 'Upper secondary (Gymnasium)' },
]

/** `choices.answerStyle` as the backend sends it in English (stoa-backend#314), in its order. */
export const ANSWER_STYLES: { code: string; label: string }[] = [
  { code: 'standard', label: 'Balanced' },
  { code: 'concise', label: 'Short and precise' },
  { code: 'encouraging', label: 'Patient and encouraging' },
  { code: 'vivid', label: 'With comparisons and examples' },
]

/**
 * `choices.answerStyle` in each language, as the backend's `message_catalog` names them
 * (`choice.answer_style.*`, the demo's copy in `src/dev/demo/data/student.ts`). The longest
 * name sets how wide the closed dropdown wants to be (#978).
 */
export const ANSWER_STYLES_BY_LOCALE: Record<'en' | 'de' | 'fr' | 'it', { code: string; label: string }[]> = {
  en: ANSWER_STYLES,
  de: [
    { code: 'standard', label: 'Ausgewogen' },
    { code: 'concise', label: 'Kurz und genau' },
    { code: 'encouraging', label: 'Geduldig und ermutigend' },
    { code: 'vivid', label: 'Mit Vergleichen und Beispielen' },
  ],
  fr: [
    { code: 'standard', label: 'Équilibré' },
    { code: 'concise', label: 'Court et précis' },
    { code: 'encouraging', label: 'Patient et encourageant' },
    { code: 'vivid', label: 'Avec des comparaisons et des exemples' },
  ],
  it: [
    { code: 'standard', label: 'Equilibrato' },
    { code: 'concise', label: 'Breve e preciso' },
    { code: 'encouraging', label: 'Paziente e incoraggiante' },
    { code: 'vivid', label: 'Con paragoni ed esempi' },
  ],
}

/** `choices.interfaceMode` as the backend sends it in English (stoa-backend#803), in its order. */
export const INTERFACE_MODES: { code: string; label: string }[] = [
  { code: 'auto', label: 'Automatic, by year group' },
  { code: 'simple', label: 'Simple' },
  { code: 'full', label: 'Full' },
]
