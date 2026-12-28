// Backlog AI, laid out like Backlog's chat: the history beside the chat when the panel is wide
// (a toggle when narrow), questions in bubbles on the right, answers on the left, the box at the
// bottom, and the view kept at the newest message.
import { Fragment, h } from './vendor/preact.js';
import { useEffect, useRef, useState } from './vendor/hooks.js';
import { ago, toolLabel } from './app.js';
import { Icon } from './icons.js';
import { Markdown } from './markdown.js';
import { UpdateButton } from './screens.js';
import { Badge, Button, Callout, cx, Empty, IconButton, Input, MoreButton, Notice, openMenu, Spinner, Textarea, useApp } from './ui.js';
function CreditNotice() {
    const [s] = useApp();
    const usage = s.aiHistory?.usage;
    if (!usage || (usage.state !== 'warning' && usage.state !== 'unavailable'))
        return null;
    const used = usage.percent === null ? '' : ` (${usage.percent}% used)`;
    return usage.state === 'unavailable' ? (h(Callout, { tone: "danger", title: "Out of AI credits for the month" }, `Backlog AI is unavailable until the 1st of next month${used}.`)) : (h(Callout, { tone: "warning", title: "You're almost out of AI credits for the month" }, `Once the limit is hit, your organization loses the assistant until the 1st of next month${used}.`));
}
/**
 * Backlog AI signs in with the Backlog web login in Orca's browser, not the API key: until that
 * tab is signed in (or while that could not be told), the screen says so instead of the chat.
 */
function AiSignIn() {
    const [s, app] = useApp();
    const [checking, setChecking] = useState(false);
    const space = s.session?.space ?? 'your space';
    const check = async () => {
        setChecking(true);
        try {
            await app.checkAiAgain();
        }
        finally {
            setChecking(false);
        }
    };
    // Signing in happens in a browser tab: look every few seconds, and at once on coming back here.
    useEffect(() => {
        const look = () => {
            if (!document.hidden)
                void app.watchAi();
        };
        const timer = setInterval(look, 5000);
        window.addEventListener('focus', look);
        document.addEventListener('visibilitychange', look);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', look);
            document.removeEventListener('visibilitychange', look);
        };
    }, []);
    if (!s.aiStatus) {
        return (h("div", { class: "ai-signin" },
            h(Spinner, { label: "Checking Backlog AI" })));
    }
    return (h("div", { class: "ai-signin" },
        h(Icon, { name: "bot", size: 28 }),
        h("h2", null, s.aiStatus === 'unavailable' ? 'Backlog AI does not seem to be on here' : 'Sign in to use Backlog AI'),
        s.aiStatus === 'unavailable' ? (h("p", { class: "muted" },
            space,
            " answered that you cannot use Backlog AI: it needs the Premium plan or higher, turned on by a space administrator. If it works for you on the web, press Check again.")) : (h(Fragment, null,
            h("p", { class: "muted" }, "Backlog AI has no API key access, so it needs its own sign-in, besides the API key you already added."),
            h("ol", { class: "ai-signin-steps" },
                h("li", null,
                    "Press ",
                    h("strong", null, "Open browser"),
                    ": ",
                    space,
                    " opens in a tab of Orca's browser."),
                h("li", null, "Sign in there with your Nulab account."),
                h("li", null, "Come back here: the chat opens by itself in a few seconds.")),
            h("p", { class: "muted small" }, "Being signed in in Chrome, Edge or another browser does not count. When the login runs out, this step shows again. The plugin never sees your password."))),
        h("div", { class: "row wrap center" },
            h(Button, { variant: "primary", icon: "external", disabled: s.aiOpening, onClick: () => void app.openAiOnWeb() }, s.aiOpening ? 'Opening…' : 'Open browser'),
            h(Button, { icon: "refresh", disabled: checking, onClick: () => void check() }, checking ? 'Checking…' : 'Check again'))));
}
function History() {
    const [s, app] = useApp();
    const search = s.aiSearch.trim().toLowerCase();
    const current = s.aiChat.threadId;
    const threads = (s.aiHistory?.threads ?? []).filter((t) => !search || t.title.toLowerCase().includes(search));
    return (h("aside", { class: "ai-history" },
        h("div", { class: "search-row" },
            h(Icon, { name: "search" }),
            h("input", { class: "search-input", type: "search", "aria-label": "Search chat history", placeholder: "Search chat history", value: s.aiSearch, onInput: (e) => app.set({ aiSearch: e.currentTarget.value }) })),
        h("div", { class: "ai-history-head" },
            h("span", { class: "muted small" }, "Chat history"),
            h(Button, { size: "sm", variant: "ghost", icon: "plus", onClick: () => app.newAiChat() }, "New chat")),
        !s.aiHistory ? (h(Spinner, { label: "Loading chats" })) : threads.length ? (h("ul", { class: "thread-list" }, threads.map((t) => (h("li", { key: t.id },
            h("button", { type: "button", class: cx('thread', t.id === current && 'is-active'), title: `${t.title} · ${ago(t.updated)}`, onClick: () => void app.openAiThread(t), onContextMenu: (e) => openMenu(e, [
                    { label: 'Open', icon: 'next', onSelect: () => void app.openAiThread(t) },
                    { label: 'Copy title', icon: 'copy', onSelect: () => void app.copyText('ai', t.title, 'Copied the title') }
                ]) }, t.title)))))) : (h(Empty, { icon: "history" }, search ? 'No chat matches.' : 'No chats yet.'))));
}
/** `issueTypeId` → `Issue type id`. */
const argLabel = (name) => {
    const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]+/g, ' ').toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
};
/** A change the assistant wants to make: everything it would send, then yes or no. */
function Approval({ approval }) {
    const [s, app] = useApp();
    const args = Object.entries(approval.args).filter(([, v]) => v !== null && v !== undefined && v !== '');
    const sending = s.aiDeciding === approval.toolCallId;
    const busy = !!s.aiDeciding || !!s.aiAsking;
    return (h("div", { class: "ai-approval", role: "group", "aria-label": `Proposed change: ${toolLabel(approval.tool)}` },
        h("div", { class: "ai-approval-title" },
            h(Icon, { name: "warning" }),
            h("strong", null,
                "Backlog AI wants to ",
                toolLabel(approval.tool))),
        args.length ? (h("dl", { class: "ai-approval-args" }, args.map(([name, value]) => (h(Fragment, { key: name },
            h("dt", null, argLabel(name)),
            h("dd", null, typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value))))))) : (h("p", { class: "muted small" }, "Backlog gave no details of this change.")),
        approval.runId ? (h("div", { class: "row wrap" },
            h(Button, { variant: "primary", icon: "check", disabled: busy, onClick: () => void app.decideAi(approval, true) }, sending ? 'Sending…' : 'Approve'),
            h(Button, { icon: "close", disabled: busy, onClick: () => void app.decideAi(approval, false) }, "Decline"),
            h("span", { class: "muted small" }, "Nothing changes in Backlog until you approve; it is then done as you."))) : (h("div", { class: "row wrap" },
            h(Button, { icon: "external", onClick: () => void app.openAiOnWeb() }, "Look in Backlog"),
            h("span", { class: "muted small" }, "This one can only be checked or decided on the web.")))));
}
/** Backlog AI's saved prompts, the same list as on the web: press one to put it in the box. */
function Prompts() {
    const [s, app] = useApp();
    useEffect(() => void app.loadAiPrompts(), []);
    const prompts = s.aiPrompts;
    const form = s.aiPromptForm;
    if (!prompts)
        return null;
    const { limits, items } = prompts;
    if (form) {
        const title = form.title.trim().length;
        const body = form.body.trim().length;
        return (h("div", { class: "ai-prompt-form" },
            h(Input, { label: "Title (optional)", value: form.title, onInput: (v) => app.set({ aiPromptForm: { ...form, title: v } }), invalid: title > limits.title }),
            h(Textarea, { label: "Prompt", rows: 3, maxRows: 10, autoFocus: true, value: form.body, onInput: (v) => app.set({ aiPromptForm: { ...form, body: v } }), onSubmit: () => void app.saveAiPrompt() }),
            h("span", { class: "muted small" }, title > limits.title ? `The title can have ${limits.title} characters.` : `${body} / ${limits.body}`),
            form.error ? h(Callout, { tone: "danger" }, form.error) : null,
            h("div", { class: "row wrap" },
                h(Button, { variant: "primary", disabled: form.saving || !body || body > limits.body || title > limits.title, onClick: () => void app.saveAiPrompt() }, form.saving ? 'Saving…' : 'Save'),
                h(Button, { disabled: form.saving, onClick: () => app.set({ aiPromptForm: null }) }, "Cancel"))));
    }
    const menu = (p) => [
        { label: 'Edit', icon: 'edit', onSelect: () => app.editAiPrompt(p) },
        { label: 'Delete', icon: 'trash', danger: true, onSelect: () => void app.deleteAiPrompt(p) }
    ];
    return (h("div", { class: "ai-prompts" },
        items.length ? h("span", { class: "muted small" }, "Your saved prompts") : null,
        items.map((p) => (h("div", { key: p.id, class: "ai-prompt" },
            h("button", { type: "button", class: "ai-prompt-use", title: p.body, onClick: () => app.set({ aiDraft: p.body }) }, p.title || p.body),
            p.scheduled ? h(Badge, null, "Scheduled") : null,
            h(MoreButton, { label: `More for ${p.title || 'this prompt'}`, items: () => menu(p) })))),
        items.length < limits.count ? (h(Button, { size: "sm", variant: "ghost", icon: "plus", onClick: () => app.editAiPrompt() }, "Save a prompt you use often")) : (h("span", { class: "muted small" },
            "Backlog keeps ",
            limits.count,
            " prompts at most."))));
}
function Answer({ turn }) {
    const [, app] = useApp();
    const { answer } = turn;
    return (h("div", { class: "ai-answer" },
        answer.text.trim() ? h(Markdown, { text: answer.text, place: "ai" }) : answer.approvals.length || turn.decided ? null : h(Empty, { icon: "bot" }, "No answer text."),
        (turn.decided ?? []).map((d, i) => (h(Callout, { key: i, tone: d.failed ? 'danger' : d.approved ? 'success' : 'neutral' }, d.failed ? `Could not ${toolLabel(d.tool)}: ${d.failed}` : `${d.approved ? 'Approved' : 'Declined'}: ${toolLabel(d.tool)}`))),
        answer.approvals.map((a) => (h(Approval, { key: a.toolCallId, approval: a }))),
        h("div", { class: "ai-answer-foot" },
            h(IconButton, { icon: "copy", label: "Copy the answer", disabled: !answer.text.trim(), onClick: () => void app.copyText('ai', answer.text, 'Copied the answer') }),
            answer.tools.length ? h("span", { class: "muted small" },
                "Looked at: ",
                answer.tools.map(toolLabel).join(', ')) : null)));
}
export function AiView() {
    const [s, app] = useApp();
    const chat = s.aiChat;
    const end = useRef(null);
    const title = chat.title ?? chat.turns[0]?.question ?? s.aiAsking ?? 'Backlog AI';
    // Keep the newest message in view, as a chat does.
    useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [chat.turns.length, s.aiAsking, s.aiLoading]);
    return (h("div", { class: cx('screen', 'ai-screen', s.aiShowHistory && 'show-history') },
        h("header", { class: "topbar" },
            h("div", { class: "topbar-row" },
                h(IconButton, { icon: "back", label: "Back", onClick: () => app.goHome() }),
                h("h1", { class: "topbar-title", title: title }, title),
                h("div", { class: "topbar-actions" },
                    h(UpdateButton, null),
                    s.aiStatus === 'available' ? (h(Fragment, null,
                        h(IconButton, { icon: "history", label: "Chat history", active: s.aiShowHistory, class: "history-toggle", onClick: () => app.set({ aiShowHistory: !s.aiShowHistory }) }),
                        h(IconButton, { icon: "plus", label: "New chat", disabled: !!s.aiAsking, onClick: () => app.newAiChat() }),
                        h(IconButton, { icon: "external", label: "Open in Backlog", onClick: () => void app.openAiOnWeb() }))) : null))),
        s.aiStatus !== 'available' ? (h(AiSignIn, null)) : (h("div", { class: "ai-layout" },
            h(History, null),
            h("div", { class: "ai-chat" },
                h("div", { class: "ai-messages" },
                    s.aiLoading ? (h(Spinner, { label: "Loading the chat" })) : chat.turns.length || s.aiAsking ? (h("div", { class: "divider" }, chat.more ? 'Earlier messages are in Backlog' : 'Beginning of conversation')) : (h("div", { class: "ai-welcome" },
                        h(Icon, { name: "bot", size: 28 }),
                        h("h2", null, "How can I help?"),
                        h("p", { class: "muted" }, "Backlog AI reads the issues, wikis and documents of the projects you are in."),
                        h("div", { class: "row wrap center" }, ['Summarise my open issues', 'What changed this week?', 'Find issues about '].map((idea) => (h(Button, { key: idea, size: "sm", onClick: () => app.set({ aiDraft: idea }) }, idea.trim())))),
                        h(Prompts, null))),
                    s.aiLoading
                        ? null
                        : chat.turns.map((turn, i) => (h("div", { key: i, class: "ai-turn" },
                            turn.question ? h("div", { class: "bubble" }, turn.question) : null,
                            h(Answer, { turn: turn })))),
                    s.aiAsking ? (h("div", { class: "ai-turn" },
                        h("div", { class: "bubble" }, s.aiAsking),
                        h("div", { class: "typing", "aria-label": "Thinking" },
                            h("span", null),
                            h("span", null),
                            h("span", null)))) : null,
                    h("div", { ref: end })),
                h("div", { class: "ai-compose" },
                    h(CreditNotice, null),
                    h(Notice, { place: "ai" }),
                    h("div", { class: "compose-box" },
                        h(Textarea, { label: "Ask Backlog AI", hideLabel: true, rows: 1, maxRows: 8, autoFocus: true, enterSends: true, placeholder: chat.turns.length ? 'Ask a follow-up' : 'Ask me anything', value: s.aiDraft, onInput: (aiDraft) => app.set({ aiDraft }), onSubmit: () => void app.askAi() }),
                        h(Button, { variant: "primary", icon: "send", disabled: !!s.aiAsking || !!s.aiLoading || !!s.aiDeciding || !s.aiDraft.trim(), onClick: () => void app.askAi() }, "Send")),
                    h("div", { class: "muted small center" }, "AI can make mistakes; double-check outcomes. Enter sends, Shift+Enter for a new line.")))))));
}
