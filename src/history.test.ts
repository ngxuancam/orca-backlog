import { assert, test } from 'orca/testing'
import { changesIn, linkRefs } from './history'

test('changed values are listed by name; a description is only said to have changed', () => {
  assert.deepEqual(
    changesIn(
      [
        { field: 'assigner', newValue: 'Trang', originalValue: 'Me' },
        { field: 'milestone', newValue: 'Sprint 9' },
        { field: 'limitDate', originalValue: '2026-12-01' },
        { field: 'Bug category', newValue: 'Business logic' },
        { field: 'description', newValue: 'long', originalValue: 'text' },
        { field: 'notification' }
      ],
      ''
    ),
    [
      { field: 'Assignee', from: 'Me', to: 'Trang' },
      { field: 'Milestone', from: null, to: 'Sprint 9' },
      { field: 'Due date', from: '2026-12-01', to: null },
      { field: 'Bug category', from: null, to: 'Business logic' },
      { field: 'Description', from: null, to: null }
    ]
  )
  assert.deepEqual(changesIn(undefined, ''), [])
})

test('files are one line, without those shown in the text', () => {
  const log = ['a.png', 'b.pdf', 'c.zip'].map((newValue) => ({ field: 'attachment', newValue }))
  assert.deepEqual(changesIn(log, '![image][a.png]'), [{ field: 'Attachment', from: null, to: 'b.pdf, c.zip' }])
})

test('pull requests named in text become links; code, links and unknown projects stay', () => {
  const url = 'https://acme.backlog.com/git/APP/web/pullRequests/12'
  const link = (text: string, prs = [{ number: 12, url }]) => linkRefs(text, 'acme.backlog.com', ['APP'], prs as never)
  assert.equal(link('Merged APP/web#12 [P02] Fix', []), `Merged [APP/web#12](${url}) [P02] Fix`)
  assert.equal(link('APP/web#12 Fix を関連プルリクエストに追加しました', []), `[APP/web#12](${url}) Fix を関連プルリクエストに追加しました`)
  assert.equal(link('Merge pull request #12 fix/a into develop'), `Merge [pull request #12](${url}) fix/a into develop`)
  assert.equal(link(`PR #12: ${url}`), `[PR #12](${url}): ${url}`)
  for (const same of ['PR #13', 'OTHER/web#12', '`APP/web#12`', '```\nAPP/web#12\n```', '[APP/web#12](https://x.test)', 'https://x.test/APP/web#12']) assert.equal(link(same), same)
  // Two repositories with the same number: which one is not known.
  assert.equal(link('PR #12', [{ number: 12, url }, { number: 12, url: 'https://x.test' }]), 'PR #12')
})

test('issue keys become links, not in branch names, longer codes or on the issue itself', () => {
  const link = (text: string) => linkRefs(text, 'acme.backlog.com', ['APP'], [], 'APP-9')
  assert.equal(link('fixbug APP-1: done'), 'fixbug [APP-1](https://acme.backlog.com/view/APP-1): done')
  for (const same of ['APP-9', 'UTF-8', 'fix/APP-1_x', 'APP-1-IT-2', 'APP-1_EVD.png', '`APP-1`', 'https://acme.backlog.com/view/APP-1']) assert.equal(link(same), same)
})
