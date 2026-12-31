// The panel's state and every action it takes, on one store. No DOM and no Preact: the views
// (src/web/*.tsx) read `app.state` and call these, and tests drive them in Node with a fake host.
import type {
  Account,
  AccountSettings,
  AiAnswer,
  AiApproval,
  AiDecision,
  AiPrompts,
  NewerRelease,
  AuditEntry,
  AuthState,
  BatchValues,
  CertificateStatus,
  ConflictCheck,
  DueFilter,
  FoundCredential,
  IssueChanges,
  IssueDetail,
  IssueFields,
  IssueFilter,
  IssueRow,
  IssueRun,
  LaunchOptions,
  McpAgent,
  McpPlace,
  Meta,
  NotifySettings,
  NotifyStatus,
  Option,
  PendingFile,
  PullRequest,
  PullRequestDetail,
  PullRequestFile,
  RefHit,
  SkillOption,
  Session,
  SortKey,
  Subtasking
} from '../protocol.js'
import { Store } from './store.js'

// --- The host ------------------------------------------------------------------------------------

/** What the panel needs from Orca: its worker, the browser, and the plugin's storage. */
export type Host = {
  request(name: string, input?: unknown, options?: { timeoutMs?: number }): Promise<any>
  openExternal(url: string): Promise<{ opened: boolean }>
  storageGet(key: string): Promise<unknown>
  storageSet(key: string, value: unknown): Promise<void>
}

/**
 * What the app asks the person: a yes/no (Yes on the left, No on the right and the default, so a
 * stray Enter does nothing harmful) and a member. The panel draws them (ui.tsx); tests answer them.
 */
export type Dialogs = {
  confirm(o: { title: string; message?: string; yes: string; no?: string; danger?: boolean }): Promise<boolean>
  pickMember(o: { title: string; projectId: number; current: number | null }): Promise<{ id: number | null; name: string } | undefined>
}
const NO_DIALOGS: Dialogs = { confirm: async () => false, pickMember: async () => undefined }

// --- Types ---------------------------------------------------------------------------------------

export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
export type Screen = 'home' | 'issues' | 'settings' | 'ai'
export type Sort = { column: string; direction: 'asc' | 'desc' }
export type ListState = { rows: IssueRow[]; total: number; loading: boolean; error: string | null }
export type Who = 'assigned' | 'created'
export type Dashboard = { who: Who; due: DueFilter; sort: Sort }
/** Where a result shows: next to the control that asked for it. */
export type Place =
  | 'ai'
  | 'header'
  | 'fields'
  | 'links'
  | 'pullRequests'
  | 'pullRequest'
  | 'prComment'
  | 'myPullRequests'
  | 'worktrees'
  | 'attachments'
  | 'description'
  | 'comments'
  | 'launch'
  | 'issues'
  | 'batch'
  | 'settings'

/** One thing a comment box offers after "@" or "#"; `insert` replaces what was typed. */
export type Suggestion = { insert: string; label: string; note?: string; userId?: number; icon?: 'pr' | 'list' }

/** For searching: lower case, without accents, so "nguyen" finds "Nguyễn" and "e" finds "é". */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()

/** The "@…" or "#…" being typed at `caret`, when there is one: its sign starts a word. */
export function tokenAt(text: string, caret: number): { sign: '@' | '#'; query: string; start: number } | null {
  const m = /(?:^|[\s(\[「（、。,])([@#])([^\s@#]{0,40})$/u.exec(text.slice(0, caret))
  return m ? { sign: m[1] as '@' | '#', query: m[2]!, start: caret - m[2]!.length - 1 } : null
}

/** The skills an agent can run in a workspace; the workspace's own win over others of the same name. */
export function skillsFor(options: Pick<LaunchOptions, 'skills'>, target: string, agent: string): SkillOption[] {
  const fits = options.skills.filter((k) => (!k.target || k.target === target) && (!k.providers.length || k.providers.includes(agent)))
  const own = new Set(fits.filter((k) => k.target).map((k) => k.value))
  return fits.filter((k) => k.target || !own.has(k.value))
}

export const ADVANCED = {
  issueTypeId: 'all',
  categoryId: 'all',
  versionId: 'all',
  milestoneId: 'all',
  createdUserId: 'all',
  resolutionId: 'all',
  parentChild: '0' as Subtasking,
  attachment: false,
  sharedFile: false
}
/** Advanced fields that belong to one project, reset when the project changes. */
const PER_PROJECT = { issueTypeId: 'all', categoryId: 'all', versionId: 'all', milestoneId: 'all' }

export type Filters = typeof ADVANCED & {
  projectId: string
  assignee: string
  status: string
  priorityId: string
  keyword: string
  sort: Sort
}
export const DEFAULT_FILTERS: Filters = {
  projectId: 'all',
  assignee: 'me',
  status: 'notClosed',
  priorityId: 'all',
  keyword: '',
  sort: { column: 'updated', direction: 'desc' },
  ...ADVANCED
}

export type EditForm = { key: string; fields: IssueFields; comment: string; files: PendingFile[] }
/** `decided`: the changes said yes or no to here; `failed`: why Backlog did not make one. */
export type AiTurn = { question: string; answer: AiAnswer; decided?: { tool: string; approved: boolean; failed: string | null }[] }
/** The form for a saved prompt; without `id`, a new one. */
export type AiPromptForm = { id: string | null; title: string; body: string; saving: boolean; error: string | null }
export type AiChat = { threadId: string | null; title: string | null; turns: AiTurn[]; more?: boolean }
export type AiHistory = { threads: { id: string; title: string; updated: number }[]; usage: { state: string; percent: number | null } | null }

/** The tables whose rows can be ticked, and the list each one draws. */
export type TableId = 'home' | 'issues'
const LIST_OF = { home: 'dashList', issues: 'issueList' } as const
/** What a batch can choose from: only what every selected issue's project has. */
export type BatchOptions = { statuses: Option[]; resolutions: Option[]; users: Option[] }
export type Batch = {
  open: boolean
  /** A field left out is not changed; `''` clears it. */
  values: BatchValues
  /** The projects `options` belong to, joined. */
  projects: string
  options: BatchOptions | null
  error: string | null
  saving: { done: number; total: number } | null
  /** Issues the last run could not update, and why. */
  failed: { key: string; error: string }[]
}
const NO_BATCH: Batch = { open: false, values: {}, projects: '', options: null, error: null, saving: null, failed: [] }

const emptyList: ListState = { rows: [], total: 0, loading: false, error: null }

export type State = {
  /** undefined while the worker looks for a login. */
  session: Session | null | undefined
  authError: string | null
  accounts: Account[]
  orcaProject: Option | null
  form: { space: string; apiKey: string }
  /** Keys in other apps' MCP configs: null until the person presses Import from another app. */
  found: FoundCredential[] | 'loading' | null

  screen: Screen
  meta: Meta | null
  dashboard: Dashboard
  dashList: ListState
  dashCounts: Record<string, number>
  filters: Filters
  advancedOpen: boolean
  issueList: ListState
  /** Tables show tick boxes, to update many issues at once. */
  batchMode: boolean
  /** Issues ticked in one table, by key. */
  selection: { table: TableId; keys: string[] }
  batch: Batch

  openKey: string | null
  /** The pull request shown, over the screen or issue it was opened from. */
  openPr: PullRequest | null
  prDetail: { detail: PullRequestDetail | null; error: string | null }
  prFiles: { files: PullRequestFile[]; hasMore: boolean; loading: boolean; error: string | null }
  prDraft: string
  prSending: boolean
  /** Issues opened before this one through their links; Back walks it. */
  trail: string[]
  detail: { issue: IssueDetail | null; error: string | null }
  notice: { place: Place; tone: Tone; text: string } | null

  launchOptions: LaunchOptions | null
  choice: { target: string; agent: string; skill: string }
  launching: boolean
  promptDraft: { basis: string; text: string; edited: boolean } | null
  editing: EditForm | null
  editMeta: { projectId: number; meta: Meta } | null
  saving: boolean
  editingText: boolean
  sheetOpen: boolean
  picking: boolean
  issueRuns: { key: string; runs: IssueRun[] } | null

  prChecks: Record<string, ConflictCheck | 'checking'>
  myPrs: { prs: PullRequest[] | null; loading: boolean; error: string | null }

  settings: AccountSettings | null
  connection: CertificateStatus | null
  connectionTest: { tone: Tone; text: string } | null
  notify: NotifyStatus | null
  /** The outcome of Check now or a test notification, or why a change failed. */
  notifyNote: { tone: Tone; text: string } | null
  audit: AuditEntry[] | null
  confirmClear: boolean

  aiStatus: 'available' | 'unavailable' | 'signedOut' | 'unknown' | null
  /** Why the status could not be told (`unknown`). */
  aiStatusReason: string | null
  /** A newer release of the plugin: the top bar shows Update while there is one. */
  update: NewerRelease | null
  /** The space's tab in Orca's browser is being opened. */
  aiOpening: boolean
  aiChat: AiChat
  aiHistory: AiHistory | null
  aiShowHistory: boolean
  aiSearch: string
  aiDraft: string
  aiAsking: string | null
  aiLoading: string | null
  /** The proposed change (its tool call) a yes or no is being sent for. */
  aiDeciding: string | null
  aiPrompts: AiPrompts | null
  aiPromptForm: AiPromptForm | null

  /** Columns each table shows, and the widths (px) the person dragged them to. */
  columns: Record<string, string[]>
  widths: Record<string, Record<string, number>>
  closedSections: string[]
  /** A section to bring into view once its screen draws (then cleared). */
  focusSection: string | null
  /** The issue's open tab: attachments, subtasking, pull requests, links or worktrees. */
  detailTab: string
  /** Orca's theme is dark: colours from Backlog switch to their dark shades. */
  dark: boolean
  /** backlog-mcp-server for each agent; null until asked. */
  mcp: McpAgent[] | null
  mcpInstalling: boolean
  /** "Not now" on Home's suggestion to set it up. */
  mcpHintDismissed: boolean
}

/** What survives a reload: where the person was and how they set things up. */
const PERSISTED = [
  'screen',
  'dashboard',
  'filters',
  'advancedOpen',
  'openKey',
  'trail',
  'choice',
  'sheetOpen',
  'columns',
  'widths',
  'closedSections',
  'detailTab',
  'mcpHintDismissed'
] as const satisfies readonly (keyof State)[]
export const STORAGE_KEY = 'web.panel'

export function initialState(): State {
  return {
    session: undefined,
    authError: null,
    accounts: [],
    orcaProject: null,
    form: { space: '', apiKey: '' },
    found: null,
    screen: 'home',
    meta: null,
    dashboard: { who: 'assigned', due: 'all', sort: { column: 'due', direction: 'asc' } },
    dashList: emptyList,
    dashCounts: {},
    filters: DEFAULT_FILTERS,
    advancedOpen: false,
    issueList: emptyList,
    batchMode: false,
    selection: { table: 'home', keys: [] },
    batch: NO_BATCH,
    openKey: null,
    openPr: null,
    prDetail: { detail: null, error: null },
    prFiles: { files: [], hasMore: false, loading: false, error: null },
    prDraft: '',
    prSending: false,
    trail: [],
    detail: { issue: null, error: null },
    notice: null,
    launchOptions: null,
    choice: { target: '', agent: '', skill: '' },
    launching: false,
    promptDraft: null,
    editing: null,
    editMeta: null,
    saving: false,
    editingText: false,
    sheetOpen: false,
    picking: false,
    issueRuns: null,
    prChecks: {},
    myPrs: { prs: null, loading: false, error: null },
    settings: null,
    connection: null,
    connectionTest: null,
    notify: null,
    notifyNote: null,
    audit: null,
    confirmClear: false,
    aiStatus: null,
    aiStatusReason: null,
    update: null,
    aiOpening: false,
    aiChat: { threadId: null, title: null, turns: [] },
    aiHistory: null,
    aiShowHistory: false,
    aiSearch: '',
    aiDraft: '',
    aiAsking: null,
    aiLoading: null,
    aiDeciding: null,
    aiPrompts: null,
    aiPromptForm: null,
    columns: {},
    widths: {},
    closedSections: [],
    focusSection: null,
    detailTab: 'attachments',
    dark: false,
    mcp: null,
    mcpInstalling: false,
    mcpHintDismissed: false
  }
}

// --- Pure helpers (tested) -----------------------------------------------------------------------

export const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** Table column → Backlog `sort`. Keys sort as creation order, which is how Backlog numbers them. */
export const SORT_BY: Record<string, SortKey> = {
  key: 'created',
  type: 'issueType',
  summary: 'summary',
  assignee: 'assignee',
  status: 'status',
  priority: 'priority',
  created: 'created',
  startDate: 'startDate',
  due: 'dueDate',
  updated: 'updated',
  createdUser: 'createdUser',
  updatedUser: 'updatedUser',
  category: 'category',
  milestone: 'milestone',
  version: 'version',
  estimatedHours: 'estimatedHours',
  actualHours: 'actualHours'
}

export type ColumnDef = { key: string; label: string; width: number; sortable: boolean; align?: 'end' }
/** Every column a table can show, in Backlog's order, with its default width in px. */
export const COLUMNS: Record<string, ColumnDef> = {
  type: { key: 'type', label: 'Type', width: 96, sortable: true },
  key: { key: 'key', label: 'Key', width: 96, sortable: true },
  summary: { key: 'summary', label: 'Subject', width: 260, sortable: true },
  assignee: { key: 'assignee', label: 'Assignee', width: 110, sortable: true },
  status: { key: 'status', label: 'Status', width: 104, sortable: true },
  priority: { key: 'priority', label: 'Priority', width: 72, sortable: true },
  created: { key: 'created', label: 'Created', width: 96, sortable: true },
  startDate: { key: 'startDate', label: 'Start', width: 96, sortable: true },
  due: { key: 'due', label: 'Due', width: 96, sortable: true },
  updated: { key: 'updated', label: 'Updated', width: 96, sortable: true },
  createdUser: { key: 'createdUser', label: 'Registered by', width: 110, sortable: true },
  updatedUser: { key: 'updatedUser', label: 'Updated by', width: 110, sortable: true },
  category: { key: 'category', label: 'Category', width: 110, sortable: true },
  milestone: { key: 'milestone', label: 'Milestone', width: 110, sortable: true },
  version: { key: 'version', label: 'Version', width: 110, sortable: true },
  resolution: { key: 'resolution', label: 'Resolution', width: 100, sortable: false },
  estimatedHours: { key: 'estimatedHours', label: 'Estimated', width: 80, sortable: true, align: 'end' },
  actualHours: { key: 'actualHours', label: 'Actual', width: 80, sortable: true, align: 'end' }
}
export const COLUMN_ORDER = Object.keys(COLUMNS)
export const MIN_WIDTH = 48

export const DUE_TABS: { value: DueFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: '4days', label: '4 Days' },
  { value: 'today', label: 'Due Today' },
  { value: 'overdue', label: 'Overdue' }
]

export const SUBTASKING: { value: Subtasking; label: string }[] = [
  { value: '0', label: 'All issues' },
  { value: '4', label: 'Parent issues' },
  { value: '2', label: 'Subtasks only' },
  { value: '1', label: 'Exclude subtasks' },
  { value: '3', label: 'Neither parent nor subtask' }
]

/** `{ [name]: value }`, or nothing for "all": the bridge refuses fields set to undefined. */
const picked = <K extends string>(name: K, value: string) => (value === 'all' ? {} : { [name]: value }) as Partial<Record<K, string>>

export function issueFilterOf(f: Filters): IssueFilter {
  return {
    ...picked('projectId', f.projectId),
    ...picked('priorityId', f.priorityId),
    ...picked('issueTypeId', f.issueTypeId),
    ...picked('categoryId', f.categoryId),
    ...picked('versionId', f.versionId),
    ...picked('milestoneId', f.milestoneId),
    ...picked('createdUserId', f.createdUserId),
    ...picked('resolutionId', f.resolutionId),
    ...(f.parentChild !== '0' ? { parentChild: f.parentChild } : {}),
    ...(f.attachment ? { attachment: true } : {}),
    ...(f.sharedFile ? { sharedFile: true } : {}),
    assignee: f.assignee,
    status: f.status,
    keyword: f.keyword
  }
}

/** How many advanced filters narrow the list now. */
export function advancedCount(f: Filters): number {
  return (Object.keys(ADVANCED) as (keyof typeof ADVANCED)[]).filter((k) => f[k] !== ADVANCED[k]).length
}

/** Not-closed issues assigned to me or created by me, as Backlog's dashboard counts them. */
export const dashFilter = (who: Who, due: DueFilter): IssueFilter => ({
  status: 'notClosed',
  assignee: who === 'assigned' ? 'me' : 'all',
  createdByMe: who === 'created',
  due
})

/** The header edits these two; the bottom sheet the rest and the comment. */
const TEXT_FIELDS: readonly (keyof IssueFields)[] = ['summary', 'description']
export type EditPart = 'text' | 'fields'
const inPart = (part: EditPart, name: string) => (part === 'text') === TEXT_FIELDS.includes(name as keyof IssueFields)
const sameValue = (a: string | string[], b: string | string[]) => JSON.stringify(a) === JSON.stringify(b)

/** What the form changed in one part, field by field; the fields part carries the comment and files. */
export function changesOf(from: IssueFields, form: { fields: IssueFields; comment: string; files?: PendingFile[] }, part: EditPart): IssueChanges {
  const changes: Record<string, string | string[]> = {}
  for (const [name, value] of Object.entries(form.fields) as [keyof IssueFields, string | string[]][]) {
    if (inPart(part, name) && !sameValue(value, from[name])) changes[name] = value
  }
  const files = part === 'fields' ? (form.files ?? []).map((f) => f.id) : []
  return {
    ...changes,
    ...(part === 'fields' && form.comment.trim() ? { comment: form.comment } : {}),
    ...(files.length ? { files } : {})
  }
}

export const badDate = (d: string) => Boolean(d) && !/^\d{4}-\d{2}-\d{2}$/.test(d)
export const badHours = (h: string) => Boolean(h.trim()) && !(Number(h) >= 0)

/** Why a batch cannot be saved yet, or null. */
export function batchProblem(v: BatchValues): string | null {
  if (badDate(v.startDate ?? '') || badDate(v.dueDate ?? '')) return 'Dates must be yyyy-MM-dd.'
  if (v.startDate && v.dueDate && v.startDate > v.dueDate) return 'The start date is after the due date.'
  if (badHours(v.estimatedHours ?? '') || badHours(v.actualHours ?? '')) return 'Hours must be a number, 0 or more.'
  return null
}

/** The options every list has, in the first one's order. */
export const inEvery = (lists: Option[][]): Option[] =>
  (lists[0] ?? []).filter((o) => lists.every((list) => list.some((x) => x.value === o.value)))

const BATCH_LABELS: Record<keyof BatchValues, string> = {
  statusId: 'Status',
  resolutionId: 'Resolution',
  assigneeId: 'Assignee',
  startDate: 'Start date',
  dueDate: 'Due date',
  estimatedHours: 'Estimated hours',
  actualHours: 'Actual hours'
}

/** One line per value a batch sets, with names instead of ids. */
export function describeBatch(values: BatchValues, options: BatchOptions): string {
  const lists: Partial<Record<keyof BatchValues, Option[]>> = { statusId: options.statuses, resolutionId: options.resolutions, assigneeId: options.users }
  return (Object.keys(BATCH_LABELS) as (keyof BatchValues)[])
    .filter((name) => values[name] !== undefined)
    .map((name) => {
      const value = values[name]!
      return `${BATCH_LABELS[name]} → ${value ? (lists[name]?.find((o) => o.value === value)?.label ?? value) : '(cleared)'}`
    })
    .join('\n')
}

export function columnsOf(state: State, table: string, defaults: readonly string[]): string[] {
  const chosen = state.columns[table] ?? defaults
  return COLUMN_ORDER.filter((c) => c === 'key' || chosen.includes(c))
}

export const widthOf = (state: State, table: string, column: string) => state.widths[table]?.[column] ?? COLUMNS[column]?.width ?? 100

export function size(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let n = bytes
  let u = 0
  while (n >= 1024 && u < units.length - 1) (n /= 1024), u++
  return `${n.toFixed(u ? 1 : 0)} ${units[u]}`
}

/** "3 min ago", "2 d ago". */
export function ago(time: number, now = Date.now()): string {
  const minutes = Math.max(0, Math.round((now - time) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return days < 31 ? `${days} d ago` : new Date(time).toISOString().slice(0, 10)
}

const luminance = (hex: string) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return null
  const [r, g, b] = [m[1], m[2], m[3]].map((x) => {
    const c = parseInt(x!, 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const DARK_TEXT = '#1f2328'

/**
 * Backlog's issue-type palette (its `colorId` 1–10: red, orange, pink, purple, aqua, green, lime,
 * yellow, shocking pink, black): the light colour the API returns → the shade its dark mode draws.
 */
const TYPE_DARK: Record<string, string> = {
  '#ea2c00': '#e22c35',
  '#ea733b': '#d4642f',
  '#e07b9a': '#b35370',
  '#868cb7': '#6c73a7',
  '#3b9dbd': '#2f7e98',
  '#4caf93': '#11837f',
  '#a1af2f': '#84920b',
  '#dc9925': '#9e8012',
  '#f42858': '#de0b63',
  '#393939': '#636363'
}

/** An issue type's colour for the theme, as Backlog shows it. */
export const typeColor = (hex: string | null | undefined, dark: boolean): string | null =>
  !hex ? null : dark ? (TYPE_DARK[hex.toLowerCase()] ?? hex) : hex

/**
 * Text that stays readable on a colour set in Backlog, as Backlog draws it: dark on light colours
 * (yellow, light green, light blue, orange), white on dark ones (dark red, grey, blue).
 */
export function textOn(hex: string | null | undefined): string {
  const l = luminance(hex ?? '')
  if (l === null) return '#fff'
  // Backlog leans to white: dark text only where white would fall below 3:1 (light colours).
  return 1.05 / (l + 0.05) >= 3 ? '#fff' : DARK_TEXT
}

/** Tool names as the assistant reports them (`search-issues-tool`) → `search issues`. */
export const toolLabel = (name: string) => name.replace(/-tool$/, '').replace(/[-_]+/g, ' ')

// --- The app -------------------------------------------------------------------------------------

const SUCCESS_FADES_MS = 4000

export class App {
  readonly store = new Store<State>(initialState())
  #seqs = new Map<string, number>()
  #noticeTimer: ReturnType<typeof setTimeout> | undefined
  #keywordTimer: ReturnType<typeof setTimeout> | undefined
  #saveTimer: ReturnType<typeof setTimeout> | undefined
  #myPrsSeq = 0

  constructor(
    readonly host: Host,
    public dialogs: Dialogs = NO_DIALOGS
  ) {}

  /** A project's statuses, members…, per project while the panel is open. */
  #metas = new Map<number, Promise<Meta>>()
  metaOf(projectId: number): Promise<Meta> {
    let meta = this.#metas.get(projectId)
    if (!meta) {
      meta = this.host.request('meta.get', { projectId: String(projectId) }) as Promise<Meta>
      meta.catch(() => this.#metas.delete(projectId))
      this.#metas.set(projectId, meta)
    }
    return meta
  }
  membersOf = (projectId: number): Promise<Option[]> => this.metaOf(projectId).then((m) => m.users)

  /** What "@" (members) and "#" (issues and pull requests) offer in a comment on this project. */
  suggestFor = (projectId: number) => async (sign: '@' | '#', query: string): Promise<Suggestion[]> => {
    if (sign === '#') {
      const hits: RefHit[] = await this.host.request('refs.search', { projectId, query }, { timeoutMs: 60_000 })
      return hits.map((r) => ({ insert: r.ref, label: r.ref, note: `${r.summary} · ${r.status}`, icon: r.kind === 'pr' ? 'pr' : 'list' }))
    }
    const typed = fold(query)
    const members = (await this.membersOf(projectId)).filter((m) => fold(m.label).includes(typed))
    const starts = (m: Option) => Number(fold(m.label).startsWith(typed))
    return members
      .sort((a, b) => starts(b) - starts(a))
      .slice(0, 8)
      .map((m) => ({ insert: `@${m.label}`, label: m.label, userId: Number(m.value) }))
  }

  /** Users' icons as `data:` URLs, fetched once each. */
  #icons = new Map<number, Promise<string>>()
  userIcon(userId: number): Promise<string> {
    let icon = this.#icons.get(userId)
    if (!icon) {
      icon = this.host.request('user.icon', { userId }).then(({ mime, data }: { mime: string; data: string }) => `data:${mime};base64,${data}`)
      icon.catch(() => undefined)
      this.#icons.set(userId, icon)
    }
    return icon
  }

  get state(): State {
    return this.store.state
  }

  set(part: Partial<State> | ((s: State) => Partial<State>)): void {
    const before = this.state
    this.store.set(part)
    if (PERSISTED.some((k) => before[k] !== this.state[k])) this.#persist()
  }

  #persist(): void {
    clearTimeout(this.#saveTimer)
    this.#saveTimer = setTimeout(() => {
      const saved = Object.fromEntries(PERSISTED.map((k) => [k, this.state[k]]))
      void this.host.storageSet(STORAGE_KEY, saved).catch(() => undefined)
    }, 300)
  }

  /** The last action's result, at its place; a success fades after a few seconds. */
  say(place: Place, tone: Tone, text: string): void {
    clearTimeout(this.#noticeTimer)
    const next = { place, tone, text }
    this.set({ notice: next })
    if (tone === 'success') this.#noticeTimer = setTimeout(() => this.state.notice === next && this.set({ notice: null }), SUCCESS_FADES_MS)
  }

  /** Loads what was persisted, then signs in. */
  async start(): Promise<void> {
    try {
      const saved = (await this.host.storageGet(STORAGE_KEY)) as Partial<State> | null
      if (saved && typeof saved === 'object') {
        const keep = Object.fromEntries(PERSISTED.filter((k) => k in saved).map((k) => [k, saved[k]])) as Partial<State>
        if (keep.filters) keep.filters = { ...DEFAULT_FILTERS, ...keep.filters }
        this.store.set(keep)
      }
    } catch {
      // A fresh start.
    }
    const ok = await this.runAuth(() => this.host.request('auth.status'))
    if (!ok) this.set({ session: null })
  }

  // --- Session -----------------------------------------------------------------------------------

  /** Shows what the worker answered; another account starts from Home with its own data. */
  applyAuth(next: AuthState): void {
    const before = this.state.session?.accountId
    this.set({ session: next.session, accounts: next.accounts, orcaProject: next.orcaProject, authError: next.error ?? null })
    if (!next.session || next.session.accountId === before) return
    this.#metas.clear()
    if (before) {
      // Project, status and user ids belong to the old space.
      this.set((s) => ({
        openKey: null,
        openPr: null,
        selection: { ...s.selection, keys: [] },
        // A run still going ends by itself: its account is no longer the one in use.
        batch: { ...NO_BATCH, saving: s.batch.saving },
        aiStatus: null,
        aiStatusReason: null,
        aiChat: { threadId: null, title: null, turns: [] },
        aiHistory: null,
        aiPrompts: null,
        aiPromptForm: null,
        filters: { ...s.filters, projectId: 'all', assignee: 'me', status: 'notClosed', priorityId: 'all' },
        screen: s.screen === 'issues' ? 'home' : s.screen
      }))
    }
    void this.loadMeta()
    void this.loadAiStatus()
    void this.loadMcp()
    this.refresh()
    const key = this.state.openKey
    if (key && this.state.detail.issue?.key !== key) void this.openIssue(key)
  }

  async runAuth(task: () => Promise<AuthState>): Promise<boolean> {
    try {
      this.applyAuth(await task())
      return true
    } catch (error) {
      this.set({ authError: message(error) })
      return false
    }
  }

  async login(): Promise<void> {
    if (await this.runAuth(() => this.host.request('auth.login', this.state.form))) {
      this.set({ form: { space: '', apiKey: '' } })
      if (this.state.screen === 'settings') void this.loadSettings()
    }
  }

  /** Reads other apps' MCP configs for Backlog keys: only on Import from another app, never on its own. */
  async loadFound(): Promise<void> {
    this.set({ found: 'loading' })
    try {
      this.set({ found: await this.host.request('credentials.found') })
    } catch (error) {
      this.set({ found: [], authError: message(error) })
    }
  }

  closeFound = () => this.set({ found: null })

  /** Signs in with the key the person picked from the list. */
  async useFound(id: string): Promise<void> {
    try {
      this.applyAuth(await this.host.request('credentials.use', { id }))
      this.set({ found: null })
      if (this.state.screen === 'settings') void this.loadSettings()
    } catch (error) {
      const text = message(error)
      this.set((s) => ({
        authError: text,
        found: Array.isArray(s.found) ? s.found.map((c) => (c.id === id ? { ...c, error: text } : c)) : s.found
      }))
    }
  }

  useAccount = (id: string) => this.runAuth(() => this.host.request('account.use', { id }))

  async removeAccount(id: string): Promise<void> {
    const a = this.state.accounts.find((x) => x.id === id)
    const ok = await this.dialogs.confirm({
      title: 'Remove this account?',
      message: a ? `${a.name} · ${a.space}: its API key is deleted from this computer.` : undefined,
      yes: 'Remove',
      danger: true
    })
    if (!ok) return
    await this.runAuth(() => this.host.request('account.remove', { id }))
    void this.loadSettings()
  }

  // --- Navigation --------------------------------------------------------------------------------

  goTo(screen: Screen): void {
    this.set({ screen, openKey: null, openPr: null })
  }

  goHome(): void {
    this.goTo('home')
    this.loadDashboard()
    void this.loadMyPrs()
    void this.loadAiStatus()
    if (!this.state.mcp) void this.loadMcp()
  }

  refresh(): void {
    const { screen, openKey, openPr } = this.state
    if (openPr) return void this.loadPullRequest(openPr)
    if (openKey) {
      // Skills and workspaces added since are found again.
      if (this.state.launchOptions) void this.loadLaunchOptions()
      return void this.openIssue(openKey)
    }
    if (screen === 'home') {
      this.loadDashboard()
      void this.loadMyPrs()
      void this.loadAiStatus(true)
    } else if (screen === 'issues') void this.loadIssues()
    else if (screen === 'settings') void this.loadSettings()
    else if (screen === 'ai' && this.state.aiStatus === 'available') void this.loadAiHistory()
  }

  toggleSection(id: string): void {
    const closed = this.state.closedSections
    this.set({ closedSections: closed.includes(id) ? closed.filter((s) => s !== id) : [...closed, id] })
  }

  // --- Lists -------------------------------------------------------------------------------------

  /** Only the newest request per list may write its answer. */
  async loadInto(target: 'dashList' | 'issueList', filter: IssueFilter, sort: Sort, append: boolean): Promise<void> {
    const seq = (this.#seqs.get(target) ?? 0) + 1
    this.#seqs.set(target, seq)
    const previous = append ? this.state[target].rows : []
    this.set((s) => ({
      [target]: { ...s[target], loading: true, error: null, ...(append ? {} : { rows: [] }) },
      // Other rows are coming: a tick must never stay on an issue out of sight.
      ...(!append && LIST_OF[s.selection.table] === target ? { selection: { ...s.selection, keys: [] } } : {})
    }))
    try {
      const page = await this.host.request('issues.list', {
        ...filter,
        sort: SORT_BY[sort.column] ?? 'updated',
        order: sort.direction,
        offset: previous.length
      })
      if (this.#seqs.get(target) === seq) this.set({ [target]: { rows: [...previous, ...page.issues], total: page.total, loading: false, error: null } })
    } catch (error) {
      if (this.#seqs.get(target) === seq) this.set((s) => ({ [target]: { ...s[target], loading: false, error: message(error) } }))
    }
  }

  loadDashboard(append = false): void {
    const d = this.state.dashboard
    void this.loadInto('dashList', dashFilter(d.who, d.due), d.sort, append)
    if (append) return
    const counts: [string, IssueFilter][] = [
      ['assigned', dashFilter('assigned', 'all')],
      ['created', dashFilter('created', 'all')],
      ...DUE_TABS.map((t): [string, IssueFilter] => [t.value, dashFilter(d.who, t.value)])
    ]
    for (const [name, filter] of counts) {
      void this.host
        .request('issues.count', filter)
        .then(({ count }: { count: number }) => this.set((s) => ({ dashCounts: { ...s.dashCounts, [name]: count } })))
        .catch(() => undefined)
    }
  }

  setDashboard(part: Partial<Dashboard>): void {
    const recount = part.who !== undefined && part.who !== this.state.dashboard.who
    this.set((s) => ({ dashboard: { ...s.dashboard, ...part } }))
    if (recount) this.loadDashboard()
    else {
      const d = this.state.dashboard
      void this.loadInto('dashList', dashFilter(d.who, d.due), d.sort, false)
    }
  }

  loadIssues = (append = false) => this.loadInto('issueList', issueFilterOf(this.state.filters), this.state.filters.sort, append)

  async loadMeta(): Promise<void> {
    try {
      this.set({ meta: await this.host.request('meta.get', picked('projectId', this.state.filters.projectId)) })
    } catch (error) {
      this.set((s) => ({ issueList: { ...s.issueList, error: message(error) } }))
    }
  }

  setFilter(part: Partial<Filters>): void {
    const projectChanged = part.projectId !== undefined && part.projectId !== this.state.filters.projectId
    this.set((s) => ({ filters: { ...s.filters, ...(projectChanged ? { status: 'notClosed', ...PER_PROJECT, ...part } : part) } }))
    if (projectChanged) void this.loadMeta()
    void this.loadIssues()
  }

  typeKeyword(keyword: string): void {
    this.set((s) => ({ filters: { ...s.filters, keyword } }))
    clearTimeout(this.#keywordTimer)
    this.#keywordTimer = setTimeout(() => void this.loadIssues(), 350)
  }

  openProject(projectId: string): void {
    this.goTo('issues')
    this.setFilter({ projectId, keyword: '' })
  }

  // --- Selection and batch update ----------------------------------------------------------------

  selectedIn = (table: TableId): string[] => (this.state.selection.table === table ? this.state.selection.keys : [])

  /** Ticks or unticks rows of one table; ticks in the other table go. */
  select(table: TableId, keys: string[], on: boolean): void {
    if (this.state.batch.saving) return
    const now = this.selectedIn(table)
    this.set({ selection: { table, keys: on ? [...new Set([...now, ...keys])] : now.filter((k) => !keys.includes(k)) } })
  }

  /** Off hides the tick boxes and unticks everything. */
  toggleBatchMode(): void {
    if (this.state.batch.saving) return
    this.set((s) => ({
      batchMode: !s.batchMode,
      selection: { ...s.selection, keys: [] },
      batch: NO_BATCH,
      notice: s.notice?.place === 'batch' ? null : s.notice
    }))
  }

  clearSelection(): void {
    this.set((s) => ({ selection: { ...s.selection, keys: [] } }))
  }

  /** The ticked rows, in the list's order. */
  selectedRows(): IssueRow[] {
    const { table, keys } = this.state.selection
    return this.state[LIST_OF[table]].rows.filter((r) => keys.includes(r.key))
  }

  #setBatch(part: Partial<Batch>): void {
    this.set((s) => ({ batch: { ...s.batch, ...part } }))
  }

  /** Opens the sheet and loads what every selected issue's project offers. */
  async openBatch(): Promise<void> {
    if (this.state.batch.saving) return this.#setBatch({ open: true })
    const ids = [...new Set(this.selectedRows().flatMap((r) => (r.projectId ? [r.projectId] : [])))].sort((a, b) => a - b)
    if (!ids.length) return
    const projects = ids.join(',')
    const { batch } = this.state
    // Ids belong to their projects: values typed for other projects go.
    if (batch.projects === projects && batch.options) return this.#setBatch({ open: true, failed: [], error: null })
    this.set({ batch: { ...NO_BATCH, open: true, projects } })
    const current = () => this.state.batch.projects === projects
    try {
      const metas = await Promise.all(ids.map((id) => this.metaOf(id)))
      if (!current()) return
      this.#setBatch({
        options: {
          statuses: inEvery(metas.map((m) => m.statuses)),
          resolutions: metas[0]!.resolutions,
          users: inEvery(metas.map((m) => m.users))
        }
      })
    } catch (error) {
      if (current()) this.#setBatch({ error: `Cannot load the statuses and members: ${message(error)}` })
    }
  }

  closeBatch = () => this.#setBatch({ open: false })

  /** `undefined`: leave the field as each issue has it. */
  setBatchValue(name: keyof BatchValues, value: string | undefined): void {
    const { [name]: _, ...rest } = this.state.batch.values
    this.#setBatch({ values: value === undefined ? rest : { ...rest, [name]: value } })
  }

  #batchStop = false
  /** Ends the run after the issue being updated. */
  stopBatch(): void {
    this.#batchStop = true
  }

  /** One issue at a time, so progress shows, one failure stops no other, and Backlog's rate limit holds. */
  async saveBatch(): Promise<void> {
    const { batch, session } = this.state
    const keys = this.selectedRows().map((r) => r.key)
    const { values, options } = batch
    if (!session || !options || batch.saving || !keys.length || !Object.keys(values).length || batchProblem(values)) return
    const many = (n: number) => `${n} issue${n === 1 ? '' : 's'}`
    const yes = await this.dialogs.confirm({ title: `Update ${many(keys.length)}?`, message: describeBatch(values, options), yes: `Update ${many(keys.length)}` })
    const accountId = session.accountId
    const sameAccount = () => this.state.session?.accountId === accountId
    if (!yes || !sameAccount() || this.state.batch.saving) return
    this.#batchStop = false
    this.#setBatch({ saving: { done: 0, total: keys.length }, failed: [] })
    const failed: Batch['failed'] = []
    let updated = 0
    let unchanged = 0
    let tried = 0
    for (const key of keys) {
      if (this.#batchStop || !sameAccount()) break
      try {
        const { row, changed } = await this.host.request('issue.setValues', { accountId, key, values }, { timeoutMs: 60_000 })
        if (changed) updated++
        else unchanged++
        if (sameAccount()) this.#updated(row)
      } catch (error) {
        failed.push({ key, error: message(error) })
        // Over the rate limit every next one fails too: they stay ticked to run again.
        if (/^Backlog 429/.test(message(error))) this.#batchStop = true
      }
      tried++
      this.#setBatch({ saving: { done: tried, total: keys.length } })
    }
    const left = keys.length - tried
    if (!sameAccount()) {
      this.#setBatch({ saving: null })
      return this.say('batch', 'warning', `The account changed: updated ${many(updated)}, ${left + failed.length} not updated.`)
    }
    const complete = !left && !failed.length
    this.#setBatch({ saving: null, failed, ...(complete ? { open: false, values: {} } : {}) })
    const parts = [
      `Updated ${many(updated)}`,
      unchanged ? `${unchanged} already had these values` : null,
      failed.length ? `${failed.length} failed` : null,
      left ? `${left} not tried` : null
    ]
    this.say('batch', complete ? 'success' : failed.length ? 'danger' : 'warning', `${parts.filter(Boolean).join(', ')}.`)
  }

  /** An updated issue's new row wherever it is listed, and its tick gone: what stays ticked is what is left to do. */
  #updated(row: IssueRow): void {
    const patch = (list: ListState): ListState => ({ ...list, rows: list.rows.map((r) => (r.key === row.key ? row : r)) })
    this.set((s) => ({
      dashList: patch(s.dashList),
      issueList: patch(s.issueList),
      selection: { ...s.selection, keys: s.selection.keys.filter((k) => k !== row.key) }
    }))
  }

  // --- Columns -----------------------------------------------------------------------------------

  toggleColumn(table: string, defaults: readonly string[], column: string, on: boolean): void {
    const now = columnsOf(this.state, table, defaults)
    const next = on ? [...now, column] : now.filter((c) => c !== column)
    this.set((s) => ({ columns: { ...s.columns, [table]: COLUMN_ORDER.filter((c) => next.includes(c)) } }))
  }

  setWidth(table: string, column: string, px: number): void {
    const width = Math.max(MIN_WIDTH, Math.round(px))
    this.set((s) => ({ widths: { ...s.widths, [table]: { ...s.widths[table], [column]: width } } }))
  }

  resetColumns(table: string): void {
    this.set((s) => {
      const { [table]: _c, ...columns } = s.columns
      const { [table]: _w, ...widths } = s.widths
      return { columns, widths }
    })
  }

  // --- Pull requests -----------------------------------------------------------------------------

  async checkConflicts(prs: PullRequest[]): Promise<void> {
    if (!Array.isArray(prs)) return
    const keys = prs.filter((pr) => pr.statusId === 1).map((pr) => pr.key)
    if (!keys.length) return
    this.set((s) => ({ prChecks: { ...s.prChecks, ...Object.fromEntries(keys.map((k) => [k, 'checking' as const])) } }))
    for (const key of keys) {
      let check: ConflictCheck
      try {
        const answer = await this.host.request('pullRequests.conflicts', { keys: [key] }, { timeoutMs: 120_000 })
        check = answer[key] ?? { state: 'unknown', reason: 'No answer for this pull request.' }
      } catch (error) {
        check = { state: 'unknown', reason: message(error) }
      }
      this.set((s) => ({ prChecks: { ...s.prChecks, [key]: check } }))
    }
  }

  async loadMyPrs(): Promise<void> {
    const seq = ++this.#myPrsSeq
    this.set((s) => ({ myPrs: { ...s.myPrs, loading: true, error: null } }))
    try {
      const prs: PullRequest[] = await this.host.request('pullRequests.mine', undefined, { timeoutMs: 120_000 })
      if (seq !== this.#myPrsSeq) return
      this.set({ myPrs: { prs, loading: false, error: null } })
      void this.checkConflicts(prs)
    } catch (error) {
      if (seq === this.#myPrsSeq) this.set((s) => ({ myPrs: { ...s.myPrs, loading: false, error: message(error) } }))
    }
  }

  // --- Links -------------------------------------------------------------------------------------

  async openLink(place: Place, url: string): Promise<void> {
    try {
      await this.host.openExternal(url)
    } catch (error) {
      this.say(place, 'danger', message(error))
    }
  }

  /** A link pressed in text: an issue, or a pull request the panel knows, opens here; the rest in the browser. */
  followLink(place: Place, url: string): Promise<void> | void {
    const { detail, myPrs, openPr, session } = this.state
    const issueKey = session && url.startsWith(`https://${session.space}/view/`) ? /\/view\/([A-Z][A-Z0-9_]*-\d+)$/.exec(url)?.[1] : undefined
    if (issueKey) return this.openIssueOfPr(issueKey)
    const pr = [...(detail.issue?.pullRequests ?? []), ...(myPrs.prs ?? [])].find((p) => p.url === url)
    return pr && pr.key !== openPr?.key ? this.openPullRequest(pr) : this.openLink(place, url)
  }

  async linkAction(place: Place, url: string, how: 'copy' | 'browser' | 'orca'): Promise<void> {
    try {
      if (how === 'browser') {
        const { opened } = await this.host.openExternal(url)
        if (!opened) return
      } else if (how === 'copy') await this.host.request('link.copy', { url })
      else await this.host.request('link.openInOrca', { url }, { timeoutMs: 60_000 })
      const done = { copy: 'Copied', browser: 'Opened in the browser', orca: "Opened in Orca's browser" }[how]
      this.say(place, 'success', `${done}: ${url}`)
    } catch (error) {
      this.say(place, 'danger', message(error))
    }
  }

  /** Copies any text (an issue key, a branch name, an answer). */
  async copyText(place: Place, text: string, what = 'Copied'): Promise<void> {
    try {
      await this.host.request('ai.copy', { text })
      this.say(place, 'success', `${what}.`)
    } catch (error) {
      this.say(place, 'danger', message(error))
    }
  }

  // --- Pull request detail -----------------------------------------------------------------------

  openPullRequest(pr: PullRequest): void {
    this.set({ openPr: pr, prDraft: '', notice: null })
    void this.loadPullRequest(pr)
  }

  /** Back to the issue or the screen it was opened from. */
  closePullRequest(): void {
    this.set({ openPr: null, prDraft: '', notice: null })
  }

  openIssueOfPr(key: string): void {
    if (this.state.openKey === key) return this.closePullRequest()
    this.followIssue(key)
  }

  #prLoad = 0

  async loadPullRequest(pr: PullRequest): Promise<void> {
    const load = ++this.#prLoad
    const same = this.state.prDetail.detail?.key === pr.key
    this.set({
      // Reloading keeps what is on screen until the answer comes.
      prDetail: { detail: same ? this.state.prDetail.detail : null, error: null },
      prFiles: { files: [], hasMore: false, loading: false, error: null }
    })
    void this.checkConflicts([pr])
    void this.loadPrFiles()
    try {
      const detail: PullRequestDetail = await this.host.request('pullRequest.get', { key: pr.key }, { timeoutMs: 60_000 })
      if (load === this.#prLoad) this.set({ prDetail: { detail, error: null } })
    } catch (error) {
      if (load === this.#prLoad) this.set({ prDetail: { detail: null, error: message(error) } })
    }
  }

  /** The next page of changed files. */
  async loadPrFiles(): Promise<void> {
    const pr = this.state.openPr
    const before = this.state.prFiles
    if (!pr || before.loading) return
    const load = this.#prLoad
    this.set({ prFiles: { ...before, loading: true, error: null } })
    try {
      const page = await this.host.request('pullRequest.files', { key: pr.key, offset: before.files.length }, { timeoutMs: 60_000 })
      if (load === this.#prLoad) this.set({ prFiles: { files: [...before.files, ...page.files], hasMore: page.hasMore, loading: false, error: null } })
    } catch (error) {
      if (load === this.#prLoad) this.set({ prFiles: { ...before, loading: false, error: message(error) } })
    }
  }

  async commentOnPr(): Promise<void> {
    const { openPr: pr, prDraft, prSending } = this.state
    if (!pr || prSending || !prDraft.trim()) return
    this.set({ prSending: true })
    try {
      const detail: PullRequestDetail = await this.host.request('pullRequest.comment', { key: pr.key, content: prDraft.trim() }, { timeoutMs: 60_000 })
      if (this.state.openPr?.key !== pr.key) return
      this.set({ prDetail: { detail, error: null }, prDraft: '' })
      this.say('prComment', 'success', 'Comment added.')
    } catch (error) {
      if (this.state.openPr?.key === pr.key) this.say('prComment', 'danger', message(error))
    } finally {
      this.set({ prSending: false })
    }
  }

  // --- Issue detail ------------------------------------------------------------------------------

  async openIssue(key: string): Promise<void> {
    this.set({ openKey: key, openPr: null, detail: { issue: null, error: null }, notice: null })
    try {
      const issue: IssueDetail = await this.host.request('issue.get', { key }, { timeoutMs: 120_000 })
      if (this.state.openKey === key) {
        this.set({ detail: { issue, error: null } })
        this.startEditing(issue)
        void this.checkConflicts(issue.pullRequests)
      }
    } catch (error) {
      if (this.state.openKey === key) this.set({ detail: { issue: null, error: message(error) } })
    }
    void this.loadRuns(key)
    if (!this.state.launchOptions) await this.loadLaunchOptions()
    if (this.state.openKey === key) void this.refreshPrompt(key, true)
  }

  openFromList(key: string): void {
    this.set({ trail: [] })
    void this.openIssue(key)
  }

  followIssue(key: string): void {
    const from = this.state.openKey
    if (from) this.set((s) => ({ trail: [...s.trail, from] }))
    void this.openIssue(key)
  }

  backFromIssue(): void {
    const t = this.state.trail
    const previous = t[t.length - 1]
    if (!previous) return this.set({ openKey: null })
    this.set({ trail: t.slice(0, -1) })
    void this.openIssue(previous)
  }

  startEditing(issue: IssueDetail): void {
    const before = this.state.editing
    if (before?.files.length) void this.host.request('files.drop', { ids: before.files.map((f) => f.id) }).catch(() => undefined)
    this.set({ editing: { key: issue.key, fields: issue.fields, comment: '', files: [] }, editingText: false })
    if (this.state.editMeta?.projectId !== issue.projectId) void this.loadEditMeta(issue.projectId)
  }

  async loadEditMeta(projectId: number): Promise<void> {
    this.set({ editMeta: null })
    try {
      this.set({ editMeta: { projectId, meta: await this.host.request('meta.get', { projectId: String(projectId) }) } })
    } catch (error) {
      this.say('fields', 'danger', `Cannot load the project's statuses and members: ${message(error)}`)
    }
  }

  editFields(part: Partial<IssueFields>): void {
    const form = this.state.editing
    if (form) this.set({ editing: { ...form, fields: { ...form.fields, ...part } } })
  }

  editComment(comment: string): void {
    const form = this.state.editing
    if (form) this.set({ editing: { ...form, comment } })
  }

  cancelText(issue: IssueDetail): void {
    const form = this.state.editing
    if (form?.key === issue.key) {
      this.set({ editing: { ...form, fields: { ...form.fields, summary: issue.fields.summary, description: issue.fields.description } } })
    }
    this.set({ editingText: false })
  }

  async discardFields(issue: IssueDetail): Promise<void> {
    if (!(await this.dialogs.confirm({ title: 'Discard the comment and changes?', message: 'What you typed and changed here is lost.', yes: 'Discard', danger: true }))) return
    const form = this.state.editing
    if (form?.key !== issue.key) return
    if (form.files.length) void this.host.request('files.drop', { ids: form.files.map((f) => f.id) }).catch(() => undefined)
    this.set({ editing: { key: issue.key, fields: { ...issue.fields, summary: form.fields.summary, description: form.fields.description }, comment: '', files: [] } })
  }

  async saveIssue(issue: IssueDetail, part: EditPart): Promise<void> {
    const form = this.state.editing
    if (!form || form.key !== issue.key || this.state.saving) return
    const changes = changesOf(issue.fields, form, part)
    if (!Object.keys(changes).length) return
    this.set({ saving: true })
    try {
      const next: IssueDetail = await this.host.request('issue.update', { key: issue.key, changes }, { timeoutMs: 120_000 })
      if (this.state.openKey !== issue.key) return
      // The other part's edits are not saved yet: keep them over what Backlog answered.
      const kept = Object.fromEntries(
        (Object.keys(form.fields) as (keyof IssueFields)[])
          .filter((name) => !inPart(part, name) && !sameValue(form.fields[name], issue.fields[name]))
          .map((name) => [name, form.fields[name]])
      )
      this.set({
        detail: { issue: next, error: null },
        editing: {
          key: next.key,
          fields: { ...next.fields, ...kept },
          comment: part === 'fields' ? '' : form.comment,
          files: part === 'fields' ? [] : form.files
        },
        ...(part === 'text' ? { editingText: false } : {})
      })
      const fields = Object.keys(changes).filter((c) => c !== 'comment' && c !== 'files').length
      const attached = changes.files?.length ?? 0
      const parts = [
        fields ? `Saved ${fields} field${fields > 1 ? 's' : ''}` : null,
        changes.comment || attached ? 'comment added' : null,
        attached ? `${attached} file${attached > 1 ? 's' : ''} attached` : null
      ]
      this.say(part === 'text' ? 'header' : 'fields', 'success', `${parts.filter(Boolean).join(', ')}.`)
    } catch (error) {
      this.say(part === 'text' ? 'header' : 'fields', 'danger', message(error))
    } finally {
      this.set({ saving: false })
    }
  }

  /** Files for the comment chosen in the OS's open dialog (pasted and dropped ones: `putFiles`). */
  async addFiles(issue: IssueDetail): Promise<void> {
    if (this.state.picking) return
    this.set({ picking: true })
    try {
      const got: { files: PendingFile[]; message?: string } = { files: await this.host.request('files.choose', undefined, { timeoutMs: 120_000 }) }
      const form = this.state.editing
      if (!form || form.key !== issue.key) {
        if (got.files.length) void this.host.request('files.drop', { ids: got.files.map((f) => f.id) }).catch(() => undefined)
        return
      }
      if (got.message) this.say('fields', 'warning', got.message)
      if (got.files.length) this.set({ editing: { ...form, files: [...form.files, ...got.files] } })
    } catch (error) {
      this.say('fields', 'danger', message(error))
    } finally {
      this.set({ picking: false })
    }
  }

  /** Files the panel already has (pasted into the comment, or dropped on it), as base64. */
  async putFiles(issue: IssueDetail, files: { name: string; data: string }[]): Promise<void> {
    for (const file of files) {
      try {
        const pending: PendingFile = await this.host.request('files.put', file, { timeoutMs: 60_000 })
        const form = this.state.editing
        if (!form || form.key !== issue.key) {
          void this.host.request('files.drop', { ids: [pending.id] }).catch(() => undefined)
          return
        }
        this.set({ editing: { ...form, files: [...form.files, pending] } })
      } catch (error) {
        this.say('fields', 'danger', `${file.name}: ${message(error)}`)
      }
    }
  }

  async removeFile(issue: IssueDetail, id: string): Promise<void> {
    const file = this.state.editing?.files.find((f) => f.id === id)
    if (!(await this.dialogs.confirm({ title: 'Remove this file from the comment?', message: file?.name, yes: 'Remove', danger: true }))) return
    const form = this.state.editing
    if (!form || form.key !== issue.key) return
    this.set({ editing: { ...form, files: form.files.filter((f) => f.id !== id) } })
    void this.host.request('files.drop', { ids: [id] }).catch(() => undefined)
  }

  /** Inline images, fetched once each through the worker (the frame has no network). */
  #images = new Map<string, Promise<string>>()

  /** A `data:` URL for an image attachment; fails for non-images and very large ones. */
  imageUrl(key: string, attachmentId: number): Promise<string> {
    const id = `${key}#${attachmentId}`
    let url = this.#images.get(id)
    if (!url) {
      url = this.#imageData(key, attachmentId)
      // A failure may be passing (a timeout): let the next view try again.
      url.catch(() => this.#images.delete(id))
      this.#images.set(id, url)
      // Keep the cache bounded: the oldest images go first.
      if (this.#images.size > 60) this.#images.delete(this.#images.keys().next().value!)
    }
    return url
  }

  /** A large image comes in parts, whose base64 joins as it is. */
  async #imageData(key: string, attachmentId: number): Promise<string> {
    let url = ''
    for (let offset: number | null = 0; offset !== null; ) {
      const part: { mime: string; data: string; next: number | null } = await this.host.request('attachment.data', { key, attachmentId, offset }, { timeoutMs: 60_000 })
      url = (url || `data:${part.mime};base64,`) + part.data
      offset = part.next
    }
    return url
  }

  async openAttachment(key: string, attachmentId: number, place: Place = 'attachments'): Promise<void> {
    this.say(place, 'neutral', 'Downloading…')
    try {
      const result = await this.host.request('attachment.open', { key, attachmentId }, { timeoutMs: 120_000 })
      const how = { preview: 'Opened in Orca', folder: 'Saved and opened its folder', external: 'Opened with the system viewer' } as const
      this.say(place, 'success', `${how[result.mode as keyof typeof how]}: ${result.path}`)
    } catch (error) {
      this.say(place, 'danger', message(error))
    }
  }

  // --- Worktrees and agents ----------------------------------------------------------------------

  async loadRuns(key: string): Promise<void> {
    try {
      const runs = await this.host.request('runs.get', { key })
      if (this.state.openKey === key) this.set({ issueRuns: { key, runs } })
    } catch (error) {
      this.say('worktrees', 'danger', `Cannot list the issue's worktrees: ${message(error)}`)
    }
  }

  async focusRun(workspaceId: string): Promise<void> {
    try {
      await this.host.request('runs.focus', { workspaceId })
    } catch (error) {
      this.say('worktrees', 'danger', message(error))
    }
  }

  async linkRun(key: string, workspaceId: string, how: 'link' | 'unlink'): Promise<void> {
    if (how === 'unlink') {
      const run = this.state.issueRuns?.runs.find((r) => r.workspaceId === workspaceId)
      const ok = await this.dialogs.confirm({
        title: `Unlink this worktree from ${key}?`,
        message: run ? `${run.label}: the worktree itself stays.` : 'The worktree itself stays.',
        yes: 'Unlink',
        danger: true
      })
      if (!ok) return
    }
    try {
      const runs = await this.host.request(how === 'link' ? 'runs.link' : 'runs.unlink', { key, workspaceId })
      if (this.state.openKey === key) this.set({ issueRuns: { key, runs } })
    } catch (error) {
      this.say('worktrees', 'danger', message(error))
    }
  }

  async loadLaunchOptions(): Promise<void> {
    try {
      const options: LaunchOptions = await this.host.request('launch.options', undefined, { timeoutMs: 60_000 })
      const c = this.state.choice
      const has = (list: readonly Option[], value: string) => list.some((o) => o.value === value)
      const target = has(options.targets, c.target) ? c.target : (options.focused ?? options.targets[0]?.value ?? '')
      const agent = has(options.agents, c.agent) ? c.agent : (options.defaultAgent ?? '')
      this.set({ launchOptions: options, choice: { target, agent, skill: has(skillsFor(options, target, agent), c.skill) ? c.skill : '' } })
    } catch (error) {
      this.say('launch', 'danger', `Cannot list agents and skills: ${message(error)}`)
    }
  }

  /** Fills the prompt for the current choice; a prompt the person edited stays unless `reset`. */
  async refreshPrompt(key: string, reset = false): Promise<void> {
    const { agent, skill, target } = this.state.choice
    const basis = `${key}|${agent}|${skill}|${skill ? target : ''}`
    const draft = this.state.promptDraft
    if (!agent || (!reset && draft?.edited && draft.basis.startsWith(`${key}|`))) return
    this.set({ promptDraft: { basis, text: '', edited: false } })
    try {
      const { prompt } = await this.host.request('launch.prompt', { key, agent, ...(skill ? { skill, target } : {}) })
      if (this.state.promptDraft?.basis === basis) this.set({ promptDraft: { basis, text: prompt, edited: false } })
    } catch (error) {
      this.say('launch', 'danger', `Cannot write the prompt: ${message(error)}`)
    }
  }

  choose(key: string, part: Partial<State['choice']>): void {
    const before = this.state.choice
    const next = { ...before, ...part }
    const options = this.state.launchOptions
    // Not every workspace and agent has the skill.
    if (options && next.skill && !skillsFor(options, next.target, next.agent).some((k) => k.value === next.skill)) next.skill = ''
    this.set({ choice: next })
    if (part.agent !== undefined || next.skill !== before.skill || (next.skill && next.target !== before.target)) void this.refreshPrompt(key)
  }

  async startAgent(key: string): Promise<void> {
    const { target, agent, skill } = this.state.choice
    const prompt = this.state.promptDraft?.text.trim()
    this.set({ launching: true })
    this.say('launch', 'neutral', 'Starting the agent…')
    try {
      await this.host.request('launch.start', { key, target, agent, ...(skill ? { skill } : {}), ...(prompt ? { prompt } : {}) }, { timeoutMs: 120_000 })
      void this.loadRuns(key)
      const label = this.state.launchOptions?.agents.find((a) => a.value === agent)?.label ?? agent
      this.say('launch', 'success', `${label} started on ${key}${skill ? ` with ${skill}` : ''}.`)
    } catch (error) {
      this.say('launch', 'danger', message(error))
    } finally {
      this.set({ launching: false })
    }
  }

  // --- Quick assign ------------------------------------------------------------------------------

  /** After an assignment: the lists and the open issue show it. */
  #afterAssign(key?: string): void {
    const { screen, openKey, openPr } = this.state
    if (openPr) {
      void this.loadPullRequest(openPr)
      // The issue under it stays as it was until it is shown again.
      if (!openKey && screen === 'home') void this.loadMyPrs()
      return
    }
    if (openKey && (!key || openKey === key)) void this.openIssue(openKey)
    if (screen === 'home') {
      this.loadDashboard()
      void this.loadMyPrs()
    } else if (screen === 'issues') void this.loadIssues()
  }

  /**
   * Assigns an issue to a member, then offers to assign its open pull requests to them too (a
   * second question, since a pull request may rightly stay with someone else).
   */
  async assignIssue(issue: { key: string; projectId?: number; assigneeId?: number | null }, place: Place = 'header'): Promise<void> {
    if (!issue.projectId) return this.say(place, 'danger', 'Open the issue to assign it.')
    const pick = await this.dialogs.pickMember({ title: `Assign ${issue.key} to`, projectId: issue.projectId, current: issue.assigneeId ?? null })
    if (!pick) return
    let next: IssueDetail
    try {
      next = await this.host.request('issue.update', { key: issue.key, changes: { assigneeId: pick.id === null ? '' : String(pick.id) } }, { timeoutMs: 120_000 })
    } catch (error) {
      return this.say(place, 'danger', message(error))
    }
    this.say(place, 'success', pick.id === null ? `${issue.key} is unassigned.` : `Assigned ${issue.key} to ${pick.name}.`)
    const prs = (next.pullRequests ?? []).filter((pr) => pr.statusId === 1 && (pr.assigneeId ?? null) !== pick.id)
    if (prs.length) {
      const yes = await this.dialogs.confirm({
        title: prs.length === 1 ? 'Assign its pull request too?' : `Assign its ${prs.length} open pull requests too?`,
        message: `${prs.map((pr) => `#${pr.number} ${pr.summary} (${pr.repo})`).join('\n')}\n→ ${pick.id === null ? 'nobody' : pick.name}`,
        yes: 'Yes, assign',
        no: 'No'
      })
      if (yes) await this.#assignPrs(prs, pick, place)
    }
    this.#afterAssign(issue.key)
  }

  async #assignPrs(prs: PullRequest[], pick: { id: number | null; name: string }, place: Place): Promise<void> {
    for (const pr of prs) {
      try {
        await this.host.request('pullRequest.assign', { key: pr.key, assigneeId: pick.id })
      } catch (error) {
        return this.say(place, 'danger', `#${pr.number}: ${message(error)}`)
      }
    }
    this.say(place, 'success', `Assigned ${prs.length === 1 ? `#${prs[0]!.number}` : `${prs.length} pull requests`} to ${pick.id === null ? 'nobody' : pick.name} too.`)
  }

  /** Assigns a pull request to a member, then offers to assign the issue it links too. */
  async assignPullRequest(pr: PullRequest, place: Place = 'pullRequests'): Promise<void> {
    if (!pr.projectId) return this.say(place, 'danger', 'Reload the list to assign this pull request.')
    const pick = await this.dialogs.pickMember({ title: `Assign #${pr.number} to`, projectId: pr.projectId, current: pr.assigneeId ?? null })
    if (!pick) return
    try {
      await this.host.request('pullRequest.assign', { key: pr.key, assigneeId: pick.id })
    } catch (error) {
      return this.say(place, 'danger', message(error))
    }
    this.say(place, 'success', `Assigned #${pr.number} to ${pick.id === null ? 'nobody' : pick.name}.`)
    const issueKey = pr.issueKey ?? (this.state.detail.issue?.pullRequests.some((p) => p.key === pr.key) ? this.state.detail.issue.key : null)
    if (issueKey) {
      const yes = await this.dialogs.confirm({
        title: `Assign ${issueKey} too?`,
        message: `The issue this pull request links → ${pick.id === null ? 'nobody' : pick.name}`,
        yes: 'Yes, assign',
        no: 'No'
      })
      if (yes) {
        try {
          await this.host.request('issue.update', { key: issueKey, changes: { assigneeId: pick.id === null ? '' : String(pick.id) } }, { timeoutMs: 120_000 })
          this.say(place, 'success', `Assigned #${pr.number} and ${issueKey} to ${pick.id === null ? 'nobody' : pick.name}.`)
        } catch (error) {
          this.say(place, 'danger', `${issueKey}: ${message(error)}`)
        }
      }
    }
    this.#afterAssign(issueKey ?? undefined)
  }

  // --- backlog-mcp-server for the agents ----------------------------------------------------------

  async loadMcp(): Promise<void> {
    try {
      this.set({ mcp: await this.host.request('mcp.status', undefined, { timeoutMs: 60_000 }) })
    } catch {
      this.set({ mcp: [] })
    }
  }

  /** A place with keys only for other spaces than the one in use. */
  mcpPlaceOtherSpace(place: McpPlace): boolean {
    const space = this.state.session?.space
    return Boolean(place.configured && space && place.spaces.length && !place.spaces.includes(space))
  }

  /** Some place of the agent lacks the server, or has it for another space. */
  mcpNeedsSetUp(agent: McpAgent): boolean {
    return agent.places.some((p) => !p.configured || this.mcpPlaceOtherSpace(p))
  }

  /** Agents on this computer that miss backlog-mcp-server somewhere (or have another space's). */
  mcpMissing(): McpAgent[] {
    return (this.state.mcp ?? []).filter((a) => a.available && this.mcpNeedsSetUp(a))
  }

  /** Takes backlog-mcp-server out of one agent's config, after a yes. */
  async removeMcp(agent: McpAgent): Promise<void> {
    if (this.state.mcpInstalling) return
    const ok = await this.dialogs.confirm({
      title: `Remove backlog-mcp-server from ${agent.label}?`,
      message: [
        `${agent.label} will no longer read Backlog. Its entry and API key go from:`,
        ...agent.places.filter((p) => p.configured).map((p) => `• ${p.label}: ${p.config}`)
      ].join('\n'),
      yes: 'Remove',
      no: 'Keep it'
    })
    if (!ok) return
    this.set({ mcpInstalling: true })
    try {
      const { agents } = await this.host.request('mcp.remove', { agent: agent.id }, { timeoutMs: 120_000 })
      this.set({ mcp: agents })
      this.say('settings', 'success', `${agent.label} no longer has backlog-mcp-server.`)
    } catch (error) {
      this.say('settings', 'danger', message(error))
    } finally {
      this.set({ mcpInstalling: false })
    }
  }

  /** Home suggests it only when an agent is here and none has it. */
  showMcpHint(): boolean {
    const mcp = this.state.mcp
    return Boolean(mcp && !this.state.mcpHintDismissed && mcp.some((a) => a.available) && !mcp.some((a) => a.places.some((p) => p.configured)))
  }

  /** Sets it up for `agents` (every one that lacks it, by default), after a yes. */
  async installMcp(agents: McpAgent[] = this.mcpMissing(), place: Place = 'settings'): Promise<void> {
    if (!agents.length || this.state.mcpInstalling) return
    const space = this.state.session?.space ?? 'your space'
    const names = agents.map((a) => a.label).join(', ')
    const replaced = [...new Set(agents.flatMap((a) => a.places.flatMap((p) => (p.configured ? p.spaces : []))))].filter((x) => x !== space)
    const inWorkspace = agents.some((a) => a.places.some((p) => p.workspace))
    const ok = await this.dialogs.confirm({
      title: `Set up backlog-mcp-server for ${names}?`,
      message: [
        `${names} can then read and update Backlog for you.`,
        `It runs "npx -y backlog-mcp-server" with ${space} and this account's API key, which is saved in:`,
        ...agents.flatMap((a) => a.places.map((p) => `• ${a.label}, ${p.label.toLowerCase()}: ${p.config}`)),
        ...(inWorkspace ? ["Files in this workspace are kept out of git (.git/info/exclude); one the repository commits is left alone."] : []),
        ...(replaced.length ? [`The backlog server set up for ${replaced.join(', ')} is replaced.`] : [])
      ].join('\n'),
      yes: 'Set up',
      no: 'Not now'
    })
    if (!ok) return
    this.set({ mcpInstalling: true })
    try {
      const { agents: next, results } = await this.host.request('mcp.install', { agents: agents.map((a) => a.id) }, { timeoutMs: 120_000 })
      this.set({ mcp: next })
      const failed = results.filter((r: { ok: boolean }) => !r.ok)
      this.say(place, failed.length ? 'danger' : 'success', results.map((r: { message: string }) => r.message).join(' '))
    } catch (error) {
      this.say(place, 'danger', message(error))
    } finally {
      this.set({ mcpInstalling: false })
    }
  }

  // --- Settings ----------------------------------------------------------------------------------

  /** Settings, with `section` (a Section id) open. */
  openSettings(section?: string): void {
    if (section) this.set((s) => ({ closedSections: s.closedSections.filter((id) => id !== section), focusSection: section }))
    this.goTo('settings')
    void this.loadSettings()
  }

  async loadSettings(): Promise<void> {
    void this.loadMcp()
    void this.loadConnection()
    void this.loadNotify()
    void this.loadAudit()
    try {
      this.set({ settings: await this.host.request('settings.get') })
    } catch (error) {
      this.set({ authError: message(error) })
    }
  }

  async loadAudit(): Promise<void> {
    this.set({ confirmClear: false })
    try {
      this.set({ audit: await this.host.request('audit.list') })
    } catch (error) {
      this.set({ audit: [], authError: message(error) })
    }
  }

  async clearAudit(): Promise<void> {
    const ok = await this.dialogs.confirm({ title: 'Clear the audit log?', message: 'Every entry on this computer is deleted.', yes: 'Clear', danger: true })
    if (!ok) return
    this.set({ confirmClear: false, audit: await this.host.request('audit.clear') })
  }

  async loadConnection(): Promise<void> {
    try {
      this.set({ connection: await this.host.request('connection.get') })
    } catch (error) {
      this.set({ connectionTest: { tone: 'danger', text: message(error) } })
    }
  }

  async setConnection(part: { system?: boolean; caFile?: string }): Promise<void> {
    const now = this.state.connection
    if (!now) return
    this.set({ connectionTest: null })
    try {
      this.set({ connection: await this.host.request('connection.set', { system: now.system, caFile: now.caFile, ...part }) })
    } catch (error) {
      this.set({ connectionTest: { tone: 'danger', text: message(error) } })
    }
  }

  async testConnection(): Promise<void> {
    this.set({ connectionTest: { tone: 'neutral', text: 'Testing…' } })
    try {
      const { ok, message: text } = await this.host.request('connection.test')
      this.set({ connectionTest: { tone: ok ? 'success' : 'danger', text } })
    } catch (error) {
      this.set({ connectionTest: { tone: 'danger', text: message(error) } })
    }
  }

  async loadNotify(): Promise<void> {
    try {
      this.set({ notify: await this.host.request('notify.get') })
    } catch (error) {
      this.set({ notifyNote: { tone: 'danger', text: message(error) } })
    }
  }

  async setNotify(part: Partial<NotifySettings>): Promise<void> {
    this.set({ notifyNote: null })
    try {
      this.set({ notify: await this.host.request('notify.set', part) })
    } catch (error) {
      this.set({ notifyNote: { tone: 'danger', text: message(error) } })
    }
  }

  async checkNotify(): Promise<void> {
    const before = this.state.notify?.shown ?? 0
    this.set({ notifyNote: { tone: 'neutral', text: 'Checking…' } })
    try {
      const notify = await this.host.request('notify.check')
      const found = notify.shown - before
      this.set({
        notify,
        notifyNote: notify.error ? null : { tone: 'success', text: found ? `Shown ${found} notification${found === 1 ? '' : 's'}.` : 'Nothing new.' }
      })
    } catch (error) {
      this.set({ notifyNote: { tone: 'danger', text: message(error) } })
    }
  }

  async testNotify(): Promise<void> {
    try {
      const { delivered } = await this.host.request('notify.test')
      this.set({
        notifyNote: delivered
          ? { tone: 'success', text: 'Sent a test notification.' }
          : { tone: 'warning', text: "The system did not show it: check that notifications are allowed for Orca in your OS settings." }
      })
    } catch (error) {
      this.set({ notifyNote: { tone: 'danger', text: message(error) } })
    }
  }

  async mapProject(projectId: string, accountId: string): Promise<void> {
    this.set({ settings: await this.host.request('settings.map', { projectId, accountId }) })
  }

  // --- A newer release ---------------------------------------------------------------------------

  async loadUpdate(): Promise<void> {
    const found = await this.host.request('update.get').catch(() => null)
    if (found) this.set({ update: found.newer ?? null })
  }

  /** The release notes in Orca's browser, else the computer's. */
  async openUpdate(): Promise<void> {
    const url = this.state.update?.url
    try {
      await this.host.request('update.open', undefined, { timeoutMs: 90_000 })
    } catch {
      if (url) await this.host.openExternal(url).catch(() => undefined)
    }
  }

  // --- Backlog AI --------------------------------------------------------------------------------

  async loadAiStatus(recheck = false): Promise<void> {
    try {
      const { state, reason } = await this.host.request('ai.status', { recheck }, { timeoutMs: 60_000 })
      this.#setAiStatus(state, reason)
    } catch (error) {
      this.#setAiStatus('unknown', message(error))
    }
  }

  /** Keeps the status; when the chat becomes usable with its screen open, its chats load. */
  #setAiStatus(state: NonNullable<State['aiStatus']>, reason?: string): void {
    const before = this.state.aiStatus
    this.set({ aiStatus: state, aiStatusReason: reason ?? null })
    if (state === 'available' && before !== 'available' && this.state.screen === 'ai') void this.loadAiHistory()
  }

  #aiWatching = false

  /** Looks whether the person has signed in on the web since; asked on a timer by the sign-in step. */
  async watchAi(): Promise<void> {
    // Not told yet: the first check is still running.
    if (this.#aiWatching || !this.state.aiStatus || this.state.aiStatus === 'available') return
    this.#aiWatching = true
    const space = this.state.session?.space
    try {
      const { state } = await this.host.request('ai.status', { watch: true }, { timeoutMs: 60_000 })
      // Only good news: a look that found nothing new leaves the screen as it is.
      if (state === 'available' && this.state.session?.space === space) this.#setAiStatus(state)
    } catch {
      // The next look tells.
    } finally {
      this.#aiWatching = false
    }
  }

  openAi(): void {
    this.goTo('ai')
    if (this.state.aiStatus === 'available') void this.loadAiHistory()
  }

  /** After signing in (or a failed check): asks again, and loads the chats once it is there. */
  async checkAiAgain(): Promise<void> {
    await this.loadAiStatus(true)
  }

  /** A failure from the chat; "log in" turns the screen into the sign-in step. */
  #aiFailed(error: unknown): void {
    const text = message(error)
    if (/^Log in to /.test(text)) this.set({ aiStatus: 'signedOut', aiStatusReason: null })
    else this.say('ai', 'danger', text)
  }

  newAiChat(): void {
    this.set({ aiChat: { threadId: null, title: null, turns: [] }, aiShowHistory: false })
  }

  async loadAiHistory(): Promise<void> {
    try {
      const history: AiHistory = await this.host.request('ai.history', undefined, { timeoutMs: 60_000 })
      const chat = this.state.aiChat
      const title = history.threads.find((t) => t.id === chat.threadId)?.title
      this.set({ aiHistory: history, ...(title && title !== chat.title ? { aiChat: { ...chat, title } } : {}) })
    } catch (error) {
      this.#aiFailed(error)
    }
  }

  async openAiThread(thread: { id: string; title: string }): Promise<void> {
    if (this.state.aiAsking) return
    this.set({ aiShowHistory: false, aiLoading: thread.id })
    try {
      const { turns, more } = await this.host.request('ai.thread', { threadId: thread.id }, { timeoutMs: 60_000 })
      this.set({ aiChat: { threadId: thread.id, title: thread.title, turns, more } })
    } catch (error) {
      this.#aiFailed(error)
    } finally {
      this.set({ aiLoading: null })
    }
  }

  async askAi(): Promise<void> {
    const question = this.state.aiDraft.trim()
    if (!question || this.state.aiAsking || this.state.aiDeciding) return
    const { threadId } = this.state.aiChat
    this.set({ aiAsking: question, aiDraft: '' })
    try {
      const answer: AiAnswer = await this.host.request('ai.ask', { question, threadId }, { timeoutMs: 120_000 })
      const chat = this.state.aiChat
      this.set({ aiChat: { ...chat, threadId: answer.threadId ?? chat.threadId, turns: [...chat.turns, { question, answer }] } })
      // Backlog names a new chat a few seconds after its first answer.
      if (!chat.threadId) setTimeout(() => void this.loadAiHistory(), 4000)
      else void this.loadAiHistory()
    } catch (error) {
      if (!this.state.aiDraft) this.set({ aiDraft: question })
      this.#aiFailed(error)
    } finally {
      this.set({ aiAsking: null })
    }
  }

  /**
   * Says yes or no to a change the assistant proposed. Yes makes it in Backlog, as the person; a
   * deletion asks once more. The rest of the assistant's answer joins the turn.
   */
  async decideAi(approval: AiApproval, approved: boolean): Promise<void> {
    if (this.state.aiDeciding || this.state.aiAsking) return
    if (approved && /^(delete|remove)-/.test(approval.tool)) {
      const yes = await this.dialogs.confirm({ title: `Let Backlog AI ${toolLabel(approval.tool)}?`, message: 'It is done in Backlog at once, as you.', yes: 'Approve', danger: true })
      if (!yes || this.state.aiDeciding) return
    }
    const { toolCallId, tool } = approval
    this.set({ aiDeciding: toolCallId, notice: null })
    const settle = (next: (turn: AiTurn) => AiTurn) =>
      this.set((s) => ({
        aiChat: { ...s.aiChat, turns: s.aiChat.turns.map((t) => (t.answer.approvals.some((a) => a.toolCallId === toolCallId) ? next(t) : t)) }
      }))
    try {
      const rest: AiDecision = await this.host.request('ai.decide', { toolCallId, approved }, { timeoutMs: 120_000 })
      settle((t) => ({
        ...t,
        decided: [...(t.decided ?? []), { tool, approved, failed: rest.failed }],
        answer: {
          ...t.answer,
          text: [t.answer.text, rest.text].filter((x) => x.trim()).join('\n\n'),
          tools: [...new Set([...t.answer.tools, ...rest.tools])],
          approvals: [...t.answer.approvals.filter((a) => a.toolCallId !== toolCallId && !rest.approvals.some((r) => r.toolCallId === a.toolCallId)), ...rest.approvals]
        }
      }))
    } catch (error) {
      const text = message(error)
      // Signed out: it still waits. Otherwise it is over here, and Backlog tells what came of it.
      if (!/^Log in to /.test(text)) settle((t) => ({ ...t, answer: { ...t.answer, approvals: t.answer.approvals.map((a) => (a.toolCallId === toolCallId ? { ...a, runId: null } : a)) } }))
      this.#aiFailed(error)
    } finally {
      this.set({ aiDeciding: null })
    }
  }

  // --- Saved prompts (Backlog AI's own list) ---

  async loadAiPrompts(): Promise<void> {
    // An extra: without it the chat works as before, so a failure stays quiet.
    const prompts: AiPrompts | null = await this.host.request('ai.prompts', undefined, { timeoutMs: 60_000 }).catch(() => null)
    if (prompts?.items) this.set({ aiPrompts: prompts })
  }

  editAiPrompt(prompt?: { id: string; title: string; body: string }): void {
    this.set({ aiPromptForm: { id: prompt?.id ?? null, title: prompt?.title ?? '', body: prompt?.body ?? this.state.aiDraft.trim(), saving: false, error: null } })
  }

  async saveAiPrompt(): Promise<void> {
    const form = this.state.aiPromptForm
    if (!form || form.saving || !form.body.trim()) return
    this.set({ aiPromptForm: { ...form, saving: true, error: null } })
    try {
      const { id, title, body } = form
      this.set({ aiPrompts: await this.host.request('ai.prompt.save', { id, title, body }, { timeoutMs: 60_000 }), aiPromptForm: null })
    } catch (error) {
      this.set({ aiPromptForm: { ...form, saving: false, error: message(error) } })
    }
  }

  async deleteAiPrompt(prompt: { id: string; title: string; body: string; scheduled: boolean }): Promise<void> {
    const name = prompt.title || prompt.body
    const ok = await this.dialogs.confirm({
      title: 'Delete this prompt?',
      message: `${name.slice(0, 120)}${prompt.scheduled ? ' (its schedule stops too)' : ''}. It goes from Backlog on the web as well.`,
      yes: 'Delete',
      danger: true
    })
    if (!ok) return
    try {
      this.set({ aiPrompts: await this.host.request('ai.prompt.delete', { id: prompt.id }, { timeoutMs: 60_000 }) })
    } catch (error) {
      this.#aiFailed(error)
    }
  }

  /** A new chat that starts with `question` (Summarize on an issue). */
  askAiAbout(question: string): void {
    this.goTo('ai')
    this.newAiChat()
    this.set({ aiDraft: question })
    void this.askAi()
    void this.loadAiHistory()
  }

  /**
   * Shows the space in Orca's browser (to sign in, or the web chat); when Orca's browser cannot
   * take it, the computer's browser opens it instead of an error.
   */
  async openAiOnWeb(): Promise<void> {
    if (this.state.aiOpening) return
    this.set({ aiOpening: true })
    try {
      await this.host.request('ai.open', { threadId: this.state.aiChat.threadId }, { timeoutMs: 90_000 })
    } catch {
      const space = this.state.session?.space
      if (space) await this.host.openExternal(`https://${space}/dashboard`).catch(() => undefined)
    } finally {
      this.set({ aiOpening: false })
    }
  }
}
