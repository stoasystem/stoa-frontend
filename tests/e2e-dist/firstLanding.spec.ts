import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * A newcomer signs in to the home (`/`, the solar system), as everyone does: the galaxy is shown
 * to them, Murmi says what it is, and the planet to start with calls. Choosing it opens its star map.
 */
async function fromTheGalaxy(page: Page) {
  await expect(page).toHaveURL('/')
  const reveal = page.getByRole('complementary', { name: 'This is your galaxy.' })
  await expect(reveal).toBeVisible()
  await expect(reveal).toContainText('Each planet is a subject; the sun shows how many stars you’ve lit in total.')
  const math = page.locator('[data-solar-planet="math"]')
  await expect(math).toHaveAttribute('data-solar-recommended', 'true')
  await math.click()
  await expect(page).toHaveURL('/map/math')
  await expect(reveal).toHaveCount(0)
}

// The first landing (#467; on star clusters #747, #769): a student who has not started anything
// lands on the whole view of the subject's sky of clusters, Murmi beside the cluster that holds
// the recommended star, saying to begin there. The student opens that cluster themselves: the
// same map flies to the recommended star with its card (card 137: no route scene), Murmi there too;
// "Look around first" sends Murmi away and leaves the map as it is; back to the star map is the
// whole view, with neither the landing nor the clusters' hint again.
test('a newcomer lands on the whole view, Murmi beside the cluster to start in, which opens on the recommended star', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.install()
  await signInAsStudent(page)

  // The home first, then the planet chosen: the whole view of its sky.
  await fromTheGalaxy(page)
  const landing = page.getByRole('complementary', { name: 'Start in this constellation' })
  await expect(landing).toBeVisible()
  await expect(landing).toContainText('Your first star, Reducing fractions, is here.')
  await expect(page.locator('[data-cluster-landing="fractions"]')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Each area is a constellation' })).toHaveCount(0)

  // The keyboard's way in, as a tap on the cluster.
  await page.locator('[data-nebula-link="fractions"]').focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/map/math/cluster/fractions?star=reducing')
  const bubble = page.getByRole('complementary', { name: 'Start here: Reducing fractions' })
  await expect(bubble).toBeVisible()
  const card = page.locator('[data-star-card]')
  await expect(card.getByRole('heading', { name: 'Reducing fractions' })).toBeVisible()
  await expect(card.locator('[data-star-primary="gold"]')).toBeVisible()

  await bubble.getByRole('button', { name: 'Look around first' }).click()
  await expect(bubble).toBeHidden()
  await expect(page).toHaveURL('/map/math/cluster/fractions?star=reducing')

  await page.locator('[data-starmap-map-link]').click()
  await expect(page).toHaveURL('/map/math')
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'Start in this constellation' })).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Each area is a constellation' })).toHaveCount(0)
})

// "About you" (#591): a newcomer whose profile has no year group is asked it,
// and the subjects school is on, on the home before the galaxy is shown. The
// answer is written as codes; the sky read again recommends by year group,
// and Murmi says so on the map.
test('a newcomer with no year group is asked first, and lands where the year group starts', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.grade = ''
  world.primarySubjects = []
  world.install()
  await signInAsStudent(page)

  const about = page.getByRole('region', { name: 'About you' })
  await expect(about).toBeVisible()
  const grade = about.getByRole('combobox', { name: 'Your year group' })
  await expect(grade).toBeFocused()
  await expect(about.getByRole('checkbox', { name: 'Mathematics' })).toBeChecked()
  // One subject ticked: nothing to choose to start with.
  await expect(about.getByRole('group', { name: 'Which one do you want to start with?' })).toHaveCount(0)
  // On the home, the planets waiting behind the card.
  await expect(page).toHaveURL('/')
  await expect(page.locator('[data-solar-home]')).toHaveAttribute('data-solar-first-run', 'veiled')

  await grade.selectOption({ label: 'Year 6 (primary school)' })
  await about.getByRole('button', { name: 'Done' }).click()

  await expect(about).toBeHidden()
  expect(world.profileWrites).toEqual([{ grade: 'grade_6_primary', primarySubjects: ['math'] }])
  await fromTheGalaxy(page)
  await expect(page.getByRole('complementary', { name: 'For your year group, start in this constellation' })).toBeVisible()
})

test('"Later" (or Escape) lands as before, and is not asked again in this tab', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.grade = '6. Klasse'
  world.install()
  await signInAsStudent(page)

  const about = page.getByRole('region', { name: 'About you' })
  await expect(about).toBeVisible()
  // Old text the backend cannot read: nothing chosen.
  await expect(about.getByRole('combobox', { name: 'Your year group' })).toHaveValue('')
  await page.keyboard.press('Escape')

  await expect(about).toBeHidden()
  expect(world.profileWrites).toEqual([])
  await fromTheGalaxy(page)
  await expect(page.getByRole('complementary', { name: 'Start in this constellation' })).toBeVisible()

  // On the map in this tab: "Later" holds, nothing sends the student home again.
  await page.reload()
  await expect(page).toHaveURL('/map/math')
  await expect(page.getByRole('complementary', { name: 'Start in this constellation' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'About you' })).toHaveCount(0)
  expect(world.profileWrites).toEqual([])
})

// A link straight to a star map (a notification, a bookmark) before "About you" is answered:
// the map asks nothing itself, the home does, and the student is back on that map after.
test('a newcomer opening a star map before "About you" answers it on the home, then is back on that map', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.grade = ''
  world.install()
  await signInAsStudent(page)
  await expect(page.getByRole('region', { name: 'About you' })).toBeVisible()

  await page.goto('/map/math')
  const about = page.getByRole('region', { name: 'About you' })
  await expect(about).toBeVisible()
  await expect(page).toHaveURL('/')
  await expect(page.locator('[data-starmap-route]')).toHaveCount(0)
  await about.getByRole('button', { name: 'Later' }).click()

  await expect(page).toHaveURL('/map/math')
  await expect(page.locator('[data-starmap-route]')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'This is your galaxy.' })).toHaveCount(0)
})
