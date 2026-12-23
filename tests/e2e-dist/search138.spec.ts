import { expect, test } from './support/fixtures'
import { guideAlreadySeen } from './support/guide'
import { signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

// 卡 138 D：星图搜索。/ 打开，输入知识点名，回车跳过去：页面选中那颗星，搜索关上。
test('the search opens with /, finds a knowledge point and Enter goes to its star', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await guideAlreadySeen(page)
  await signInOnTheMap(page)

  const button = page.locator('[data-starmap-search-button]')
  await expect(button).toBeVisible()
  await page.locator('[data-starmap-stage]').focus()
  await page.keyboard.press('/')
  const dialog = page.getByRole('dialog', { name: 'Search constellations and knowledge points' })
  await expect(dialog).toBeVisible()
  const input = dialog.getByRole('combobox')
  await expect(input).toBeFocused()

  await input.fill('REDUC')
  const option = dialog.getByRole('option', { name: /Reducing fractions/ })
  await expect(option).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('[data-starmap-search-count]')).toHaveText('1 result')

  await input.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.locator('[data-starmap-stage]')).toHaveAttribute('data-layer', 'star')
  await expect(page).toHaveURL(/reducing/)
})

// Esc 关上，焦点回到按钮；没有结果时一句话。
test('the search says when nothing matches, and Escape closes it back onto its button', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await guideAlreadySeen(page)
  await signInOnTheMap(page)

  const button = page.locator('[data-starmap-search-button]')
  await button.click()
  const dialog = page.getByRole('dialog', { name: 'Search constellations and knowledge points' })
  await dialog.getByRole('combobox').fill('qqqxz')
  await expect(dialog.locator('[data-starmap-search-empty]')).toHaveText('No results for “qqqxz”.')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(button).toBeFocused()
})

// 用鼠标开关：面板从按钮长出、收回；关上的那一刻就不在页面里了，留下的副本点不到。
test('pressed open and shut, the search grows out of its button and goes back; typing moves nothing', async ({ page, backend }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  new StudentWorld(backend).install()
  await guideAlreadySeen(page)
  await signInOnTheMap(page)
  await page.evaluate(`
    window.__moving = 0
    const look = () => { window.__moving += document.querySelectorAll('[data-motion-moving]').length; requestAnimationFrame(look) }
    look()
  `)
  const moved = () => page.evaluate<number>('window.__moving')
  const button = page.locator('[data-starmap-search-button]')
  await button.click()
  const dialog = page.getByRole('dialog', { name: 'Search constellations and knowledge points' })
  await expect(page.locator('[data-starmap-search]:not([data-motion-moving])')).toBeVisible()
  const opened = await moved()
  expect(opened).toBeGreaterThan(2)
  await dialog.getByRole('combobox').pressSequentially('reduc')
  await expect(dialog.getByRole('option')).toHaveCount(1)
  expect(await moved()).toBe(opened)
  await dialog.getByRole('option').click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/reducing/)
  await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
  expect(await moved()).toBeGreaterThan(opened)
})
