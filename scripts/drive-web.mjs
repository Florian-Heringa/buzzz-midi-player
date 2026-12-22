// Smoke test for the web version: drives the web build (npm run build:web first) in an installed
// Chrome or Edge, served under /buzzz-midi-player/ like GitHub Pages.
// Usage: node scripts/drive-web.mjs  (set BROWSER to the browser's executable to pick one)
// Opens samples/satb-chorale.mid with the file picker, then checks playback output, auto-saved
// settings, preset download and upload, MP3 export, the recent list after a reload and
// drag-and-drop. Then the installable app: its manifest and icons, the service worker, the
// SoundFont kept for offline use, and opening and playing a song offline. Then, on emulated
// touch devices: the compact layout, its ⋯ menu and mixer sheet
// and pinch zoom on a phone, and which layout portrait and landscape tablets get. Each run uses a
// fresh browser profile.
import { chromium } from 'playwright-core'
import { createServer } from 'http'
import { existsSync, mkdirSync, readFileSync, statSync } from 'fs'
import { extname, join, resolve } from 'path'

const APP = resolve(import.meta.dirname, '..')
const ROOT = resolve(APP, 'out/web')
const MIDI = resolve(APP, 'samples/satb-chorale.mid')
const SHOTS = resolve(process.env.SCREENSHOT_DIR ?? resolve(APP, 'out/shots'))
mkdirSync(SHOTS, { recursive: true })
const BROWSERS = [
  process.env.BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium'
]
const executablePath = BROWSERS.find((path) => path && existsSync(path))
if (!executablePath) throw new Error('No Chrome or Edge found; set BROWSER to its executable')
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.txt': 'text/plain',
  '.webmanifest': 'application/manifest+json'
}
const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (!url.startsWith('/buzzz-midi-player/')) {
    res.statusCode = 404
    return res.end()
  }
  const file = join(ROOT, url.slice('/buzzz-midi-player/'.length) || 'index.html')
  if (!existsSync(file) || statSync(file).isDirectory()) {
    res.statusCode = 404
    return res.end()
  }
  res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream')
  res.end(readFileSync(file))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${server.address().port}/buzzz-midi-player/`

let failures = 0
const check = (name, ok) => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`)
  if (!ok) failures++
}

const browser = await chromium.launch({
  executablePath,
  args: ['--autoplay-policy=no-user-gesture-required']
})
const context = await browser.newContext({ acceptDownloads: true })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`))
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`))
await page.addInitScript(() => {
  const connect = AudioNode.prototype.connect
  AudioNode.prototype.connect = function (target, ...rest) {
    if (target instanceof AudioDestinationNode && !window.__level) {
      const a = this.context.createAnalyser()
      a.fftSize = 2048
      connect.call(this, a)
      const buf = new Float32Array(a.fftSize)
      window.__level = () => {
        a.getFloatTimeDomainData(buf)
        return Math.max(...buf.map(Math.abs))
      }
    }
    return connect.call(this, target, ...rest)
  }
})

try {
  await page.goto(BASE)
  await page.waitForSelector('.start-screen')
  check('start screen renders on the web', true)
  const links = await page
    .locator('.start-screen__desktop a')
    .evaluateAll((anchors) => anchors.map((a) => a.href))
  check(
    'desktop download and license links shown',
    links.length === 2 &&
      links[0].includes('/releases') &&
      links[1] === `${BASE}THIRD_PARTY_NOTICES.txt`
  )
  const notices = await page.request.get(`${BASE}THIRD_PARTY_NOTICES.txt`)
  check(
    'license notices are served with the page',
    notices.ok() && (await notices.text()).includes('FluidSynth')
  )

  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Open MIDI…' }).click()
  ])
  await chooser.setFiles(MIDI)
  await page.waitForSelector('.strip__name', { timeout: 30000 })
  check(
    'file opens through the picker',
    (await page.locator('.top-bar__file').innerText()).includes('satb')
  )
  check(
    'preset buttons shown on the web',
    (await page.getByRole('button', { name: 'Save preset…' }).count()) === 1
  )

  // Wait for the engine (SoundFont download) before playing.
  await page.waitForFunction(() => !document.body.innerText.includes('Loading'), null, {
    timeout: 60000
  })
  await page.keyboard.press('Space')
  let peak = 0
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(100)
    peak = Math.max(peak, await page.evaluate(() => window.__level?.() ?? 0))
  }
  await page.keyboard.press('Space')
  console.log('peak level', peak.toFixed(3))
  check('playback makes sound', peak > 0.01)

  await page.locator('.strip__name').nth(1).click()
  await page.waitForTimeout(900)
  const presetKeys = await page.evaluate(() =>
    Object.keys(localStorage).filter((k) => k.startsWith('buzzz.preset.'))
  )
  check('settings auto-saved to localStorage', presetKeys.length === 1)

  const [presetDl] = await Promise.all([
    page.waitForEvent('download'),
    page.keyboard.press('Control+Shift+S')
  ])
  const presetPath = await presetDl.path()
  const presetJson = JSON.parse(readFileSync(presetPath, 'utf8'))
  check(
    'Ctrl+Shift+S downloads a preset',
    presetDl.suggestedFilename().endsWith('preset.json') && typeof presetJson === 'object'
  )

  const [chooser2] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Load preset…' }).click()
  ])
  await chooser2.setFiles(presetPath)
  await page.waitForTimeout(300)
  check('load preset reports success', (await page.content()).includes('Preset loaded'))

  await page.keyboard.press('Control+e')
  await page.waitForSelector('dialog[open]')
  const [mp3] = await Promise.all([
    page.waitForEvent('download', { timeout: 120000 }),
    page.locator('dialog[open] .button--primary').click()
  ])
  const bytes = readFileSync(await mp3.path())
  console.log('mp3', mp3.suggestedFilename(), bytes.length, 'bytes')
  check(
    'export downloads an MP3',
    mp3.suggestedFilename().endsWith('.mp3') &&
      bytes.length > 50000 &&
      (bytes[0] === 0xff || bytes.subarray(0, 3).toString() === 'ID3')
  )
  await page.waitForTimeout(300)
  check(
    'no Show in folder entry after a web export',
    (await page.locator('.last-export').count()) === 0
  )
  await page.screenshot({ path: join(SHOTS, 'web-song.png') })

  await page.reload()
  await page.waitForSelector('.start-screen__file')
  check('recent list survives reload', (await page.locator('.start-screen__file').count()) === 1)
  await page.screenshot({ path: join(SHOTS, 'web-start.png') })
  await page.locator('.start-screen__file').click()
  await page.waitForSelector('.strip__name', { timeout: 30000 })
  check('recent file reopens', (await page.locator('.top-bar__file').innerText()).includes('satb'))

  await page.reload()
  await page.waitForSelector('.start-screen')
  const data = readFileSync(MIDI).toString('base64')
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const dt = new DataTransfer()
    dt.items.add(new File([bytes], 'dropped.mid', { type: 'audio/midi' }))
    const target = document.querySelector('.start-screen') ?? document.body
    for (const type of ['dragenter', 'dragover', 'drop']) {
      target.dispatchEvent(
        new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt })
      )
    }
  }, data)
  await page.waitForSelector('.strip__name', { timeout: 30000 })
  check(
    'dropped file opens',
    (await page.locator('.top-bar__file').innerText()).includes('dropped')
  )
} catch (err) {
  console.log('ERROR', err)
  failures++
}

// Installable app: manifest, service worker and offline use. The page above has opened and played
// songs, so the SoundFont should be in the service worker's cache by now.
try {
  const manifestHref = await page.locator('link[rel=manifest]').getAttribute('href')
  const manifest = await (await page.request.get(new URL(manifestHref, BASE).href)).json()
  const sizes = manifest.icons.map((icon) => icon.sizes)
  check(
    'manifest makes the app installable',
    manifest.display === 'standalone' &&
      manifest.start_url === './' &&
      sizes.includes('192x192') &&
      sizes.includes('512x512') &&
      manifest.icons.some((icon) => icon.purpose === 'maskable')
  )
  let iconsServed = true
  for (const icon of manifest.icons) {
    const response = await page.request.get(new URL(icon.src, BASE).href)
    iconsServed &&= response.ok() && response.headers()['content-type'] === 'image/png'
  }
  check('manifest icons are served', iconsServed)
  check(
    'manifest registers for .mid files',
    manifest.file_handlers?.[0]?.accept?.['audio/midi']?.includes('.mid')
  )

  const controlled = await page.evaluate(async () => {
    const registration = await window.navigator.serviceWorker.ready
    return Boolean(registration.active && window.navigator.serviceWorker.controller)
  })
  check('service worker is active and controls the page', controlled)

  let cachedSoundFont = false
  for (let i = 0; i < 50 && !cachedSoundFont; i++) {
    cachedSoundFont = await page.evaluate(async () => {
      const cache = await window.caches.open('soundfont')
      return (await cache.keys()).some((request) => request.url.endsWith('.sf2'))
    })
    if (!cachedSoundFont) await page.waitForTimeout(200)
  }
  check('SoundFont is kept for offline use', cachedSoundFont)

  await context.setOffline(true)
  await page.reload()
  await page.waitForSelector('.start-screen__file', { timeout: 30000 })
  check('app opens offline', true)
  await page.locator('.start-screen__file').first().click()
  await page.waitForSelector('.strip__name', { timeout: 30000 })
  await page.waitForFunction(() => !document.body.innerText.includes('Loading'), null, {
    timeout: 60000
  })
  await page.keyboard.press('Space')
  let offlinePeak = 0
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(100)
    offlinePeak = Math.max(offlinePeak, await page.evaluate(() => window.__level?.() ?? 0))
  }
  await page.keyboard.press('Space')
  console.log('offline peak level', offlinePeak.toFixed(3))
  check('a recent song plays offline', offlinePeak > 0.01)
  await page.screenshot({ path: join(SHOTS, 'web-offline.png') })
} catch (err) {
  console.log('ERROR', err)
  failures++
} finally {
  await context.setOffline(false)
}

// Touch devices: phones and portrait tablets get the compact layout, landscape tablets the
// split panes with finger-sized controls.
const openOnDevice = async (viewport) => {
  const ctx = await browser.newContext({ viewport, isMobile: true, hasTouch: true })
  const devicePage = await ctx.newPage()
  devicePage.on('pageerror', (e) => errors.push(String(e)))
  await devicePage.goto(BASE)
  const [picker] = await Promise.all([
    devicePage.waitForEvent('filechooser'),
    devicePage.getByRole('button', { name: 'Open MIDI…' }).click()
  ])
  await picker.setFiles(MIDI)
  await devicePage.waitForSelector('.staff-pane', { timeout: 30000 })
  return { ctx, devicePage }
}

try {
  const { ctx, devicePage: phone } = await openOnDevice({ width: 390, height: 844 })
  check('phone gets the compact layout', (await phone.locator('.split-panes').count()) === 0)
  check(
    'phone page is no wider than the screen',
    await phone.evaluate(() => window.innerWidth === 390 && document.documentElement.scrollWidth <= 390)
  )
  await phone.screenshot({ path: join(SHOTS, 'mobile-song.png') })
  const playBox = await phone.locator('.transport__play').boundingBox()
  const sliderBox = await phone.locator('.transport__position').boundingBox()
  check(
    'phone transport is on one line',
    Math.abs(playBox.y + playBox.height / 2 - (sliderBox.y + sliderBox.height / 2)) < 4
  )

  await phone.getByRole('button', { name: 'File and song details' }).tap()
  check(
    'phone menu offers Export MP3',
    (await phone.getByRole('button', { name: 'Export MP3…' }).count()) === 1
  )
  await phone.keyboard.press('Escape')

  // Unmute all / Unsolo all sit next to the part buttons while the mixer is closed.
  for (const [part, all] of [
    ['Mute part', 'Unmute all'],
    ['Solo part', 'Unsolo all']
  ]) {
    const clearAll = phone.getByRole('button', { name: all })
    const before = await clearAll.isDisabled()
    await phone.getByRole('button', { name: part }).tap()
    const enabled = await clearAll.isEnabled()
    await clearAll.tap()
    check(
      `${all} next to ${part} clears it`,
      before &&
        enabled &&
        (await phone.getByRole('button', { name: part }).getAttribute('aria-pressed')) === 'false'
    )
  }

  const cdp = await ctx.newCDPSession(phone)
  const longPress = async (locator) => {
    const b = await locator.boundingBox()
    const point = [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point })
    await phone.waitForTimeout(700)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await phone.waitForTimeout(150)
  }

  await phone.locator('.compact-layout__mixer').tap()
  await phone.waitForSelector('.mixer-sheet')
  const mute = phone.getByRole('button', { name: 'Mute Alto' })
  await mute.tap()
  check('mixer sheet mutes a track', (await mute.getAttribute('aria-pressed')) === 'true')
  await mute.tap()

  // A vertical swipe that starts on a volume slider scrolls the list instead of sliding.
  const volume = phone.getByRole('slider', { name: 'Alto volume' })
  const volumeBefore = await volume.inputValue()
  const vb = await volume.boundingBox()
  const swipeX = vb.x + vb.width * 0.3
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: swipeX, y: vb.y + vb.height / 2, id: 1 }]
  })
  for (let dy = 10; dy <= 150; dy += 10) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: swipeX, y: vb.y + vb.height / 2 - dy, id: 1 }]
    })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await phone.waitForTimeout(300)
  check(
    'vertical swipe on a mixer slider scrolls the list',
    (await volume.inputValue()) === volumeBefore &&
      (await phone.locator('.mixer-sheet__body').evaluate((el) => el.scrollTop)) > 0
  )
  // A sideways drag on the same slider still changes it, relative to where it was.
  const vb2 = await volume.boundingBox()
  const slideY = vb2.y + vb2.height / 2
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: vb2.x + vb2.width / 2, y: slideY, id: 1 }]
  })
  for (let dx = 10; dx <= 60; dx += 10) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: vb2.x + vb2.width / 2 - dx, y: slideY, id: 1 }]
    })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  const slid = Number(await volume.inputValue())
  check('sideways drag on a mixer slider lowers it a little', slid < 100 && slid > 60)

  await phone.getByRole('button', { name: 'More settings for Alto' }).tap()
  check(
    'row details have no Rename button',
    (await phone.getByRole('button', { name: 'Rename', exact: true }).count()) === 0
  )
  await phone.screenshot({ path: join(SHOTS, 'mobile-mixer.png') })

  const practisedBefore = await phone.locator('.practice-header__title').innerText()
  await longPress(phone.locator('.mixer-row__name', { hasText: 'Bass' }))
  check(
    'long-pressing a row name renames without practising it',
    (await phone.locator('.mixer-row .strip__name-input').count()) === 1 &&
      (await phone.locator('.mixer-sheet').count()) === 1 &&
      (await phone.locator('.practice-header__title').innerText()) === practisedBefore
  )
  await phone.keyboard.press('Escape')

  await phone.locator('.mixer-row__name', { hasText: 'Tenor' }).tap()
  check(
    'tapping a row name practises it and closes the mixer',
    (await phone.locator('.mixer-sheet').count()) === 0 &&
      (await phone.locator('.practice-header__title').innerText()).includes('Tenor')
  )

  // Two-finger pinch on the notes zooms them, not the page.
  const box = await phone.locator('.staff-view__scroller').boundingBox()
  const at = (d) => [
    { x: box.x + box.width / 2 - d, y: box.y + box.height / 2, id: 1 },
    { x: box.x + box.width / 2 + d, y: box.y + box.height / 2, id: 2 }
  ]
  const zoomBefore = await phone.locator('.zoom-control__value').innerText()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(40) })
  for (let d = 50; d <= 80; d += 10) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await phone.waitForTimeout(200)
  check(
    'pinch zooms the notes, not the page',
    (await phone.locator('.zoom-control__value').innerText()) !== zoomBefore &&
      (await phone.evaluate(() => window.visualViewport.scale)) === 1
  )

  // Dragging the staff left while playing moves through the song under a fixed playhead,
  // paused during the drag and playing again after.
  await phone.getByRole('button', { name: 'Play' }).tap()
  await phone.waitForTimeout(500)
  const playhead = phone.locator('.staff__playhead').first()
  const headBefore = (await playhead.boundingBox()).x
  const timeBefore = await phone.locator('.transport__time').innerText()
  const sy = box.y + box.height / 2
  const sx = box.x + box.width * 0.8
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy, id: 1 }] })
  for (let dx = 10; dx <= 200; dx += 10) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: sx - dx, y: sy, id: 1 }]
    })
  }
  await phone.waitForTimeout(150)
  const pausedDuringDrag = (await phone.getByRole('button', { name: 'Play' }).count()) === 1
  const headDuring = (await playhead.boundingBox()).x
  const timeDuring = await phone.locator('.transport__time').innerText()
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await phone.waitForTimeout(300)
  console.log('drag', timeBefore, '->', timeDuring, 'playhead x', headBefore, '->', headDuring)
  check(
    'dragging the staff moves through the song under a fixed playhead',
    pausedDuringDrag && timeDuring !== timeBefore && Math.abs(headDuring - headBefore) < 30
  )
  check(
    'playback resumes after the drag',
    (await phone.getByRole('button', { name: 'Pause' }).count()) === 1
  )
  await phone.getByRole('button', { name: 'Pause' }).tap()
  await ctx.close()

  // Phone in landscape: one line of controls, staff in view, tempo and loop behind a button.
  const sideways = await openOnDevice({ width: 844, height: 390 })
  const topHeight = (await sideways.devicePage.locator('.compact-layout__top').boundingBox()).height
  const staffBox = await sideways.devicePage.locator('.staff-view').boundingBox()
  check(
    'phone landscape keeps the controls on one line and the staff in view',
    topHeight < 70 && staffBox.y + staffBox.height <= 390
  )
  await sideways.devicePage.locator('.tempo-loop-button').tap()
  check(
    'tempo and loop open from the landscape top bar',
    (await sideways.devicePage.locator('.tempo-loop-panel .transport__tempo input').count()) === 1 &&
      (await sideways.devicePage.locator('.tempo-loop-panel').getByRole('button', { name: /Loop/ }).count()) === 1
  )
  await sideways.devicePage.screenshot({ path: join(SHOTS, 'mobile-landscape.png') })
  await sideways.ctx.close()

  const portrait = await openOnDevice({ width: 820, height: 1180 })
  check(
    'portrait tablet gets the compact layout',
    (await portrait.devicePage.locator('.compact-layout').count()) === 1
  )
  await portrait.ctx.close()

  const landscape = await openOnDevice({ width: 1180, height: 820 })
  const playHeight = (await landscape.devicePage.locator('.transport__play').boundingBox()).height
  check(
    'landscape tablet keeps split panes with finger-sized buttons',
    (await landscape.devicePage.locator('.split-panes').count()) === 1 && playHeight >= 44
  )
  check(
    'landscape tablet header has no Unsolo all (the mixer shows it)',
    (await landscape.devicePage.locator('.practice-header').getByRole('button', { name: 'Unsolo all' }).count()) === 0
  )
  await landscape.devicePage.screenshot({ path: join(SHOTS, 'tablet-landscape.png') })
  await landscape.ctx.close()
} catch (err) {
  console.log('ERROR', err)
  failures++
}

console.log('errors:', errors.length ? errors : 'none')
check('no page errors', errors.length === 0)
await browser.close()
server.close()
process.exitCode = failures ? 1 : 0
