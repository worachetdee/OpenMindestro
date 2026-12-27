import { active, key, makeNote, recent, rename, samples, search, today, uniqueTitle } from './model.js'
import { archive, asMarkdown, backup, download, filename, prepareImport, readBackup } from './files.js'
import { openDatabase, snapshot, writer } from './store.js'
import { button, content, header, sidebar, connections, noteIcon, wordCount } from './views.js'
import { icon } from './icons.js'
import { escape as e } from './markdown.js'
import { landscape } from './cover.js'
import { drawMap } from './map.js'

const $ = selector => document.querySelector(selector)
const dialog = $('#dialog')
const state = {
  notes: [], page: 'notes', project: '', taskProject: '', current: null, pair: [],
  dark: matchMedia('(prefers-color-scheme: dark)').matches, edit: false, panel: true,
  status: 'Saved locally', idea: '',
}
const find = id => state.notes.find(n => n.id === id)
const all = () => recent(active(state.notes))
let save, lastEdit, timer, toastTimer, pendingImport, suggestion, suggestionIndex, linksTimer
const message = text => {
  $('#toast').textContent = text
  $('#toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { $('#toast').hidden = true }, 3500)
}

function editingMetadata() {
  const n = state.current
  return state.edit && n && (($('#title') && $('#title').value !== n.title) ||
    ($('#project') && $('#project').value !== n.project))
}

function status(label, error) {
  if (label === 'Saved locally' && timer) return
  state.status = label
  const text = $('#status')
  if (text && !error && editingMetadata()) text.textContent = 'Editing…'
  else if (text) text.innerHTML = (label === 'Saved locally' ? icon('check',14) : '') + label
  $('#warning').hidden = !error
  if (error) {
    $('#warning').innerHTML = '<strong>Changes not saved.</strong> ' + e(error.message) +
      button('backup','download','Download backup','outline') + button('retry',null,'Try again','outline')
  }
}

function changed(delayed = false) {
  clearTimeout(timer)
  timer = null
  if (delayed) {
    status('Saving…')
    timer = setTimeout(() => changed(), 220)
  } else save(state.notes)
}

function render() {
  clearTimeout(linksTimer)
  suggestion = null
  if (timer) changed()
  const valid = all()
  if (!valid.includes(state.current)) state.current = valid[0]
  if (!state.current) state.edit = false
  for (const prop of ['project','taskProject']) {
    if (!valid.some(n => n.project === state[prop])) state[prop] = ''
  }
  if (state.page === 'sparks' && valid.length > 1 && (state.pair.length !== 2 || state.pair.some(n => !valid.includes(n)))) {
    state.pair = [state.current, valid.find(n => n !== state.current)]
  }
  document.documentElement.dataset.theme = state.dark ? 'dark' : 'light'
  $('#sidebar').innerHTML = sidebar(state)
  $('#bar').innerHTML = header(state)
  $('#content').innerHTML = content(state)
  if ($('#coverArt')) landscape($('#coverArt'), state.current.cover)
  if ($('#body')) $('#body').value = state.current.body
  if ($('#idea')) $('#idea').value = state.idea
  if ($('#graph')) drawMap($('#graph'), state.notes, state.current, state.page === 'mind')
  try {
    localStorage.setItem('openmindestro-ui', JSON.stringify({ dark: state.dark, panel: state.panel, current: state.current?.id }))
  } catch { /* Workspace writes use IndexedDB independently of UI preferences. */ }
}

function selectPage(page, n = state.current, edit = false) {
  dialog.close()
  $('#app').classList.remove('show-menu')
  if (timer) changed()
  state.page = page
  state.current = n
  state.edit = edit
  lastEdit = null
  if (page === 'notes' && n && state.project !== n.project) state.project = ''
  render()
  if (edit) $('#body').focus()
}

function update(n, patch, delayed = false) {
  if (('body' in patch || 'title' in patch) && lastEdit !== n) {
    const { title, body, updated } = n
    n.history.unshift({ title, body, updated })
    n.history.length = Math.min(n.history.length, 10)
    lastEdit = n
  }
  if ('title' in patch) {
    const title = rename(state.notes, n, patch.title)
    if (title !== patch.title.trim()) message('Saved as “' + title + '” to keep links unique.')
    delete patch.title
  }
  delete n.example
  Object.assign(n, patch, { updated: Date.now() })
  changed(delayed)
}

function add(title = '', body = '', project = state.project, task = false) {
  const note = makeNote(uniqueTitle(state.notes, title), body, project)
  note.task = task
  state.notes.unshift(note)
  changed()
  selectPage('notes', note, true)
  $('#title').select()
}

function modal(title, html) {
  dialog.innerHTML = `<div class="heading"><h2 id="dialogTitle">${e(title)}</h2>${button('close','close','Close','square')}</div>${html}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}

function files() {
  modal('Import & export', `<p>Notes live in this browser on this address. Clearing site data removes them. Keep a backup outside your browser.</p>
    ${button('choose','transfer','Import files','outline')}
    <small>Choose Markdown or text files, or restore one OpenMindestro JSON backup. You can review before saving.</small>
    <hr>
    ${button('backup','download','Back up workspace','outline')}
    <small>One plain JSON file with all notes, tasks, history and trash.</small>
    ${button('zip','download','Export Markdown','outline')}
    <small>Active notes as individual Markdown files in a ZIP. Excludes metadata, history and trash.</small>
    ${all().some(n => n.example) ? '<hr>'+button('examples','trash','Move unedited examples to Trash','outline') : ''}`)
}

function reviewImport(skip = true) {
  const rows = prepareImport(state.notes, pendingImport, skip)
  const count = rows.filter(r => !r.duplicate).length
  modal('Review import', `<p>Existing titles, including those in Trash, are skipped. Your original files stay untouched.</p>
    <label class="row"><input id="skip" type="checkbox" ${skip?'checked':''}>Remove a first heading that repeats the title</label>
    <div class="review">${rows.map(({note,duplicate}) =>
      `<div>${e(note.title)}<small>${duplicate?'Duplicate · skipped':wordCount(note.body)}</small></div>`).join('')}</div>
    ${count ? button('import','plus','Import '+count+' note'+(count===1?'':'s'),'primary') : '<p>No new notes to import.</p>'}`)
}

async function readFiles(files) {
  if (!files.length) return
  try {
    if (files.length === 1 && /\.json$/i.test(files[0].name)) {
      pendingImport = readBackup(await files[0].text())
      modal('Restore backup?', `<p>This backup contains ${pendingImport.length} notes including trash.
        Restoring will <strong>replace all ${state.notes.length} notes</strong> in this browser, including history and trash.</p>
        ${button('backup','download','Back up current workspace','outline')} ${button('replace',null,'Replace workspace','primary destructive')}`)
      return
    }
    if (files.some(f => !/\.(md|markdown|txt)$/i.test(f.name))) throw new Error('Choose .md, .markdown or .txt files, or a single .json backup.')
    pendingImport = await Promise.all(files.map(async f => ({name: f.name, text: await f.text()})))
    reviewImport()
  } catch (error) {
    modal('Could not import', '<p>'+e(error instanceof SyntaxError?'Invalid JSON backup.':error.message)+'</p>')
  }
}

function results(query) {
  $('#results').innerHTML = search(state.notes, query).map(n => {
    const at = Math.max(0, key(n.body).indexOf(key(query)) - 24)
    return `<button data-do="open" data-value="${n.id}">${noteIcon(n)}<div>${e(n.title)}<small>${e(n.body.slice(at, at+95))}</small></div></button>`
  }).join('') || '<p>No matching notes.</p>'
}

function searchDialog(query = '') {
  modal('Search notes', `<input id="query" type="search" placeholder="Title, text, #tag or project" aria-label="Search notes" autocomplete="off"><div id="results"></div>`)
  $('#query').value = query
  results(query)
  $('#query').focus()
}

function more(n) {
  modal('Note options', `<div class="options">
    ${button('pin','pin',n.pinned?'Unpin note':'Pin note')}
    ${button('convert',n.task?'note':'task',n.task?'Turn into note':'Turn into task')}
    ${button('history','history','Version history')}
    ${button('md','download','Download Markdown')}
    ${button('trash','trash','Move to trash','danger')}</div>`)
}

function history(n) {
  modal('Version history', n.history.map((version, index) =>
    `<details><summary>${e(version.title)}<small>${new Date(version.updated).toLocaleString()}</small></summary>
    <div class="excerpt">${e(version.body)}</div>${button('revision','history','Restore text','outline',index)}</details>`
  ).join('') || '<p>Your last ten text edits are kept here, one per editing session.</p>')
}

function refreshLinks() {
  clearTimeout(linksTimer)
  if (!$('#related') || !$('#related').offsetWidth) return
  $('#related').innerHTML = connections(state.notes, state.current)
  drawMap($('#graph'), state.notes, state.current)
}

function suggest() {
  const area = $('#body'), list = $('#suggest')
  const before = area.value.slice(0, area.selectionStart)
  const match = before.match(/\[\[([^\[\]\n]*)$/)
  suggestion = null
  list.hidden = true
  if (!match || area.selectionStart !== area.selectionEnd) return
  const options = all().filter(n => n !== state.current && key(n.title).includes(key(match[1]))).slice(0,5)
  if (!options.length) return
  suggestion = { start: match.index, end: area.selectionStart, options }
  suggestionIndex = 0
  list.innerHTML = options.map((n, i) => button('suggest','note',n.title,i===0?'selected':'',n.id)).join('')
  list.hidden = false
}

function insert(text, start, end, offset = text.length, length = 0) {
  const area = $('#body')
  area.focus()
  area.setRangeText(text, start, end, 'end')
  area.setSelectionRange(start+offset, start+offset+length)
  area.dispatchEvent(new Event('input', { bubbles: true }))
}

function format(type) {
  const area = $('#body'), { selectionStart: start, selectionEnd: end } = area
  const selected = area.value.slice(start, end)
  const prefix = { heading: '## ', check: '- [ ] ', list: '- ' }[type]
  if (prefix) {
    const first = area.value.slice(0, start).lastIndexOf('\n') + 1
    insert(prefix+area.value.slice(first, end).replaceAll('\n','\n'+prefix), first, end)
  } else {
    const mark = { bold: '**', italic: '*', strike: '~~', code: '`', link: '[[' }[type]
    insert(mark + selected + (type==='link'?']]':mark), start, end, mark.length, selected.length)
  }
}

function chooseSuggestion(id) {
  if (!suggestion) return
  const { start, end } = suggestion
  const tail = $('#body').value.slice(end).match(/^[^\[\]\n]*\]\]/)
  insert('[[' + find(id).title + ']]', start, end + (tail?.[0].length || 0))
}

function action(type, value) {
  const n = state.current
  switch (type) {
    case 'menu':
      $('#app').classList.toggle(matchMedia('(max-width: 800px)').matches?'show-menu':'collapsed')
      return
    case 'page': return selectPage(value)
    case 'open': return selectPage('notes',find(value))
    case 'new': return add('', '', value==='task'?state.taskProject:state.project, value==='task')
    case 'edit': return selectPage('notes',n,!state.edit)
    case 'theme': state.dark = !state.dark; break
    case 'panel': state.panel = !state.panel; break
    case 'format': return format(value)
    case 'suggest': return chooseSuggestion(value)
    case 'follow': {
      const target = all().find(note => key(note.title) === key(value))
      if (target) return selectPage('notes',target)
      const archived = state.notes.find(note => key(note.title) === key(value))
      if (archived) return modal('Note in trash', button('restore','history','Restore '+archived.title,'outline',archived.id))
      return add(value, '', n.project)
    }
    case 'search': return searchDialog()
    case 'tag': return searchDialog(value)
    case 'more': return more(n)
    case 'close': return dialog.close()
    case 'pin': update(n,{pinned: !n.pinned}); break
    case 'convert': update(n,{task: !n.task, done:false, due:''}); break
    case 'toggle': {
      const task = find(value)
      update(task,{done: !task.done})
      break
    }
    case 'history': return history(n)
    case 'revision': {
      lastEdit = null
      const { title, body } = n.history[Number(value)]
      update(n, {title, body})
      return selectPage('notes', n)
    }
    case 'trash':
      update(n,{trashed:true})
      message('Moved to Trash')
      return selectPage('notes')
    case 'restore': update(find(value),{trashed:false}); return selectPage('notes',find(value))
    case 'delete': return modal('Delete permanently?', '<p>“'+e(find(value).title)+'” and its history will be lost.</p>'+button('destroy','trash','Delete forever','primary destructive',value))
    case 'destroy': state.notes = state.notes.filter(note => note.id !== value); changed(); break
    case 'shuffle': {
      const candidates = all().filter(note => !state.pair.includes(note))
      const next = candidates.length ? candidates[Math.floor(Math.random()*candidates.length)] : state.pair[0]
      state.pair = [state.pair[1], next]
      break
    }
    case 'spark': {
      if (!state.idea.trim()) return $('#idea').focus()
      const [a,b] = state.pair
      const body = state.idea.trim() + '\n\nFrom [[' + a.title + ']] and [[' + b.title + ']].'
      state.idea = ''
      return add('Spark · ' + a.title + ' + ' + b.title, body, a.project === b.project ? a.project : '')
    }
    case 'examples': {
      for (const note of all().filter(n => n.example)) note.trashed = true
      changed()
      message('Examples moved to Trash. Restore them there at any time.')
      return selectPage('notes')
    }
    case 'files': return files()
    case 'choose': return $('#files').click()
    case 'md': download(filename(n.title),asMarkdown(n),'text/markdown'); return dialog.close()
    case 'zip':
      if (!all().length) return modal('No active notes','<p>Restore a note from Trash or download a full JSON backup.</p>')
      try { download('OpenMindestro-'+today()+'.zip',archive(all())) }
      catch (error) { modal('Export failed','<p>'+e(error.message)+'</p>') }
      return
    case 'backup': return download('OpenMindestro-'+today()+'.json',backup(state.notes),'application/json')
    case 'replace':
      state.notes = pendingImport
      state.pair = []
      state.idea = ''
      changed()
      return selectPage('notes',all()[0])
    case 'import': {
      const added = prepareImport(state.notes, pendingImport, $('#skip').checked).filter(r=>!r.duplicate).map(r=>r.note)
      state.notes = [...added, ...state.notes]
      changed()
      return selectPage('notes', added[0])
    }
    case 'retry': return changed()
    default: return
  }
  dialog.close()
  render()
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-do]')
  if (control) return action(control.dataset.do, control.dataset.value)
  if (event.target === dialog) {
    const bounds = dialog.getBoundingClientRect()
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close()
  }
})

document.addEventListener('input', ({target}) => {
  if (target.id === 'query') results(target.value)
  if (target.id === 'title' || target.id === 'project') {
    $('#status').textContent = editingMetadata() ? 'Editing…' : state.status
  }
  if (target.id === 'idea') state.idea = target.value
  if (target.id === 'body') {
    update(state.current, {body:target.value}, true)
    suggest()
    clearTimeout(linksTimer)
    linksTimer = setTimeout(refreshLinks, 180)
  }
})

document.addEventListener('change', ({target}) => {
  const n = state.current
  const { id, value } = target
  if (target.dataset.line !== undefined) {
    const lines = n.body.split('\n'), i = Number(target.dataset.line)
    lines[i] = lines[i].slice(0,3) + (target.checked?'x':' ') + lines[i].slice(4)
    lastEdit = null
    update(n,{body:lines.join('\n')})
    return
  }
  switch (id) {
    case 'title':
      update(n,{title:value})
      target.value = n.title
      $('#body').value = n.body
      refreshLinks()
      return
    case 'project': update(n,{project:value.trim()}); return
    case 'kind': update(n,{task:value==='Task',done:false,due:''}); break
    case 'due': return update(n,{due:value})
    case 'cover': return update(n,{cover:value})
    case 'scope': state.project = value; break
    case 'taskProject': state.taskProject = value; break
    case 'pair0': case 'pair1': state.pair[Number(id.at(-1))] = find(value); break
    case 'files': readFiles([...target.files]); target.value = ''; return
    case 'skip': return reviewImport(target.checked)
    default: return
  }
  render()
})

document.addEventListener('keydown', event => {
  const k = event.key, cmd = event.ctrlKey || event.metaKey
  if (dialog.open) {
    if (event.target.id === 'query' && k === 'Enter') $('#results button')?.click()
    return
  }
  if (event.isComposing) return
  if (event.target.id === 'body' && suggestion && !$('#suggest').hidden) {
    if (k === 'Escape') {
      event.preventDefault()
      $('#suggest').hidden = true
      return
    }
    if (k === 'Enter' || k === 'Tab') {
      event.preventDefault()
      return chooseSuggestion(suggestion.options[suggestionIndex].id)
    }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      event.preventDefault()
      const len = suggestion.options.length
      suggestionIndex = (suggestionIndex + (k==='ArrowUp'?-1:1) + len) % len
      Array.from($('#suggest').children).forEach((el, i) => el.classList.toggle('selected',i===suggestionIndex))
      return
    }
  }
  if (cmd && k.toLowerCase() === 'k') {
    event.preventDefault()
    event.target.blur()
    searchDialog()
  } else if (event.altKey && event.code === 'KeyN') {
    event.preventDefault()
    event.target.blur()
    add()
  } else if (k === 'Escape' && $('#app').classList.contains('show-menu')) {
    $('#app').classList.remove('show-menu')
  } else if (state.edit && (k === 'Escape' || (cmd && k === 'Enter'))) {
    event.target.blur()
    selectPage('notes')
  } else if (event.target.id === 'title' && k === 'Enter') {
    event.preventDefault()
    $('#body').focus()
  } else if (event.target.id === 'body' && cmd && ['b','i'].includes(k.toLowerCase())) {
    event.preventDefault()
    format(k.toLowerCase()==='b'?'bold':'italic')
  }
})

window.addEventListener('beforeunload', event => {
  if (state.status !== 'Saved locally' || state.idea.trim() || editingMetadata()) {
    event.preventDefault()
    event.returnValue = true
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden && timer) changed()
})

async function start() {
  const db = await openDatabase()
  let data = await snapshot(db)
  if (!data) data = await snapshot(db, {revision: 0, notes:samples()})
  state.notes = data.notes
  save = writer(db, data.revision, status)
  try {
    const prefs = JSON.parse(localStorage.getItem('openmindestro-ui'))
    if (prefs) {
      state.current = find(prefs.current)
      state.dark = !!prefs.dark
      state.panel = !!prefs.panel
    }
  } catch { /* Use defaults. */ }
  render()
  $('#loading').hidden = true
  $('#app').hidden = false
}
start().catch(error => {
  $('#loading').textContent = 'Cannot open this workspace. Check browser storage access and reload. ' + error.message
})
