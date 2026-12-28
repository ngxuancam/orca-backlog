// Backlog AI Assistant from the panel. It has no public API: its web chat (a Mastra agent named
// `ai-assistant`) streams answers from the space's own `/ai/agents/ai-assistant/stream`, signed in
// by the web login's cookies. The worker runs that request inside a tab of Orca's browser on the
// space (`orca eval`), so the session stays in the browser; the plugin never sees a cookie.
//
// Unofficial: Nulab can change it with any release of their web app. Everything here fails with a
// message that says so, and the chat stays usable on the web.

import type { AiAnswer, AiApproval, AiPrompts } from './protocol'

export const AI_AGENT = 'ai-assistant'

/** Whether the space has the assistant, as the panel shows it. */
export type AiStatus = 'available' | 'unavailable' | 'signedOut' | 'unknown'

/**
 * A browser expression that tells, from a page of the space, whether this user can use the
 * assistant. The chat's own API is asked first, since the page's scripts move between releases (the
 * loader went from /ai/assets/ai-agent/ to /ai/assistant/ in December 2026): it answers the credit
 * state to who has the assistant. Else the page tells: it loads the chat (`chat-ui-loader.js`,
 * wherever it is) only for them, and shows an "Upgrade" button to the others, so a button alone
 * proves nothing. No Backlog header, or an API that redirects: signed out (a page kept open outlives
 * its login). `loading`: read it again in a moment.
 */
export const STATUS_EXPRESSION = `(async () => {
  if (document.readyState && document.readyState !== 'complete') return JSON.stringify({ state: 'loading' })
  if (!document.querySelector('header.global-header')) return JSON.stringify({ state: 'signedOut' })
  let status = 0
  try {
    const res = await fetch('/ai/usage/availability', { credentials: 'same-origin', redirect: 'manual' })
    status = res.status
    const html = (res.headers.get('content-type') || '').includes('text/html')
    if (res.type === 'opaqueredirect' || status === 401 || (res.ok && html)) return JSON.stringify({ state: 'signedOut' })
    if (res.ok && typeof (await res.json()).availability === 'string') return JSON.stringify({ state: 'available' })
  } catch {}
  const loader = !!document.querySelector('script[src*="chat-ui-loader"]')
  // The API failed (not a refusal): that says nothing about the plan.
  if (!loader && status !== 403 && status !== 404) return JSON.stringify({ state: 'unknown', status })
  return JSON.stringify({ state: loader && status !== 403 ? 'available' : 'unavailable' })
})()`

/** The page was still loading when `STATUS_EXPRESSION` read it. */
export const stillLoading = (json: unknown): boolean => String(json) === '{"state":"loading"}'

/** Nulab's own sign-in, where a signed-out tab of a space lands. */
export function onSignIn(url: string): boolean {
  try {
    return new URL(url).hostname === 'apps.nulab.com'
  } catch {
    return false
  }
}

export function readStatus(json: unknown): AiStatus {
  try {
    const state = (JSON.parse(String(json)) as { state?: unknown }).state
    return state === 'available' || state === 'unavailable' || state === 'signedOut' ? state : 'unknown'
  } catch {
    return 'unknown'
  }
}

/** What the page script returns: an answer, or why there is none. */
export type AiResult =
  | ({ ok: true; failed: string | null } & AiAnswer)
  | { ok: false; reason: 'login' | 'disabled' | 'gone' | 'error'; status?: number; message?: string }

/**
 * A browser expression (run with `orca eval` in a tab of the space) that POSTs to the assistant and
 * resolves to the JSON of an `AiResult`. Only the answer travels back, not the raw stream (whose
 * last events repeat the whole conversation).
 */
function streamExpression(action: string, body: Record<string, unknown>, threadId: string | null, deciding: string | null): string {
  const input = JSON.stringify({ path: `/ai/agents/${AI_AGENT}/${action}`, body, threadId, deciding })
  return `(async (input) => {
  // Sent to Nulab's sign-in: its answers would say nothing about the assistant.
  if (globalThis.location && location.hostname === 'apps.nulab.com') return JSON.stringify({ ok: false, reason: 'login' })
  const lang = (document.documentElement.lang || navigator.language || 'en').slice(0, 2)
  const body = input.deciding ? input.body : { ...input.body, requestContext: { lang } }
  let res
  try {
    res = await fetch(input.path, {
      method: 'POST',
      credentials: 'same-origin',
      redirect: 'manual',
      headers: { 'content-type': 'application/json', 'x-backlog-user-language': lang },
      body: JSON.stringify(body)
    })
  } catch (e) {
    return JSON.stringify({ ok: false, reason: 'error', message: String(e && e.message || e) })
  }
  const type = res.headers.get('content-type') || ''
  // Signed out: a 401, the login page in place of the stream, or a redirect to it (to another
  // domain, so following it would fail as a network error).
  if (res.status === 401 || res.type === 'opaqueredirect' || (res.ok && type.includes('text/html'))) return JSON.stringify({ ok: false, reason: 'login', status: res.status })
  // The paused run is over: decided elsewhere, or too old.
  if (input.deciding && (res.status === 404 || res.status === 409)) return JSON.stringify({ ok: false, reason: 'gone', status: res.status })
  if (!input.deciding && (res.status === 403 || res.status === 404)) return JSON.stringify({ ok: false, reason: 'disabled', status: res.status })
  const raw = await res.text()
  if (!res.ok) return JSON.stringify({ ok: false, reason: 'error', status: res.status, message: raw.slice(0, 300) })
  let threadId = input.threadId || null, text = '', error = null, failed = null, approvals = []
  const tools = []
  for (const line of raw.split('\\n')) {
    if (!line.startsWith('data:')) continue
    let c
    try { c = JSON.parse(line.slice(5)) } catch { continue }
    const p = c.payload || {}
    if (c.threadId) threadId = c.threadId
    if (c.type === 'text-delta') text += p.text || ''
    else if (c.type === 'tool-call' && p.toolName && !tools.includes(p.toolName)) tools.push(p.toolName)
    else if (c.type === 'tool-call-approval') {
      approvals = approvals.filter((a) => a.toolCallId !== p.toolCallId)
      approvals.push({ toolCallId: p.toolCallId || '', runId: c.runId || null, tool: p.toolName || 'a change', args: p.args || {} })
    } else if (c.type === 'tool-result' || c.type === 'tool-error') {
      approvals = approvals.filter((a) => a.toolCallId !== p.toolCallId)
      if (p.toolCallId === input.deciding && (c.type === 'tool-error' || p.isError)) {
        const why = p.error || p.result
        failed = String((why && why.message) || (typeof why === 'string' && why) || 'Backlog refused the change.').slice(0, 500)
      }
    } else if (c.type === 'error') error = (p.error && p.error.message) || p.message || 'The assistant stopped with an error.'
  }
  // After a decision the change may already be made: what is known still goes back.
  if (!text && error && !input.deciding) return JSON.stringify({ ok: false, reason: 'error', message: error })
  return JSON.stringify({ ok: true, threadId, text, tools, approvals, failed: failed || (input.deciding && !text ? error : null) })
})(${input})`
}

/** Asks one question, in a thread or a new one. */
export function askExpression(question: string, threadId: string | null): string {
  const body = { messages: [{ role: 'user', content: question }], ...(threadId ? { memory: { thread: { id: threadId } } } : {}) }
  return streamExpression('stream', body, threadId, null)
}

/** Says yes or no to a proposed change; the paused run then goes on, and its answer comes back. */
export function decideExpression(approval: { runId: string; toolCallId: string }, approved: boolean): string {
  const { runId, toolCallId } = approval
  return streamExpression(approved ? 'approve-tool-call' : 'decline-tool-call', { runId, toolCallId }, null, toolCallId)
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

function readApprovals(list: unknown): AiApproval[] {
  return (Array.isArray(list) ? list : []).flatMap((a): AiApproval[] =>
    isObject(a) && typeof a.tool === 'string'
      ? [
          {
            toolCallId: typeof a.toolCallId === 'string' ? a.toolCallId : '',
            // Both ids are needed to decide here.
            runId: typeof a.runId === 'string' && a.runId && a.toolCallId ? a.runId : null,
            tool: a.tool,
            args: isObject(a.args) ? a.args : {}
          }
        ]
      : []
  )
}

/** The page script's JSON, checked: anything else means the web app changed under us. */
export function readResult(json: unknown): AiResult {
  let value: unknown = json
  if (typeof json === 'string') {
    try {
      value = JSON.parse(json)
    } catch {
      return { ok: false, reason: 'error', message: 'The Backlog tab gave no answer.' }
    }
  }
  const r = value as Partial<AiResult> | null
  if (!r || typeof r !== 'object' || typeof r.ok !== 'boolean') return { ok: false, reason: 'error', message: 'The Backlog tab gave no answer.' }
  if (!r.ok) return r as AiResult
  const a = r as Partial<AiAnswer>
  return {
    ok: true,
    threadId: typeof a.threadId === 'string' ? a.threadId : null,
    text: typeof a.text === 'string' ? a.text : '',
    tools: Array.isArray(a.tools) ? a.tools.filter((t): t is string => typeof t === 'string') : [],
    approvals: readApprovals(a.approvals),
    failed: typeof (r as { failed?: unknown }).failed === 'string' ? (r as { failed: string }).failed : null
  }
}

/** Why a question got no answer, for the panel. */
export function failureMessage(r: Exclude<AiResult, { ok: true }>, space: string): string {
  if (r.reason === 'login') return `Log in to ${space} in Orca's browser (the tab that just opened), then ask again.`
  if (r.reason === 'disabled') {
    return 'The Backlog AI Assistant is not available here: it needs the Premium plan or higher, turned on by a space administrator.'
  }
  if (r.reason === 'gone') return 'This change is no longer waiting: it was decided elsewhere, or it is too old. Ask again if you still need it.'
  const detail = [r.status ? `HTTP ${r.status}` : '', r.message ?? ''].filter(Boolean).join(': ')
  return `Backlog AI did not answer${detail ? ` (${detail})` : ''}. Its web chat may have changed; it still works on the web.`
}

// --- Chat history ------------------------------------------------------------------------------

/**
 * A browser expression that GETs paths under the chat's `/ai` and resolves to the JSON of
 * `{ status, json }[]`, one per path. Reading what came back is left to `toHistory` / `toTurns`,
 * which run in the worker and are tested there.
 */
export function getExpression(paths: string[]): string {
  return `(async (paths) => JSON.stringify(await Promise.all(paths.map(async (path) => {
  try {
    const res = await fetch('/ai' + path, { credentials: 'same-origin', redirect: 'manual', headers: { 'x-backlog-user-language': (document.documentElement.lang || 'en').slice(0, 2) } })
    const type = res.headers.get('content-type') || ''
    if (res.status === 401 || res.type === 'opaqueredirect' || (res.ok && type.includes('text/html'))) return { status: 401, json: null }
    let json = null
    try { json = await res.json() } catch {}
    return { status: res.status, json }
  } catch (e) {
    return { status: 0, json: null }
  }
}))))(${JSON.stringify(paths)})`
}

export type Fetched = { status: number; json: unknown }

export function readFetched(json: unknown, count: number): Fetched[] {
  try {
    const list = JSON.parse(String(json)) as Fetched[]
    if (Array.isArray(list) && list.length === count) return list
  } catch {
    // below
  }
  return Array.from({ length: count }, () => ({ status: 0, json: null }))
}

export const threadsPath = `/memory/threads?agentId=${AI_AGENT}`
export const usagePath = '/usage/availability'
export const messagesPath = (threadId: string, perPage = 40) =>
  `/memory/threads/${encodeURIComponent(threadId)}/messages?agentId=${AI_AGENT}&page=0&perPage=${perPage}`

export type AiThread = { id: string; title: string; updated: number }
/** `warning`: most of the month's credits are used; `unavailable`: none are left. */
export type AiUsage = { state: string; percent: number | null }

/** The threads, newest first, as the web's history lists them. */
export function toHistory(threads: Fetched, usage: Fetched): { threads: AiThread[]; usage: AiUsage | null } {
  const raw = threads.json as { threads?: unknown } | unknown[] | null
  const list = (Array.isArray(raw) ? raw : Array.isArray((raw as { threads?: unknown })?.threads) ? (raw as { threads: unknown[] }).threads : []) as {
    id?: unknown
    title?: unknown
    updatedAt?: unknown
  }[]
  const out = list
    .filter((t) => typeof t.id === 'string')
    .map((t) => ({
      id: t.id as string,
      title: typeof t.title === 'string' && t.title.trim() ? t.title : 'New chat',
      updated: Date.parse(String(t.updatedAt)) || 0
    }))
    .sort((a, b) => b.updated - a.updated)
  const u = usage.json as { availability?: unknown; usagePercentage?: unknown } | null
  return {
    threads: out,
    usage:
      usage.status === 200 && u && typeof u.availability === 'string'
        ? { state: u.availability, percent: typeof u.usagePercentage === 'number' ? Math.round(u.usagePercentage * 100) : null }
        : null
  }
}

type Part = { type?: unknown; text?: unknown }
type Message = { role?: unknown; parts?: unknown; content?: unknown; metadata?: unknown }

const textOf = (m: Message) =>
  Array.isArray(m.parts)
    ? (m.parts as Part[])
        .filter((p) => p.type === 'text' && typeof p.text === 'string')
        .map((p) => p.text as string)
        .join('')
    : typeof m.content === 'string'
      ? m.content
      : ''

const toolsOf = (m: Message) =>
  Array.isArray(m.parts)
    ? (m.parts as Part[]).flatMap((p) => (typeof p.type === 'string' && p.type.startsWith('tool-') ? [p.type.slice(5)] : []))
    : []

/** The changes a kept message still waits on: only the thread's newest message can have any. */
function waitingOf(m: Message): AiApproval[] {
  const kept = isObject(m.metadata) && isObject(m.metadata.pendingToolApprovals) ? Object.values(m.metadata.pendingToolApprovals).filter(isObject) : []
  const found = kept.map((k) => ({ ...k, tool: k.toolName }))
  // Without its run, it can only be decided on the web.
  const parts = (Array.isArray(m.parts) ? (m.parts as Record<string, unknown>[]) : []).filter(
    (p) =>
      typeof p.type === 'string' &&
      p.type.startsWith('tool-') &&
      (p.state === 'input-available' || p.state === 'approval-requested') &&
      !kept.some((k) => k.toolCallId === p.toolCallId)
  )
  return readApprovals([...found, ...parts.map((p) => ({ toolCallId: p.toolCallId, tool: String(p.type).slice(5), args: p.input }))])
}

/**
 * A thread's messages (Backlog gives the newest first) as question-and-answer turns, oldest first.
 * `more`: older messages exist than were read.
 */
export function toTurns(fetched: Fetched): { turns: { question: string; answer: AiAnswer }[]; more: boolean } {
  const body = fetched.json as { messages?: unknown; pagination?: { hasMore?: unknown } } | null
  const messages = (Array.isArray(body?.messages) ? [...(body!.messages as Message[])] : []).reverse()
  const turns: { question: string; answer: AiAnswer }[] = []
  for (const m of messages) {
    if (m.role === 'user') {
      turns.push({ question: textOf(m), answer: { threadId: null, text: '', tools: [], approvals: [] } })
      continue
    }
    if (m.role !== 'assistant') continue
    if (!turns.length) turns.push({ question: '', answer: { threadId: null, text: '', tools: [], approvals: [] } })
    const answer = turns[turns.length - 1]!.answer
    const text = textOf(m)
    answer.text = [answer.text, text].filter(Boolean).join('\n\n')
    for (const tool of toolsOf(m)) if (!answer.tools.includes(tool)) answer.tools.push(tool)
    if (m === messages[messages.length - 1]) answer.approvals = waitingOf(m)
  }
  return { turns, more: body?.pagination?.hasMore === true }
}

// --- Saved prompts -----------------------------------------------------------------------------

const PROMPTS_PATH = '/ai/user-prompts'

/** A browser expression that changes a saved prompt (or nothing), then reads the list: `Fetched[]`. */
export function promptsExpression(change?: { id?: string | null; title: string; body: string } | { delete: string }): string {
  const request = !change
    ? null
    : 'delete' in change
      ? { method: 'DELETE', path: `${PROMPTS_PATH}/${encodeURIComponent(change.delete)}` }
      : {
          method: change.id ? 'PATCH' : 'POST',
          path: change.id ? `${PROMPTS_PATH}/${encodeURIComponent(change.id)}` : PROMPTS_PATH,
          body: { title: change.title, body: change.body }
        }
  return `(async (input) => {
  const call = async (method, path, body) => {
    try {
      const res = await fetch(path, { method, credentials: 'same-origin', redirect: 'manual', ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) })
      const type = res.headers.get('content-type') || ''
      if (res.status === 401 || res.type === 'opaqueredirect' || (res.ok && type.includes('text/html'))) return { status: 401, json: null }
      let json = null
      try { json = await res.json() } catch {}
      return { status: res.status, json }
    } catch { return { status: 0, json: null } }
  }
  const changed = input.request ? await call(input.request.method, input.request.path, input.request.body) : { status: 200, json: null }
  const list = changed.status >= 200 && changed.status < 300 ? await call('GET', input.list) : changed
  return JSON.stringify([changed, list])
})(${JSON.stringify({ request, list: PROMPTS_PATH })})`
}

export function toPrompts(fetched: Fetched): AiPrompts {
  const raw = isObject(fetched.json) ? fetched.json : {}
  const limits = isObject(raw.limits) ? raw.limits : {}
  const limit = (v: unknown, fallback: number) => (typeof v === 'number' && v > 0 ? v : fallback)
  return {
    items: (Array.isArray(raw.items) ? raw.items : [])
      .filter(isObject)
      .filter((p) => (typeof p.id === 'string' || typeof p.id === 'number') && typeof p.body === 'string')
      .map((p) => ({ id: String(p.id), title: typeof p.title === 'string' ? p.title : '', body: p.body as string, scheduled: !!p.schedule })),
    limits: { count: limit(limits.perUserLimit, 5), title: limit(limits.titleMaxLength, 100), body: limit(limits.bodyMaxLength, 2000) }
  }
}
