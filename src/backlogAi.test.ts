// The page script of src/backlogAi.ts, run here against a stubbed fetch: no browser, no Backlog.
import { afterEach, assert, test } from 'orca/testing'
import { askExpression, decideExpression, promptsExpression, toPrompts, failureMessage, getExpression, readFetched, readResult, readStatus, STATUS_EXPRESSION, stillLoading, toHistory, toTurns } from './backlogAi'

const realFetch = globalThis.fetch
const g = globalThis as unknown as { document?: unknown }
afterEach(() => {
  globalThis.fetch = realFetch
  delete g.document
})

/** Server-sent events as the web chat streams them. */
const sse = (...events: unknown[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n'

/** Runs the page script with `fetch` answering `response`; returns what it sent and resolved to. */
async function run(response: () => Response, question = 'Find the login bugs', threadId: string | null = null) {
  g.document = { documentElement: { lang: 'ja' } }
  const sent: { url: string; init: RequestInit }[] = []
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    sent.push({ url: String(url), init: init! })
    return response()
  }) as typeof fetch
  const json = await (0, eval)(askExpression(question, threadId))
  return { sent, result: readResult(json) }
}

test('asks the web chat and puts the streamed answer together', async () => {
  const { sent, result } = await run(() =>
    new Response(
      sse(
        { threadId: 'th-1', runId: 'r' },
        { type: 'start', payload: {} },
        { type: 'tool-call', payload: { toolName: 'search-issues-tool' } },
        { type: 'tool-call', payload: { toolName: 'search-issues-tool' } },
        { type: 'text-delta', payload: { text: 'Two issues: ' } },
        { type: 'text-delta', payload: { text: 'APP-1, APP-2.' } },
        { type: 'finish', payload: { messages: ['the whole conversation again'] } }
      ),
      { status: 200, headers: { 'content-type': 'text/plain; charset=UTF-8' } }
    )
  )
  assert.deepEqual(result, { ok: true, threadId: 'th-1', text: 'Two issues: APP-1, APP-2.', tools: ['search-issues-tool'], approvals: [], failed: null })
  assert.equal(sent[0]!.url, '/ai/agents/ai-assistant/stream')
  assert.equal(sent[0]!.init.method, 'POST')
  assert.equal(sent[0]!.init.credentials, 'same-origin')
  assert.deepEqual(JSON.parse(String(sent[0]!.init.body)), {
    messages: [{ role: 'user', content: 'Find the login bugs' }],
    requestContext: { lang: 'ja' }
  })
})

test('a follow-up stays in the thread; a proposed change is reported, not made', async () => {
  const { sent, result } = await run(
    () => new Response(sse({ type: 'tool-call-approval', runId: 'r1', payload: { toolCallId: 'c1', toolName: 'add-issue-tool', args: { summary: 'Fix login' } } }, { type: 'text-delta', payload: { text: 'Shall I?' } })),
    'Make an issue for it',
    'th-1'
  )
  assert.deepEqual(JSON.parse(String(sent[0]!.init.body)).memory, { thread: { id: 'th-1' } })
  assert.equal(result.ok && result.threadId, 'th-1')
  assert.deepEqual(result.ok && result.approvals, [{ toolCallId: 'c1', runId: 'r1', tool: 'add-issue-tool', args: { summary: 'Fix login' } }])
})

test('approving or declining a change goes on with its run; one that is over, or that failed, is told', async () => {
  g.document = { documentElement: { lang: 'ja' } }
  const sent: { url: string; body: unknown }[] = []
  let response = () => new Response(sse({ type: 'tool-result', payload: { toolCallId: 'c1', toolName: 'add-issue-tool', result: { key: 'APP-9' } } }, { type: 'text-delta', payload: { text: 'Added APP-9.' } }))
  globalThis.fetch = (async (url: string, init: RequestInit) => (sent.push({ url, body: JSON.parse(String(init.body)) }), response())) as unknown as typeof fetch
  const decide = async (approved: boolean) => readResult(await (0, eval)(decideExpression({ runId: 'r1', toolCallId: 'c1' }, approved)))
  const yes = await decide(true)
  assert.ok(yes.ok && yes.text === 'Added APP-9.' && yes.failed === null && !yes.approvals.length)
  assert.deepEqual(sent[0], { url: '/ai/agents/ai-assistant/approve-tool-call', body: { runId: 'r1', toolCallId: 'c1' } })
  response = () => new Response(sse({ type: 'text-delta', payload: { text: 'Left as it is.' } }))
  await decide(false)
  assert.equal(sent[1]!.url, '/ai/agents/ai-assistant/decline-tool-call')
  response = () => new Response(sse({ type: 'tool-error', payload: { toolCallId: 'c1', error: { message: 'No permission' } } }))
  const refused = await decide(true)
  assert.equal(refused.ok && refused.failed, 'No permission')
  response = () => new Response('{"error":"Workflow Run Not Found"}', { status: 404 })
  const gone = await decide(true)
  assert.ok(!gone.ok && gone.reason === 'gone')
  assert.match(failureMessage(gone as never, 'x'), /no longer waiting/)
})

test('a kept chat still shows the change it waits on: decidable with its run, else only on the web', () => {
  const thread = (last: object) => toTurns({ status: 200, json: { messages: [{ role: 'assistant', ...last }, { role: 'user', parts: [{ type: 'text', text: 'Add it' }] }] } }).turns[0]!.answer.approvals
  const part = { type: 'tool-add-issue-tool', toolCallId: 'c1', state: 'input-available', input: { summary: 'S' } }
  assert.deepEqual(thread({ parts: [part] }), [{ toolCallId: 'c1', runId: null, tool: 'add-issue-tool', args: { summary: 'S' } }])
  const kept = { pendingToolApprovals: { x: { toolCallId: 'c1', runId: 'r1', toolName: 'add-issue-tool', args: { summary: 'S' } } } }
  assert.deepEqual(thread({ parts: [part], metadata: kept }), [{ toolCallId: 'c1', runId: 'r1', tool: 'add-issue-tool', args: { summary: 'S' } }])
  assert.deepEqual(thread({ parts: [{ ...part, state: 'output-available' }] }), [])
})

test('saved prompts: a change, then the list; a refused change is not followed by a read', async () => {
  const calls: string[] = []
  let ok = true
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push(`${init.method} ${url} ${init.body ?? ''}`.trim())
    if (init.method === 'DELETE') return new Response(null, { status: 204 })
    if (init.method !== 'GET') return new Response(ok ? '{}' : '{"message":"limit"}', { status: ok ? 201 : 409 })
    return new Response(JSON.stringify({ items: [{ id: 7, title: '', body: 'Sum up', schedule: {} }], limits: { perUserLimit: 5, titleMaxLength: 100, bodyMaxLength: 2000 } }))
  }) as unknown as typeof fetch
  const go = async (change?: Parameters<typeof promptsExpression>[0]) => readFetched(await (0, eval)(promptsExpression(change)), 2)
  const [, list] = await go({ title: 'T', body: 'B' })
  assert.deepEqual(toPrompts(list!), { items: [{ id: '7', title: '', body: 'Sum up', scheduled: true }], limits: { count: 5, title: 100, body: 2000 } })
  await go({ id: 'a/b', title: 'T', body: 'B' })
  await go({ delete: '7' })
  assert.deepEqual(calls, [
    'POST /ai/user-prompts {"title":"T","body":"B"}',
    'GET /ai/user-prompts',
    'PATCH /ai/user-prompts/a%2Fb {"title":"T","body":"B"}',
    'GET /ai/user-prompts',
    'DELETE /ai/user-prompts/7',
    'GET /ai/user-prompts'
  ])
  ok = false
  assert.equal((await go({ title: '', body: 'B' }))[1]!.status, 409)
  assert.equal(calls.length, 7)
})

test('a question with quotes and backticks reaches the chat as typed', async () => {
  const question = 'Why "`${x}`" and \'quotes\' </script>\nnext line'
  const { sent } = await run(() => new Response(sse({ type: 'text-delta', payload: { text: 'ok' } })), question)
  assert.equal(JSON.parse(String(sent[0]!.init.body)).messages[0].content, question)
})

test('tells signed out, not enabled and other failures apart', async () => {
  const login = (await run(() => new Response('<html>login</html>', { status: 200, headers: { 'content-type': 'text/html' } }))).result
  assert.deepEqual(login, { ok: false, reason: 'login', status: 200 })
  assert.match(failureMessage(login as never, 'acme.backlog.com'), /Log in to acme\.backlog\.com in Orca's browser/)
  const disabled = (await run(() => new Response('no', { status: 403 }))).result
  assert.match(failureMessage(disabled as never, 'acme.backlog.com'), /Premium plan/)
  const broken = (await run(() => new Response('<html>bad</html>', { status: 400, headers: { 'content-type': 'text/html' } }))).result
  assert.equal(broken.ok === false && broken.reason, 'error')
  assert.match(failureMessage(broken as never, 'acme.backlog.com'), /HTTP 400/)
  const stopped = (await run(() => new Response(sse({ type: 'error', payload: { error: { message: 'Out of credits' } } })))).result
  assert.deepEqual(stopped, { ok: false, reason: 'error', message: 'Out of credits' })
  assert.deepEqual(readResult('not json'), { ok: false, reason: 'error', message: 'The Backlog tab gave no answer.' })
})

test('whether the space has the assistant: its API tells, else the page; a failure is not a no', async () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  let session = () => json(200, { availability: 'warning', usagePercentage: 0.98 })
  globalThis.fetch = (async () => session()) as unknown as typeof fetch
  const page = async (header: boolean, loader: boolean) => {
    g.document = { querySelector: (q: string) => (q.startsWith('header') ? header : q.includes('chat-ui-loader') ? loader : null) }
    return readStatus(await (0, eval)(STATUS_EXPRESSION))
  }
  // The API answers: whatever scripts the page has now.
  assert.equal(await page(true, true), 'available')
  assert.equal(await page(true, false), 'available')
  assert.equal(await page(false, false), 'signedOut')
  session = () => json(403, {})
  assert.equal(await page(true, true), 'unavailable')
  // That path is gone: the loader tells.
  session = () => json(404, {})
  assert.equal(await page(true, true), 'available')
  assert.equal(await page(true, false), 'unavailable')
  session = () => json(500, {})
  assert.equal(await page(true, true), 'available')
  assert.equal(await page(true, false), 'unknown')
  assert.equal(readStatus('nonsense'), 'unknown')
  // The page is still open but its login ran out: Backlog redirects to the sign-in.
  session = () => ({ type: 'opaqueredirect', status: 0, ok: false, headers: new Headers() }) as Response
  assert.equal(await page(true, true), 'signedOut')
  g.document = { documentElement: { lang: 'en' } }
  assert.deepEqual(readFetched(await (0, eval)(getExpression(['/x'])), 1), [{ status: 401, json: null }])
  assert.deepEqual((await run(session)).result, { ok: false, reason: 'login', status: 0 })
  g.document = { readyState: 'loading' }
  assert.ok(stillLoading(await (0, eval)(STATUS_EXPRESSION)))
  assert.equal(readStatus('nonsense'), 'unknown')
})

test('reads the chat history and a chat as Backlog keeps them', async () => {
  g.document = { documentElement: { lang: 'en' } }
  const seen: string[] = []
  globalThis.fetch = (async (url: string) => {
    seen.push(url)
    return url.includes('threads?')
      ? new Response(JSON.stringify([
          { id: 'a', title: 'Older', updatedAt: '2026-11-01T00:00:00Z' },
          { id: 'b', title: '', updatedAt: '2026-11-20T00:00:00Z' }
        ]))
      : new Response(JSON.stringify({ availability: 'warning', usagePercentage: 0.9145 }))
  }) as typeof fetch
  const [threads, usage] = readFetched(await (0, eval)(getExpression(['/memory/threads?agentId=ai-assistant', '/usage/availability'])), 2)
  assert.deepEqual(seen, ['/ai/memory/threads?agentId=ai-assistant', '/ai/usage/availability'])
  assert.deepEqual(toHistory(threads!, usage!), {
    threads: [
      { id: 'b', title: 'New chat', updated: Date.parse('2026-11-20T00:00:00Z') },
      { id: 'a', title: 'Older', updated: Date.parse('2026-11-01T00:00:00Z') }
    ],
    usage: { state: 'warning', percent: 91 }
  })
  // Newest first from Backlog; reasoning and step parts are not part of the answer.
  const chat = toTurns({
    status: 200,
    json: {
      messages: [
        { role: 'assistant', parts: [{ type: 'step-start' }, { type: 'reasoning', text: 'hmm' }, { type: 'tool-search-issues-tool' }, { type: 'text', text: 'Two.' }] },
        { role: 'user', parts: [{ type: 'text', text: 'How many?' }] },
        { role: 'assistant', parts: [{ type: 'text', text: 'Hi!' }] },
        { role: 'user', parts: [{ type: 'text', text: 'hello' }] }
      ],
      pagination: { hasMore: true }
    }
  })
  assert.deepEqual(chat.turns.map((t) => [t.question, t.answer.text, t.answer.tools]), [
    ['hello', 'Hi!', []],
    ['How many?', 'Two.', ['search-issues-tool']]
  ])
  assert.equal(chat.more, true)
  assert.deepEqual(readFetched('broken', 2), [{ status: 0, json: null }, { status: 0, json: null }])
})
