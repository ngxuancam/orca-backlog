import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { skillFile, skillOptions, skillsIn, withShared } from './skills'

test('finds the skills of a folder, and which agents need their file named', async () => {
  const root = await mkdtemp(join(tmpdir(), 'orca-backlog-'))
  try {
    for (const dir of ['.agents/skills/brain-code', '.agent/skills/old-style', '.claude/skills/mine', '.agents/skills/both', '.claude/skills/both']) {
      await mkdir(join(root, dir), { recursive: true })
      await writeFile(join(root, dir, 'SKILL.md'), '---\nname: x\n---\n')
    }
    await mkdir(join(root, '.agents/skills/no-skill-file'))
    const found = await skillsIn(root)
    assert.deepEqual(
      skillOptions(found, 'ws:1').map((s) => [s.value, s.label, s.providers, s.target]),
      [
        ['both', 'both (workspace)', [], 'ws:1'],
        ['brain-code', 'brain-code (workspace)', [], 'ws:1'],
        ['mine', 'mine (workspace)', ['claude'], 'ws:1'],
        ['old-style', 'old-style (workspace)', [], 'ws:1']
      ]
    )
    assert.equal(skillFile(found, 'claude', 'brain-code'), '.agents/skills/brain-code/SKILL.md')
    assert.equal(skillFile(found, 'codex', 'old-style'), '.agent/skills/old-style/SKILL.md')
    // Loaded by the agent itself, or not here at all: its command does.
    for (const [agent, name] of [['codex', 'brain-code'], ['claude', 'both'], ['claude', 'mine'], ['claude', '../mine']] as const) assert.equal(skillFile(found, agent, name), null)
    // At home, a shared one is no longer kept from an agent Orca does not list it under.
    const listed = [{ value: 'both', label: 'both', providers: ['agent-skills'] }, { value: 'plugin', label: 'plugin', providers: ['claude'] }]
    assert.deepEqual(withShared(listed, found).map((s) => [s.value, s.providers]), [['both', []], ['brain-code', []], ['old-style', []], ['plugin', ['claude']]])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
  assert.deepEqual(await skillsIn(root), [])
})
