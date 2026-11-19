import test from 'node:test'
import assert from 'node:assert/strict'

import { toPlainText } from '../lib/render.js'

test('plain text from html keeps the words and unescapes entities', () => {
  const html = '<meta charset="utf-8"><p>【培训报名通知】</p>\n\n<p>报名链接：https://ec.ut.cn/x?type=1&amp;modeId=747</p><p>a &lt; b</p>'

  const text = toPlainText(html)

  assert.match(text, /【培训报名通知】/u)
  assert.match(text, /type=1&modeId=747/u)
  assert.match(text, /a < b/u)
  assert.ok(!/<p>|&amp;/u.test(text))
})
