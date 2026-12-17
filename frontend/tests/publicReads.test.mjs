import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sharePublicRead } from '../src/api/publicReads.js'

test('concurrent public reads share one request but later refreshes read again', async () => {
  let calls = 0
  const load = async () => ({ calls: ++calls })
  const first = sharePublicRead('project:1', load)
  const second = sharePublicRead('project:1', load)
  assert.equal(first, second)
  assert.deepEqual(await first, { calls: 1 })
  assert.deepEqual(await sharePublicRead('project:1', load), { calls: 2 })
})

test('failed public reads do not prevent a successful retry', async () => {
  await assert.rejects(sharePublicRead('project:2', async () => { throw new Error('offline') }), /offline/)
  assert.equal(await sharePublicRead('project:2', async () => 'recovered'), 'recovered')
})
