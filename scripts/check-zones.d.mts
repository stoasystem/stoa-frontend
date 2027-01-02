export type Zone = { id: string; subjectId: string; units: string[]; names: Record<string, string> }
export function readCopy(text?: string): Zone[]
export function differences(copy: readonly Zone[], zones: readonly Zone[]): string[]
