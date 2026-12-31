import { assert, test } from 'orca/testing'
import { withMentions } from './mentions'

test('names of members become mentions; other text stays', () => {
  const members = [
    { value: '1', label: 'An' },
    { value: '2', label: 'An Nguyen' },
    { value: '3', label: 'Trang (trangtth)' },
    { value: '4', label: '田中' }
  ]
  const sent = (text: string) => withMentions(text, members)
  assert.equal(sent('@An Nguyen and @An, please'), '<@U2> and <@U1>, please')
  assert.equal(sent('@Trang (trangtth) xem giúp'), '<@U3> xem giúp')
  assert.equal(sent('@Anさん @田中 (@An)'), '<@U1>さん <@U4> (<@U1>)')
  for (const same of ['@Anh', '@An.b', 'me@An', '@Trang', '@田中太郎', '`@An`', '```\n@An\n```', 'https://x.test/@An', '<@U1>']) assert.equal(sent(same), same)
  assert.equal(withMentions('@An', []), '@An')
})
