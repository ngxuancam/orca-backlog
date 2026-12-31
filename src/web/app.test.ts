// The web panel's logic (src/web/app.ts) in Node, against a fake host: no DOM, no Backlog.
import { assert, test } from 'orca/testing'
import { App, skillsFor, tokenAt, changesOf, textOn, columnsOf, COLUMNS, issueFilterOf, DEFAULT_FILTERS, STORAGE_KEY, type Host } from './app.js'
import type { IssueDetail, IssueRow } from '../protocol.js'

const row = (key: string): IssueRow => ({
  key,
  summary: `Summary ${key}`,
  status: 'Open',
  statusId: 1,
  priority: 'Normal',
  type: 'Task',
  typeColor: '#a1af2f',
  due: null,
  updated: 0,
  assignee: null,
  createdUser: null,
  updatedUser: null,
  created: 0,
  startDate: null,
  category: '',
  milestone: '',
  version: '',
  resolution: '',
  estimatedHours: null,
  actualHours: null
})

const fields = {
  summary: 'Fix login',
  description: 'It breaks',
  statusId: '1',
  resolutionId: '',
  assigneeId: '',
  priorityId: '3',
  issueTypeId: '1',
  categoryIds: [],
  milestoneIds: [],
  versionIds: [],
  startDate: '',
  dueDate: '',
  estimatedHours: '',
  actualHours: ''
}
const detail = { ...row('APP-1'), fields, projectId: 10, pullRequests: [], links: [], attachments: [], comments: [] } as unknown as IssueDetail

const session = { session: { accountId: 'a', space: 'acme.backlog.com', me: { id: 7, name: 'Me', userId: 'me' } }, accounts: [{ id: 'a', space: 'acme.backlog.com', name: 'Me' }], orcaProject: null }

/** A host whose requests answer from `handlers` and are recorded. */
function fakeHost(handlers: Record<string, (input: any) => unknown> = {}, stored: Record<string, unknown> = {}) {
  const calls: [string, any][] = []
  const host: Host = {
    request: async (name, input) => {
      calls.push([name, input])
      const handler = handlers[name]
      if (!handler) return name === 'issues.list' ? { issues: [], total: 0 } : name === 'issues.count' ? { count: 0 } : name === 'pullRequests.mine' || name === 'runs.get' ? [] : {}
      return handler(input)
    },
    openExternal: async () => ({ opened: true }),
    storageGet: async (key) => stored[key] ?? null,
    storageSet: async (key, value) => void (stored[key] = value)
  }
  return { host, calls, stored, of: (name: string) => calls.filter(([n]) => n === name).map(([, input]) => input) }
}
const settle = () => new Promise((r) => setTimeout(r, 5))

test('starts where the person left off, then signs in', async () => {
  const fake = fakeHost({ 'auth.status': () => session }, { [STORAGE_KEY]: { screen: 'issues', filters: { projectId: '10' }, junk: 1 } })
  const app = new App(fake.host)
  await app.start()
  await settle()
  assert.equal(app.state.screen, 'issues')
  // A partial saved filter fills in from the defaults; unknown keys are not taken.
  assert.equal(app.state.filters.projectId, '10')
  assert.equal(app.state.filters.status, DEFAULT_FILTERS.status)
  assert.equal((app.state as unknown as Record<string, unknown>).junk, undefined)
  assert.equal(app.state.session?.space, 'acme.backlog.com')
  assert.deepEqual(fake.of('issues.list')[0], { ...issueFilterOf(app.state.filters), sort: 'updated', order: 'desc', offset: 0 })
})

test("signed out, other apps' configs are read only on Import from another app, then the picked key is used", async () => {
  const signedOut = { session: null, accounts: [], orcaProject: null }
  const found = [
    { id: 'c1', space: 'nope.backlog.com', app: 'Claude Code', file: '~/.claude.json', keyHint: '…bad1', saved: false },
    { id: 'c2', space: 'acme.backlog.com', app: 'Cursor', file: '~/.cursor/mcp.json', keyHint: '…9f2c', saved: false }
  ]
  const fake = fakeHost({
    'auth.status': () => signedOut,
    'credentials.found': () => found,
    'credentials.use': (input: { id: string }) => {
      if (input.id === 'c1') throw new Error('Backlog 401: Authentication failure')
      return session
    }
  })
  const app = new App(fake.host)
  // Read through a call: TypeScript keeps `app.state.x` as the null an earlier assert proved.
  const state = () => app.state
  await app.start()
  await settle()
  assert.equal(app.state.session, null)
  assert.equal(app.state.found, null)
  assert.deepEqual(fake.of('credentials.found'), [], 'nothing is read on its own')
  // Opening Settings reads nothing either.
  app.openSettings()
  await settle()
  assert.deepEqual(fake.of('credentials.found'), [])
  // The person presses Import from another app: each key with its app, file and space.
  await app.loadFound()
  assert.equal(fake.of('credentials.found').length, 1)
  assert.deepEqual(app.state.found, found)
  // A key that fails stays listed with why; the one picked next signs in and the list closes.
  await app.useFound('c1')
  assert.equal(app.state.session, null)
  const { found: left } = state()
  assert.equal(Array.isArray(left) && left[0]!.error, 'Backlog 401: Authentication failure')
  await app.useFound('c2')
  assert.deepEqual(fake.of('credentials.use'), [{ id: 'c1' }, { id: 'c2' }])
  assert.equal(state().session?.space, 'acme.backlog.com')
  assert.equal(app.state.found, null)
  assert.equal(fake.of('credentials.found').length, 1)
})

test('a list pages on, sorts by Backlog keys and drops answers that came too late', async () => {
  let slow: ((v: unknown) => void) | null = null
  const fake = fakeHost({
    'issues.list': (q) =>
      q.offset ? { issues: [row('APP-3')], total: 3 } : q.sort === 'dueDate' ? new Promise((r) => (slow = r)) : { issues: [row('APP-1'), row('APP-2')], total: 3 }
  })
  const app = new App(fake.host)
  await app.loadIssues()
  await app.loadIssues(true)
  assert.deepEqual(app.state.issueList.rows.map((r) => r.key), ['APP-1', 'APP-2', 'APP-3'])
  assert.equal(fake.of('issues.list')[1].offset, 2)
  // A sort the person changed again before it answered never overwrites the newer list.
  app.setFilter({ sort: { column: 'due', direction: 'asc' } })
  app.setFilter({ sort: { column: 'key', direction: 'asc' } })
  await settle()
  slow!({ issues: [row('OLD-1')], total: 1 })
  await settle()
  assert.deepEqual(app.state.issueList.rows.map((r) => r.key), ['APP-1', 'APP-2'])
  assert.equal(fake.of('issues.list').at(-1).sort, 'created')
})

test('another project resets the filters that belong to one project', async () => {
  const fake = fakeHost()
  const app = new App(fake.host)
  app.setFilter({ projectId: '10', categoryId: '30', status: '2', createdUserId: '7' })
  app.setFilter({ projectId: '11' })
  assert.equal(app.state.filters.categoryId, 'all')
  assert.equal(app.state.filters.status, 'notClosed')
  // Not tied to a project: kept.
  assert.equal(app.state.filters.createdUserId, '7')
  assert.equal(fake.of('meta.get').length, 2)
})

test('columns: Key always shows; widths are dragged, kept per table and reset', () => {
  const app = new App(fakeHost().host)
  const defaults = ['key', 'summary', 'status']
  app.toggleColumn('issues', defaults, 'key', false)
  app.toggleColumn('issues', defaults, 'due', true)
  assert.deepEqual(columnsOf(app.state, 'issues', defaults), ['key', 'summary', 'status', 'due'])
  app.setWidth('issues', 'summary', 12)
  assert.equal(app.state.widths.issues!.summary, 48, 'never narrower than a readable column')
  app.setWidth('issues', 'summary', 333.6)
  assert.equal(app.state.widths.issues!.summary, 334)
  assert.equal(app.state.widths.home, undefined)
  app.resetColumns('issues')
  assert.deepEqual(columnsOf(app.state, 'issues', defaults), defaults)
  assert.equal(app.state.widths.issues, undefined)
  assert.equal(COLUMNS.summary!.sortable, true)
})

test('saving sends only what changed, with the comment and files; the header part keeps its own edits', async () => {
  const fake = fakeHost({
    'issue.get': () => detail,
    'issue.update': (input) => ({ ...detail, fields: { ...fields, ...input.changes } }),
    'files.put': (input) => ({ id: 'f1', name: input.name, size: 3, kind: 'image' })
  })
  const app = new App(fake.host)
  await app.openIssue('APP-1')
  app.editFields({ statusId: '2', summary: 'Fix the login' })
  app.editComment('On it')
  await app.putFiles(detail, [{ name: 'paste.png', data: 'AAAA' }])
  assert.deepEqual(changesOf(detail.fields, app.state.editing!, 'fields'), { statusId: '2', comment: 'On it', files: ['f1'] })
  await app.saveIssue(detail, 'fields')
  assert.deepEqual(fake.of('issue.update')[0], { key: 'APP-1', changes: { statusId: '2', comment: 'On it', files: ['f1'] } })
  // The summary was edited in the header, not saved with the fields: it stays as typed.
  assert.equal(app.state.editing!.fields.summary, 'Fix the login')
  assert.equal(app.state.editing!.comment, '')
  assert.deepEqual(app.state.editing!.files, [])
  assert.match(app.state.notice!.text, /Saved 1 field, comment added, 1 file attached/)
})

test('Backlog AI: a question joins the chat; a failure puts it back in the box', async () => {
  let fail = false
  const fake = fakeHost({
    'ai.ask': (input) => (fail ? Promise.reject(new Error('Log in first')) : { threadId: 't1', text: `Re: ${input.question}`, tools: [], approvals: [] }),
    'ai.history': () => ({ threads: [{ id: 't1', title: 'Login bugs', updated: 1 }], usage: null })
  })
  const app = new App(fake.host)
  app.set({ aiDraft: 'Which bugs?' })
  await app.askAi()
  assert.equal(app.state.aiChat.threadId, 't1')
  assert.deepEqual(app.state.aiChat.turns.map((t) => t.answer.text), ['Re: Which bugs?'])
  fail = true
  app.set({ aiDraft: 'Again' })
  await app.askAi()
  assert.equal(app.state.aiDraft, 'Again')
  assert.equal(app.state.notice?.text, 'Log in first')
  assert.deepEqual(fake.of('ai.ask')[1], { question: 'Again', threadId: 't1' })
  // Summarize on an issue starts a new chat with its question.
  fail = false
  app.askAiAbout('Summarize APP-1')
  await settle()
  assert.equal(app.state.screen, 'ai')
  assert.deepEqual(fake.of('ai.ask').at(-1), { question: 'Summarize APP-1', threadId: null })
})

test('an inline image is fetched once, and again after a failure', async () => {
  let n = 0
  const fake = fakeHost({ 'attachment.data': () => (++n === 1 ? Promise.reject(new Error('timeout')) : { mime: 'image/png', data: 'AAAA', next: null }) })
  const app = new App(fake.host)
  await assert.rejects(app.imageUrl('APP-1', 5), /timeout/)
  await settle()
  assert.equal(await app.imageUrl('APP-1', 5), 'data:image/png;base64,AAAA')
  assert.equal(await app.imageUrl('APP-1', 5), 'data:image/png;base64,AAAA')
  assert.equal(fake.of('attachment.data').length, 2)
})

test('where the person was is saved for the next start', async () => {
  const fake = fakeHost()
  const app = new App(fake.host)
  app.set({ screen: 'settings', detailTab: 'links' })
  await new Promise((r) => setTimeout(r, 350))
  const saved = fake.stored[STORAGE_KEY] as Record<string, unknown>
  assert.equal(saved.screen, 'settings')
  assert.equal(saved.detailTab, 'links')
  // Loaded data is not saved.
  assert.equal(saved.issueList, undefined)
})

test('labels in Backlog colours keep readable text: dark on light colours, white on dark ones', () => {
  // Yellow, light green, light blue, orange: dark text.
  for (const light of ['#f8d34f', '#a8d66f', '#8fd3f0', '#f5a623']) assert.equal(textOn(light), '#1f2328', light)
  // Dark red, grey, Backlog's blue: white text.
  for (const dark of ['#a1253f', '#666665', '#4488c5']) assert.equal(textOn(dark), '#fff', dark)
  assert.equal(textOn(null), '#fff')
  assert.equal(textOn('not a colour'), '#fff')
})

/** Dialogs that answer as told and record what they were asked. */
function answering(confirms: boolean[], pick?: { id: number | null; name: string }) {
  const asked: string[] = []
  return {
    asked,
    dialogs: {
      confirm: async (o: { title: string }) => (asked.push(o.title), confirms.shift() ?? false),
      pickMember: async (o: { title: string }) => (asked.push(o.title), pick)
    }
  }
}

test('assigning an issue offers its open pull requests too; No leaves them', async () => {
  const pr = { key: '5-1', number: 1, summary: 'Fix', repo: 'web', branch: 'b', base: 'main', status: 'Open', statusId: 1, author: null, updated: 0, url: '', projectId: 10, assigneeId: 2 }
  const merged = { ...pr, key: '5-2', number: 2, statusId: 3 }
  const fake = fakeHost({ 'issue.update': () => ({ ...detail, pullRequests: [pr, merged] }) })
  let ask = answering([true], { id: 3, name: 'Mina' })
  const app = new App(fake.host, ask.dialogs)
  await app.assignIssue({ key: 'APP-1', projectId: 10, assigneeId: 1 })
  assert.deepEqual(fake.of('issue.update')[0], { key: 'APP-1', changes: { assigneeId: '3' } })
  // Only the open one is offered.
  assert.deepEqual(ask.asked, ['Assign APP-1 to', 'Assign its pull request too?'])
  assert.deepEqual(fake.of('pullRequest.assign'), [{ key: '5-1', assigneeId: 3 }])
  // No: the pull request keeps its assignee.
  ask = answering([false], { id: 3, name: 'Mina' })
  app.dialogs = ask.dialogs
  await app.assignIssue({ key: 'APP-1', projectId: 10, assigneeId: 1 })
  assert.equal(fake.of('pullRequest.assign').length, 1)
  // Cancelled picker: nothing is sent.
  app.dialogs = answering([]).dialogs
  await app.assignIssue({ key: 'APP-1', projectId: 10, assigneeId: 1 })
  assert.equal(fake.of('issue.update').length, 2)
})

test('assigning a pull request offers the issue it links; Unassigned clears both', async () => {
  const fake = fakeHost({ 'issue.update': () => detail })
  const pr = { key: '5-1', number: 1, summary: 'Fix', repo: 'web', branch: 'b', base: 'main', status: 'Open', statusId: 1, author: null, updated: 0, url: '', projectId: 10, issueKey: 'APP-1' }
  const ask = answering([true], { id: null, name: 'Unassigned' })
  const app = new App(fake.host, ask.dialogs)
  await app.assignPullRequest(pr)
  assert.deepEqual(fake.of('pullRequest.assign'), [{ key: '5-1', assigneeId: null }])
  assert.deepEqual(ask.asked, ['Assign #1 to', 'Assign APP-1 too?'])
  assert.deepEqual(fake.of('issue.update'), [{ key: 'APP-1', changes: { assigneeId: '' } }])
})

test('every delete asks first, and No keeps things as they are', async () => {
  const fake = fakeHost({ 'account.remove': () => session, 'audit.clear': () => [], 'runs.unlink': () => [] })
  const ask = answering([false, false, false, true])
  const app = new App(fake.host, ask.dialogs)
  app.set({ accounts: session.accounts, editing: { key: 'APP-1', fields, comment: '', files: [{ id: 'f1', name: 'a.png', size: 1, kind: 'image' }] } })
  await app.removeAccount('a')
  await app.clearAudit()
  await app.linkRun('APP-1', 'w1', 'unlink')
  assert.equal(fake.of('account.remove').length + fake.of('audit.clear').length + fake.of('runs.unlink').length, 0)
  // Yes removes.
  await app.removeFile(detail, 'f1')
  assert.deepEqual(app.state.editing!.files, [])
  assert.deepEqual(fake.of('files.drop'), [{ ids: ['f1'] }])
  assert.deepEqual(ask.asked, ['Remove this account?', 'Clear the audit log?', 'Unlink this worktree from APP-1?', 'Remove this file from the comment?'])
})

test('Backlog AI: signed out of Orca’s browser, the robot opens the step to sign in and check', async () => {
  let ai = { state: 'signedOut' }
  const fake = fakeHost({ 'auth.status': () => session, 'ai.status': () => ai, 'ai.history': () => ({ threads: [], usage: null }) })
  const app = new App(fake.host)
  await app.start()
  await settle()
  assert.equal(app.state.aiStatus, 'signedOut')
  app.openAi()
  assert.equal(app.state.screen, 'ai')
  // No chats asked for while signed out.
  assert.equal(fake.of('ai.history').length, 0)
  // Signed in now: checking again loads them.
  ai = { state: 'available' }
  await app.checkAiAgain()
  await settle()
  assert.equal(app.state.aiStatus, 'available')
  assert.equal(fake.of('ai.history').length, 1)
})

test('the Update button: there while a newer release is out; the computer’s browser when Orca’s cannot open it', async () => {
  const newer = { version: '9.9.9', url: 'https://github.com/ngxuancam/orca-backlog/releases/tag/v9.9.9' }
  const fake = fakeHost({
    'update.get': () => ({ newer }),
    'update.open': () => {
      throw new Error('No active worktree')
    }
  })
  const opened: string[] = []
  fake.host.openExternal = async (url) => (opened.push(url), { opened: true })
  const app = new App(fake.host)
  assert.equal(app.state.update, null)
  await app.loadUpdate()
  assert.deepEqual(app.state.update, newer)
  await app.openUpdate()
  assert.deepEqual(opened, [newer.url])
})

test('Backlog AI: a decision joins its turn; a deletion asks first; an unclear outcome cannot be sent again', async () => {
  const change = (tool: string) => ({ toolCallId: 'c1', runId: 'r1', tool, args: {} })
  let reply: () => unknown = () => ({ threadId: null, text: 'Added APP-9.', tools: ['add-issue-tool'], approvals: [], failed: null })
  const fake = fakeHost({ 'ai.decide': () => reply() })
  const ask = answering([false, true])
  const app = new App(fake.host, ask.dialogs)
  const turnWith = (tool: string) => app.set({ aiChat: { threadId: 't', title: null, turns: [{ question: 'q', answer: { threadId: 't', text: 'Shall I?', tools: [], approvals: [change(tool)] } }] } })
  turnWith('add-issue-tool')
  await app.decideAi(change('add-issue-tool'), true)
  const turn = app.state.aiChat.turns[0]!
  assert.equal(turn.answer.text, 'Shall I?\n\nAdded APP-9.')
  assert.deepEqual([turn.answer.approvals, turn.decided], [[], [{ tool: 'add-issue-tool', approved: true, failed: null }]])
  // No to the second question sends nothing.
  turnWith('delete-document-tool')
  await app.decideAi(change('delete-document-tool'), true)
  assert.equal(fake.of('ai.decide').length, 1)
  reply = () => {
    throw new Error('No answer came back')
  }
  await app.decideAi(change('delete-document-tool'), true)
  assert.equal(app.state.aiChat.turns[0]!.answer.approvals[0]!.runId, null)
  assert.equal(app.state.aiDeciding, null)
})

test('a pull request opens over its issue; files page in; back returns to the issue', async () => {
  const pr = { key: '5-1', number: 1, summary: 'Fix', repo: 'web', branch: 'b', base: 'main', status: 'Open', statusId: 1, author: null, updated: 0, url: '', projectId: 10, issueKey: 'APP-1' }
  const fake = fakeHost({
    'pullRequest.get': () => ({ ...pr, description: '', created: 0, comments: [], moreComments: false }),
    'pullRequest.files': ({ offset }) => ({ files: [{ path: `f${offset}`, changeType: 'modified', patch: '', tooLarge: false }], hasMore: offset === 0 }),
    'pullRequest.comment': () => {
      throw new Error('offline')
    }
  })
  const app = new App(fake.host)
  app.set({ openKey: 'APP-1' })
  app.openPullRequest(pr)
  await settle()
  assert.equal(app.state.prDetail.detail?.key, '5-1')
  await app.loadPrFiles()
  assert.deepEqual([app.state.prFiles.files.map((f) => f.path), app.state.prFiles.hasMore], [['f0', 'f1'], false])
  // A comment that fails keeps its text.
  app.set({ prDraft: 'Hello' })
  await app.commentOnPr()
  assert.deepEqual([app.state.prDraft, app.state.prSending, app.state.notice?.tone], ['Hello', false, 'danger'])
  app.openIssueOfPr('APP-1')
  assert.deepEqual([app.state.openPr, app.state.openKey], [null, 'APP-1'])
})

test('"@" and "#" are offered only at the start of a word; members match without accents', async () => {
  assert.deepEqual(tokenAt('hi @tr', 6), { sign: '@', query: 'tr', start: 3 })
  assert.deepEqual(tokenAt('#', 1), { sign: '#', query: '', start: 0 })
  for (const text of ['a@b', '# Title', '##', '@tr ', 'APP/web#1']) assert.equal(tokenAt(text, text.length), null)
  const fake = fakeHost({
    'meta.get': () => ({ users: [{ value: '1', label: 'Le Nga' }, { value: '2', label: 'Ngà' }] }),
    'refs.search': () => [{ kind: 'pr', ref: 'APP/web#12', summary: 'Fix', status: 'Open' }]
  })
  const suggest = new App(fake.host).suggestFor(10)
  assert.deepEqual((await suggest('@', 'nga')).map((s) => s.insert), ['@Ngà', '@Le Nga'])
  assert.deepEqual((await suggest('#', '12')).map((s) => s.insert), ['APP/web#12'])
})

test("a workspace's skills are offered only there, and leaving it drops the one chosen", async () => {
  const options = {
    targets: [{ value: 'ws:1', label: 'A' }, { value: 'ws:2', label: 'B' }],
    agents: [{ value: 'claude', label: 'Claude' }],
    skills: [
      { value: 'code', label: 'code (workspace)', providers: [], target: 'ws:1' },
      { value: 'code', label: 'code', providers: ['codex'] },
      { value: 'review', label: 'review', providers: ['claude'] },
      { value: 'review', label: 'review (workspace)', providers: [], target: 'ws:1' }
    ],
    focused: 'ws:1',
    defaultAgent: 'claude'
  }
  const labels = (target: string, agent: string) => skillsFor(options, target, agent).map((k) => k.label)
  assert.deepEqual([labels('ws:1', 'claude'), labels('ws:2', 'claude'), labels('ws:2', 'codex')], [['code (workspace)', 'review (workspace)'], ['review'], ['code']])
  const fake = fakeHost({ 'launch.options': () => options, 'launch.prompt': () => ({ prompt: 'p' }) })
  const app = new App(fake.host)
  await app.loadLaunchOptions()
  app.choose('APP-1', { skill: 'code' })
  assert.deepEqual(fake.of('launch.prompt').at(-1), { key: 'APP-1', agent: 'claude', skill: 'code', target: 'ws:1' })
  app.choose('APP-1', { target: 'ws:2' })
  assert.equal(app.state.choice.skill, '')
  assert.deepEqual(fake.of('launch.prompt').at(-1), { key: 'APP-1', agent: 'claude' })
})

test('a link to a known pull request opens it in the panel; others open in the browser', async () => {
  const pr = { key: '5-1', number: 1, summary: 'Fix', repo: 'web', branch: 'b', base: 'main', status: 'Open', statusId: 1, author: null, updated: 0, url: 'https://acme.backlog.com/git/APP/web/pullRequests/1' }
  const app = new App(fakeHost().host)
  const opened: string[] = []
  app.openLink = async (_place, url) => void opened.push(url)
  app.set({ openKey: 'APP-1', detail: { issue: { ...detail, pullRequests: [pr] }, error: null } })
  app.followLink('comments', 'https://example.com/')
  app.followLink('comments', pr.url)
  await settle()
  assert.deepEqual([opened, app.state.openPr?.key], [['https://example.com/'], '5-1'])
})

test('Backlog AI: signing in on the web opens the chat by itself, with its history', async () => {
  let ai = { state: 'signedOut' }
  const fake = fakeHost({ 'auth.status': () => session, 'ai.status': () => ai, 'ai.history': () => ({ threads: [], usage: null }) })
  const app = new App(fake.host)
  await app.start()
  await settle()
  app.openAi()
  await app.watchAi()
  assert.equal(app.state.aiStatus, 'signedOut')
  assert.deepEqual(fake.of('ai.status').at(-1), { watch: true })
  ai = { state: 'available' }
  await app.watchAi()
  await settle()
  assert.equal(app.state.aiStatus, 'available')
  assert.equal(fake.of('ai.history').length, 1)
  // Nothing left to wait for.
  const asked = fake.of('ai.status').length
  await app.watchAi()
  assert.equal(fake.of('ai.status').length, asked)
})

test('Backlog AI: when Orca’s browser cannot open the space, the computer’s browser does, with no error', async () => {
  const opened: string[] = []
  const fake = fakeHost({
    'auth.status': () => session,
    'ai.status': () => ({ state: 'signedOut' }),
    'ai.open': () => {
      throw new Error('No active worktree')
    }
  })
  fake.host.openExternal = async (url) => (opened.push(url), { opened: true })
  const app = new App(fake.host)
  await app.start()
  await settle()
  await app.openAiOnWeb()
  assert.deepEqual(opened, ['https://acme.backlog.com/dashboard'])
  assert.equal(app.state.aiOpening, false)
  assert.equal(app.state.notice, null)
})

test('Backlog AI: a "log in" answer from the chat turns the screen into the sign-in step', async () => {
  const fake = fakeHost({
    'auth.status': () => session,
    'ai.status': () => ({ state: 'available' }),
    'ai.history': () => ({ threads: [], usage: null }),
    'ai.ask': () => {
      throw new Error("Log in to acme.backlog.com in Orca's browser (the tab that just opened), then ask again.")
    }
  })
  const app = new App(fake.host)
  await app.start()
  await settle()
  app.openAi()
  app.set({ aiDraft: 'Open bugs?' })
  await app.askAi()
  assert.equal(app.state.aiStatus, 'signedOut')
  assert.equal(app.state.aiDraft, 'Open bugs?')
})

test('notifications: Check now says how many it showed; a test the OS keeps back says where to look', async () => {
  let shown = 0
  const status = () => ({ enabled: true, everyMinutes: 5, lastCheck: 1, error: null, shown })
  const fake = fakeHost({
    'notify.get': status,
    'notify.check': () => ((shown += 2), status()),
    'notify.set': (part) => ({ ...status(), ...part }),
    'notify.test': () => ({ delivered: false })
  })
  const app = new App(fake.host)
  await app.loadNotify()
  await app.checkNotify()
  assert.equal(app.state.notifyNote?.text, 'Shown 2 notifications.')
  await app.setNotify({ everyMinutes: 15 })
  assert.equal(app.state.notify?.everyMinutes, 15)
  assert.equal(app.state.notifyNote, null)
  await app.testNotify()
  // Read again: the assertion above narrowed the field to null.
  assert.equal((app.state as { notifyNote: { tone: string } | null }).notifyNote?.tone, 'warning')
})

const batchMeta = (statuses: string[], users: string[]) => ({
  statuses: statuses.map((value) => ({ value, label: `S${value}` })),
  users: users.map((value) => ({ value, label: `U${value}` })),
  resolutions: [{ value: '0', label: 'Fixed' }]
})
const yes = { confirm: async () => true, pickMember: async () => undefined }

test('batch mode: ticks go when it is turned off or other rows load', async () => {
  const fake = fakeHost({ 'issues.list': () => ({ issues: [row('APP-1'), row('APP-2')], total: 2 }) })
  const app = new App(fake.host)
  await app.loadIssues()
  assert.equal(app.state.batchMode, false)
  app.toggleBatchMode()
  app.select('issues', ['APP-1', 'APP-2'], true)
  app.select('issues', ['APP-1'], false)
  assert.deepEqual(app.selectedIn('issues'), ['APP-2'])
  assert.deepEqual(app.selectedIn('home'), [])
  await app.loadIssues()
  assert.deepEqual(app.selectedIn('issues'), [])
  app.select('issues', ['APP-1'], true)
  app.toggleBatchMode()
  assert.equal(app.state.batchMode, false)
  assert.deepEqual(app.state.selection.keys, [])
})

test('a batch offers what every project has, updates one by one and keeps failures ticked', async () => {
  let fail = true
  const fake = fakeHost({
    'auth.status': () => session,
    'issues.list': () => ({ issues: [{ ...row('APP-1'), projectId: 10 }, { ...row('APP-2'), projectId: 10 }, { ...row('WEB-1'), projectId: 11 }], total: 3 }),
    'meta.get': ({ projectId }) => (projectId === '11' ? batchMeta(['1', '4'], ['8', '7']) : batchMeta(['1', '4', '99'], ['7'])),
    'issue.setValues': ({ key }) => {
      if (key === 'APP-2' && fail) throw new Error('Backlog 403: No permission')
      return { row: { ...row(key), projectId: 10, status: 'Closed', statusId: 4 }, changed: key !== 'WEB-1' }
    }
  })
  const app = new App(fake.host)
  await app.start()
  await app.loadIssues()
  app.toggleBatchMode()
  app.select('issues', ['APP-1', 'APP-2', 'WEB-1'], true)
  await app.openBatch()
  assert.deepEqual(app.state.batch.options!.statuses.map((o) => o.value), ['1', '4'])
  assert.deepEqual(app.state.batch.options!.users.map((o) => o.value), ['7'])

  app.setBatchValue('statusId', '4')
  app.setBatchValue('startDate', '2026-12-05')
  app.setBatchValue('dueDate', '2026-12-01')
  app.dialogs = yes
  await app.saveBatch()
  assert.deepEqual(fake.of('issue.setValues'), [], 'a start after the due date is not sent')
  app.setBatchValue('startDate', undefined)
  app.setBatchValue('dueDate', '')
  app.dialogs = { ...yes, confirm: async () => false }
  await app.saveBatch()
  assert.deepEqual(fake.of('issue.setValues'), [], 'nothing without a yes')

  app.dialogs = yes
  await app.saveBatch()
  assert.deepEqual(
    fake.of('issue.setValues'),
    ['APP-1', 'APP-2', 'WEB-1'].map((key) => ({ accountId: 'a', key, values: { statusId: '4', dueDate: '' } }))
  )
  assert.deepEqual(app.state.issueList.rows.map((r) => r.statusId), [4, 1, 4])
  assert.deepEqual(app.selectedIn('issues'), ['APP-2'])
  assert.deepEqual(app.state.batch.failed, [{ key: 'APP-2', error: 'Backlog 403: No permission' }])
  assert.equal(app.state.batch.open, true)
  assert.equal(app.state.notice!.text, 'Updated 1 issue, 1 already had these values, 1 failed.')

  fail = false
  await app.saveBatch()
  assert.deepEqual(app.selectedIn('issues'), [])
  assert.equal(app.state.batch.open, false)
  assert.deepEqual(app.state.batch.values, {})
})

test('a batch ends when it is stopped, over the rate limit, or when the account changes', async () => {
  for (const how of ['stop', 'limit', 'account'] as const) {
    const fake = fakeHost({
      'auth.status': () => session,
      'issues.list': () => ({ issues: ['APP-1', 'APP-2', 'APP-3'].map((k) => ({ ...row(k), projectId: 10 })), total: 3 }),
      'meta.get': () => batchMeta(['4'], []),
      'issue.setValues': ({ key }) => {
        if (how === 'limit') throw new Error('Backlog 429: Too many requests')
        if (how === 'stop') app.stopBatch()
        else app.applyAuth({ ...session, session: { ...session.session, accountId: 'b' } })
        return { row: { ...row(key), projectId: 10 }, changed: true }
      }
    })
    const app = new App(fake.host, yes)
    await app.start()
    await app.loadIssues()
    app.select('issues', ['APP-1', 'APP-2', 'APP-3'], true)
    await app.openBatch()
    app.setBatchValue('statusId', '4')
    await app.saveBatch()
    assert.equal(fake.of('issue.setValues').length, 1, how)
    assert.equal(app.state.batch.saving, null, how)
    assert.equal(app.selectedIn('issues').length, { stop: 2, limit: 3, account: 0 }[how], how)
  }
})
