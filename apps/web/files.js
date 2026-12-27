import { covers, key, makeNote } from './model.js'

export function backup(notes) {
  return JSON.stringify({ format: 'openmindestro', version: 1, notes }, null, 2)
}

function validText(note) {
  return note && typeof note.title === 'string' && note.title.trim() &&
    !/[\[\]\r\n]/.test(note.title) && typeof note.body === 'string' &&
    Number.isSafeInteger(note.updated) && note.updated >= 0 && note.updated <= 8640000000000000
}

export function readBackup(text) {
  const data = JSON.parse(text)
  if (data?.format !== 'openmindestro' || data.version !== 1 || !Array.isArray(data.notes)) {
    throw new Error('Choose a version 1 OpenMindestro backup.')
  }
  const ids = new Set(), titles = new Set()
  return data.notes.map(n => {
    if (!validText(n) || typeof n.id !== 'string' || !/^[\da-f-]{36}$/i.test(n.id) ||
      typeof n.project !== 'string' || !covers.includes(n.cover) ||
      ![n.done, n.task, n.pinned, n.trashed].every(v => typeof v === 'boolean') ||
      typeof n.due !== 'string' || (n.due && !/^\d{4}-\d\d-\d\d$/.test(n.due)) ||
      !Array.isArray(n.history) || !n.history.every(validText) ||
      ids.has(n.id) || titles.has(key(n.title))) {
      throw new Error('Invalid or duplicate note. Your workspace has not changed.')
    }
    titles.add(key(n.title))
    ids.add(n.id)
    const { id, title, body, project, task, done, due, pinned, cover, trashed, updated, history } = n
    return { id, title, body, project, task, done, due, pinned, cover, trashed, updated,
      ...(n.example === true ? {example:true} : {}),
      history: history.map(({ title, body, updated }) => ({ title, body, updated })) }
  })
}

export function prepareImport(notes, files, skipHeading) {
  const titles = new Set(notes.map(n => key(n.title)))
  return files.map(({ name, text }) => {
    const title = name.replace(/\.(md|markdown|txt)$/i, '').replace(/[\[\]\r\n]/g, '').trim() || 'Untitled'
    let body = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    const heading = body.match(/^# (.+)(?:\n\n?|$)/)
    if (skipHeading && heading && key(heading[1]) === key(title)) body = body.slice(heading[0].length)
    const duplicate = titles.has(key(title))
    titles.add(key(title))
    return { note: makeNote(title, body), duplicate }
  })
}

export function filename(title) {
  const base = title.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '')
  return (Array.from(base).slice(0, 60).join('') || 'Untitled') + '.md'
}

export function asMarkdown(note) {
  return '# ' + note.title + '\n\n' + note.body
}

// ZIP with stored (uncompressed) UTF-8 entries. Keeps the runtime dependency-free.
function bytes(...fields) {
  const buf = new DataView(new ArrayBuffer(fields.reduce((sum, [width]) => sum + width, 0)))
  let offset = 0
  for (const [width, value] of fields) {
    if (width === 4) buf.setUint32(offset, value, true)
    else buf.setUint16(offset, value, true)
    offset += width
  }
  return new Uint8Array(buf.buffer)
}

function crc32(data) {
  let crc = -1
  for (const b of data) {
    crc ^= b
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ -1) >>> 0
}

export function archive(notes) {
  const encoder = new TextEncoder()
  const files = [], directory = [], names = new Set()
  let size = 0
  if (notes.length >= 65535) throw new Error('Too many notes for a ZIP. Download a JSON backup instead.')
  for (const note of notes) {
    let name = filename(note.title)
    for (let i = 2; names.has(key(name)); i++) name = filename(note.title).slice(0, -3) + '-' + i + '.md'
    names.add(key(name))
    const path = encoder.encode(name)
    const body = encoder.encode(asMarkdown(note))
    const date = new Date(note.updated)
    const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
    const day = ((Math.max(1980, Math.min(2107, date.getFullYear())) - 1980) << 9) |
      ((date.getMonth() + 1) << 5) | date.getDate()
    const entry = bytes([2,20], [2,0x800], [2,0], [2,time], [2,day], [4,crc32(body)],
      [4,body.length], [4,body.length], [2,path.length], [2,0])
    files.push(bytes([4,0x04034b50]), entry, path, body)
    directory.push(bytes([4,0x02014b50], [2,20]), entry,
      bytes([2,0], [2,0], [2,0], [4,0], [4,size]), path)
    size += 30 + path.length + body.length
  }
  const index = new Blob(directory)
  if (size + index.size >= 2**32) throw new Error('ZIP exceeds 4 GB.')
  return new Blob([...files, index, bytes([4,0x06054b50], [2,0], [2,0],
    [2,notes.length], [2,notes.length], [4,index.size], [4,size], [2,0])], { type: 'application/zip' })
}

export function download(name, contents, type) {
  const url = URL.createObjectURL(contents instanceof Blob ? contents : new Blob([contents], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
