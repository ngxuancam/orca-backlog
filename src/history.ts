// What a Backlog comment says besides its text: the values changed with it (its `changeLog`), and
// the issues and pull requests it names, which its API gives as plain text.
import type { CommentChange, PullRequest } from './protocol'

export type ChangeLog = { field: string; newValue?: string | null; originalValue?: string | null }

/** Backlog's field names, where a capital letter is not enough. Custom fields come by their own name. */
const LABELS: Record<string, string> = {
  assigner: 'Assignee',
  issueType: 'Type',
  component: 'Category',
  startDate: 'Start date',
  limitDate: 'Due date',
  estimatedHours: 'Estimated hours',
  actualHours: 'Actual hours',
  parentIssue: 'Parent issue'
}
const STANDARD = /^(summary|description|status|resolution|assignee|priority|milestone|version|attachment|commit|base|branch|issue)$/
const labelOf = (field: string) => LABELS[field] ?? (STANDARD.test(field) ? field[0]!.toUpperCase() + field.slice(1) : field)

const MAX_VALUE = 200
const clip = (value: string | null | undefined) => {
  const line = value?.replace(/\s+/g, ' ').trim()
  return !line ? null : line.length > MAX_VALUE ? `${line.slice(0, MAX_VALUE - 1)}…` : line
}

/**
 * The changes to list under a comment. A description comes whole, before and after, so it is only
 * said to have changed; files are one line, without those the text already shows.
 */
export function changesIn(log: readonly ChangeLog[] | null | undefined, content: string): CommentChange[] {
  const out: CommentChange[] = []
  const added: string[] = []
  const removed: string[] = []
  for (const { field, newValue, originalValue } of log ?? []) {
    if (field === 'notification') continue
    if (field === 'attachment') {
      if (!newValue) removed.push(originalValue ?? '')
      else if (!content.includes(`[${newValue}]`) && !content.includes(`(${newValue})`)) added.push(newValue)
    } else if (field === 'description') out.push({ field: 'Description', from: null, to: null })
    else out.push({ field: labelOf(field), from: clip(originalValue), to: clip(newValue) })
  }
  if (added.length) out.push({ field: 'Attachment', from: null, to: added.join(', ') })
  if (removed.length) out.push({ field: 'Attachment', from: removed.join(', '), to: null })
  return out
}

/** Code, links and URLs stay as written; then `KEY/repo#12`, `pull request #12` / `PR #12`, or `KEY-12`. */
const REFS =
  /```[\s\S]*?(?:```|$)|`[^`\n]*`|!?\[[^\]\n]*\](?:\([^)\n]*\)|\[[^\]\n]*\])|https?:\/\/\S+|(?<![\w/.-])([A-Z][A-Z0-9_]*)\/([\w.-]+)#(\d+)\b|\b(?:pull request|PR) #(\d+)\b|(?<![\w/.-])([A-Z][A-Z0-9_]*)-(\d+)(?![\w-])/gi

/**
 * Issues and pull requests named in Backlog text ("APP-1", "Merged APP/web#12 …", "Merge pull
 * request #12 …") as Markdown links. A pull request named without its repository is linked only
 * when `prs` has a single match; `self`, the issue the text is on, is not linked.
 */
export function linkRefs(text: string, space: string, projectKeys: readonly string[], prs: readonly PullRequest[], self?: string): string {
  return text.replace(REFS, (whole: string, project?: string, repo?: string, number?: string, bare?: string, issueProject?: string) => {
    if (issueProject) return projectKeys.includes(issueProject) && whole !== self ? `[${whole}](https://${space}/view/${whole})` : whole
    if (project && repo && projectKeys.includes(project))
      return `[${whole}](https://${space}/git/${project}/${encodeURIComponent(repo)}/pullRequests/${number})`
    const named = bare ? prs.filter((pr) => pr.number === Number(bare)) : []
    return named.length === 1 ? `[${whole}](${named[0]!.url})` : whole
  })
}
