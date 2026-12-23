import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

// 卡 139：手机首页的行星一列，名字与说明行在矮屏上互相压叠。jsdom 不排版，这里在真浏览器里量文字框。
const SUBJECTS = {
  de: [
    ['english', 'Englisch'],
    ['german', 'Deutsch'],
    ['physics', 'Physik'],
    ['math', 'Mathematik'],
    ['chemistry', 'Chemie'],
  ],
  fr: [
    ['english', 'Anglais'],
    ['german', 'Allemand'],
    ['physics', 'Physique'],
    ['math', 'Mathématiques'],
    ['chemistry', 'Chimie'],
  ],
} as const

const SCREENS = [
  { width: 360, height: 780 },
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
]

function skyOf(language: keyof typeof SUBJECTS, count: number) {
  const subjects = SUBJECTS[language].slice(0, count)
  const star = (subjectId: string, index: number) => ({
    unitId: `${subjectId}-star`,
    name: `${subjectId} star`,
    nebulaId: `${subjectId}-topic`,
    order: index,
    state: 'in_progress',
    progress: 0.5,
    unmetExercises: 2,
    reviewDue: 5,
    recommendation: { source: 'system' },
    x: 0.5,
    y: 0.5,
    skills: [],
    chapter: { lessonCount: 2, lessonsDone: 1, nextLesson: null },
  })
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: subjects.map(([subjectId, name]) => ({ subjectId, name, lit: 18, total: 99, enrolled: true })),
    nebulae: subjects.map(([subjectId], index) => ({ topicId: `${subjectId}-topic`, name: `${subjectId} topic`, order: index, subjectId })),
    stars: subjects.map(([subjectId], index) => star(subjectId, index)),
    prerequisites: [],
    summary: { lit: 47, total: 270, streakDays: 5, score: 0 },
  }
}

type Box = { planet: string; part: string; x: number; y: number; width: number; height: number }

/** 每颗行星的名字、进度行与到期角标各自的框。 */
async function textBoxes(page: Page): Promise<Box[]> {
  const boxes: Box[] = []
  for (const planet of await page.locator('[data-solar-planet]').all()) {
    const id = (await planet.getAttribute('data-solar-planet')) ?? ''
    for (const part of await planet.locator('.solar-name, .solar-caption, .solar-due-badge').all()) {
      const box = await part.boundingBox()
      if (box) boxes.push({ planet: id, part: (await part.getAttribute('class')) ?? '', ...box })
    }
  }
  return boxes
}

const meets = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

for (const language of ['de', 'fr'] as const) {
  for (const count of [4, 5]) {
    test(`the home's planets on a phone keep their names and lines apart: ${language}, ${count} subjects`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.locale = language
      world.install()
      backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: skyOf(language, count) }))
      await signInAsStudent(page)
      for (const screen of SCREENS) {
        await page.setViewportSize(screen)
        await page.goto('/')
        await expect(page.locator('[data-solar-home="phone"] [data-solar-planet]')).toHaveCount(count)
        await expect.poll(async () => (await textBoxes(page)).length).toBeGreaterThanOrEqual(count * 2)
        const boxes = await textBoxes(page)
        const at = `${screen.width}x${screen.height}`
        for (const box of boxes) {
          expect(box.height, `${at} ${box.planet} ${box.part} drawn`).toBeGreaterThan(0)
          expect(box.x, `${at} ${box.planet} ${box.part} left`).toBeGreaterThanOrEqual(0)
          expect(box.x + box.width, `${at} ${box.planet} ${box.part} right`).toBeLessThanOrEqual(screen.width)
        }
        for (const [i, a] of boxes.entries()) {
          for (const b of boxes.slice(i + 1)) {
            expect(meets(a, b), `${at}: ${a.planet} ${a.part} against ${b.planet} ${b.part}`).toBe(false)
          }
        }
        // 进度行只写「18 / 99」，不写行星名与「leuchten」。
        const captions = await page.locator('[data-solar-planet] .solar-caption').allTextContents()
        for (const caption of captions) expect(caption, at).toBe('18 / 99')
      }
    })
  }
}
