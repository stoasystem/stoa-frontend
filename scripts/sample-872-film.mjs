// 临时：#872 光流样稿录像。node scripts/sample-872-film.mjs <out> <name>|<region>|<wide|phone>|<lang>|<extra>|<秒>
// 逐帧截屏太慢，用 recordVideo；开头加载的那段用 ffmpeg 剪掉（起点写进 <name>.json）。
/* global window */
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const [out, ...jobs] = process.argv.slice(2)
fs.mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
for (const job of jobs) {
  const [name, region, size, lang = 'en', extra = '', seconds = '8'] = job.split('|')
  const phone = size === 'phone'
  const viewport = phone ? { width: 375, height: 812 } : { width: 1440, height: 900 }
  const context = await browser.newContext({ viewport, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, reducedMotion: 'no-preference', recordVideo: { dir: `${out}/raw`, size: viewport } })
  const started = Date.now()
  const page = await context.newPage()
  page.on('pageerror', (e) => console.log(name, 'ERR', e.message))
  await page.goto(`http://127.0.0.1:5791/src/dev/preview.html?path=/map/${region.split('-')[0]}/${region}&lang=${lang}&mapYears=1&mapYear=9&${extra}`)
  await page.waitForFunction(() => (window.flowCost?.frames ?? 0) > 0, null, { timeout: 60000 })
  const from = (Date.now() - started) / 1000
  // 打断的演示：ACT=star（选中一颗星、再关掉）、next（换到下一座、再换回来）、zoom（滚轮放大、再缩小）、out（宽屏：回学科总览、再点两下那颗星球进来）。
  const act = process.env.ACT
  if (act) {
    await page.waitForTimeout(2300)
    if (act === 'zoom') {
      await page.mouse.move(720, 420)
      for (let i = 0; i < 4; i += 1) { await page.mouse.wheel(0, -60); await page.waitForTimeout(80) }
    } else if (act === 'out') await page.getByText('Mathematics', { exact: true }).first().click()
    else if (act === 'star') await page.touchscreen.tap(Number(process.env.X), Number(process.env.Y))
    else await page.click('[data-constellation-step=next]')
    await page.waitForTimeout(3000)
    if (act === 'zoom') for (let i = 0; i < 4; i += 1) { await page.mouse.wheel(0, 60); await page.waitForTimeout(80) }
    else if (act === 'out') { await page.mouse.click(250, 540); await page.waitForTimeout(500); await page.mouse.click(250, 540) }
    else if (act === 'star') await page.keyboard.press('Escape')
    else await page.click('[data-constellation-step=prev]')
  }
  await page.waitForTimeout(Number(seconds) * 1000 + 300 - (act ? 5300 : 0))
  const cost = await page.evaluate(() => window.flowCost)
  const video = page.video()
  await context.close()
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, from + (phone ? -0.2 : 0.3))), '-i', await video.path(), '-t', seconds, '-c:v', 'libvpx', '-b:v', '2M', '-crf', '8', `${out}/${name}.webm`])
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}/${name}.webm`, '-vf', `fps=20,scale=${phone ? 375 : 960}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`, `${out}/${name}.gif`])
  console.log(name, 'start', from.toFixed(1), 'frames', cost.frames, 'ms/frame', (cost.ms / cost.frames).toFixed(3))
}
await browser.close()
fs.rmSync(`${out}/raw`, { recursive: true, force: true })
