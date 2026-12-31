// One pull request, laid out like the issue page: status, branches, people, whether it would merge
// cleanly, its description, changed files (loaded a page at a time) and comments, with a box to
// add one. Merging stays in Backlog: its API has no call for it.
import { h } from './vendor/preact.js';
import { useState } from './vendor/hooks.js';
import { ago } from './app.js';
import { Icon } from './icons.js';
import { Markdown } from './markdown.js';
import { Changes, linkMenu, TopBar } from './screens.js';
import { Avatar, Badge, Button, Callout, cx, Empty, IconButton, MoreButton, Notice, openMenu, Pill, Spinner, Textarea, useApp } from './ui.js';
/** More lines than this in one file are left to Backlog. */
const MAX_LINES = 1500;
const fullDate = (time) => new Date(time).toLocaleString();
/** Backlog names a change as git does, by a letter. */
const CHANGES = { A: 'Added', M: 'Modified', D: 'Deleted', R: 'Renamed', C: 'Copied', T: 'Type changed' };
const changeLabel = (type) => CHANGES[type.charAt(0)] ?? type;
const lineClass = (line) => line.startsWith('@@') ? 'is-hunk' : /^(\+\+\+|---|diff |index )/.test(line) ? 'is-meta' : line.startsWith('+') ? 'is-added' : line.startsWith('-') ? 'is-removed' : undefined;
function FileDiff({ file, url }) {
    const [, app] = useApp();
    const [open, setOpen] = useState(false);
    const lines = open && file.patch ? file.patch.replace(/\n$/, '').split('\n') : [];
    return (h("div", { class: "pr-file" },
        h("button", { type: "button", class: "pr-file-head", "aria-expanded": open, title: file.path, onClick: () => setOpen(!open) },
            h(Icon, { name: open ? 'down' : 'next', size: 14 }),
            h("span", { class: "pr-file-path" }, file.path),
            h(Badge, null, changeLabel(file.changeType))),
        !open ? null : file.patch ? (h("pre", { class: "pr-diff" }, lines.slice(0, MAX_LINES).map((line, i) => (h("span", { key: i, class: cx('pr-line', lineClass(line)) }, line || ' '))))) : (h("p", { class: "muted small pr-file-note" }, file.tooLarge ? 'This change is too large to show here.' : 'Backlog gives no text for this change (a binary file, or only a rename).')),
        open && (lines.length > MAX_LINES || file.tooLarge) ? (h(Button, { size: "sm", variant: "ghost", icon: "external", onClick: () => void app.openLink('pullRequest', url) }, "See the rest in Backlog")) : null));
}
function Files({ url }) {
    const [s, app] = useApp();
    const { files, hasMore, loading, error } = s.prFiles;
    return (h("div", { class: "comments-block" },
        h("h3", { class: "block-title" },
            "Changed files ",
            h("span", { class: "muted" },
                "(",
                files.length,
                hasMore ? '+' : '',
                ")")),
        files.map((f) => (h(FileDiff, { key: f.path, file: f, url: url }))),
        error ? h(Callout, { tone: "warning" }, `Cannot load the changed files: ${error}`) : null,
        loading ? h(Spinner, { label: "Loading changed files" }) : null,
        !loading && !error && !files.length ? h(Empty, { icon: "file" }, "No changed files.") : null,
        !loading && (hasMore || error) ? (h(Button, { size: "sm", onClick: () => void app.loadPrFiles() }, error ? 'Try again' : 'Load more files')) : null));
}
export function PullRequestView({ pr: listed }) {
    const [s, app] = useApp();
    const { detail, error } = s.prDetail;
    // What the list knew shows at once; the rest follows.
    const pr = detail ?? listed;
    const check = pr.statusId === 1 ? s.prChecks[pr.key] : undefined;
    const menu = () => linkMenu(app, 'pullRequest', pr.url, [
        ...(pr.projectId ? [{ label: 'Assign to…', icon: 'user', onSelect: () => void app.assignPullRequest(pr, 'pullRequest') }] : []),
        { label: `Copy branch ${pr.branch}`, icon: 'branch', onSelect: () => void app.copyText('pullRequest', pr.branch, `Copied ${pr.branch}`) }
    ]);
    return (h("div", { class: "screen" },
        h(TopBar, { title: `${pr.repo} #${pr.number}`, back: () => app.closePullRequest() },
            h(IconButton, { icon: "external", label: "Open in Backlog", onClick: () => void app.openLink('pullRequest', pr.url) })),
        h("div", { class: "screen-body detail-body" },
            h("div", { class: "stack detail-stack" },
                h("div", { class: "issue-head", onContextMenu: (e) => openMenu(e, menu()) },
                    h("div", { class: "issue-head-line" },
                        h(Pill, null, pr.status),
                        check === 'checking' ? h("span", { class: "muted small" }, "Checking for conflicts\u2026") : null,
                        check && check !== 'checking' && check.state === 'clean' ? h(Badge, { tone: "success" }, "Merges cleanly") : null,
                        check && check !== 'checking' && check.state === 'conflict' ? h(Badge, { tone: "danger" }, "Conflict") : null,
                        h("span", { class: "spacer" }),
                        h("span", { class: "muted small", title: fullDate(pr.updated) },
                            "Updated ",
                            ago(pr.updated))),
                    h("h2", { class: "issue-title" }, pr.summary),
                    h("div", { class: "issue-actions" },
                        pr.projectId ? (h(Button, { size: "sm", icon: "user", onClick: () => void app.assignPullRequest(pr, 'pullRequest') }, "Assign")) : null,
                        h(MoreButton, { label: `More for #${pr.number}`, items: menu })),
                    h(Notice, { place: "pullRequest" })),
                error ? h(Callout, { tone: "danger", title: "Cannot load the pull request" }, error) : null,
                check && check !== 'checking' && check.state === 'conflict' && check.files.length ? h(Callout, { tone: "danger", title: "Conflicts in" }, check.files.join(', ')) : null,
                h("div", { class: "issue-card" },
                    h("dl", { class: "pr-props" },
                        h("dt", null, "Branches"),
                        h("dd", null,
                            h("code", null, pr.branch),
                            " \u2192 ",
                            h("code", null, pr.base)),
                        h("dt", null, "Author"),
                        h("dd", null, pr.author ?? '—'),
                        h("dt", null, "Assignee"),
                        h("dd", null, pr.assignee ?? '—'),
                        pr.issueKey ? h("dt", null, "Issue") : null,
                        pr.issueKey ? (h("dd", null,
                            h(Button, { size: "sm", variant: "link", onClick: () => app.openIssueOfPr(pr.issueKey) }, pr.issueKey))) : null,
                        detail ? h("dt", null, "Created") : null,
                        detail ? h("dd", null, fullDate(detail.created)) : null),
                    detail ? (detail.description.trim() ? h(Markdown, { text: detail.description, source: pr.key, place: "pullRequest" }) : h("p", { class: "muted" }, "No description.")) : error ? null : (h(Spinner, { label: "Loading the pull request" }))),
                detail ? h(Files, { url: pr.url }) : null,
                detail ? (h("div", { class: "comments-block" },
                    h("h3", { class: "block-title" },
                        "Comments ",
                        h("span", { class: "muted" },
                            "(",
                            detail.comments.length,
                            detail.moreComments ? '+' : '',
                            ")")),
                    detail.moreComments ? h("p", { class: "muted small" }, "Older comments are in Backlog.") : null,
                    detail.comments.length ? (h("ol", { class: "comments" }, detail.comments.map((c) => (h("li", { key: c.id, class: "comment" },
                        h(Avatar, { userId: c.authorId, name: c.author, size: 34 }),
                        h("div", { class: "comment-main" },
                            h("div", { class: "comment-head" },
                                h("span", null,
                                    h("span", { class: "comment-author" }, c.author),
                                    h("span", { class: "muted small comment-date" }, fullDate(c.created))),
                                c.content ? h(IconButton, { icon: "copy", label: "Copy comment", class: "tiny", onClick: () => void app.copyText('prComment', c.content, 'Copied the comment') }) : null),
                            c.content ? h(Markdown, { text: c.content, source: pr.key, place: "prComment" }) : null,
                            h(Changes, { changes: c.changes }))))))) : (h(Empty, { icon: "comment" }, "No comments yet.")),
                    h(Textarea, { label: "Write a comment", hideLabel: true, rows: 3, maxRows: 14, placeholder: "Write a comment: @ a member, # an issue or pull request (Ctrl+Enter sends)", suggest: pr.projectId ? app.suggestFor(pr.projectId) : undefined, value: s.prDraft, onInput: (prDraft) => app.set({ prDraft }), onSubmit: () => void app.commentOnPr() }),
                    h(Notice, { place: "prComment" }),
                    h("div", { class: "row" },
                        h(Button, { variant: "primary", icon: "send", disabled: s.prSending || !s.prDraft.trim(), onClick: () => void app.commentOnPr() }, s.prSending ? 'Sending…' : 'Comment')))) : null))));
}
