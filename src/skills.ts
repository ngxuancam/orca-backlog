// Skills kept in folders `orca skills installed` leaves out or files under no agent: those of a
// workspace, and the shared `.agents/skills` (also written `.agent/skills`), at home and in it.
import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { SkillOption } from './protocol'

/** Who loads each folder by itself, so its skills run as a command there. */
const FOLDERS: { folder: string; loadedBy: string[]; shared: boolean }[] = [
  { folder: '.agents/skills', loadedBy: ['codex'], shared: true },
  { folder: '.agent/skills', loadedBy: [], shared: true },
  { folder: '.claude/skills', loadedBy: ['claude'], shared: false },
  { folder: '.codex/skills', loadedBy: ['codex'], shared: false },
  { folder: '.gemini/skills', loadedBy: ['gemini'], shared: false },
  { folder: '.cursor/skills', loadedBy: ['cursor'], shared: false }
]

/** `file` is relative to the folder looked in, with `/`. */
export type FoundSkill = { name: string; file: string; loadedBy: string[]; shared: boolean }

export async function skillsIn(root: string): Promise<FoundSkill[]> {
  const lists = await Promise.all(
    FOLDERS.map(async ({ folder, loadedBy, shared }) => {
      const names = await readdir(join(root, folder)).catch(() => [] as string[])
      return names
        .map((name) => ({ name, file: `${folder}/${name}/SKILL.md`, loadedBy, shared }))
        .filter((s) => existsSync(join(root, s.file)))
    })
  )
  return lists.flat()
}

/** As the panel's options, one per name. No `providers` means any agent: a shared skill can be read by all. */
export function skillOptions(found: readonly FoundSkill[], target?: string): SkillOption[] {
  const byName = new Map<string, SkillOption>()
  for (const name of new Set(found.map((s) => s.name))) {
    const copies = found.filter((s) => s.name === name)
    const providers = copies.some((s) => s.shared) ? [] : [...new Set(copies.flatMap((s) => s.loadedBy))]
    byName.set(name, { value: name, label: target ? `${name} (workspace)` : name, providers, ...(target ? { target } : {}) })
  }
  return [...byName.values()].sort((a, b) => a.label.localeCompare(b.label))
}

/** Orca's list with the shared skills at home, which any agent may be given. */
export function withShared(installed: readonly SkillOption[], home: readonly FoundSkill[]): SkillOption[] {
  const shared = skillOptions(home.filter((s) => s.shared))
  const names = new Set(shared.map((s) => s.value))
  return [...installed.filter((s) => !names.has(s.value)), ...shared].sort((a, b) => a.label.localeCompare(b.label))
}

/**
 * The file an agent must be told to read for this skill; null when it loads the skill by itself
 * (or nothing here has it), so its command does.
 */
export function skillFile(found: readonly FoundSkill[], agent: string, name: string): string | null {
  const copies = found.filter((s) => s.name === name)
  if (copies.some((s) => s.loadedBy.includes(agent))) return null
  return copies.find((s) => s.shared)?.file ?? null
}
