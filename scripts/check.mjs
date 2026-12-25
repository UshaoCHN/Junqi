import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
const server = createServer((req, res) => {
  res.setHeader('Content-Type', 'text/html')
  res.end(readFileSync('target/Junqi.html'))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
import { create } from '../src/game.ts'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
})
const errors = []
mkdirSync('target/screens', { recursive: true })
try {
  for (const [width, height] of [
    [1366, 850],
    [390, 844],
    [768, 820],
    [1280, 720],
    [320, 640],
    [912, 1024],
  ]) {
    const page = await browser.newPage({ viewport: { width, height } })
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    const locator = (k) => page.locator('[data-key="' + k + '"]:visible').last()
    const click = (k) => locator(k).click()
    const shot = async (type) => {
      await page.waitForTimeout(160)
      await page.screenshot({ path: 'target/screens/' + type + width + '.png', fullPage: true })
    }
    await page.goto(process.env.GAME_URL || 'http://127.0.0.1:' + server.address().port)
    await page.waitForSelector('.tile')
    assert.equal(await page.locator('.tile.back').count(), 50)
    await shot('flip')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await click('hint')
    await page.waitForSelector('.hint')
    await page.locator('.hint').click()
    await page.waitForSelector('.face.s1,.entries div:nth-child(2)', { state: 'attached' })
    await page.waitForFunction(() => document.querySelectorAll('.entries div').length === 2)
    await page.reload()
    await page.waitForSelector('.face')
    assert.equal(await page.locator('.journal .entries div').count(), 2)
    await click('undo')
    assert.equal(await page.locator('.tile.back').count(), 50)
    await click('classic')
    await click('open')
    await click('local1')
    await click('confirm')
    assert.equal(await page.locator('.face').count(), 50)
    await shot('open')
    await click('cell50')
    if (await page.locator('.target').count()) await page.locator('.target').first().click()
    await click('shuffle')
    await click('start')
    await click('rotate')
    await click('cell30')
    await click('cell25')
    await page.waitForSelector('.rotated')
    await click('history')
    await click('replay')
    await click('next')
    await click('end')
    await click('resign')
    await click('giveup')
    await click('close')
    await click('modern')
    await click('hidden')
    await click('confirm')
    assert.equal(await page.locator('.back.s1').count(), 25)
    await click('start')
    await click('level')
    await click('diff0')
    await click('cell30')
    await click('cell25')
    await page.waitForFunction(() => document.querySelectorAll('.entries div').length === 2)
    await shot('hidden')
    await click('rules')
    await click('close')
    await click('new')
    await click('flip')
    await click('local1')
    await click('confirm')
    await click('cell0')
    await click('cell1')
    assert.equal(await page.locator('.face').count(), 2)
    if (width === 390) {
      // An old save contains a lower-ranked attack. Load it, rewind, verify
      // it can no longer be played, and try a legal camp move instead.
      const start = create('flip')
      for (const [i, side, rank] of [
        [5, 0, 2],
        [6, 1, 9],
      ]) {
        const j = start.board.findIndex((p) => p?.side === side && p.rank === rank)
        ;[start.board[i], start.board[j]] = [start.board[j], start.board[i]]
      }
      await page.evaluate((start) => {
        const saved = JSON.parse(localStorage.getItem('junqi-v1'))
        saved.settings.rotate = false
        saved.rec = {
          start,
          config: { mode: 'flip', level: 3, local: true },
          moves: [
            { from: 5, to: 5 },
            { from: 6, to: 6 },
            { from: 5, to: 6 },
          ],
        }
        localStorage.setItem('junqi-v1', JSON.stringify(saved))
      }, start)
      await page.reload()
      await page.waitForSelector('.face.s1')
      assert.equal(await page.locator('.face.s0').count(), 0)
      await click('undo')
      await click('cell5')
      assert.equal(await page.locator('[data-key=cell6].target').count(), 0)
      await click('cell6')
      assert.match(await page.locator('#notice').innerText(), /低阶/)
      assert.equal(await page.locator('.face.s0').count(), 1)
      await click('cell11')
      await page.reload()
      await page.waitForSelector('[data-key=cell11] .face.s0')
      await click('history')
      await click('stats')
      assert.match(await page.locator('article').innerText(), /敌方余雷 3/)
      await click('close')
      await click('hint')
      await page.waitForSelector('.hint')
      // Simulate an embedded browser that cannot start a Worker.
      await page.evaluate(() => {
        window.Worker = class {
          constructor() {
            throw new Error('unsupported')
          }
        }
      })
      await click('hint')
      await page.waitForSelector('.hint')
    }
    await page.close()
    console.log('passed', width, height)
  }
  assert.deepEqual(errors, [])
} finally {
  server.close()
  await browser.close()
}
