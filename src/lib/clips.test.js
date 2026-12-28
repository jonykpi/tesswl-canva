import { test } from 'node:test'
import assert from 'node:assert/strict'
import { span, sourceAt, fixed, trimStart, trimEnd, moveTo, cutAt, gaps, rows } from './clips.js'
const clip = { clipStart: 2, clipIn: 1, clipOut: 7, clipSpeed: 2 } // 6 seconds of film shown in 3

test('a clip shows the right moment, and only while it is on', () => {
  assert.equal(span(clip, 10).end, 5)
  assert.deepEqual([1.9, 2, 3, 4.5, 5].map(t => sourceAt(clip, 10, 8, t)), [null, 1, 3, 6, null])
  assert.deepEqual([0, 3, 4.5, 6].map(t => sourceAt({}, 2, 6, t)), [0, 1, .5, null]) // older clips repeat until the page ends
})
test('trimming keeps the picture in place and stays inside the file', () => {
  const a = trimStart(clip, 3); assert.deepEqual([a.clipStart, a.clipIn, span(a, 10).end], [3, 3, 5])
  assert.equal(sourceAt(a, 10, 8, 4), sourceAt(clip, 10, 8, 4))
  assert.equal(trimStart(clip, -5).clipIn, 0); assert.equal(trimStart(clip, -5).clipStart, 1.5)
  assert.equal(trimStart({ ...clip, clipStart: 0, clipIn: 4 }, -1).clipStart, 0)
  assert.equal(trimEnd(clip, 99, 10).clipOut, 10); assert.equal(trimEnd(clip, 0, 10).clipOut, 1.2)
  assert.equal(moveTo(clip, -3).clipStart, 0)
})
test('two halves play like the whole', () => {
  const [a, b] = cutAt(clip, 3.25)
  for (let t = 2; t < 5; t += .1) assert.ok(Math.abs((sourceAt(a, 10, 8, t) ?? sourceAt(b, 10, 8, t)) - sourceAt(clip, 10, 8, t)) < .002)
  assert.equal(span(a, 10).end, b.clipStart); assert.equal(cutAt(clip, 2.02), null); assert.equal(cutAt(clip, 4.99), null)
})
test('older clips, gaps and rows', () => {
  assert.deepEqual(fixed({}, 2, 6), { clipStart: 0, clipIn: 0, clipOut: 2, clipSpeed: 1 }); assert.equal(fixed({}, 20, 6).clipOut, 6)
  const g = gaps([{ id: 'a', start: 1, end: 3 }, { id: 'b', start: 2, end: 4 }, { id: 'c', start: 6, end: 7 }])
  assert.deepEqual([[...g.starts], g.end, g.any], [[['a', 0], ['b', 1], ['c', 3]], 4, true])
  assert.deepEqual([...rows([{ id: 'a', start: 0, end: 2 }, { id: 'b', start: 1, end: 3 }, { id: 'c', start: 2, end: 4 }]).of], [['a', 0], ['b', 1], ['c', 0]])
})
