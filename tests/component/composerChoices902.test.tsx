/**
 * #902: the primary tier's two shared parts. The composer as big named
 * buttons (`choices`) drives the one composer there is -- its menu, its
 * recording, its field and its draft -- and Murmi says what comes next.
 */
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useRef, useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Composer, type ComposerProps } from '@/components/base'
import { focusFieldAt } from '@/components/base/composerCursor'
import { COMPOSER } from '@/components/base/sizes'
import { MurmiSays } from '@/components/brand/MurmiSays'
import i18n from '@/i18n'
import { FakeAudioWorkletNode, installWebAudio, removeWebAudio } from './fakeWebAudio'

const choice = (name: string) => document.querySelector<HTMLButtonElement>(`[data-composer-choice="${name}"]`)
const names = () =>
  [...document.querySelectorAll<HTMLElement>('[data-composer-choice]')].map((button) => button.dataset.composerChoice)
const fieldNow = () => document.querySelector<HTMLTextAreaElement>('[data-composer-field]')!
const back = () => screen.getByRole('button', { name: 'Zurück zur Auswahl' })
/** Which of the two is up: the other is out of reach. */
const up = () => document.querySelector('[data-composer-choices]')?.getAttribute('data-composer-choices')

function Harness({ initial = '', sends = true, ...props }: Partial<ComposerProps> & { initial?: string; sends?: boolean }) {
  const [value, setValue] = useState(initial)
  const host = useRef<HTMLDivElement>(null)
  return (
    <I18nextProvider i18n={i18n}>
      <button type="button" onClick={() => setValue('Von der Seite')}>
        fill
      </button>
      <button type="button" onClick={() => focusFieldAt(host.current!.querySelector('textarea')!, null)}>
        focus
      </button>
      <div ref={host}>
        <Composer
          choices
          label="Ask"
          onAttach={() => {}}
          onCapture={() => {}}
          dictation
          {...props}
          value={value}
          onChange={setValue}
          onSubmit={(text) => {
            props.onSubmit?.(text)
            if (sends) setValue('')
          }}
        />
      </div>
    </I18nextProvider>
  )
}

const trackStopped = vi.fn()
const voice = (text = 'Was ist ein Drittel?') => ({ transcribe: vi.fn(async () => text) })

beforeEach(async () => {
  await i18n.changeLanguage('de')
  Object.defineProperty(window.navigator, 'mediaDevices', {
    value: { getUserMedia: async () => ({ getTracks: () => [{ stop: trackStopped }] }) },
    configurable: true,
  })
  installWebAudio()
})

afterEach(() => {
  Reflect.deleteProperty(window.navigator, 'mediaDevices')
  removeWebAudio()
})

describe('the ways to ask', () => {
  it('are three named buttons where the student may ask by voice', () => {
    render(<Harness voice={voice()} />)
    for (const name of ['Foto', 'Sprechen', 'Schreiben']) expect(screen.getByRole('button', { name })).toBeVisible()
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Senden' })).toBeNull()
  })

  it('are two without voice permission, with no room left for a third', () => {
    render(<Harness />)
    expect(names()).toEqual(['photo', 'write'])
    expect(choice('photo')!.parentElement!.children).toHaveLength(2)
  })

  it('leave the photo out where there is no way to add one', () => {
    render(<Harness onAttach={undefined} onCapture={undefined} voice={voice()} />)
    expect(names()).toEqual(['talk', 'write'])
  })

  it('are at least 56 high, and so is the way back', async () => {
    render(<Harness voice={voice()} />)
    expect(COMPOSER.choices.button).toBeGreaterThanOrEqual(56)
    for (const name of ['photo', 'talk', 'write']) expect(choice(name)).toHaveStyle({ height: `${COMPOSER.choices.button}px` })
    await userEvent.click(choice('write')!)
    expect(back()).toHaveStyle({ width: '56px', height: '56px' })
  })

  it.each(['de', 'en', 'fr', 'it'])('have their names in %s', async (language) => {
    await i18n.changeLanguage(language)
    render(<Harness voice={voice()} />)
    for (const [key, name] of [['photo', 'photo'], ['talk', 'talk'], ['write', 'write']]) {
      expect(choice(name)).toHaveAccessibleName(i18n.getResource(language, 'common', `composer.choices.${key}`))
    }
  })

  it('are all shut while asking is off', () => {
    render(<Harness voice={voice()} disabled />)
    for (const name of ['photo', 'talk', 'write']) expect(choice(name)).toBeDisabled()
  })
})

describe('photo', () => {
  it('opens the composer’s own menu', async () => {
    const onCapture = vi.fn()
    render(<Harness onCapture={onCapture} />)
    await userEvent.click(choice('photo')!)
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Foto aufnehmen', 'Foto oder Datei auswählen'])
    await userEvent.click(screen.getByRole('menuitem', { name: 'Foto aufnehmen' }))
    expect(onCapture).toHaveBeenCalledOnce()
    expect(up()).toBe('choosing')
  })

  it('goes straight there when there is only one way', async () => {
    const onAttach = vi.fn()
    render(<Harness onAttach={onAttach} onCapture={undefined} />)
    await userEvent.click(choice('photo')!)
    expect(onAttach).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('write', () => {
  it('opens the field with the cursor in it, by keyboard too', async () => {
    render(<Harness />)
    choice('write')!.focus()
    await userEvent.keyboard('{Enter}')
    expect(up()).toBe('writing')
    expect(fieldNow()).toHaveFocus()
    expect(choice('write')).not.toBeVisible()
    expect(document.querySelectorAll('[data-composer]')).toHaveLength(1)
  })

  it('goes back to the buttons and keeps the draft and the cursor', async () => {
    render(<Harness />)
    await userEvent.click(choice('write')!)
    await userEvent.keyboard('Hallo{ArrowLeft}')
    await userEvent.click(back())
    expect(up()).toBe('choosing')
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(choice('write')).toHaveFocus()
    expect(choice('write')).toHaveAccessibleName('Schreiben, dein Text wartet noch')
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('X')
    expect(fieldNow()).toHaveValue('HallXo')
  })

  it('stays open while everything typed is deleted, and shuts once it is sent', async () => {
    const onSubmit = vi.fn()
    render(<Harness onSubmit={onSubmit} />)
    await userEvent.click(choice('write')!)
    await userEvent.keyboard('A{Backspace}')
    expect(up()).toBe('writing')
    await userEvent.keyboard('Warum?{Enter}')
    expect(onSubmit).toHaveBeenCalledWith('Warum?')
    expect(up()).toBe('choosing')
    expect(choice('write')).toHaveFocus()
  })

  it('stays open where the host did not take the text', async () => {
    render(<Harness sends={false} />)
    await userEvent.click(choice('write')!)
    await userEvent.keyboard('Warum?{Enter}')
    expect(up()).toBe('writing')
    expect(fieldNow()).toHaveFocus()
  })

  it('is open from the start with a draft, and when the page puts one in', async () => {
    const { unmount } = render(<Harness initial="Entwurf" />)
    expect(screen.getByRole('textbox')).toHaveValue('Entwurf')
    unmount()
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'fill' }))
    expect(screen.getByRole('textbox')).toHaveValue('Von der Seite')
  })

  it('takes the focus a host means for the field while the buttons are up', async () => {
    render(<Harness />)
    await userEvent.click(screen.getByRole('button', { name: 'focus' }))
    expect(choice('write')).toHaveFocus()
  })
})

describe('talk', () => {
  it('records with the composer’s own recorder and shows what was said, unsent', async () => {
    const input = voice()
    const onSubmit = vi.fn()
    render(<Harness voice={input} onSubmit={onSubmit} />)
    await userEvent.click(choice('talk')!)
    await waitFor(() => expect(choice('talk')).toHaveAccessibleName('Stopp'))
    expect(screen.getByText(/Drück auf «Stopp»/)).toBeVisible()
    act(() => FakeAudioWorkletNode.instances[FakeAudioWorkletNode.instances.length - 1].hear(1))
    await userEvent.click(choice('talk')!)
    await waitFor(() => expect(screen.getByRole('textbox')).toHaveValue('Was ist ein Drittel?'))
    await waitFor(() => expect(fieldNow()).toHaveFocus())
    expect(input.transcribe).toHaveBeenCalledOnce()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('offers typing when nothing was heard, which opens the field', async () => {
    render(<Harness voice={voice('')} />)
    await userEvent.click(choice('talk')!)
    await waitFor(() => expect(choice('talk')).toHaveAccessibleName('Stopp'))
    act(() => FakeAudioWorkletNode.instances[FakeAudioWorkletNode.instances.length - 1].hear(1))
    await userEvent.click(choice('talk')!)
    await userEvent.click(await screen.findByRole('button', { name: 'Lieber tippen' }))
    expect(up()).toBe('writing')
    expect(fieldNow()).toHaveFocus()
  })
})

describe('the composer without `choices`', () => {
  it('is as it was', () => {
    render(<Harness choices={false} voice={voice()} />)
    expect(document.querySelector('[data-composer-choices]')).toBeNull()
    expect(names()).toEqual([])
    expect(document.querySelector('[data-composer="docked"]')).toHaveStyle({ height: '46px' })
    expect(screen.getByRole('button', { name: 'Foto hinzufügen' })).toBeVisible()
  })
})

describe('MurmiSays', () => {
  it.each(['waving', 'pointing', 'steps'] as const)('says it in the page’s words, %s', async (mood) => {
    const onClick = vi.fn()
    render(<MurmiSays mood={mood} title="Hallo Lena!" line="Deine Brüche warten." action={{ label: 'Weiterlernen', onClick }} />)
    expect(screen.getByRole('heading', { name: 'Hallo Lena!' })).toBeVisible()
    expect(screen.getByText('Deine Brüche warten.')).toBeVisible()
    const murmi = document.querySelector(`[data-murmi="${mood}"]`)
    expect(murmi).toHaveAttribute('aria-hidden', 'true')
    const button = screen.getByRole('button', { name: 'Weiterlernen' })
    expect(button).toHaveStyle({ minHeight: '56px' })
    await userEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('is a link where the one thing to do is somewhere else', () => {
    render(
      <MemoryRouter>
        <MurmiSays mood="pointing" title="Brüche" line="Noch 2 Sterne." action={{ label: 'Los geht’s', to: '/learn/x' }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: 'Los geht’s' })).toHaveAttribute('href', '/learn/x')
  })
})
