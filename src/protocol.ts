// The panel <-> worker contract, declared once: src/web (the panel) and src/worker.ts both read it.

/** A release of this plugin newer than the one installed. */
export type NewerRelease = { version: string; url: string }

/** A choice; `color` (`#rrggbb`) for statuses and issue types, drawn as a dot like Backlog's. */
export type Option = { value: string; label: string; color?: string }

/** An image reference in issue text: `![alt](attachment:<id>)`, drawn as an Open preview button. */
export const ATTACHMENT_SCHEME = 'attachment:'

/** A saved Backlog login: one user in one space. */
export type Account = { id: string; space: string; name: string }

export type Session = {
  accountId: string
  space: string
  me: { id: number; name: string; userId: string }
}

/** The account in use, chosen for the Orca project in focus. */
export type AuthState = {
  session: Session | null
  accounts: Account[]
  /** The focused Orca project: switching account while in it remembers the choice for it. */
  orcaProject: Option | null
  error?: string
}

/**
 * A backlog-mcp-server entry found in another app's config on this machine, listed only after the
 * person presses Import from another app. The key stays in the worker.
 */
export type FoundCredential = {
  id: string
  space: string
  /** The app the config belongs to, e.g. `Cursor`. */
  app: string
  /** The config file, `~` for the home folder. */
  file: string
  /** The key's last characters, to tell entries apart. */
  keyHint: string
  /** Already a saved account. */
  saved: boolean
  /** Why signing in with it failed, when it was tried. */
  error?: string
}

/** A workspace an agent was started in for an issue, remembered on this computer. */
export type IssueRun = {
  workspaceId: string
  /** `project / worktree`, as Orca names it now. */
  label: string
  branch: string | null
  /** `''` for a worktree linked by hand, with no agent started. */
  agent: string
  skill?: string
  startedAt: number
  /** Linked by hand to the issue, not by starting an agent there. */
  linked?: boolean
}

/** Desktop notifications of new issues (assigned to me, or added with me notified). */
export type NotifySettings = { enabled: boolean; everyMinutes: number }
export type NotifyStatus = NotifySettings & {
  /** When every account was last checked in this run of the worker. */
  lastCheck: number | null
  /** Why the last check failed, per space. */
  error: string | null
  /** Notifications shown since the worker started. */
  shown: number
}

export type AccountSettings = {
  accounts: Account[]
  /** Orca projects, each with the account it uses (`''`: the last used one). */
  projects: (Option & { accountId: string })[]
}

/** Extra CA certificates HTTPS trusts, for company proxies and antivirus that re-sign it. */
export type CertificateSettings = {
  /** Trust the OS certificate store (on by default). */
  system: boolean
  /** A PEM file with more CA certificates; `''` for none. */
  caFile: string
}

export type CertificateStatus = CertificateSettings & {
  /** How many certificates each source adds. */
  node: number
  systemCount: number
  fileCount: number
  error?: string
}

export type Meta = {
  projects: Option[]
  statuses: Option[]
  priorities: Option[]
  /** Members of the project, or of every project; `value` is the user id. */
  users: Option[]
  resolutions: Option[]
  /** Per project: empty until one project is chosen. */
  issueTypes: Option[]
  categories: Option[]
  /** Backlog's versions, which also serve as milestones. */
  versions: Option[]
}

/** Backlog's `parentChild`: 0 all, 1 exclude subtasks, 2 subtasks only, 3 neither, 4 parents only. */
export type Subtasking = '0' | '1' | '2' | '3' | '4'

/** Backlog dashboard due tabs. */
export type DueFilter = 'all' | '4days' | 'today' | 'overdue'

/**
 * Filters shared by the dashboard and the issue list. `status`: a status id, `notClosed`
 * (Backlog's default view) or `all`. `assignee`: `me`, `all` or a user id (default `me`).
 */
export type IssueFilter = {
  projectId?: string
  status: string
  priorityId?: string
  keyword?: string
  assignee?: string
  /** Only issues I created. */
  createdByMe?: boolean
  due?: DueFilter
  /** Advanced search: an id each (`all` or absent: any). */
  issueTypeId?: string
  categoryId?: string
  versionId?: string
  milestoneId?: string
  createdUserId?: string
  resolutionId?: string
  parentChild?: Subtasking
  /** Only issues with attachments / shared files. */
  attachment?: boolean
  sharedFile?: boolean
}

export type IssueQuery = IssueFilter & {
  sort: SortKey
  order: 'asc' | 'desc'
  offset: number
}

/** Backlog's own `sort` values the table can ask for. */
/** Backlog's own `sort` values the tables use. */
export type SortKey =
  | 'updated'
  | 'created'
  | 'summary'
  | 'status'
  | 'priority'
  | 'dueDate'
  | 'issueType'
  | 'assignee'
  | 'createdUser'
  | 'updatedUser'
  | 'startDate'
  | 'category'
  | 'milestone'
  | 'version'
  | 'estimatedHours'
  | 'actualHours'

export type IssueRow = {
  key: string
  summary: string
  status: string
  statusId: number
  /** The status's colour in Backlog, `#rrggbb` (custom statuses have their own). */
  statusColor?: string | null
  priority: string
  type: string
  /** The issue type's colour in Backlog, `#rrggbb`. */
  typeColor: string | null
  due: string | null
  updated: number
  assignee: string | null
  createdUser: string | null
  updatedUser: string | null
  created: number
  startDate: string | null
  /** Names joined with `, `; `''` for none. */
  category: string
  milestone: string
  version: string
  resolution: string
  estimatedHours: number | null
  actualHours: number | null
  /** For quick assign and avatars. */
  projectId?: number
  assigneeId?: number | null
  createdUserId?: number | null
}

export type AttachmentKind = 'image' | 'video' | 'file'

/** Another issue this one links to. */
export type LinkedIssue = { key: string; summary: string; status: string; statusId: number }

/** A Backlog pull request whose "related issue" is this one. */
export type PullRequest = {
  key: string
  number: number
  summary: string
  repo: string
  branch: string
  base: string
  status: string
  statusId: number
  author: string | null
  updated: number
  url: string
  /** The Backlog project, `Name (KEY)`; set where PRs of several projects are listed. */
  project?: string
  projectId?: number
  assignee?: string | null
  assigneeId?: number | null
  /** The issue the pull request links, when it links one. */
  issueKey?: string | null
}

/** An issue or pull request to name in a comment; `ref` is what goes in the text (`APP-1`, `APP/web#12`). */
export type RefHit = { kind: 'issue' | 'pr'; ref: string; summary: string; status: string }

/** One value changed with a comment; `null`: none. Both `null`: only that it changed (a description). */
export type CommentChange = { field: string; from: string | null; to: string | null }

/** A pull request opened in the panel. */
export type PullRequestDetail = PullRequest & {
  description: string
  created: number
  /** Oldest first; `moreComments`: Backlog has older ones than these. */
  comments: { id: number; author: string; authorId: number; content: string; changes?: CommentChange[]; created: number }[]
  moreComments: boolean
}

/** One changed file; `patch` is its unified diff, null when Backlog gives none or it is `tooLarge`. */
export type PullRequestFile = { path: string; changeType: string; patch: string | null; tooLarge: boolean }

/** Backlog's pull request statuses. Only open ones are checked for conflicts. */
export const PR_OPEN = 1

/** Whether an open pull request would merge into its base cleanly, as git on this computer sees it. */
export type ConflictCheck =
  | { state: 'clean' }
  | { state: 'conflict'; files: string[] }
  /** No clone of the repository here, git failed, or the PR is not open. */
  | { state: 'unknown'; reason: string }

/** One change the plugin made, to Backlog or on this computer. */
export type AuditEntry = {
  id: string
  at: number
  /** What was done, e.g. "Updated issue". */
  action: string
  /** The API that did it: `PATCH /api/v2/issues/APP-1`, `orca agent launch`, `plugin storage`… */
  api: string
  /** What it was done to: an issue key, a space, a file. */
  target?: string
  details?: string
  /** The Backlog space in use. */
  space?: string
  ok: boolean
  error?: string
}

/** An issue's editable values, as Backlog ids in strings; `''` for none. Dates are `yyyy-MM-dd`. */
export type IssueFields = {
  summary: string
  description: string
  statusId: string
  resolutionId: string
  assigneeId: string
  priorityId: string
  issueTypeId: string
  categoryIds: string[]
  milestoneIds: string[]
  versionIds: string[]
  startDate: string
  dueDate: string
  estimatedHours: string
  actualHours: string
}

/** One config an agent reads MCP servers from: its user-wide one, an Orca profile's, a workspace's. */
export type McpPlace = {
  label: string
  /** The file, `~` for the home folder. */
  config: string
  /** Only for the focused workspace (kept out of git when it is a file there). */
  workspace: boolean
  configured: boolean
  /** The Backlog spaces it holds keys for (usually one). */
  spaces: string[]
}

/** backlog-mcp-server for one agent on this computer (src/mcp.ts). */
export type McpAgent = {
  id: 'claude' | 'codex' | 'gemini' | 'cursor'
  label: string
  /** The agent is on this computer. */
  available: boolean
  /** Every one of its places has backlog-mcp-server. */
  configured: boolean
  /** The Backlog spaces its places hold keys for. */
  spaces: string[]
  /** Its places' files, joined, `~` for the home folder. */
  config: string
  places: McpPlace[]
}

/** One answer of the Backlog AI Assistant (see src/backlogAi.ts). */
export type AiAnswer = {
  /** Keeps the conversation: the next question in the same thread. */
  threadId: string | null
  /** The answer as the assistant wrote it (Markdown). */
  text: string
  /** Backlog tools the assistant ran (searching issues, reading a wiki page…), by name. */
  tools: string[]
  /** Changes the assistant wants to make (add or update an issue…), each waiting for a yes or no. */
  approvals: AiApproval[]
}

/** A change the assistant proposes; nothing is changed in Backlog until it is approved. */
export type AiApproval = {
  toolCallId: string
  /** The paused run that goes on once decided; null when Backlog kept none (decided on the web then). */
  runId: string | null
  /** The tool it would run, such as `add-issue-tool`. */
  tool: string
  /** What it would run it with, all of it, to read before saying yes. */
  args: Record<string, unknown>
}

/** What came of a decision: the rest of the assistant's answer. `failed`: why the change was not made. */
export type AiDecision = AiAnswer & { failed: string | null }

/** A prompt saved in Backlog AI's own list, shared with its web chat. */
export type AiPrompt = { id: string; title: string; body: string; scheduled: boolean }
export type AiPrompts = { items: AiPrompt[]; limits: { count: number; title: number; body: number } }

/** A file waiting in the worker to go with the next comment (`IssueChanges.files`). */
export type PendingFile = { id: string; name: string; size: number; kind: AttachmentKind }

/**
 * Only the fields that changed, and an optional comment Backlog records with them. `files`: ids of
 * pending files, uploaded and attached to the comment; images also show in its text.
 */
export type IssueChanges = Partial<IssueFields> & { comment?: string; files?: string[] }

/** Values set on many issues at once: only the fields to change; `''` clears one. */
export type BatchValues = Partial<
  Pick<IssueFields, 'statusId' | 'resolutionId' | 'assigneeId' | 'startDate' | 'dueDate' | 'estimatedHours' | 'actualHours'>
>

/** A web link of an issue: its own page, a pull request, or one written in its text. */
export type IssueLink = { url: string; label: string; from: 'issue' | 'pull request' | 'description' | 'comment' }

export type IssueDetail = IssueRow & {
  /** The issue's page, its pull requests, then links in its description and comments. */
  links: IssueLink[]
  /** What the edit form starts from. */
  fields: IssueFields
  url: string
  projectId: number
  description: string
  assignee: string | null
  createdUser: string | null
  created: number
  startDate: string | null
  milestones: string[]
  categories: string[]
  attachments: { id: number; name: string; size: number; kind: AttachmentKind }[]
  /** `content` is empty for one that only changed values. */
  comments: { id: number; author: string; authorId?: number; content: string; changes?: CommentChange[]; created: number }[]
  parent: LinkedIssue | null
  children: LinkedIssue[]
  related: LinkedIssue[]
  pullRequests: PullRequest[]
}

/** `providers`: the agents that can run it, none for any. `target`: the only workspace or project that has it. */
export type SkillOption = Option & { providers: string[]; target?: string }

export type LaunchOptions = {
  targets: Option[]
  agents: Option[]
  skills: SkillOption[]
  /** Target value of the workspace focused in Orca, when there is one. */
  focused: string | null
  defaultAgent: string | null
}

declare module 'orca' {
  interface PluginRequests {
    /**
     * Signs in with the account of the focused Orca project. It never reads other apps' configs:
     * with no saved account the panel shows the Connect screen.
     */
    'auth.status': { output: AuthState }
    /** Adds an account and switches to it. */
    'auth.login': { input: { space: string; apiKey: string }; output: AuthState }
    /**
     * Reads other apps' MCP configs (and the focused workspace's) for backlog-mcp-server keys. The
     * panel calls it only when the person presses Import from another app.
     */
    'credentials.found': { output: FoundCredential[] }
    /** Signs in with the found credential the person picked, saves it as an account and switches to it. */
    'credentials.use': { input: { id: string }; output: AuthState }
    /** Switches account and remembers it for the focused Orca project. */
    'account.use': { input: { id: string }; output: AuthState }
    'account.remove': { input: { id: string }; output: AuthState }
    'settings.get': { output: AccountSettings }
    /** Every change the plugin made, newest first (at most 500). */
    'audit.list': { output: AuditEntry[] }
    /** Empties the audit log, leaving one entry that says so. */
    'audit.clear': { output: AuditEntry[] }
    /** `accountId` empty: the project follows the last used account. */
    'settings.map': { input: { projectId: string; accountId: string }; output: AccountSettings }
    'connection.get': { output: CertificateStatus }
    'connection.set': { input: CertificateSettings; output: CertificateStatus }
    /** Reaches the space of the account in use; `message` is the space name or the failure. */
    'connection.test': { output: { ok: boolean; message: string } }
    /** Projects, and the statuses and priorities to filter by (statuses of one project when given). */
    'meta.get': { input: { projectId?: string }; output: Meta }
    'issues.list': { input: IssueQuery; output: { issues: IssueRow[]; total: number } }
    'issues.count': { input: IssueFilter; output: { count: number } }
    'issue.get': { input: { key: string }; output: IssueDetail }
    /** Saves changed fields (with the comment, if any), or only adds the comment; answers the issue again. */
    'issue.update': { input: { key: string; changes: IssueChanges }; output: IssueDetail }
    /**
     * Sets values on one issue of a batch (the panel asks once per issue) and answers its new row.
     * Only values that differ are sent; `changed` is false when it already had them all. Refused
     * when `accountId` is no longer the account in use: the same key may exist in another space.
     */
    'issue.setValues': { input: { accountId: string; key: string; values: BatchValues }; output: { row: IssueRow; changed: boolean } }
    /**
     * Asks the Backlog AI Assistant, through the web chat in a tab of Orca's browser signed in to
     * the space (opened, unshown, when there is none). Unofficial: Backlog has no API for it.
     */
    'ai.ask': { input: { question: string; threadId?: string | null }; output: AiAnswer }
    /** Approves or declines a change proposed in an answer this worker gave; approving makes it in Backlog. */
    'ai.decide': { input: { toolCallId: string; approved: boolean }; output: AiDecision }
    /** The person's saved prompts. */
    'ai.prompts': { output: AiPrompts }
    /** Saves a prompt (a new one without `id`); answers the list. */
    'ai.prompt.save': { input: { id?: string | null; title: string; body: string }; output: AiPrompts }
    'ai.prompt.delete': { input: { id: string }; output: AiPrompts }
    /** Shows the space in Orca's browser with the assistant's chat open (on the thread, if given). */
    'ai.open': { input: { threadId?: string | null }; output: { opened: true } }
    /**
     * Whether this user can use the assistant: from a page of the space in Orca's browser (one is
     * opened, unshown, the first time). Remembered for a day; `recheck` looks again; `watch` looks
     * again only in a tab already open (what the panel asks while it waits for a sign-in).
     */
    /** `reason`: why it could not be told (state `unknown`), to show instead of failing quietly. */
    'ai.status': { input: { recheck?: boolean; watch?: boolean }; output: { state: 'available' | 'unavailable' | 'signedOut' | 'unknown'; reason?: string } }
    /** The chats with the assistant, newest first, and how much of the month's credit is used. */
    'ai.history': {
      output: { threads: { id: string; title: string; updated: number }[]; usage: { state: string; percent: number | null } | null }
    }
    /** One chat's questions and answers, oldest first; `more`: it has older messages than shown. */
    'ai.thread': { input: { threadId: string }; output: { turns: { question: string; answer: AiAnswer }[]; more: boolean } }
    /** Copies an answer to the system clipboard. */
    'ai.copy': { input: { text: string }; output: { copied: true } }
    /** A file the panel already has (pasted or dropped), as base64; it waits for the next comment. */
    'files.put': { input: { name: string; data: string }; output: PendingFile }
    /** Files chosen in the OS's open dialog (none when cancelled), waiting for the next comment. */
    'files.choose': { output: PendingFile[] }
    /** Forgets pending files; pasted images are deleted. */
    'files.drop': { input: { ids: string[] }; output: { dropped: number } }
    /** Open pull requests I created, in every project's repositories, newest first. */
    'pullRequests.mine': { output: PullRequest[] }
    /**
     * Merges each open PR (by `PullRequest.key`, from an earlier list) into its base in a clone of
     * its repository among the Orca workspaces on this computer; only the two branches are fetched.
     */
    'pullRequests.conflicts': { input: { keys: string[] }; output: Record<string, ConflictCheck> }
    /** Copies a link to the system clipboard. */
    'link.copy': { input: { url: string }; output: { copied: true } }
    /** Opens a link in a tab of Orca's own browser, in the focused workspace. */
    'link.openInOrca': { input: { url: string }; output: { opened: true } }
    // In the next two, `key` is an issue key or a `PullRequest.key`.
    /** Images and videos open in Orca's preview; other files land in Downloads and their folder opens. */
    'attachment.open': {
      input: { key: string; attachmentId: number }
      output: { path: string; mode: 'preview' | 'folder' | 'external' }
    }
    /**
     * An image attachment's bytes (base64) to show inline in the web panel, whose frame has no
     * network; images over 8 MB are refused (open them instead). Orca caps one answer at 1 MiB, so a
     * larger image comes in parts: ask again from `next` until it is null, then join the bytes.
     */
    'attachment.data': { input: { key: string; attachmentId: number; offset?: number }; output: { mime: string; data: string; next: number | null } }
    /** A user's Backlog icon, to draw avatars; cached while the worker runs. */
    'user.icon': { input: { userId: number }; output: { mime: string; data: string } }
    /**
     * Issues and pull requests of a project to name in a comment, by number, key or words; the
     * latest ones for an empty query.
     */
    'refs.search': { input: { projectId: number; query: string }; output: RefHit[] }
    /** One pull request (by `PullRequest.key`, from an earlier list) with its description and comments. */
    'pullRequest.get': { input: { key: string }; output: PullRequestDetail }
    /** Its changed files, a page at a time from `offset`. */
    'pullRequest.files': { input: { key: string; offset: number }; output: { files: PullRequestFile[]; hasMore: boolean } }
    /** Posts a comment on it. */
    'pullRequest.comment': { input: { key: string; content: string }; output: PullRequestDetail }
    /** Sets the assignee of a pull request (by `PullRequest.key`, from an earlier list); `null` clears it. */
    'pullRequest.assign': { input: { key: string; assigneeId: number | null }; output: { ok: true } }
    'notify.get': { output: NotifyStatus }
    /** Turns notifications on or off, or changes how often (minutes, 1 to 1440) Backlog is checked. */
    'notify.set': { input: Partial<NotifySettings>; output: NotifyStatus }
    /** Checks every account for new issues now, showing any it finds. */
    'notify.check': { output: NotifyStatus }
    /** Shows a sample notification; `delivered` false when the OS kept it back. */
    'notify.test': { output: { delivered: boolean } }
    /** Asks GitHub for a newer release now; the status bar item shows it when there is one. */
    'update.get': { output: { newer: NewerRelease | null } }
    /** Shows the newer release's notes in Orca's browser. */
    'update.open': { output: { opened: true } }
    'update.check': { output: { installed: string; newer: NewerRelease | null } }
    /** backlog-mcp-server for each agent: on this computer, and set up or not (user-wide, Orca profiles, focused workspace). */
    'mcp.status': { output: McpAgent[] }
    /** Sets backlog-mcp-server up for these agents with the account in use (its key goes in their config). */
    'mcp.install': {
      input: { agents: McpAgent['id'][] }
      output: { agents: McpAgent[]; results: { id: McpAgent['id']; ok: boolean; message: string }[] }
    }
    /** Takes backlog-mcp-server out of one agent's config. */
    'mcp.remove': { input: { agent: McpAgent['id'] }; output: { agents: McpAgent[] } }
    'launch.options': { output: LaunchOptions }
    /** Workspaces agents were started in for an issue, newest first; gone ones are dropped. */
    'runs.get': { input: { key: string }; output: IssueRun[] }
    /** Links an existing workspace to the issue, so its detail lists it. */
    'runs.link': { input: { key: string; workspaceId: string }; output: IssueRun[] }
    /** Forgets a workspace for the issue; the workspace itself stays. */
    'runs.unlink': { input: { key: string; workspaceId: string }; output: IssueRun[] }
    /** Shows a workspace in Orca and focuses its terminal, opening one when it has none. */
    'runs.focus': { input: { workspaceId: string }; output: { opened: boolean } }
    /** The first message for an agent: `/skill KEY` with a skill, else a brief of the issue. */
    'launch.prompt': { input: { key: string; agent: string; skill?: string; target?: string }; output: { prompt: string } }
    /** `prompt` as given (edited in the panel), else the one `launch.prompt` answers. */
    'launch.start': {
      input: { key: string; target: string; agent: string; skill?: string; prompt?: string }
      output: { workspaceId: string }
    }
  }
  interface PluginPanelEvents {
    /** Posted to every open panel after the account changes, so a second panel stays in step. */
    'auth.changed': AuthState
    /** Posted after each look for a newer release: the panel's Update button shows while there is one. */
    'update.changed': { newer: NewerRelease | null }
  }
}
