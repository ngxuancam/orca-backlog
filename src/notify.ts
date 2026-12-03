// Desktop notifications for new issues: the worker runs while the plugin is enabled (it has a status
// bar item), so it reads each account's Backlog notifications on a timer and shows the new tasks.
// Dedup: Backlog numbers notifications in order, so each account keeps the last id it has seen and
// saves it before showing anything; a notification is never shown twice, even across restarts or
// when "Check now" and the timer meet.
import type { OrcaWorkerApi } from 'orca/worker'
import { api, type Credentials } from './backlog'
import type { NotifySettings, NotifyStatus } from './protocol'
import type { accountStore } from './accounts'

/** Backlog notification reasons that mean a new task for me. */
export const NEW_TASK_REASONS: Record<number, string> = { 1: 'assigned to you', 3: 'new issue' }
export const NOTIFY_EVERY_MINUTES = [1, 2, 5, 10, 15, 30, 60] as const
export const DEFAULT_NOTIFY: NotifySettings = { enabled: true, everyMinutes: 5 }
/** At most this many notifications at once; more become one that sums them up. */
const ONE_BY_ONE = 3
/** Pages of 100 read per account per check; a backlog longer than this is skipped past. */
const MAX_PAGES = 5
const FIRST_CHECK_MS = 15_000

const SETTINGS = 'notify.settings'
const lastKey = (accountId: string) => `notify.last.${accountId}`

/** What `/notifications` answers, as far as it is read here. */
export type BacklogNotification = {
  id: number
  alreadyRead: boolean
  reason: number
  project?: { projectKey: string; name: string } | null
  issue?: { id: number; issueKey?: string; summary: string } | null
  sender?: { id: number; name: string } | null
}

export type NewTask = { key: string; summary: string; why: string; from: string | null }

/** The user id in an account id (`space.userId`). */
const userOf = (accountId: string) => Number(accountId.slice(accountId.lastIndexOf('.') + 1))

/** New tasks among notifications: unread, not of my own doing, one per issue. */
export function newTasks(list: BacklogNotification[], me: number): NewTask[] {
  const byIssue = new Map<number, NewTask>()
  for (const n of list) {
    const why = NEW_TASK_REASONS[n.reason]
    if (!why || n.alreadyRead || !n.issue || n.sender?.id === me || byIssue.has(n.issue.id)) continue
    byIssue.set(n.issue.id, { key: n.issue.issueKey ?? `#${n.issue.id}`, summary: n.issue.summary, why, from: n.sender?.name ?? null })
  }
  return [...byIssue.values()]
}

/** One notification per task, or one for them all when there are many. */
export function messages(tasks: NewTask[], space?: string): { title: string; body: string }[] {
  if (tasks.length <= ONE_BY_ONE)
    return tasks.map((t) => ({
      title: `${t.key}: ${t.why}`,
      body: [t.summary, [t.from, space].filter(Boolean).join(' · ')].filter(Boolean).join('\n')
    }))
  const keys = tasks.map((t) => t.key)
  return [
    {
      title: `${tasks.length} new Backlog issues${space ? ` · ${space}` : ''}`,
      body: keys.length > 8 ? `${keys.slice(0, 8).join(', ')} and ${keys.length - 8} more` : keys.join(', ')
    }
  ]
}

export function notifier(orca: OrcaWorkerApi, accounts: ReturnType<typeof accountStore>) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> | null = null
  let lastCheck: number | null = null
  let error: string | null = null
  let shown = 0

  const settings = async (): Promise<NotifySettings> => ({
    ...DEFAULT_NOTIFY,
    ...((await orca.storage.get(SETTINGS).catch(() => null)) as Partial<NotifySettings> | null)
  })
  const status = async (): Promise<NotifyStatus> => ({ ...(await settings()), lastCheck, error, shown })

  /** Notifications after the last seen id, oldest first; the first time, only where they stand now. */
  async function readNew(creds: Credentials, accountId: string): Promise<BacklogNotification[]> {
    const last = (await orca.storage.get(lastKey(accountId))) as number | null
    if (typeof last !== 'number') {
      const [top] = await api<BacklogNotification[]>(creds, '/notifications', { count: 1, order: 'desc' })
      await orca.storage.set(lastKey(accountId), top?.id ?? 0)
      return []
    }
    const found: BacklogNotification[] = []
    let after = last
    for (let page = 0; page < MAX_PAGES; page++) {
      const list = await api<BacklogNotification[]>(creds, '/notifications', { minId: after + 1, count: 100, order: 'asc' })
      const fresh = list.filter((n) => n.id > after)
      if (!fresh.length) break
      found.push(...fresh)
      after = Math.max(...fresh.map((n) => n.id))
      if (list.length < 100) break
    }
    // Saved before anything is shown: a failure afterwards loses a notification, never repeats one.
    if (after !== last) await orca.storage.set(lastKey(accountId), after)
    return found
  }

  async function show(title: string, body: string): Promise<void> {
    try {
      const { delivered } = await orca.host.call('notifications.show', { title, body })
      if (delivered) shown++
    } catch (e) {
      throw new Error(`Orca did not show the notification: ${(e as Error).message}`)
    }
  }

  async function checkAll(): Promise<void> {
    const list = await accounts.list()
    const failures: string[] = []
    for (const account of list) {
      try {
        const creds = await accounts.creds(account.id)
        if (!creds) continue
        const tasks = newTasks(await readNew(creds, account.id), userOf(account.id))
        for (const m of messages(tasks, list.length > 1 ? account.space : undefined)) await show(m.title, m.body)
      } catch (e) {
        failures.push(`${account.space}: ${(e as Error).message}`)
      }
    }
    lastCheck = Date.now()
    error = failures.length ? failures.join('; ') : null
    if (error) orca.log(`notifications: ${error}`)
  }

  /** Checks every account now; a check already running is joined, not doubled. */
  function check(): Promise<void> {
    running ??= checkAll().finally(() => (running = null))
    return running
  }

  /** The next check after `delay` (the interval by default); none while turned off. */
  async function schedule(delay?: number): Promise<void> {
    clearTimeout(timer)
    timer = undefined
    const s = await settings()
    if (!s.enabled) return
    timer = setTimeout(() => void check().finally(() => void schedule()), delay ?? s.everyMinutes * 60_000)
    timer.unref?.()
  }

  return {
    status,
    check: async () => (await check(), status()),
    start: () => void schedule(FIRST_CHECK_MS),
    stop: () => clearTimeout(timer),

    async set(part: Partial<NotifySettings>): Promise<NotifyStatus> {
      const before = await settings()
      const next: NotifySettings = {
        enabled: part.enabled ?? before.enabled,
        everyMinutes: Math.min(1440, Math.max(1, Math.round(part.everyMinutes ?? before.everyMinutes)))
      }
      await orca.storage.set(SETTINGS, next)
      // Turned on: check soon; otherwise the new interval starts now.
      await schedule(next.enabled && !before.enabled ? 1_000 : undefined)
      return status()
    },

    /** Shows a sample notification, to see that the OS lets Orca's through. */
    async test(): Promise<{ delivered: boolean }> {
      return orca.host.call('notifications.show', {
        title: 'Backlog Tasks',
        body: 'Notifications work: new issues assigned to you will show like this.'
      })
    },

    /** Forgets a removed account's last seen id. */
    forget: (accountId: string) => orca.storage.delete(lastKey(accountId)).catch(() => undefined)
  }
}
