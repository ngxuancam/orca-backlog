// One pull request, laid out like the issue page: status, branches, people, whether it would merge
// cleanly, its description, changed files (loaded a page at a time) and comments, with a box to
// add one. Merging stays in Backlog: its API has no call for it.
import { h } from './vendor/preact.js'
import { useState } from './vendor/hooks.js'
import type { PullRequest, PullRequestFile } from '../protocol.js'
import { ago } from './app.js'
import { Icon } from './icons.js'
import { Markdown } from './markdown.js'
import { Changes, linkMenu, TopBar } from './screens.js'
import { Avatar, Badge, Button, Callout, cx, Empty, IconButton, MoreButton, Notice, openMenu, Pill, Spinner, Textarea, useApp } from './ui.js'

/** More lines than this in one file are left to Backlog. */
const MAX_LINES = 1500
const fullDate = (time: number) => new Date(time).toLocaleString()

/** Backlog names a change as git does, by a letter. */
const CHANGES: Record<string, string> = { A: 'Added', M: 'Modified', D: 'Deleted', R: 'Renamed', C: 'Copied', T: 'Type changed' }
const changeLabel = (type: string) => CHANGES[type.charAt(0)] ?? type

const lineClass = (line: string) =>
  line.startsWith('@@') ? 'is-hunk' : /^(\+\+\+|---|diff |index )/.test(line) ? 'is-meta' : line.startsWith('+') ? 'is-added' : line.startsWith('-') ? 'is-removed' : undefined

function FileDiff({ file, url }: { file: PullRequestFile; url: string }) {
  const [, app] = useApp()
  const [open, setOpen] = useState(false)
  const lines = open && file.patch ? file.patch.replace(/\n$/, '').split('\n') : []
  return (
    <div class="pr-file">
      <button type="button" class="pr-file-head" aria-expanded={open} title={file.path} onClick={() => setOpen(!open)}>
        <Icon name={open ? 'down' : 'next'} size={14} />
        <span class="pr-file-path">{file.path}</span>
        <Badge>{changeLabel(file.changeType)}</Badge>
      </button>
      {!open ? null : file.patch ? (
        <pre class="pr-diff">
          {lines.slice(0, MAX_LINES).map((line, i) => (
            <span key={i} class={cx('pr-line', lineClass(line))}>
              {line || ' '}
            </span>
          ))}
        </pre>
      ) : (
        <p class="muted small pr-file-note">{file.tooLarge ? 'This change is too large to show here.' : 'Backlog gives no text for this change (a binary file, or only a rename).'}</p>
      )}
      {open && (lines.length > MAX_LINES || file.tooLarge) ? (
        <Button size="sm" variant="ghost" icon="external" onClick={() => void app.openLink('pullRequest', url)}>
          See the rest in Backlog
        </Button>
      ) : null}
    </div>
  )
}

function Files({ url }: { url: string }) {
  const [s, app] = useApp()
  const { files, hasMore, loading, error } = s.prFiles
  return (
    <div class="comments-block">
      <h3 class="block-title">
        Changed files <span class="muted">({files.length}{hasMore ? '+' : ''})</span>
      </h3>
      {files.map((f) => (
        <FileDiff key={f.path} file={f} url={url} />
      ))}
      {error ? <Callout tone="warning">{`Cannot load the changed files: ${error}`}</Callout> : null}
      {loading ? <Spinner label="Loading changed files" /> : null}
      {!loading && !error && !files.length ? <Empty icon="file">No changed files.</Empty> : null}
      {!loading && (hasMore || error) ? (
        <Button size="sm" onClick={() => void app.loadPrFiles()}>
          {error ? 'Try again' : 'Load more files'}
        </Button>
      ) : null}
    </div>
  )
}

export function PullRequestView({ pr: listed }: { pr: PullRequest }) {
  const [s, app] = useApp()
  const { detail, error } = s.prDetail
  // What the list knew shows at once; the rest follows.
  const pr = detail ?? listed
  const check = pr.statusId === 1 ? s.prChecks[pr.key] : undefined
  const menu = () =>
    linkMenu(app, 'pullRequest', pr.url, [
      ...(pr.projectId ? [{ label: 'Assign to…', icon: 'user' as const, onSelect: () => void app.assignPullRequest(pr, 'pullRequest') }] : []),
      { label: `Copy branch ${pr.branch}`, icon: 'branch' as const, onSelect: () => void app.copyText('pullRequest', pr.branch, `Copied ${pr.branch}`) }
    ])
  return (
    <div class="screen">
      <TopBar title={`${pr.repo} #${pr.number}`} back={() => app.closePullRequest()}>
        <IconButton icon="external" label="Open in Backlog" onClick={() => void app.openLink('pullRequest', pr.url)} />
      </TopBar>
      <div class="screen-body detail-body">
        <div class="stack detail-stack">
          <div class="issue-head" onContextMenu={(e) => openMenu(e as unknown as MouseEvent, menu())}>
            <div class="issue-head-line">
              <Pill>{pr.status}</Pill>
              {check === 'checking' ? <span class="muted small">Checking for conflicts…</span> : null}
              {check && check !== 'checking' && check.state === 'clean' ? <Badge tone="success">Merges cleanly</Badge> : null}
              {check && check !== 'checking' && check.state === 'conflict' ? <Badge tone="danger">Conflict</Badge> : null}
              <span class="spacer" />
              <span class="muted small" title={fullDate(pr.updated)}>
                Updated {ago(pr.updated)}
              </span>
            </div>
            <h2 class="issue-title">{pr.summary}</h2>
            <div class="issue-actions">
              {pr.projectId ? (
                <Button size="sm" icon="user" onClick={() => void app.assignPullRequest(pr, 'pullRequest')}>
                  Assign
                </Button>
              ) : null}
              <MoreButton label={`More for #${pr.number}`} items={menu} />
            </div>
            <Notice place="pullRequest" />
          </div>
          {error ? <Callout tone="danger" title="Cannot load the pull request">{error}</Callout> : null}
          {check && check !== 'checking' && check.state === 'conflict' && check.files.length ? <Callout tone="danger" title="Conflicts in">{check.files.join(', ')}</Callout> : null}
          <div class="issue-card">
            <dl class="pr-props">
              <dt>Branches</dt>
              <dd>
                <code>{pr.branch}</code> → <code>{pr.base}</code>
              </dd>
              <dt>Author</dt>
              <dd>{pr.author ?? '—'}</dd>
              <dt>Assignee</dt>
              <dd>{pr.assignee ?? '—'}</dd>
              {pr.issueKey ? <dt>Issue</dt> : null}
              {pr.issueKey ? (
                <dd>
                  <Button size="sm" variant="link" onClick={() => app.openIssueOfPr(pr.issueKey!)}>
                    {pr.issueKey}
                  </Button>
                </dd>
              ) : null}
              {detail ? <dt>Created</dt> : null}
              {detail ? <dd>{fullDate(detail.created)}</dd> : null}
            </dl>
            {detail ? (
              detail.description.trim() ? <Markdown text={detail.description} source={pr.key} place="pullRequest" /> : <p class="muted">No description.</p>
            ) : error ? null : (
              <Spinner label="Loading the pull request" />
            )}
          </div>
          {detail ? <Files url={pr.url} /> : null}
          {detail ? (
            <div class="comments-block">
              <h3 class="block-title">
                Comments <span class="muted">({detail.comments.length}{detail.moreComments ? '+' : ''})</span>
              </h3>
              {detail.moreComments ? <p class="muted small">Older comments are in Backlog.</p> : null}
              {detail.comments.length ? (
                <ol class="comments">
                  {detail.comments.map((c) => (
                    <li key={c.id} class="comment">
                      <Avatar userId={c.authorId} name={c.author} size={34} />
                      <div class="comment-main">
                        <div class="comment-head">
                          <span>
                            <span class="comment-author">{c.author}</span>
                            <span class="muted small comment-date">{fullDate(c.created)}</span>
                          </span>
                          {c.content ? <IconButton icon="copy" label="Copy comment" class="tiny" onClick={() => void app.copyText('prComment', c.content, 'Copied the comment')} /> : null}
                        </div>
                        {c.content ? <Markdown text={c.content} source={pr.key} place="prComment" /> : null}
                        <Changes changes={c.changes} />
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty icon="comment">No comments yet.</Empty>
              )}
              <Textarea label="Write a comment" hideLabel rows={3} maxRows={14} placeholder="Write a comment: @ a member, # an issue or pull request (Ctrl+Enter sends)" suggest={pr.projectId ? app.suggestFor(pr.projectId) : undefined} value={s.prDraft} onInput={(prDraft) => app.set({ prDraft })} onSubmit={() => void app.commentOnPr()} />
              <Notice place="prComment" />
              <div class="row">
                <Button variant="primary" icon="send" disabled={s.prSending || !s.prDraft.trim()} onClick={() => void app.commentOnPr()}>
                  {s.prSending ? 'Sending…' : 'Comment'}
                </Button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
