// backlog-mcp-server (nulab/backlog-mcp-server) for the agents on this computer: whether each one
// has it, and setting it up with the account in use. Claude Code, Codex and Gemini through their
// own CLIs (`<cli> mcp add`), so their config files are never edited under them; Cursor, which has
// no CLI, through its mcp.json.
//
// An agent reads servers from more than one place, and each gets the server:
// - its user-wide config;
// - for Claude Code, each Orca profile too: Orca starts Claude with CLAUDE_CONFIG_DIR set to one
//   (%APPDATA%/orca/claude-profiles/<id>/home), which never reads ~/.claude.json;
// - the focused workspace, so an agent there uses the account of that workspace's project: Claude's
//   local scope (kept in its config, never in the repository), and Gemini's and Cursor's files in
//   the workspace, which are kept out of git (refused when the repository tracks them).
// Codex has only its user-wide config.
import { execFile } from 'node:child_process'
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { credentialPairs, type Credentials } from './backlog'
import { git } from './git'
import { appDataDir, cliEnv } from './platform'
import type { McpAgent, McpPlace } from './protocol'

export type { McpAgent, McpPlace }
export type McpAgentId = McpAgent['id']

const SERVER = 'backlog'
const PACKAGE = 'backlog-mcp-server'

const AGENTS: { id: McpAgentId; label: string; cli?: string }[] = [
  { id: 'claude', label: 'Claude Code', cli: 'claude' },
  { id: 'codex', label: 'Codex', cli: 'codex' },
  { id: 'gemini', label: 'Gemini CLI', cli: 'gemini' },
  { id: 'cursor', label: 'Cursor' }
]

export const agentLabel = (id: McpAgentId) => AGENTS.find((a) => a.id === id)?.label ?? id

/** How a CLI is run: in a folder, with more environment. */
export type CliOptions = { timeout?: number; cwd?: string; env?: Record<string, string> }
/** Runs a CLI; resolves its exit code (-1 when it is not installed or timed out) and output. */
export type CliRun = (command: string, args: string[], options?: CliOptions) => Promise<{ code: number; output: string }>

const runCli: CliRun = (command, args, { timeout = 60_000, cwd, env } = {}) =>
  new Promise((done) => {
    // npm installs these as .cmd shims on Windows, which only a shell runs; every argument is
    // checked to be plain (see `checked`) before it gets here.
    execFile(
      command,
      args,
      { timeout, cwd, env: { ...cliEnv(), ...env }, windowsHide: true, shell: process.platform === 'win32' },
      (error, stdout, stderr) => {
        const code = error ? (typeof (error as { code?: unknown }).code === 'number' ? (error as { code: number }).code : -1) : 0
        done({ code, output: `${stdout}${stderr}`.trim() })
      }
    )
  })

/** What the worker uses; tests swap them. */
export const mcpSystem = { run: runCli, home: () => homedir(), appData: () => appDataDir() }

const shown = (path: string) => {
  const home = mcpSystem.home()
  return path.startsWith(home) ? `~${path.slice(home.length)}` : path
}

// --- Where each agent keeps its servers --------------------------------------------------------

/** A config the server goes in, and how. */
type Place = {
  label: string
  file: string
  workspace?: string
  /** The servers it has, from the file's text (null: none). */
  servers: (text: string) => Record<string, unknown> | null
  /** Claude Code: CLAUDE_CONFIG_DIR for an Orca profile. */
  configDir?: string
  /** For a CLI: its `-s` scope. */
  scope?: 'user' | 'local' | 'project'
  /** Gemini and Cursor: the file inside the workspace, which git must not see. */
  inRepository?: string
}

const json = (text: string): Record<string, unknown> | null => {
  try {
    const value = JSON.parse(text)
    return value && typeof value === 'object' ? value : null
  } catch {
    return null
  }
}
const mcpServers = (text: string) => (json(text)?.mcpServers as Record<string, unknown> | undefined) ?? null

/** Claude Code's projects are keyed by path with forward slashes. */
const samePath = (a: string, b: string) => {
  const norm = (p: string) => resolve(p).replace(/\\/g, '/').replace(/\/+$/, '')
  return process.platform === 'win32' ? norm(a).toLowerCase() === norm(b).toLowerCase() : norm(a) === norm(b)
}
const claudeLocal = (workspace: string) => (text: string) => {
  const projects = (json(text)?.projects ?? {}) as Record<string, { mcpServers?: Record<string, unknown> }>
  const key = Object.keys(projects).find((p) => samePath(p, workspace))
  return (key && projects[key]?.mcpServers) || null
}

/** Codex's TOML, as text: a `[mcp_servers.<name>]` table, or the package named somewhere. */
const codexServers = (text: string) => {
  const names = [...text.matchAll(/^\s*\[mcp_servers\.("?)([^\]".]+)\1\]/gm)].map((m) => m[2]!)
  return names.length || text.includes(PACKAGE) ? Object.fromEntries(names.map((n) => [n, text])) : null
}

/** Orca's Claude Code profiles (each a CLAUDE_CONFIG_DIR). */
async function orcaProfiles(): Promise<{ id: string; dir: string }[]> {
  const root = join(mcpSystem.appData(), 'orca', 'claude-profiles')
  const names = await readdir(root).catch(() => [] as string[])
  const found = await Promise.all(
    names.map(async (id) => {
      const dir = join(root, id, 'home')
      return (await stat(dir).then((s) => s.isDirectory(), () => false)) ? { id, dir } : null
    })
  )
  return found.filter((p) => p !== null)
}

async function placesOf(agent: McpAgentId, workspace?: string): Promise<Place[]> {
  const home = mcpSystem.home()
  if (agent === 'claude') {
    const homes = [{ label: '', dir: undefined as string | undefined, file: join(home, '.claude.json') }]
    for (const p of await orcaProfiles()) homes.push({ label: ` (Orca profile ${p.id.slice(0, 8)})`, dir: p.dir, file: join(p.dir, '.claude.json') })
    return homes.flatMap(({ label, dir, file }) => [
      { label: `User-wide${label}`, file, servers: mcpServers, configDir: dir, scope: 'user' as const },
      ...(workspace ? [{ label: `This workspace${label}`, file, workspace, servers: claudeLocal(workspace), configDir: dir, scope: 'local' as const }] : [])
    ])
  }
  if (agent === 'codex') return [{ label: 'User-wide', file: join(home, '.codex', 'config.toml'), servers: codexServers, scope: 'user' }]
  const folder = agent === 'gemini' ? '.gemini' : '.cursor'
  const name = agent === 'gemini' ? 'settings.json' : 'mcp.json'
  return [
    { label: 'User-wide', file: join(home, folder, name), servers: mcpServers, scope: 'user' },
    ...(workspace
      ? [{ label: 'This workspace', file: join(workspace, folder, name), workspace, servers: mcpServers, scope: 'project' as const, inRepository: `${folder}/${name}` }]
      : [])
  ]
}

const isBacklog = (name: string, server: unknown) => name === SERVER || JSON.stringify(server ?? '').includes(PACKAGE)

async function placeStatus(place: Place): Promise<McpPlace> {
  const text = await readFile(place.file, 'utf8').catch(() => null)
  const servers = text ? place.servers(text) : null
  const ours = Object.entries(servers ?? {}).filter(([name, server]) => isBacklog(name, server))
  const spaces = [...new Set(ours.flatMap(([, server]) => credentialPairs(typeof server === 'string' ? server : JSON.stringify(server)).map((c) => c.space)))]
  return { label: place.label, config: shown(place.file), workspace: Boolean(place.workspace), configured: ours.length > 0, spaces }
}

/** Each agent, whether it is here, and backlog-mcp-server in each of its places. */
export async function mcpStatus(workspace?: string): Promise<McpAgent[]> {
  const home = mcpSystem.home()
  return Promise.all(
    AGENTS.map(async (agent) => {
      const available = agent.cli
        ? (await mcpSystem.run(agent.cli, ['--version'], { timeout: 15_000 })).code === 0
        : await stat(join(home, '.cursor')).then((info) => info.isDirectory(), () => false)
      const places = await Promise.all((await placesOf(agent.id, workspace)).map(placeStatus))
      return {
        id: agent.id,
        label: agent.label,
        available,
        configured: places.every((p) => p.configured),
        spaces: [...new Set(places.flatMap((p) => p.spaces))],
        config: [...new Set(places.map((p) => p.config))].join(', '),
        places
      }
    })
  )
}

// --- Setting it up -----------------------------------------------------------------------------

/** The space and key, refused unless plain: they go on a command line. */
function checked({ space, apiKey }: Credentials): Credentials {
  if (!/^[a-z0-9][a-z0-9.-]*\.backlog\.(com|jp)$|^[a-z0-9][a-z0-9.-]*\.backlogtool\.com$/i.test(space)) throw new Error(`Not a Backlog space: ${space}`)
  if (!/^[A-Za-z0-9]{16,128}$/.test(apiKey)) throw new Error('The API key has unexpected characters; set the server up by hand.')
  return { space, apiKey }
}

/**
 * `npx -y backlog-mcp-server`; through `cmd /c` on Windows, as Claude Code asks for npx there.
 * `yes: false` leaves `-y` out, for Gemini CLI, whose own `-y` (--yolo) could take it; npx is told
 * through `npm_config_yes` there instead.
 */
export const serverCommand = (platform = process.platform, yes = true) => [
  ...(platform === 'win32' ? ['cmd', '/c'] : []),
  'npx',
  ...(yes ? ['-y'] : []),
  PACKAGE
]

type Scope = 'user' | 'local' | 'project'

/** The CLI call that adds the server for an agent, or null for Cursor (a file). */
export function installArgs(agent: McpAgentId, creds: Credentials, platform = process.platform, scope: Scope = 'user'): { cli: string; args: string[] } | null {
  const { space, apiKey } = checked(creds)
  const domain = `BACKLOG_DOMAIN=${space}`
  const key = `BACKLOG_API_KEY=${apiKey}`
  const command = serverCommand(platform)
  if (agent === 'claude') return { cli: 'claude', args: ['mcp', 'add', '-s', scope, SERVER, '-e', domain, '-e', key, '--', ...command] }
  if (agent === 'codex') return { cli: 'codex', args: ['mcp', 'add', SERVER, '--env', domain, '--env', key, '--', ...command] }
  if (agent === 'gemini') {
    const env = ['-e', domain, '-e', key, '-e', 'npm_config_yes=true']
    return { cli: 'gemini', args: ['mcp', 'add', '-s', scope, ...env, SERVER, ...serverCommand(platform, false)] }
  }
  return null
}

/** The CLI call that takes the server out again, or null for Cursor (a file). */
export function removeArgs(agent: McpAgentId, scope: Scope = 'user'): { cli: string; args: string[] } | null {
  if (agent === 'claude') return { cli: 'claude', args: ['mcp', 'remove', '-s', scope, SERVER] }
  if (agent === 'codex') return { cli: 'codex', args: ['mcp', 'remove', SERVER] }
  if (agent === 'gemini') return { cli: 'gemini', args: ['mcp', 'remove', '-s', scope, SERVER] }
  return null
}

const hideKey = (text: string) => text.replace(/BACKLOG_API_KEY=[A-Za-z0-9]+/g, 'BACKLOG_API_KEY=…')

/** The same line with the key hidden, for the audit log. */
export const shownCommand = (cli: string, args: string[]) => hideKey([cli, ...args].join(' '))

const firstLine = (output: string, code: number) => hideKey(output.split('\n').find(Boolean) ?? `exit ${code}`)

/** Changes the servers in a Cursor mcp.json, keeping everything else. */
async function editCursor(file: string, change: (servers: Record<string, unknown>) => void): Promise<void> {
  const text = await readFile(file, 'utf8').catch(() => null)
  let config: { mcpServers?: Record<string, unknown> } = {}
  if (text?.trim()) {
    const parsed = json(text)
    if (!parsed) throw new Error(`${shown(file)} is not plain JSON; change the server there by hand.`)
    config = parsed
  }
  const servers = { ...config.mcpServers }
  change(servers)
  config.mcpServers = servers
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, `${JSON.stringify(config, null, 2)}\n`)
}

/** Refuses a file the workspace's repository tracks: a key must never be committed. */
async function refuseTracked(workspace: string, path: string): Promise<void> {
  const tracked = await git.run(workspace, ['ls-files', '--error-unmatch', '--', path]).catch(() => null)
  if (tracked?.code === 0) throw new Error(`${path} is committed in this workspace's repository, so the API key does not go in it.`)
}

/** Lists the file in the repository's info/exclude (not a file anyone commits). */
async function keepOutOfGit(workspace: string, path: string): Promise<void> {
  const where = await git.run(workspace, ['rev-parse', '--git-path', 'info/exclude']).catch(() => null)
  if (!where || where.code !== 0) return // not a repository
  const exclude = resolve(workspace, where.stdout.trim())
  const text = await readFile(exclude, 'utf8').catch(() => '')
  const line = `/${path}`
  if (text.split(/\r?\n/).includes(line)) return
  await mkdir(dirname(exclude), { recursive: true })
  await writeFile(exclude, `${text}${text && !text.endsWith('\n') ? '\n' : ''}${line}\n`)
}

/** A CLI call for one place: in the workspace, with the profile's config folder. */
const runIn = (place: Place, call: { cli: string; args: string[] }) =>
  mcpSystem.run(call.cli, call.args, {
    ...(place.workspace ? { cwd: place.workspace } : {}),
    ...(place.configDir ? { env: { CLAUDE_CONFIG_DIR: place.configDir } } : {})
  })

async function installPlace(agent: McpAgentId, place: Place, creds: Credentials): Promise<string> {
  if (place.workspace && place.inRepository) await refuseTracked(place.workspace, place.inRepository)
  let ran: string
  if (agent === 'cursor') {
    const { space, apiKey } = checked(creds)
    const [command, ...args] = serverCommand()
    await editCursor(place.file, (servers) => {
      servers[SERVER] = { command, args, env: { BACKLOG_DOMAIN: space, BACKLOG_API_KEY: apiKey } }
    })
    ran = `write ${shown(place.file)}`
  } else {
    const call = installArgs(agent, creds, process.platform, place.scope)!
    // `mcp add` refuses a name it already has; with none there the remove fails, which is fine.
    await runIn(place, removeArgs(agent, place.scope)!)
    const { code, output } = await runIn(place, call)
    if (code !== 0) throw new Error(`${call.cli} mcp add failed: ${firstLine(output, code)}`)
    ran = shownCommand(call.cli, call.args)
  }
  if (place.workspace && place.inRepository) await keepOutOfGit(place.workspace, place.inRepository)
  return ran
}

async function removePlace(agent: McpAgentId, place: Place): Promise<string> {
  if (agent === 'cursor') {
    await editCursor(place.file, (servers) => {
      delete servers[SERVER]
    })
    return `write ${shown(place.file)}`
  }
  const call = removeArgs(agent, place.scope)!
  const { code, output } = await runIn(place, call)
  if (code !== 0) throw new Error(`${call.cli} mcp remove failed: ${firstLine(output, code)}`)
  return shownCommand(call.cli, call.args)
}

/** What happened in each place: the line run (key hidden), or why it failed. */
export type PlaceResult = { label: string; config: string; ok: boolean; message: string }

/**
 * Sets backlog-mcp-server up with `creds` in every place of one agent (in place of one already
 * there, for another space or key). One place failing does not stop the others.
 */
export async function installFor(agent: McpAgentId, creds: Credentials, workspace?: string): Promise<PlaceResult[]> {
  checked(creds)
  const results: PlaceResult[] = []
  for (const place of await placesOf(agent, workspace)) {
    try {
      results.push({ label: place.label, config: shown(place.file), ok: true, message: await installPlace(agent, place, creds) })
    } catch (error) {
      results.push({ label: place.label, config: shown(place.file), ok: false, message: (error as Error).message })
    }
  }
  return results
}

/** Takes backlog-mcp-server out of every place of one agent that has it. */
export async function removeFor(agent: McpAgentId, workspace?: string): Promise<PlaceResult[]> {
  const results: PlaceResult[] = []
  for (const place of await placesOf(agent, workspace)) {
    if (!(await placeStatus(place)).configured) continue
    try {
      results.push({ label: place.label, config: shown(place.file), ok: true, message: await removePlace(agent, place) })
    } catch (error) {
      results.push({ label: place.label, config: shown(place.file), ok: false, message: (error as Error).message })
    }
  }
  return results
}
