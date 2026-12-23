// 临时：#872/#873 样稿截图。node scripts/sample-872-shot.mjs <out> <name>|<region>|<wide|phone>|<lang>|<extra query> ...
import { chromium } from '@playwright/test'
const [out, ...jobs] = process.argv.slice(2)
const browser = await chromium.launch()
await Promise.all([0, 1, 2, 3].map(async (lane) => {
  for (const job of jobs.filter((_, i) => i % 4 === lane)) {
    const [name, region, size, lang = 'en', extra = ''] = job.split('|')
    const phone = size === 'phone'
    const context = await browser.newContext({ viewport: phone ? { width: 375, height: 812 } : { width: size === 'mid' ? 1024 : 1440, height: size === 'mid' ? 768 : 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone && !process.env.WHEEL, hasTouch: phone, reducedMotion: 'reduce' })
    const page = await context.newPage()
    page.on('pageerror', (e) => console.log(name, 'ERR', e.message))
    const subject = region.split('-')[0]
    await page.goto(`http://127.0.0.1:5791/src/dev/preview.html?path=/map/${subject}/${region}&lang=${lang}&mapYears=1&mapYear=9${extra ? '&' + extra : ''}`)
    await page.waitForSelector('[data-constellation-nav]', { timeout: 60000 }).catch(() => console.log(name, 'no nav'))
    await page.waitForTimeout(3500)
    if (process.env.WHEEL) {
      await page.mouse.move(phone ? 187 : 720, phone ? 440 : 380)
      for (let i = 0; i < Number(process.env.WHEEL); i += 1) {
        await page.mouse.wheel(0, -120)
        await page.waitForTimeout(80)
      }
      await page.waitForTimeout(1500)
      if (process.env.CLICK) {
        await page.click('[data-fit-whole]')
        await page.waitForTimeout(1500)
      }
    }
    await page.screenshot({ path: `${out}/${name}.png` })
    await context.close()
  }
}))
await browser.close()
