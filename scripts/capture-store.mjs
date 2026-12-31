// Recaptures every image in the README and on the plugin's store page, from mock data only:
// the web panel's preview (src/web/preview.ts, a fictional "Acme Shop") and the compose page
// (scripts/store/compose.html). Needs Orca running, `npm run build:web`, and the preview server:
//   node scripts/preview-web.mjs      (in another terminal)
//   node scripts/capture-store.mjs [part of a path…]   (e.g. `batch`, `store/ai`; all by default)
import { execFileSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../', import.meta.url))
const only = process.argv.slice(2)
const base = 'http://localhost:5179'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function orca(...args) {
  let out
  try {
    out = execFileSync('orca', [...args, '--json'], { cwd: repo, maxBuffer: 32 << 20 }).toString()
  } catch (error) {
    out = String(error.stdout ?? '')
  }
  const parsed = JSON.parse(out || '{}')
  if (!parsed.ok) throw new Error(`orca ${args[0]}: ${parsed.error?.message ?? out}`)
  return parsed.result
}

const page = orca('tab', 'create', '--url', `${base}/web/preview.html#home`, '--worktree', 'active').browserPageId

async function shoot(url, width, height, out, { wait = 1500, act, actWait = 1200, settle } = {}) {
  if (only.length && !only.some((part) => out.includes(part))) return
  orca('viewport', '--page', page, '--width', String(width), '--height', String(height))
  orca('eval', '--page', page, '--expression', `location.replace(${JSON.stringify(url)}); 1`)
  await sleep(1200)
  // A page load resets the viewport: set it again.
  orca('viewport', '--page', page, '--width', String(width), '--height', String(height))
  await sleep(wait)
  if (act) {
    orca('eval', '--page', page, '--expression', act)
    await sleep(actWait)
  }
  // Inline images load once they are in view, which a tab in the background only notices when it
  // draws: a screenshot makes it draw.
  for (let i = 0; ; i++) {
    const { result } = orca('eval', '--page', page, '--expression', "String([...document.querySelectorAll('.att-img.is-loading')].filter((el) => el.getBoundingClientRect().top < innerHeight && el.getBoundingClientRect().bottom > 0).length)")
    if (Number(result) === 0) break
    if (i === 10) throw new Error(`${out}: its images did not load`)
    orca('screenshot', '--page', page)
    await sleep(500)
  }
  // Again once the images have made the page longer.
  if (settle) {
    orca('eval', '--page', page, '--expression', settle)
    await sleep(400)
  }
  const { path } = orca('screenshot', '--page', page)
  copyFileSync(path, join(repo, out))
  console.log('wrote', out)
}

/** A fresh load each time (`t`), then `#screen&theme` for the preview. */
const preview = (screen, dark) => `${base}/web/preview.html?t=${Date.now()}#${screen}${dark ? '&dark' : ''}`

const openThread = "(() => { document.querySelector('.history-toggle')?.click(); setTimeout(() => document.querySelector('.thread')?.click(), 400); return 1 })()"

/** Runs `steps` in the page (not awaited: `actWait` covers it), with `wait(ms)` and `button(text)`. */
const script = (steps) => `(() => { (async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const button = (text, root = document) => [...root.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith(text) && !b.disabled)
  ${steps}
})(); return 1 })()`

// Batch edit on, four issues ticked, a status and a due date filled in. The sections above are
// closed so the ticked issues show over the sheet.
const openBatch = script(`
  button('Projects').click(); button('My pull requests').click(); await wait(200)
  button('Batch edit').click(); await wait(200)
  for (let i = 0; i < 4; i++) { document.querySelectorAll('td.col-check input')[i].click(); await wait(80) }
  button('Set values').click(); await wait(900)
  document.querySelector('.sheet .select-btn').click(); await wait(250)
  ;[...document.querySelectorAll('.select-option')].find((o) => o.textContent.includes('Resolved')).click(); await wait(200)
  const due = document.querySelectorAll('.sheet input[type=date]')[1]
  due.value = '2027-01-15'; due.dispatchEvent(new Event('input', { bubbles: true })); due.dispatchEvent(new Event('change', { bubbles: true }))`)

const openPullRequest = script(`
  ;[...document.querySelectorAll('button')].find((b) => b.textContent.includes('#212')).click(); await wait(900)
  document.querySelector('.pr-file-head').click(); await wait(100)
  document.activeElement?.blur()`)

const showComments = script(`
  document.querySelector('.detail-body').scrollTop = 1e6`)

// The comment sheet, a member named and "#" looking for an issue or a pull request.
const nameInComment = script(`
  button('Write a comment', document.querySelector('.update-bar')).click(); await wait(700)
  const box = document.querySelector('.sheet textarea')
  box.focus()
  box.value = '@Sam Lee please check #apple'
  box.dispatchEvent(new Event('input', { bubbles: true }))`)

const askForChange = script(`
  const box = document.querySelector('.compose-box textarea')
  box.value = 'Add a bug: the Apple Pay button is off on iPad'
  box.dispatchEvent(new Event('input', { bubbles: true })); await wait(150)
  button('Send').click()`)

try {
  for (const dark of [true, false]) {
    const theme = dark ? 'dark' : 'light'
    await shoot(preview('home', dark), 560, 860, `assets/home-${theme}.png`)
    await shoot(preview('detail', dark), 560, 1040, `assets/detail-${theme}.png`, { wait: 2200 })
    await shoot(preview('detail', dark), 560, 760, `assets/comments-${theme}.png`, { act: showComments, settle: showComments })
    await shoot(preview('detail', dark), 560, 760, `assets/mention-${theme}.png`, { act: nameInComment, actWait: 2500 })
    await shoot(preview('settings', dark), 560, 760, `assets/settings-${theme}.png`)
    await shoot(preview('ai', dark), 560, 760, `assets/ai-${theme}.png`, { act: openThread })
    await shoot(preview('home', dark), 560, 960, `assets/batch-${theme}.png`, { act: openBatch, actWait: 3000 })
    await shoot(preview('home', dark), 560, 1040, `assets/pull-request-${theme}.png`, { act: openPullRequest, actWait: 3000 })
    await shoot(`${preview('ai', dark)}&approval`, 560, 760, `assets/ai-approval-${theme}.png`, { act: askForChange, actWait: 3000 })
  }
  for (const kind of ['cover', 'home', 'batch', 'detail', 'comments', 'pull-request', 'ai']) {
    await shoot(`${base}/store/compose.html?kind=${kind}&t=${Date.now()}`, 1600, 1000, `assets/store/${kind}.png`, { wait: 1200 })
  }
} finally {
  orca('tab', 'close', '--page', page)
}
