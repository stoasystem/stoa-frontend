import { expect, test } from './support/fixtures'
import { guideAlreadySeen } from './support/guide'
import { signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

// The learning network's switch (#829) against the built dist (#833).
//
// The mock backend answers only what the backend's OpenAPI document names, and
// stoa-backend main does not send `zones` / `zoneDependencies` yet (stoa-backend#758,
// #753): so with the switch on, the page must say "not ready" plainly instead of
// drawing or throwing. A network drawn from fixture zones cannot be served here until
// the document has those fields; the preview page covers that (`networkData=1`).

test('with ?network=1 and a backend that sends no zones, the map says the network is not ready', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  await guideAlreadySeen(page)
  await signInOnTheMap(page)

  await page.goto('/map/math?network=1')
  const missing = page.locator('[data-learning-network-missing]')
  await expect(missing).toBeVisible()
  await expect(missing).toHaveAttribute('data-learning-network-missing', 'fields')
  await expect(missing.getByRole('heading', { level: 1 })).not.toBeEmpty()
  // The constellation layout is not drawn behind it.
  await expect(page.locator('[data-starmap-stage]')).toHaveCount(0)
  // The sky query is the star map's own: one endpoint, no new one.
  expect(backend.callsTo('GET', '/practice/knowledge-map').length).toBeGreaterThan(0)
})

test('without the switch, or with another value, the star map is unchanged', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  await guideAlreadySeen(page)
  await signInOnTheMap(page)
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await expect(page.locator('[data-learning-network-missing]')).toHaveCount(0)

  await page.goto('/map/math?network=0')
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await expect(page.locator('[data-learning-network-missing]')).toHaveCount(0)
})
