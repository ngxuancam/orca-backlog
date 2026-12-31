// Mock data only: a fictional "Acme Shop" space, for `orca plugin check`, the README screenshots
// and the web panel's preview (src/web/preview.ts). Nothing here comes from a real space.
import type { AuthState, ConflictCheck, IssueDetail, IssueRow, Meta } from './protocol'

const hour = 3_600_000
const now = Date.now()

export const auth: AuthState = {
  session: { accountId: 'acme.backlog.com.1', space: 'acme.backlog.com', me: { id: 1, name: 'Alex Kim', userId: 'alex' } },
  accounts: [
    { id: 'acme.backlog.com.1', space: 'acme.backlog.com', name: 'Alex Kim' },
    { id: 'side.backlog.jp.7', space: 'side.backlog.jp', name: 'Alex (side project)' }
  ],
  orcaProject: { value: 'p1', label: 'acme-shop' }
}

const option = (value: string, label: string) => ({ value, label })
const meta: Meta = {
  projects: [option('10', 'Acme Shop (SHOP)'), option('11', 'Acme Mobile (MOB)'), option('12', 'Design System (DS)')],
  statuses: [option('1', 'Open'), option('2', 'In Progress'), option('3', 'Resolved'), option('4', 'Closed')],
  priorities: [option('2', 'High'), option('3', 'Normal'), option('4', 'Low')],
  users: [option('1', 'Alex Kim'), option('2', 'Sam Lee'), option('3', 'Mina Park')],
  resolutions: [option('0', 'Fixed'), option('1', "Won't Fix"), option('2', 'Invalid')],
  issueTypes: [option('20', 'Bug'), option('21', 'Task'), option('22', 'Feature')],
  categories: [option('30', 'Checkout'), option('31', 'Search'), option('32', 'Accounts')],
  versions: [option('40', 'Sprint 12'), option('41', 'Sprint 13'), option('42', 'v2.0')]
}

const row = (key: string, summary: string, statusId: number, priority: string, due: string | null, ago: number): IssueRow => ({
  key,
  summary,
  status: meta.statuses.find((s) => s.value === String(statusId))!.label,
  statusId,
  priority,
  type: 'Task',
  typeColor: '#a1af2f',
  due,
  updated: now - ago * hour,
  assignee: 'Alex Kim',
  createdUser: 'Sam Lee',
  updatedUser: 'Alex Kim',
  created: now - (ago + 48) * hour,
  startDate: null,
  category: 'Checkout',
  milestone: 'Sprint 13',
  version: '',
  resolution: '',
  estimatedHours: 3,
  actualHours: null,
  projectId: key.startsWith('MOB') ? 11 : key.startsWith('DS') ? 12 : 10,
  assigneeId: 1
})
const rows: IssueRow[] = [
  row('SHOP-142', 'Apple Pay button misaligned on checkout', 2, 'High', '2026-12-02', 1),
  row('SHOP-139', 'Search suggestions ignore accents', 1, 'Normal', '2026-12-05', 5),
  row('SHOP-131', 'Add order history export (CSV)', 1, 'Normal', null, 20),
  row('MOB-88', 'Push notification opens the wrong tab', 2, 'High', '2026-11-28', 26),
  row('SHOP-120', 'Password reset email has broken link', 3, 'Low', null, 50),
  row('DS-17', 'Button focus ring contrast below AA', 1, 'Normal', '2026-12-10', 72)
]

const detail: IssueDetail = {
  ...rows[0]!,
  type: 'Bug',
  typeColor: '#ea733b',
  url: 'https://acme.backlog.com/view/SHOP-142',
  links: [
    { url: 'https://acme.backlog.com/view/SHOP-142', label: 'This issue in Backlog', from: 'issue' },
    { url: 'https://acme.backlog.com/git/SHOP/web/pullRequests/318', label: '#318 Align Apple Pay button with the card form', from: 'pull request' },
    { url: 'https://developer.apple.com/design/human-interface-guidelines/apple-pay', label: 'developer.apple.com/design/human-interface-guidelines/apple-pay', from: 'description' }
  ],
  projectId: 10,
  fields: {
    summary: 'Apple Pay button misaligned on checkout',
    description: 'Steps to reproduce: open the cart on Safari 18, go to Checkout.',
    statusId: '2',
    resolutionId: '',
    assigneeId: '1',
    priorityId: '2',
    issueTypeId: '20',
    categoryIds: ['30'],
    milestoneIds: ['41'],
    versionIds: [],
    startDate: '2026-11-24',
    dueDate: '2026-12-02',
    estimatedHours: '3',
    actualHours: ''
  },
  description: [
    '### Steps to reproduce',
    '1. Open the cart on Safari 18',
    '2. Go to **Checkout**',
    '',
    '### Expected',
    'The Apple Pay button lines up with the card form.',
    '',
    '### Actual',
    'It sits 12px lower and overlaps the total.'
  ].join('\n'),
  assignee: 'Alex Kim',
  createdUser: 'Sam Lee',
  created: now - 30 * hour,
  startDate: '2026-11-24',
  milestones: ['Sprint 13'],
  categories: ['Checkout'],
  attachments: [
    { id: 1, name: 'checkout-safari.png', size: 184_320, kind: 'image' },
    { id: 2, name: 'repro.mp4', size: 2_411_000, kind: 'video' },
    { id: 3, name: 'har-export.har', size: 96_000, kind: 'file' }
  ],
  comments: [
    { id: 1, author: 'Sam Lee', content: 'Also happens on iPad.  \nScreenshot attached.', created: now - 20 * hour },
    { id: 2, author: 'Alex Kim', content: 'Fixed the flex alignment, PR is up for review.', changes: [{ field: 'Status', from: 'Open', to: 'In Progress' }], created: now - 2 * hour },
    { id: 3, author: 'Alex Kim', content: 'Add [SHOP/shop-web#212](https://acme.backlog.com/git/SHOP/shop-web/pullRequests/212) Fix Apple Pay button alignment on Safari', created: now - 2 * hour },
    { id: 4, author: 'Sam Lee', content: '', changes: [{ field: 'Assignee', from: 'Sam Lee', to: 'Alex Kim' }, { field: 'Milestone', from: null, to: 'Sprint 13' }, { field: 'Description', from: null, to: null }], created: now - hour }
  ],
  parent: { key: 'SHOP-100', summary: 'Checkout polish for v2.0', status: 'In Progress', statusId: 2 },
  children: [],
  related: [{ key: 'MOB-88', summary: 'Push notification opens the wrong tab', status: 'In Progress', statusId: 2 }],
  pullRequests: [
    {
      key: '5-212',
      number: 212,
      summary: 'Fix Apple Pay button alignment on Safari',
      repo: 'shop-web',
      branch: 'fix/SHOP-142',
      base: 'main',
      status: 'Open',
      statusId: 1,
      author: 'Alex Kim',
      updated: now - 2 * hour,
      url: 'https://acme.backlog.com/git/SHOP/shop-web/pullRequests/212'
    }
  ]
}

export const requests = {
  'auth.status': () => auth,
  'meta.get': () => meta,
  'issues.list': () => ({ issues: rows, total: rows.length }),
  'issues.count': () => ({ count: 3 }),
  'issue.get': () => detail,
  'launch.options': () => ({
    targets: [option('ws:1', 'acme-shop / main'), option('new:p1|local', '+ New worktree in acme-shop')],
    agents: [option('claude', 'Claude'), option('codex', 'Codex')],
    skills: [{ value: 'code-review', label: 'code-review', providers: ['claude'] }],
    focused: 'ws:1',
    defaultAgent: 'claude'
  }),
  'settings.get': () => ({
    accounts: auth.accounts,
    projects: [
      { value: 'p1', label: 'acme-shop', accountId: 'acme.backlog.com.1' },
      { value: 'p2', label: 'side-hustle', accountId: 'side.backlog.jp.7' },
      { value: 'p3', label: 'dotfiles', accountId: '' }
    ]
  }),
  'credentials.found': () => [],
  'pullRequests.mine': () => [
    { ...detail.pullRequests[0]!, project: 'Acme Shop (SHOP)' },
    {
      key: '5-215',
      number: 215,
      summary: 'Cache product images on the CDN',
      repo: 'shop-web',
      branch: 'feature/SHOP-150',
      base: 'main',
      status: 'Open',
      statusId: 1,
      author: 'Alex Kim',
      updated: now - 5 * hour,
      url: 'https://acme.backlog.com/git/SHOP/shop-web/pullRequests/215',
      project: 'Acme Shop (SHOP)'
    }
  ],
  'refs.search': ({ query }: { query: string }) =>
    [
      ...rows.map((r) => ({ kind: 'issue', ref: r.key, summary: r.summary, status: r.status })),
      { kind: 'pr', ref: 'SHOP/shop-web#212', summary: 'Fix Apple Pay button alignment on Safari', status: 'Open' }
    ].filter((r) => `${r.ref} ${r.summary}`.toLowerCase().includes(query.toLowerCase())),
  'pullRequests.conflicts': (input: { keys: string[] }) =>
    Object.fromEntries(
      input.keys.map((k): [string, ConflictCheck] => [k, k === '5-215' ? { state: 'conflict', files: ['src/cdn.ts'] } : { state: 'clean' }])
    ),
  'audit.list': () => [
    { id: 'a3', at: now - 5 * 60_000, action: 'Updated issue', api: 'PATCH /api/v2/issues/SHOP-142', target: 'SHOP-142', details: 'status → 2; comment "Fix is up for review"', space: 'acme.backlog.com', ok: true },
    { id: 'a2', at: now - 40 * 60_000, action: 'Started agent', api: 'orca agent launch', target: 'SHOP-142', details: 'claude · fixbug-backlog', space: 'acme.backlog.com', ok: true },
    { id: 'a1', at: now - 2 * hour, action: 'Commented on issue', api: 'POST /api/v2/issues/MOB-88/comments', target: 'MOB-88', details: 'comment "Can reproduce on iOS 18"', space: 'acme.backlog.com', ok: false, error: 'Backlog 403: No permission' }
  ],
  'launch.prompt': (input: { key: string; skill?: string }) => ({ prompt: input.skill ? `/${input.skill} ${input.key}` : `Work on Backlog issue ${input.key}` }),
  'connection.get': () => ({ system: true, caFile: '', node: 146, systemCount: 61, fileCount: 0 }),
  'notify.get': () => ({ enabled: true, everyMinutes: 5, lastCheck: now - 2 * 60_000, error: null, shown: 3 })
}


export const signedOutRequests = {
  'auth.status': () => ({ session: null, accounts: [], orcaProject: null }),
  'credentials.found': () => [
    { id: 'c1', space: 'acme.backlog.com', app: 'Claude Code', file: '~/.claude.json', keyHint: '…9f2c', saved: false },
    { id: 'c2', space: 'old-team.backlog.jp', app: 'This workspace', file: '~/acme-shop/.mcp.json', keyHint: '…71ab', saved: false, error: 'Backlog 401: Authentication failure' }
  ]
}
