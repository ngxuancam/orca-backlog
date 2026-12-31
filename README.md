<div align="center">

# Backlog for Orca

**Your Nulab Backlog issues in Orca's sidebar.**<br>
Find the ticket, read it, and hand it to an agent without leaving your workspace.

<sub>An <b>unofficial</b> community plugin. It is not made, endorsed or supported by Nulab Inc.</sub>

[![Version](https://img.shields.io/badge/version-v0.3.24-2c9a7a)](https://github.com/ngxuancam/orca-backlog/releases/latest)
[![Orca plugin](https://img.shields.io/badge/Orca-plugin-1c1c1c)](https://orca.dev/plugins/ngxuancam/orca-backlog)
[![License: MIT](https://img.shields.io/badge/license-MIT-444)](LICENSE)

<img src="assets/store/cover.png" alt="Backlog for Orca: the dashboard in dark and an issue detail in light, laid out like Backlog" width="100%">

</div>

---

## Why

Working a Backlog ticket usually means a browser tab for the issue, another for the pull request,
a download folder full of screenshots, and copy-pasting the description into your agent.
Backlog for Orca puts all of it in Orca's right sidebar, laid out like Backlog itself in Orca's
light and dark themes, and starts an agent on the ticket in one click.

## Features

### 🏠 A dashboard like Backlog's

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/home-dark.png" alt="Dashboard: projects, my pull requests with a conflict flagged, and My Issues, dark theme" width="400"></td>
    <td><img src="assets/home-light.png" alt="Dashboard: projects, my pull requests with a conflict flagged, and My Issues, light theme" width="400"></td>
  </tr>
</table>

- **Projects** you belong to; click one to open its issues with the project filter already set.
- **My pull requests**, open, in every project; a red **Conflict** when one would not merge.
- **My Issues**: *Assigned to me* / *Created by me*, then *All*, *4 Days*, *Due Today*, *Overdue*,
  each with its count, the way Backlog's own dashboard shows them.
- Issue types and statuses in the colours your space sets; right-click any issue for its actions
  (open, assign, copy key or link); drag a column's edge to size it.

### 🔎 Search and filters

- Keyword search, **project**, **assignee** (you by default, anyone, or a teammate), **status**
  (Not closed, All, or one) and **priority**.
- **Advanced filters**: issue type, category, version, milestone, registered by, resolution,
  subtasking, attached and shared — the same fields as Backlog's Advanced Search.
- Sortable columns and paging as you scroll. Filters share one row on a wide panel and wrap when
  it's narrow, and they're remembered.
- Teammates who share a display name show their login, so you pick the right one.

### ☑️ Update many issues at once

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/batch-dark.png" alt="Batch edit: four issues ticked, and the sheet that sets status, resolution, assignee, dates and hours on all of them, dark theme" width="400"></td>
    <td><img src="assets/batch-light.png" alt="Batch edit: four issues ticked, and the sheet that sets status, resolution, assignee, dates and hours on all of them, light theme" width="400"></td>
  </tr>
</table>

- Turn on **Batch edit** above any issue list (My Issues or the search) and tick the issues;
  Shift+click ticks a range. The checkboxes are there only while it is on.
- **Set values** sets status, resolution, assignee, estimated and actual hours, start and due
  dates together, after a yes. Fields you leave alone keep each issue's own value.
- Issues that fail stay ticked, with the reason, so you can try them again.

### 📄 Everything about an issue

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/detail-dark.png" alt="Issue detail laid out like Backlog: dates and status, the description with an inline image, and the properties, dark theme" width="400"></td>
    <td><img src="assets/detail-light.png" alt="Issue detail laid out like Backlog: dates and status, the description with an inline image, and the properties, light theme" width="400"></td>
  </tr>
</table>

- Laid out like Backlog's issue page: type, key, dates and status; the description and comments
  as Backlog shows them, with their **images inline** (loaded as you scroll; press one to see it
  big); the properties in two columns; tabs for attachments, subtasking, pull requests, links
  and worktrees.
- **Assign** from the Assignee line or a right-click; it then offers to assign the issue's open
  pull requests too (and the other way round from a pull request).
- **Comment / Change Status** at the bottom: paste or drop screenshots straight into the comment.
- **Linked issues**: parent, subtasks and related issues; open one and *Back* returns here.
- **Pull requests** that link the issue, in any of the project's Git repositories, open ones included.
- **Attachments**: images and videos open in Orca's preview; anything else is saved to
  `~/Downloads/orca-backlog-<project>/` and its folder opens.

### 💬 Comments that tell the whole story

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/comments-dark.png" alt="An issue's comments: a status change under one, a pull request link in another, and one that only changed values, dark theme" width="400"></td>
    <td><img src="assets/comments-light.png" alt="An issue's comments: a status change under one, a pull request link in another, and one that only changed values, light theme" width="400"></td>
  </tr>
  <tr>
    <td><img src="assets/mention-dark.png" alt="Writing a comment that names a member, with a list of matching issues and pull requests under the box, dark theme" width="400"></td>
    <td><img src="assets/mention-light.png" alt="Writing a comment that names a member, with a list of matching issues and pull requests under the box, light theme" width="400"></td>
  </tr>
</table>

- **Every change shows**: who was assigned, the status, milestone, dates, custom fields… before and
  after, even when nothing was written with it. Pull requests list theirs too.
- **Issues and pull requests named in the text are links** (`APP-12`, `Merged APP/web#34`). Issues,
  and the pull requests linked to the issue, open in the panel; the rest open in the browser.
- **Type `@`** to mention a member of the project: Backlog notifies them.
- **Type `#`** to find an issue or a pull request by number, key or words, and put it in the text.
  ↑ ↓ to move, Enter or Tab to choose, Esc to close the list.

### 🔀 Pull requests

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/pull-request-dark.png" alt="A pull request in the panel: branches, description, changed files with a diff, and comments, dark theme" width="400"></td>
    <td><img src="assets/pull-request-light.png" alt="A pull request in the panel: branches, description, changed files with a diff, and comments, light theme" width="400"></td>
  </tr>
</table>

- Press a pull request, on the dashboard or in an issue, to read it in the panel: branches,
  description, whether it **merges cleanly**, and the issue it belongs to.
- **Changed files** with their diffs, and the comments with their images; write yours there.
- Merging stays in Backlog.

### ✨ Backlog AI

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/ai-dark.png" alt="Backlog AI chat: a question about open checkout bugs and its answer, dark theme" width="400"></td>
    <td><img src="assets/ai-light.png" alt="Backlog AI chat: a question about open checkout bugs and its answer, light theme" width="400"></td>
  </tr>
</table>

- When your space has the Backlog AI Assistant, the 🤖 button opens a chat laid out like
  Backlog's: ask about your issues, follow up, or pick up an earlier chat from its history.
  **Summarize** on an issue asks it for you.
- **It can make changes, once you approve them**: when it proposes one (adding or updating an
  issue…), the chat shows exactly what it would send, with **Approve** and **Decline**. Nothing
  changes in Backlog before that; deletions ask twice, and each decision is in the audit log.

  <table>
    <tr><th>Dark</th><th>Light</th></tr>
    <tr>
      <td><img src="assets/ai-approval-dark.png" alt="Backlog AI proposing a new issue, with Approve and Decline, dark theme" width="400"></td>
      <td><img src="assets/ai-approval-light.png" alt="Backlog AI proposing a new issue, with Approve and Decline, light theme" width="400"></td>
    </tr>
  </table>

- **Saved prompts**: the same list as in Backlog's own chat; add, edit or delete them on the chat's
  first screen. (Schedules are set in Backlog.)
- **It needs its own sign-in**, besides the API key: press 🤖 → **Open browser** and sign in to your
  space in **Orca's browser** (being signed in in Chrome or Edge does not count). The chat then opens
  by itself; when that login runs out, the panel asks you to sign in again.

### 🤖 Hand it to an agent

- Pick a workspace (or a new worktree), an agent and a **skill**; the issue becomes the agent's task.
- Skills come from Orca's list, from the workspace's own folders (`.agents/skills`, `.agent/skills`,
  `.claude/skills`…) and from `~/.agents/skills`. When the agent does not load a folder by itself
  (Claude Code and `.agents/skills`), it is told to read the skill's file.
- Your last agent, skill and workspace are remembered for the next ticket.

### 👥 Several accounts

<table>
  <tr><th>Dark</th><th>Light</th></tr>
  <tr>
    <td><img src="assets/settings-dark.png" alt="Settings: two accounts and the audit log of changes, dark theme" width="400"></td>
    <td><img src="assets/settings-light.png" alt="Settings: two accounts and the audit log of changes, light theme" width="400"></td>
  </tr>
</table>

- Add as many Backlog accounts as you need; switch from the account button at the top.
- Each **Orca project remembers its account**: switch once while you're in it, or set it in ⚙ Settings.
  Moving to another workspace switches to its account by itself.

### 🔔 Notifications

- A desktop notification when an issue is **assigned to you** (or added with you notified), in any
  of your accounts, even with the panel closed.
- Each one shows once: the plugin remembers the last Backlog notification it saw per account, and
  skips ones you already read in Backlog and changes you made yourself. Many at once become one.
- Turn it off or choose how often Backlog is checked (1 minute to 1 hour, 5 by default) in
  ⚙ Settings → Notifications, with **Check now** and a test notification.

## Install

Requires **Orca 1.4.259** or later, on macOS, Windows or Linux.

```sh
orca plugin install ngxuancam/orca-backlog
```

Or in Orca: **Settings → Plugins → Add plugin → From a Git URL…** and paste
`https://github.com/ngxuancam/orca-backlog`.

Orca shows the access the plugin asks for (its own storage and encrypted secrets, reading and
opening your workspaces, creating worktrees, starting agents, showing desktop notifications) and
asks you to approve it.

Then open **Backlog Tasks** in the right sidebar and sign in with your space
(`your-space.backlog.com`) and a personal API key from *Backlog → Personal settings → API*.

## Tips

- **Right-click** (or ⋯) any issue, pull request, link, worktree, comment or attachment for its
  actions; drag a column's edge to size it (double-click for the default); every dropdown has a
  search box (accents and case ignored); paste (Ctrl+V) or drop images straight into a comment.
- **Already use [backlog-mcp-server](https://github.com/nulab/backlog-mcp-server)?** Press
  *Import from another app* on the Connect screen (or in *Settings → Add account*). Only then does
  the plugin read the MCP configs of Claude, Cursor, Windsurf, Gemini, Codex, VS Code and the
  workspace's `.mcp.json`; it lists each `BACKLOG_DOMAIN` / `BACKLOG_API_KEY` entry with the app,
  file and space it came from, and signs in with the one you pick. It never reads them on its own.
  Keys stay in the plugin's worker; the panel only shows their last four characters.
- **Let your agents read Backlog:** *Settings → Backlog MCP for agents* sets backlog-mcp-server up
  for Claude Code, Codex and Gemini CLI (through their own `mcp add`) and Cursor (`~/.cursor/mcp.json`)
  with the account in use, after a yes: user-wide, in every Orca Claude profile (Orca starts Claude
  with its own `CLAUDE_CONFIG_DIR`), and for the focused workspace, so an agent there uses the
  account of that workspace's project. Claude keeps the workspace's server in its local scope
  (never in the repository); Gemini's and Cursor's files in the workspace go in
  `.git/info/exclude`, and one the repository commits is left alone. It shows which space each
  place has, switches one to the space in use, or removes it; Home suggests it once while no agent
  has it.
- **Start agent** sends `/your-skill ISSUE-KEY` when a skill is chosen (`$your-skill` for Codex);
  with no skill, edit the prompt above the button first. Orca then shows the agent's terminal, and
  the issue lists it under *Worktrees*: press one to go back to it.
- **Worktrees** of an issue can also be linked by hand (*Link a worktree*). Pressing one shows it
  with its terminal, opening a terminal when it has none; ✕ unlinks it, and a deleted worktree
  drops off the list by itself.
- **Pull request conflicts**: open pull requests (on Home under *My pull requests*, and in an
  issue) get a red *Conflict* badge when they would not merge cleanly. Backlog's API does not say,
  so the check uses git on a clone of the repository among your Orca workspaces: it fetches only
  the PR's two branches and runs `git merge-tree` (git 2.38+), leaving your working tree alone.
- **Edit an issue**: the ✏️ in the issue's header (which stays at the top) turns the summary and
  description into fields in place. The **Update issue** bar pinned at the bottom opens upward with
  a comment box and status, assignee, priority, type, category, milestone, dates and hours. Each
  save sends only what changed, with the comment, as Backlog records it.
- **Backlog AI**: when your space has the Backlog AI Assistant (Premium plan and above, turned on
  by an administrator), the 🤖 button at the top opens a chat screen laid out like Backlog's own:
  ask anything ("find the issues about…", "summarise APP-12"), follow up in the same chat, start a
  **New chat**, or open the **Chat history** (searchable) to continue an earlier one. It warns when
  the month's AI credit is nearly used. In a space without the assistant, the button says so.
  Backlog has no API for it, so the plugin uses its web chat in a tab of Orca's browser signed in
  to your space (again when that login runs out; the plugin never reads the session). While signed
  out, the 🤖 screen explains how, and opens the chat once you are in. It is unofficial: a
  Backlog release can break it, while the web chat keeps working. Changes the assistant proposes
  (adding or updating issues) wait for your **Approve** or **Decline** in the chat.
- **Pull requests open in the panel**: press one for its description, branches, conflicts, linked
  issue, changed files with their diffs, and comments, images included, and write a comment there.
  Merging stays in Backlog (its API has no call for it).
- **Images in a comment**: under the comment box, **Paste image** attaches the image on the
  clipboard (a screenshot; on Windows, files copied in Explorer too) and **Attach file…** opens the
  system's file dialog. Images are uploaded with the comment and shown in it (`![image][name]`, or
  `#image(name)` in a Backlog-notation project); other files are attached. On Linux, pasting needs
  `wl-clipboard` or `xclip`, and the dialog `zenity` or `kdialog`.
- **Columns** (above each issue table) picks which fields it shows, like Backlog's own column
  setting: assignee, registered by, dates, category, milestone, version, hours… **Widths** beside
  it sizes each shown column (XS to L, or Fill). The picked columns stay; widths last until you
  leave the list (opening an issue and coming back keeps them). *Reset columns* puts the defaults back; click a header to sort.
- **Links** in an issue (its page, pull requests, and those in the description and comments) open
  in the browser on a click, or in the panel for an issue or one of its pull requests named in text; their **⋯** menu offers *Copy link*, *Open in browser* and *Open in
  Orca* (Orca's own browser).
- **Settings → Audit log** lists every change the plugin made: to Backlog (with the API call, e.g.
  `PATCH /api/v2/issues/APP-1`) and on this computer (accounts, settings, agents started, files
  saved), failed ones too. The newest 500 stay on this computer; API keys are never logged.
- Previews saved in a workspace go to `.orca-backlog/`, a folder git ignores on its own. It cleans
  itself: an issue's previews go after 7 days unopened, and the folder stays under 200 MB.
- **Behind a company proxy or antivirus** (`SELF_SIGNED_CERT_IN_CHAIN`)? The plugin trusts your
  system's certificate store by default. If IT hands out a root certificate as a file instead, add
  it under *Settings → Connection*, then press *Test connection*.
- Very long descriptions or comments are shortened in the panel; *Open in Backlog* (top right)
  shows the rest.

## Privacy and security

- The plugin talks to your Backlog space directly from your computer, with the same API calls
  nulab/backlog-mcp-server makes. API keys stay in Orca's encrypted plugin secrets; nothing is
  sent anywhere else, and there is no tracking.
- It reads other apps' MCP configs only when you press *Import from another app*, and imports only
  the key you pick from the list.
- It asks for the `terminal:send` capability only to open a terminal in a worktree that has none,
  when you press a worktree of an issue; it never types into a terminal.
- It never writes into its own plugin folder, so Orca's integrity check of an installed copy
  always holds.
- Every few hours it asks GitHub for this plugin's latest release (no token, no data about you)
  and, only while a newer version is out, shows a status bar item and an **Update** button at the top of
  every screen of the panel; press either for the release notes.
- With notifications on, it reads each account's Backlog notifications every few minutes (one
  request per account), only while Orca runs.
- The screenshots here come from mock data (a fictional "Acme Shop"): `node scripts/capture-store.mjs`
  retakes them all.
- Each [release](https://github.com/ngxuancam/orca-backlog/releases) has the source as `.zip` and
  `.tar.gz` with `MD5SUMS`, `SHA1SUMS`, `SHA256SUMS` and `SHA512SUMS`:

  ```sh
  sha256sum -c SHA256SUMS --ignore-missing
  ```

- Dependabot watches dependencies and GitHub Actions; `main` only changes through pull requests.

## Develop

```sh
npm i                      # typings and the web panel's libraries
npm run typecheck          # the worker, then the web panel
npm run build:web          # src/web -> dist/web
orca plugin test . --json
orca plugin check . --json
orca plugin dev watch . --check --json
```

| File              | Role                                                         |
| ----------------- | ------------------------------------------------------------ |
| `src/protocol.ts` | Panel ↔ worker contract                                      |
| `src/web/`        | The panel: a web page (Preact), built into `dist/web`        |
| `src/worker.ts`   | Request handlers                                             |
| `src/backlog.ts`  | Backlog API client and credential discovery                  |
| `src/accounts.ts` | Saved accounts and the account of each Orca project          |
| `src/inline.ts`   | Backlog text to Markdown, image references to previews       |
| `src/history.ts`  | Values changed with a comment, issue and pull request links   |
| `src/mentions.ts` | `@Name` to Backlog's mention notation                        |
| `src/skills.ts`   | Skills of a workspace and shared ones, and how to run them   |
| `src/files.ts`    | Saving attachments, revealing and opening files              |
| `src/orcaCli.ts`  | Installed agents and skills, as Orca lists them              |

The main panel is compiled, because Orca's own transpiler targets its components: after changing
`src/web`, run `npm run build:web` and commit `dist/` with it (Orca installs without a build step).
Preact, marked and DOMPurify are copied into `dist/web/vendor` from `node_modules` (their licenses
in `LICENSES.txt`). To look at it with mock data only, run `node scripts/preview-web.mjs` and open
`http://localhost:5179/web/preview.html#home` (or `#issues`, `#detail`, `#ai`, `#settings`,
`#signedOut`; add `&dark`).

Every pull request runs the same checks on GitHub (`.github/workflows/ci.yml`): types, tests,
`orca plugin check`, known vulnerabilities, and that `dist/` is what the sources and the locked
libraries build. A Dependabot update of preact, marked or dompurify fails the last one until
`npm ci && npm run build:web` is run on its branch and `dist/` committed.

To release, run `npm run set-version X.Y.Z` (it sets the manifest, `package.json` and the README
badge), merge, then push a `vX.Y.Z` tag: a workflow attaches the archives and checksums to the GitHub release, and the
[Orca plugin directory](https://orca.dev/plugins/ngxuancam/orca-backlog) lists the new version.

## License

[MIT](LICENSE) © ngxuancam

Backlog is a product and trademark of Nulab Inc. This is an unofficial community plugin: an
independent project, not made, endorsed or supported by Nulab.

---

<div align="center">

Made by **Nguyen Xuan Cam** · [nguyenxuancam.com](https://nguyenxuancam.com)

</div>
