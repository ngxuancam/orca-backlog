// backlog-mcp-server set-up, against a temporary home folder and a fake CLI: nothing here touches
// the real agents' configs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, assert, test } from 'orca/testing'
import { installArgs, installFor, mcpStatus, mcpSystem, removeFor, serverCommand, shownCommand, type CliOptions } from './mcp'

const creds = { space: 'acme.backlog.com', apiKey: 'AbCdEf0123456789xyz' }
const real = { ...mcpSystem }
let home = ''
afterEach(() => {
  Object.assign(mcpSystem, real)
  if (home) rmSync(home, { recursive: true, force: true })
  home = ''
})

type Call = { argv: string[]; options: CliOptions }

/** A temporary home (and app data) and CLIs that answer as given; every call is recorded. */
function fakeSystem(clis: Record<string, (args: string[], options: CliOptions) => { code: number; output?: string }>) {
  home = mkdtempSync(join(tmpdir(), 'bt-mcp-'))
  const calls: Call[] = []
  mcpSystem.home = () => home
  mcpSystem.appData = () => join(home, 'AppData')
  mcpSystem.run = async (command, args, options = {}) => {
    calls.push({ argv: [command, ...args], options })
    const answer = clis[command]
    return answer ? { output: '', ...answer(args, options) } : { code: -1, output: 'not found' }
  }
  return calls
}

const write = (file: string, value: unknown) => {
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value))
}
const server = (space: string) => ({ command: 'npx', args: ['-y', 'backlog-mcp-server'], env: { BACKLOG_DOMAIN: space, BACKLOG_API_KEY: 'Zz0123456789abcdef' } })

test('the CLI calls, with the npx wrapper Windows needs, and never a key in what is shown', () => {
  assert.deepEqual(serverCommand('linux'), ['npx', '-y', 'backlog-mcp-server'])
  assert.deepEqual(serverCommand('win32'), ['cmd', '/c', 'npx', '-y', 'backlog-mcp-server'])
  assert.deepEqual(installArgs('claude', creds, 'linux'), {
    cli: 'claude',
    args: ['mcp', 'add', '-s', 'user', 'backlog', '-e', 'BACKLOG_DOMAIN=acme.backlog.com', '-e', 'BACKLOG_API_KEY=AbCdEf0123456789xyz', '--', 'npx', '-y', 'backlog-mcp-server']
  })
  assert.equal(installArgs('claude', creds, 'linux', 'local')!.args[3], 'local')
  assert.deepEqual(installArgs('codex', creds, 'linux')!.args.slice(0, 7), ['mcp', 'add', 'backlog', '--env', 'BACKLOG_DOMAIN=acme.backlog.com', '--env', 'BACKLOG_API_KEY=AbCdEf0123456789xyz'])
  assert.deepEqual(installArgs('gemini', creds, 'win32')!.args.slice(-5), ['backlog', 'cmd', '/c', 'npx', 'backlog-mcp-server'])
  assert.equal(installArgs('cursor', creds), null)
  const shown = shownCommand('claude', installArgs('claude', creds, 'linux')!.args)
  assert.ok(!shown.includes('AbCdEf'), shown)
  assert.match(shown, /BACKLOG_API_KEY=…/)
})

test('Gemini CLI gets no -y it could read as --yolo; npx is told through npm_config_yes', () => {
  const { args } = installArgs('gemini', creds, 'linux')!
  assert.deepEqual(args.slice(-3), ['backlog', 'npx', 'backlog-mcp-server'])
  assert.ok(!args.includes('-y'))
  assert.ok(args.includes('npm_config_yes=true'))
})

test('a space or key that is not plain never reaches a command line', () => {
  assert.throws(() => installArgs('claude', { space: 'acme.backlog.com & calc', apiKey: creds.apiKey }), /Not a Backlog space/)
  assert.throws(() => installArgs('claude', { space: 'evil.example.com', apiKey: creds.apiKey }), /Not a Backlog space/)
  assert.throws(() => installArgs('claude', { space: creds.space, apiKey: 'abc"; rm -rf ~; "' }), /unexpected characters/)
  assert.ok(installArgs('claude', { space: 'old.backlog.jp', apiKey: creds.apiKey }))
})

test('status: each agent, its places (Orca profiles, the workspace) and the spaces they hold', async () => {
  fakeSystem({ claude: () => ({ code: 0 }), codex: () => ({ code: 0 }) })
  const ws = join(home, 'work', 'app')
  // User-wide in ~/.claude.json; local for the workspace only in the Orca profile.
  write(join(home, '.claude.json'), { mcpServers: { backlog: server('acme.backlog.com') }, projects: { [join(home, 'other')]: { mcpServers: { backlog: server('x.backlog.com') } } } })
  const profile = join(home, 'AppData', 'orca', 'claude-profiles', '74e8a9ce-a5ce-4dd5', 'home')
  write(join(profile, '.claude.json'), { projects: { [ws.replace(/\\/g, '/')]: { mcpServers: { backlog: server('old.backlog.jp') } } } })
  write(join(home, '.codex', 'config.toml'), '[mcp_servers.other]\ncommand = "x"\n')
  mkdirSync(join(home, '.cursor'))
  const status = await mcpStatus(ws)
  assert.deepEqual(
    status.map((a) => [a.id, a.available, a.configured]),
    [
      ['claude', true, false],
      ['codex', true, false],
      ['gemini', false, false],
      ['cursor', true, false]
    ]
  )
  const claude = status[0]!
  assert.deepEqual(
    claude.places.map((p) => [p.label, p.workspace, p.configured, p.spaces]),
    [
      ['User-wide', false, true, ['acme.backlog.com']],
      ['This workspace', true, false, []],
      ['User-wide (Orca profile 74e8a9ce)', false, false, []],
      ['This workspace (Orca profile 74e8a9ce)', true, true, ['old.backlog.jp']]
    ]
  )
  assert.deepEqual(
    status[3]!.places.map((p) => p.label),
    ['User-wide', 'This workspace']
  )
  // Without a workspace, only the user-wide places.
  assert.deepEqual((await mcpStatus())[2]!.places.map((p) => p.label), ['User-wide'])
})

test('Claude Code: every config folder gets it, user-wide and for the workspace; the old one goes first', async () => {
  let add = { code: 0, output: 'Added stdio MCP server backlog' }
  const calls = fakeSystem({ claude: (args) => (args[1] === 'remove' ? { code: 1, output: 'No MCP server named backlog' } : add) })
  const profile = join(home, 'AppData', 'orca', 'claude-profiles', 'p1', 'home')
  mkdirSync(profile, { recursive: true })
  const ws = join(home, 'ws')
  mkdirSync(ws)
  const results = await installFor('claude', creds, ws)
  assert.ok(results.every((r) => r.ok), JSON.stringify(results))
  assert.equal(results.length, 4)
  assert.match(results[0]!.message, /^claude mcp add -s user backlog .*BACKLOG_API_KEY=…/)
  const adds = calls.filter((c) => c.argv[2] === 'add')
  assert.deepEqual(
    adds.map((c) => [c.argv[4], c.options.cwd ?? null, c.options.env?.CLAUDE_CONFIG_DIR ?? null]),
    [
      ['user', null, null],
      ['local', ws, null],
      ['user', null, profile],
      ['local', ws, profile]
    ]
  )
  assert.deepEqual(calls[0]!.argv, ['claude', 'mcp', 'remove', '-s', 'user', 'backlog'])
  add = { code: 1, output: 'bad env BACKLOG_API_KEY=AbCdEf0123456789xyz' }
  const failed = await installFor('claude', creds)
  assert.ok(failed.every((r) => !r.ok && !r.message.includes('AbCdEf') && /mcp add failed/.test(r.message)), JSON.stringify(failed))
})

test('Cursor in the workspace: written, kept out of git; refused when the repository commits it', async () => {
  fakeSystem({})
  mkdirSync(join(home, '.cursor'))
  write(join(home, '.cursor', 'mcp.json'), { mcpServers: { github: { command: 'gh' } } })
  const ws = join(home, 'repo')
  mkdirSync(ws)
  execFileSync('git', ['init', '-q', ws])
  const results = await installFor('cursor', creds, ws)
  assert.ok(results.every((r) => r.ok), JSON.stringify(results))
  const user = JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8'))
  assert.deepEqual(Object.keys(user.mcpServers), ['github', 'backlog'])
  const local = JSON.parse(readFileSync(join(ws, '.cursor', 'mcp.json'), 'utf8'))
  assert.deepEqual(local.mcpServers.backlog.env, { BACKLOG_DOMAIN: 'acme.backlog.com', BACKLOG_API_KEY: creds.apiKey })
  assert.match(readFileSync(join(ws, '.git', 'info', 'exclude'), 'utf8'), /^\/\.cursor\/mcp\.json$/m)
  assert.equal(execFileSync('git', ['-C', ws, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), '')
  // Once installed again, the line is not repeated.
  await installFor('cursor', creds, ws)
  assert.equal(readFileSync(join(ws, '.git', 'info', 'exclude'), 'utf8').match(/\.cursor\/mcp\.json/g)!.length, 1)

  // A committed one is left alone.
  const tracked = join(home, 'tracked')
  write(join(tracked, '.cursor', 'mcp.json'), { mcpServers: {} })
  execFileSync('git', ['init', '-q', tracked])
  execFileSync('git', ['-C', tracked, 'add', '.cursor/mcp.json'])
  const refused = await installFor('cursor', creds, tracked)
  assert.deepEqual(refused.map((r) => r.ok), [true, false])
  assert.match(refused[1]!.message, /committed/)
  assert.equal(readFileSync(join(tracked, '.cursor', 'mcp.json'), 'utf8'), '{"mcpServers":{}}')

  // A file with comments is left alone too.
  write(join(home, '.cursor', 'mcp.json'), '// mine\n{}')
  const comments = await installFor('cursor', creds)
  assert.match(comments[0]!.message, /not plain JSON/)
  assert.equal(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8'), '// mine\n{}')
})

test('Gemini in the workspace: project scope, run there', async () => {
  const calls = fakeSystem({ gemini: () => ({ code: 0 }) })
  const ws = join(home, 'ws')
  mkdirSync(ws)
  const results = await installFor('gemini', creds, ws)
  assert.ok(results.every((r) => r.ok), JSON.stringify(results))
  const adds = calls.filter((c) => c.argv[2] === 'add')
  assert.deepEqual(
    adds.map((c) => [c.argv[4], c.options.cwd ?? null]),
    [
      ['user', null],
      ['project', ws]
    ]
  )
})

test('remove: only the places that have it, through the CLI or out of the file', async () => {
  const calls = fakeSystem({ codex: () => ({ code: 0 }), gemini: () => ({ code: 1, output: 'nope' }) })
  write(join(home, '.codex', 'config.toml'), '[mcp_servers.backlog]\ncommand = "npx"\n')
  assert.deepEqual((await removeFor('codex')).map((r) => r.message), ['codex mcp remove backlog'])
  assert.deepEqual(calls[0]!.argv, ['codex', 'mcp', 'remove', 'backlog'])
  write(join(home, '.cursor', 'mcp.json'), { mcpServers: { github: { command: 'gh' }, backlog: { command: 'npx' } } })
  await removeFor('cursor')
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8')).mcpServers), ['github'])
  assert.deepEqual(await removeFor('gemini'), [])
  write(join(home, '.gemini', 'settings.json'), { mcpServers: { backlog: server('acme.backlog.com') } })
  assert.match((await removeFor('gemini'))[0]!.message, /gemini mcp remove failed: nope/)
})
