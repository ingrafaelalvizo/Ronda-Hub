import { test, expect } from '@playwright/test'
import { setup } from './hub'

test('build with 3D parts, mount, rotate, wire and inspect the same design in both views', async ({
  page,
}) => {
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await page.goto('/')
  const dialog = await setup(page, 'pulso')
  await page.getByRole('combobox', { name: 'Project', exact: true }).selectOption('free')
  await expect(page.getByLabel('Build timer')).toHaveValue('0')
  await dialog.getByRole('button', { name: 'Play', exact: true }).click()
  const mat = page.getByLabel('3D assembly bench')
  await expect(mat).toBeVisible()
  const box = (await mat.boundingBox())!
  for (const [i, name] of ['Base plate', 'Battery', 'Lamp'].entries()) {
    await click(name)
    await mat.click({ position: { x: box.width * (0.5 + [0, -0.145, 0.145][i]), y: box.height * 0.5 } })
    await expect(page.locator('.wb-names [data-part]')).toHaveCount(i + 1)
  }
  await click('Battery Supply')
  await click('Battery out Power 1')
  await click('Lamp inspect')
  await click('Lamp in Power 1')
  await click('Run simulation')
  await expect(page.locator('.wb-names [data-kind=lamp] .hot')).toBeVisible()
  await click('Base plate inspect')
  await click('Rotate part')
  await expect(page.getByLabel('Rotate part')).toContainText('90°')
  await click('Wiring')
  await expect(page.locator('.wb-piece')).toHaveCount(3)
  await expect(page.locator('.wb-piece[data-kind=lamp]')).toContainText('100%')
  await click('3D assembly')
  await expect(page.getByLabel('Rotate part')).toContainText('90°')
})
