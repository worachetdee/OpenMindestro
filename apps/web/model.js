export const key = text => text.trim().normalize('NFC').toLowerCase()
export const active = notes => notes.filter(note => !note.trashed)
export const recent = notes => [...notes].sort((a, b) => b.updated - a.updated)
export const covers = ['', 'Twilight', 'Morning', 'Midnight']

export function today(date = new Date()) {
  return [date.getFullYear(), date.getMonth()+1, date.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-')
}

export function makeNote(title, body = '', project = '') {
  return {
    id: crypto.randomUUID(), title, body, project, task: false, done: false,
    due: '', pinned: false, cover: '', trashed: false, updated: Date.now(), history: [],
  }
}

export function uniqueTitle(notes, text) {
  const base = text.replace(/[\[\]\r\n]/g, '').trim() || 'Untitled'
  const used = new Set(notes.map(n => key(n.title)))
  let title = base
  for (let i = 2; used.has(key(title)); i++) title = base + ' ' + i
  return title
}

// Skip code samples when collecting and rewriting wiki-links.
export function mapLinks(text, replace) {
  return text.replace(/```[^]*?(?:```|$)|`[^`\n]*`|\[\[([^\[\]\n]+)\]\]/g,
    (match, name) => name?.trim() ? replace(name.trim(), match) : match)
}

export function links(text) {
  const names = new Map()
  mapLinks(text, (name, match) => {
    names.set(key(name), name)
    return match
  })
  return [...names.values()]
}

export function rename(notes, note, text) {
  const next = uniqueTitle(notes.filter(n => n !== note), text)
  if (next === note.title) return next
  const previous = key(note.title)
  for (const item of notes) {
    item.body = mapLinks(item.body, (name, match) => key(name) === previous ? '[[' + next + ']]' : match)
  }
  note.title = next
  return next
}

export function graph(notes) {
  const nodes = active(notes)
  const index = new Map(nodes.map(n => [key(n.title), n]))
  const edges = []
  const missing = []
  for (const from of nodes) {
    for (const name of links(from.body)) {
      const to = index.get(key(name))
      if (!to) missing.push({ from, name })
      else if (to !== from) edges.push({ from, to })
    }
  }
  return { nodes, edges, missing }
}

export function search(notes, query) {
  const parts = key(query).split(/\s+/)
  return recent(active(notes)).filter(n => {
    const haystack = key([n.title, n.body, n.project].join('\n'))
    return parts.every(word => haystack.includes(word))
  })
}

export function samples() {
  const add = (title, body, project = 'Night garden', props = {}) =>
    Object.assign(makeNote(title, body, project), props)
  const notes = [
    add('The night garden', `Most gardens are planned in daylight. I want to make one that comes alive just after the sun goes down.

## What changes at dusk
White flowers catch the last of the light. The path disappears a little earlier than I expected. From the bench, the whole garden sounds different.

- Try [[Moonflowers]] along the west fence.
- Leave a dark corner for the moths.
- Listen again with the [[Field recorder]] after rain.

## Next visit
Take the same photograph every fifteen minutes. Look for the moment the sky and the pond become the same color.

#fieldnotes  #garden`, 'Night garden', { pinned: true, cover: 'Twilight' }),
    add('Moonflowers', `The first bud unfurled in under four minutes, from a tight spiral into a white disc.

## Planting notes
- [x] Mark the sunny end of the fence
- [ ] Soak seeds overnight
- [ ] Leave space for a trellis

Check the [[Sowing dates]] before the next sowing.`),
    add('Listening walk', `A map of a street made entirely from sound. Start at the station and end in [[The night garden]].

## Sounds to keep
- The crossing bell behind the trees
- A bicycle on loose gravel
- The hum of the lights by the pond

Bring the [[Field recorder]].`, 'Fieldwork', { cover: 'Midnight' }),
    add('Field recorder', `Record a minute of silence in each place. Leave the gain untouched between stops so that the distances make sense later.

> What does a place sound like when we stop moving?

Check [[Pack sound kit]] before leaving.`, 'Fieldwork'),
    add('Draw the pond', 'Draw the reflections in [[The night garden]] with just two shades of ink.', 'Night garden', { task: true }),
    add('Sowing dates', 'Wait until the last cold nights have passed. Keep a second tray of seedlings in reserve.', 'Night garden', { cover: 'Morning' }),
    add('Pack sound kit', '- [x] Batteries\n- [x] Windscreen\n- [x] Memory card', 'Fieldwork', { task: true, done: true }),
  ]
  const now = Date.now()
  notes.forEach((n, i) => {
    n.updated = now - i * 60000
    n.example = true
  })
  return notes
}
