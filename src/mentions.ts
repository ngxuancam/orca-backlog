// "@Name" typed in a comment → Backlog's mention notation, `<@U{id}>`: its API takes a plain
// "@Name" as text and tells nobody (https://developer.nulab.com/docs/backlog/tips/).

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** After a Latin name, Japanese may follow ("@Trangさん"); after any other name, no letter may. */
const endOf = (name: string) => (/[\p{Script=Latin}\p{N}_]$/u.test(name) ? '(?![\\p{Script=Latin}\\p{N}_]|[.-][\\p{L}\\p{N}])' : '(?![\\p{L}\\p{N}_])')

/** `members`: id and the name the panel lists. Code, URLs and e-mail addresses stay as written. */
export function withMentions(text: string, members: readonly { value: string; label: string }[]): string {
  const ids = new Map(members.filter((m) => m.label).map((m) => [m.label, m.value]))
  if (!ids.size || !text.includes('@')) return text
  // The longest first: "@An Nguyen" is not "@An".
  const names = [...ids.keys()].sort((a, b) => b.length - a.length).map((n) => escape(n) + endOf(n))
  const pattern = new RegExp(String.raw`\x60{3}[\s\S]*?(?:\x60{3}|$)|\x60[^\x60\n]*\x60|https?:\/\/\S+|(?<![\p{L}\p{N}_.@<])@(${names.join('|')})`, 'gu')
  return text.replace(pattern, (whole: string, name?: string) => (name === undefined ? whole : `<@U${ids.get(name)}>`))
}
