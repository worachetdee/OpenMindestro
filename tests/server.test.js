import { once } from 'node:events'
import http from 'node:http'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createApp } from '../server.js'

test('the server serves only local client files and denies network connections in the app', async t => {
  const app = createApp().listen(0,'127.0.0.1')
  t.after(() => app.close())
  await once(app,'listening')
  const origin = 'http://127.0.0.1:' + app.address().port
  const home = await fetch(origin)
  assert.equal(home.status,200)
  assert.match(home.headers.get('content-security-policy'), /default-src 'none'/)
  assert.match(await home.text(), /OpenMindestro/)
  for (const path of ['/.git/config','/server.js','/package.json','/apps/web/index.html','/..%2fREADME.md']) {
    assert.equal((await fetch(origin+path)).status,404)
  }
  assert.equal((await fetch(origin,{method:'POST'})).status,404)
  const [response] = await once(http.get(origin,{headers:{Host:'example.org'}}),'response')
  assert.equal(response.statusCode,403)
  response.resume()
})
