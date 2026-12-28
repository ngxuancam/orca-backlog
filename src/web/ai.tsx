// Backlog AI, laid out like Backlog's chat: the history beside the chat when the panel is wide
// (a toggle when narrow), questions in bubbles on the right, answers on the left, the box at the
// bottom, and the view kept at the newest message.
import { Fragment, h } from './vendor/preact.js'
import { useEffect, useRef, useState } from './vendor/hooks.js'
import type { AiApproval, AiPrompt } from '../protocol.js'
import { ago, toolLabel, type AiTurn } from './app.js'
import { Icon } from './icons.js'
import { Markdown } from './markdown.js'
import { UpdateButton } from './screens.js'
import { Badge, Button, Callout, cx, Empty, IconButton, Input, MoreButton, Notice, openMenu, Spinner, Textarea, useApp } from './ui.js'

function CreditNotice() {
  const [s] = useApp()
  const usage = s.aiHistory?.usage
  if (!usage || (usage.state !== 'warning' && usage.state !== 'unavailable')) return null
  const used = usage.percent === null ? '' : ` (${usage.percent}% used)`
  return usage.state === 'unavailable' ? (
    <Callout tone="danger" title="Out of AI credits for the month">{`Backlog AI is unavailable until the 1st of next month${used}.`}</Callout>
  ) : (
    <Callout tone="warning" title="You're almost out of AI credits for the month">{`Once the limit is hit, your organization loses the assistant until the 1st of next month${used}.`}</Callout>
  )
}

/**
 * Backlog AI signs in with the Backlog web login in Orca's browser, not the API key: until that
 * tab is signed in (or while that could not be told), the screen says so instead of the chat.
 */
function AiSignIn() {
  const [s, app] = useApp()
  const [checking, setChecking] = useState(false)
  const space = s.session?.space ?? 'your space'
  const check = async () => {
    setChecking(true)
    try {
      await app.checkAiAgain()
    } finally {
      setChecking(false)
    }
  }
  // Signing in happens in a browser tab: look every few seconds, and at once on coming back here.
  useEffect(() => {
    const look = () => {
      if (!document.hidden) void app.watchAi()
    }
    const timer = setInterval(look, 5000)
    window.addEventListener('focus', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [])
  if (!s.aiStatus) {
    return (
      <div class="ai-signin">
        <Spinner label="Checking Backlog AI" />
      </div>
    )
  }
  return (
    <div class="ai-signin">
      <Icon name="bot" size={28} />
      <h2>{s.aiStatus === 'unavailable' ? 'Backlog AI does not seem to be on here' : 'Sign in to use Backlog AI'}</h2>
      {s.aiStatus === 'unavailable' ? (
        <p class="muted">
          {space} answered that you cannot use Backlog AI: it needs the Premium plan or higher, turned on by a space
          administrator. If it works for you on the web, press Check again.
        </p>
      ) : (
        <>
          <p class="muted">Backlog AI has no API key access, so it needs its own sign-in, besides the API key you already added.</p>
          <ol class="ai-signin-steps">
            <li>
              Press <strong>Open browser</strong>: {space} opens in a tab of Orca's browser.
            </li>
            <li>Sign in there with your Nulab account.</li>
            <li>Come back here: the chat opens by itself in a few seconds.</li>
          </ol>
          <p class="muted small">
            Being signed in in Chrome, Edge or another browser does not count. When the login runs out, this step shows again. The
            plugin never sees your password.
          </p>
        </>
      )}
      <div class="row wrap center">
        <Button variant="primary" icon="external" disabled={s.aiOpening} onClick={() => void app.openAiOnWeb()}>
          {s.aiOpening ? 'Opening…' : 'Open browser'}
        </Button>
        <Button icon="refresh" disabled={checking} onClick={() => void check()}>
          {checking ? 'Checking…' : 'Check again'}
        </Button>
      </div>
    </div>
  )
}

function History() {
  const [s, app] = useApp()
  const search = s.aiSearch.trim().toLowerCase()
  const current = s.aiChat.threadId
  const threads = (s.aiHistory?.threads ?? []).filter((t) => !search || t.title.toLowerCase().includes(search))
  return (
    <aside class="ai-history">
      <div class="search-row">
        <Icon name="search" />
        <input class="search-input" type="search" aria-label="Search chat history" placeholder="Search chat history" value={s.aiSearch} onInput={(e) => app.set({ aiSearch: (e.currentTarget as HTMLInputElement).value })} />
      </div>
      <div class="ai-history-head">
        <span class="muted small">Chat history</span>
        <Button size="sm" variant="ghost" icon="plus" onClick={() => app.newAiChat()}>
          New chat
        </Button>
      </div>
      {!s.aiHistory ? (
        <Spinner label="Loading chats" />
      ) : threads.length ? (
        <ul class="thread-list">
          {threads.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                class={cx('thread', t.id === current && 'is-active')}
                title={`${t.title} · ${ago(t.updated)}`}
                onClick={() => void app.openAiThread(t)}
                onContextMenu={(e) =>
                  openMenu(e as unknown as MouseEvent, [
                    { label: 'Open', icon: 'next', onSelect: () => void app.openAiThread(t) },
                    { label: 'Copy title', icon: 'copy', onSelect: () => void app.copyText('ai', t.title, 'Copied the title') }
                  ])
                }
              >
                {t.title}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty icon="history">{search ? 'No chat matches.' : 'No chats yet.'}</Empty>
      )}
    </aside>
  )
}

/** `issueTypeId` → `Issue type id`. */
const argLabel = (name: string) => {
  const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** A change the assistant wants to make: everything it would send, then yes or no. */
function Approval({ approval }: { approval: AiApproval }) {
  const [s, app] = useApp()
  const args = Object.entries(approval.args).filter(([, v]) => v !== null && v !== undefined && v !== '')
  const sending = s.aiDeciding === approval.toolCallId
  const busy = !!s.aiDeciding || !!s.aiAsking
  return (
    <div class="ai-approval" role="group" aria-label={`Proposed change: ${toolLabel(approval.tool)}`}>
      <div class="ai-approval-title">
        <Icon name="warning" />
        <strong>Backlog AI wants to {toolLabel(approval.tool)}</strong>
      </div>
      {args.length ? (
        <dl class="ai-approval-args">
          {args.map(([name, value]) => (
            <Fragment key={name}>
              <dt>{argLabel(name)}</dt>
              <dd>{typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value)}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        <p class="muted small">Backlog gave no details of this change.</p>
      )}
      {approval.runId ? (
        <div class="row wrap">
          <Button variant="primary" icon="check" disabled={busy} onClick={() => void app.decideAi(approval, true)}>
            {sending ? 'Sending…' : 'Approve'}
          </Button>
          <Button icon="close" disabled={busy} onClick={() => void app.decideAi(approval, false)}>
            Decline
          </Button>
          <span class="muted small">Nothing changes in Backlog until you approve; it is then done as you.</span>
        </div>
      ) : (
        <div class="row wrap">
          <Button icon="external" onClick={() => void app.openAiOnWeb()}>
            Look in Backlog
          </Button>
          <span class="muted small">This one can only be checked or decided on the web.</span>
        </div>
      )}
    </div>
  )
}

/** Backlog AI's saved prompts, the same list as on the web: press one to put it in the box. */
function Prompts() {
  const [s, app] = useApp()
  useEffect(() => void app.loadAiPrompts(), [])
  const prompts = s.aiPrompts
  const form = s.aiPromptForm
  if (!prompts) return null
  const { limits, items } = prompts
  if (form) {
    const title = form.title.trim().length
    const body = form.body.trim().length
    return (
      <div class="ai-prompt-form">
        <Input label="Title (optional)" value={form.title} onInput={(v) => app.set({ aiPromptForm: { ...form, title: v } })} invalid={title > limits.title} />
        <Textarea label="Prompt" rows={3} maxRows={10} autoFocus value={form.body} onInput={(v) => app.set({ aiPromptForm: { ...form, body: v } })} onSubmit={() => void app.saveAiPrompt()} />
        <span class="muted small">
          {title > limits.title ? `The title can have ${limits.title} characters.` : `${body} / ${limits.body}`}
        </span>
        {form.error ? <Callout tone="danger">{form.error}</Callout> : null}
        <div class="row wrap">
          <Button variant="primary" disabled={form.saving || !body || body > limits.body || title > limits.title} onClick={() => void app.saveAiPrompt()}>
            {form.saving ? 'Saving…' : 'Save'}
          </Button>
          <Button disabled={form.saving} onClick={() => app.set({ aiPromptForm: null })}>
            Cancel
          </Button>
        </div>
      </div>
    )
  }
  const menu = (p: AiPrompt) => [
    { label: 'Edit', icon: 'edit' as const, onSelect: () => app.editAiPrompt(p) },
    { label: 'Delete', icon: 'trash' as const, danger: true, onSelect: () => void app.deleteAiPrompt(p) }
  ]
  return (
    <div class="ai-prompts">
      {items.length ? <span class="muted small">Your saved prompts</span> : null}
      {items.map((p) => (
        <div key={p.id} class="ai-prompt">
          <button type="button" class="ai-prompt-use" title={p.body} onClick={() => app.set({ aiDraft: p.body })}>
            {p.title || p.body}
          </button>
          {p.scheduled ? <Badge>Scheduled</Badge> : null}
          <MoreButton label={`More for ${p.title || 'this prompt'}`} items={() => menu(p)} />
        </div>
      ))}
      {items.length < limits.count ? (
        <Button size="sm" variant="ghost" icon="plus" onClick={() => app.editAiPrompt()}>
          Save a prompt you use often
        </Button>
      ) : (
        <span class="muted small">Backlog keeps {limits.count} prompts at most.</span>
      )}
    </div>
  )
}

function Answer({ turn }: { turn: AiTurn }) {
  const [, app] = useApp()
  const { answer } = turn
  return (
    <div class="ai-answer">
      {answer.text.trim() ? <Markdown text={answer.text} place="ai" /> : answer.approvals.length || turn.decided ? null : <Empty icon="bot">No answer text.</Empty>}
      {(turn.decided ?? []).map((d, i) => (
        <Callout key={i} tone={d.failed ? 'danger' : d.approved ? 'success' : 'neutral'}>
          {d.failed ? `Could not ${toolLabel(d.tool)}: ${d.failed}` : `${d.approved ? 'Approved' : 'Declined'}: ${toolLabel(d.tool)}`}
        </Callout>
      ))}
      {answer.approvals.map((a) => (
        <Approval key={a.toolCallId} approval={a} />
      ))}
      <div class="ai-answer-foot">
        <IconButton icon="copy" label="Copy the answer" disabled={!answer.text.trim()} onClick={() => void app.copyText('ai', answer.text, 'Copied the answer')} />
        {answer.tools.length ? <span class="muted small">Looked at: {answer.tools.map(toolLabel).join(', ')}</span> : null}
      </div>
    </div>
  )
}

export function AiView() {
  const [s, app] = useApp()
  const chat = s.aiChat
  const end = useRef<HTMLDivElement>(null)
  const title = chat.title ?? chat.turns[0]?.question ?? s.aiAsking ?? 'Backlog AI'
  // Keep the newest message in view, as a chat does.
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [chat.turns.length, s.aiAsking, s.aiLoading])
  return (
    <div class={cx('screen', 'ai-screen', s.aiShowHistory && 'show-history')}>
      <header class="topbar">
        <div class="topbar-row">
          <IconButton icon="back" label="Back" onClick={() => app.goHome()} />
          <h1 class="topbar-title" title={title}>
            {title}
          </h1>
          <div class="topbar-actions">
            <UpdateButton />
            {s.aiStatus === 'available' ? (
              <>
                <IconButton icon="history" label="Chat history" active={s.aiShowHistory} class="history-toggle" onClick={() => app.set({ aiShowHistory: !s.aiShowHistory })} />
                <IconButton icon="plus" label="New chat" disabled={!!s.aiAsking} onClick={() => app.newAiChat()} />
                <IconButton icon="external" label="Open in Backlog" onClick={() => void app.openAiOnWeb()} />
              </>
            ) : null}
          </div>
        </div>
      </header>
      {s.aiStatus !== 'available' ? (
        <AiSignIn />
      ) : (
      <div class="ai-layout">
        <History />
        <div class="ai-chat">
          <div class="ai-messages">
            {s.aiLoading ? (
              <Spinner label="Loading the chat" />
            ) : chat.turns.length || s.aiAsking ? (
              <div class="divider">{chat.more ? 'Earlier messages are in Backlog' : 'Beginning of conversation'}</div>
            ) : (
              <div class="ai-welcome">
                <Icon name="bot" size={28} />
                <h2>How can I help?</h2>
                <p class="muted">Backlog AI reads the issues, wikis and documents of the projects you are in.</p>
                <div class="row wrap center">
                  {['Summarise my open issues', 'What changed this week?', 'Find issues about '].map((idea) => (
                    <Button key={idea} size="sm" onClick={() => app.set({ aiDraft: idea })}>
                      {idea.trim()}
                    </Button>
                  ))}
                </div>
                <Prompts />
              </div>
            )}
            {s.aiLoading
              ? null
              : chat.turns.map((turn, i) => (
                  <div key={i} class="ai-turn">
                    {turn.question ? <div class="bubble">{turn.question}</div> : null}
                    <Answer turn={turn} />
                  </div>
                ))}
            {s.aiAsking ? (
              <div class="ai-turn">
                <div class="bubble">{s.aiAsking}</div>
                <div class="typing" aria-label="Thinking">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            ) : null}
            <div ref={end} />
          </div>
          <div class="ai-compose">
            <CreditNotice />
            <Notice place="ai" />
            <div class="compose-box">
              <Textarea
                label="Ask Backlog AI"
                hideLabel
                rows={1}
                maxRows={8}
                autoFocus
                enterSends
                placeholder={chat.turns.length ? 'Ask a follow-up' : 'Ask me anything'}
                value={s.aiDraft}
                onInput={(aiDraft) => app.set({ aiDraft })}
                onSubmit={() => void app.askAi()}
              />
              <Button variant="primary" icon="send" disabled={!!s.aiAsking || !!s.aiLoading || !!s.aiDeciding || !s.aiDraft.trim()} onClick={() => void app.askAi()}>
                Send
              </Button>
            </div>
            <div class="muted small center">AI can make mistakes; double-check outcomes. Enter sends, Shift+Enter for a new line.</div>
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
