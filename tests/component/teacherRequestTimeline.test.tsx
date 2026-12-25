/**
 * The teacher timeline renders replies exactly as the backend serves them.
 *
 * The API names a reply's author `teacher` (backend `TeacherNoteOut`); the
 * timeline read `note.teacher.name`, so the first reply a teacher could ever send
 * (stoasystem/stoa-backend#66, live 2026-09-28) crashed the request detail page.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TeacherRequestTimeline } from '@/components/teacher/TeacherRequestTimeline'
import type { TeacherHelpRequestNote } from '@/types/teacher'

// The shape `GET /teachers/me/help-requests/{id}` returns for a note.
const servedNote = {
  id: 'note-1',
  note: 'Probier jetzt 15 : 5.',
  createdAt: '2026-09-28T15:48:49.507077+00:00',
  teacher: { id: 'teacher_9be74a537a1e43b3b837c0ce', name: 'teacher@test.stoaedu.ch' },
  richContent: null,
  responseFormat: 'plain',
} satisfies TeacherHelpRequestNote

describe('teacher request timeline', () => {
  it('names the author of a reply as the backend serves it', () => {
    render(<TeacherRequestTimeline requestId="r1" notes={[servedNote]} />)

    expect(screen.getByText('teacher@test.stoaedu.ch')).toBeInTheDocument()
    expect(screen.getByText('Probier jetzt 15 : 5.')).toBeInTheDocument()
  })

  // The backend reads the replies by row key, `NOTE#` and a random id: 09:35, 12:48, 09:35 on the live page.
  it('shows the oldest reply first, equal moments as sent, and leaves the list it was given alone', () => {
    const at = (note: string, createdAt: string): TeacherHelpRequestNote => ({ ...servedNote, id: note, note, createdAt })
    const notes = [
      at('second', '2026-12-20T08:35:40Z'),
      // The same moment as `second`, written with an offset.
      at('third', '2026-12-20T09:35:40+01:00'),
      at('fourth', '2026-12-20T11:48:00Z'),
      at('undated', ''),
      at('first', '2026-12-20T08:35:05Z'),
    ]
    const sent = [...notes]
    render(<TeacherRequestTimeline requestId="r1" notes={notes} />)
    const shown = screen.getAllByRole('article').map((reply) => /first|second|third|fourth|undated/.exec(reply.textContent ?? '')?.[0])
    expect(shown).toEqual(['first', 'second', 'third', 'fourth', 'undated'])
    expect(notes).toEqual(sent)
  })
})
