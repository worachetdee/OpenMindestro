import test from 'node:test'
import assert from 'node:assert/strict'
import { active, graph, links, makeNote, rename, samples, search, today, uniqueTitle } from '../apps/web/model.js'
import { archive, backup, prepareImport, readBackup } from '../apps/web/files.js'
import { markdown } from '../apps/web/markdown.js'
import { layout } from '../apps/web/map.js'

test('wiki-links are distinct, normalized, and ignore code samples', () => {
  const body = '[[Café]] [[CAFE\u0301 ]] `[[code]]`\n```\n[[fenced]]\n```\n[[Next]]'
  assert.deepEqual(links(body),['CAFE\u0301','Next'])
  const notes = [makeNote('Cafe\u0301'),makeNote('Journal',body)]
  assert.equal(graph(notes).edges.length,1)
  assert.equal(graph(notes).missing[0].name,'Next')
})

test('renaming rewrites references, including in trash, without changing code', () => {
  const a = makeNote('Old'), b = makeNote('New','[[old]] `[[Old]]`')
  b.trashed = true
  assert.equal(rename([a,b],a,' New '),'New 2')
  assert.equal(b.body,'[[New 2]] `[[Old]]`')
  assert.equal(uniqueTitle([a,b],'[New]'),'New 3')
  assert.equal(active([a,b]).length,1)
})

test('search spans projects, body and title, and excludes trash', () => {
  const notes = samples()
  assert.equal(search(notes, 'moonFLOWER garden #fieldnotes').length,1)
  notes[0].trashed = true
  assert.equal(search(notes, '#fieldnotes').length,0)
})

test('calendar dates are local even near midnight', () => {
  assert.equal(today(new Date(2026, 2, 1, 0, 2)), '2026-03-01')
  assert.equal(today(new Date(2026, 2, 1, 23, 59)), '2026-03-01')
})

test('body HTML and link attributes stay inert, checkboxes retain line numbers', () => {
  const html = markdown('<img src="example">\n[[x" onclick="alert()]]\n- [x] Done\n**bold**\n```\n[[plain]]\n```')
  assert(!html.includes('<img'))
  assert(!html.includes('" onclick='))
  assert.match(html,/data-line="2" checked/)
  assert.match(html,/<strong>bold<\/strong>/)
  assert.equal(html.match(/data-do="follow"/g).length,1)
})

test('import suppresses duplicate titles within and across batches', () => {
  const files = [{name:'Rock.md',text:'# rock\r\n\r\nBlue'}, {name:'ROCK.txt',text:'skip'}, {name:'Sun.txt',text:'skip'}]
  const review = prepareImport([makeNote('Sun')],files,true)
  assert.deepEqual(review.map(r=>r.duplicate),[false,true,true])
  assert.equal(review[0].note.body,'Blue')
  assert.equal(prepareImport([],files,false)[0].note.body,'# rock\n\nBlue')
})

test('backup round trips all metadata and rejects corrupt or foreign snapshots', () => {
  const notes = samples()
  notes[0].trashed = true
  notes[1].history.push({title:'Previous', body:'', updated:12})
  assert.deepEqual(readBackup(backup(notes)), notes)
  for (const value of [backup([...notes,notes[0]]), backup([{...notes[0],id:'bad'}]),
    backup([{...notes[0],history:[null]}]), '{}','null']) assert.throws(()=>readBackup(value))
})

test('ZIP writes distinct safe UTF-8 paths even for colliding names', async () => {
  const blob = archive([makeNote('苔 / garden'),makeNote('苔 : garden')])
  const data = Buffer.from(await blob.arrayBuffer())
  assert.equal(data.readUInt32LE(0),0x04034b50)
  assert.equal(data.readUInt32LE(data.length-22),0x06054b50)
  assert(data.includes('苔 _ garden.md'))
  assert(data.includes('苔 _ garden-2.md'))
})

test('map placement is deterministic and includes isolated notes', () => {
  const notes = samples().concat(Array.from({length:80},(_,i)=>makeNote(String(i))))
  const map = layout(notes,notes[0])
  assert.equal(map.points.size,notes.length)
  assert.deepEqual(map,layout(notes,notes[0]))
  assert.deepEqual(map.points.get(notes[0]),{x:0,y:0})
})
