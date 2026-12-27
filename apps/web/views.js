import { active, covers, graph, key, recent, today } from './model.js'
import { escape as e, markdown } from './markdown.js'
import { icon } from './icons.js'

export const button = (action, name, label, css = '', value = '') =>
  `<button class="${css}" data-do="${action}" data-value="${e(value)}" aria-label="${e(label)}" title="${e(label)}">${name ? icon(name) : ''}${css.includes('square') ? '' : e(label)}</button>`

export const options = (values, selected) => values.map(value =>
  `<option value="${e(value)}" ${value === selected ? 'selected' : ''}>${e(value || 'None')}</option>`).join('')

export const noteIcon = n => icon(n.task ? (n.done ? 'task' : 'box') : 'note', 16)
export const openButton = (n, selected = false) =>
  `<button data-do="open" data-value="${n.id}" title="${e(n.title)}" class="item${selected?' selected':''}">${noteIcon(n)}<span>${e(n.title)}</span></button>`

export const projects = notes => [...new Set(active(notes).map(n => n.project).filter(Boolean))].sort()
const count = (number, label) => number + ' ' + label + (number === 1 ? '' : 's')
export const wordCount = body => count(body.match(/\S+/g)?.length || 0, 'word')
const views = { notes: 'Notes', mind: 'Mind', tasks: 'Tasks', sparks: 'Sparks', trash: 'Trash' }
export function sidebar({notes, current, page, project, dark}) {
  const all = recent(active(notes))
  const filtered = project ? all.filter(n => n.project === project) : all
  const pinned = filtered.filter(n => n.pinned)
  const list = group => group.map(n => openButton(n, page === 'notes' && n === current)).join('')
  const nav = (id, glyph, badge = '') => `<button class="nav ${page === id?'active':''}" data-do="page" data-value="${id}">${icon(glyph)}${views[id]}${badge ? '<span class="badge">'+badge+'</span>':''}</button>`
  return `<div class="brand"><img src="/icon.svg" width="29" height="29" alt="">OpenMindestro${button('menu','close','Close sidebar','mobile square')}</div>
    <button data-do="new" class="primary new">${icon('plus')}New note <kbd>${/Mac|iPhone|iPad/.test(navigator.platform)?'⌥':'Alt'} N</kbd></button>
    <nav aria-label="Workspace">
      <button data-do="search" class="nav">${icon('search')}Search <kbd>${/Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl'} K</kbd></button>
      ${nav('notes','notes',all.length)}${nav('mind','mind')}${nav('tasks','task',all.filter(n => n.task && !n.done).length)}${nav('sparks','spark')}
    </nav>
    <div class="shelf">
      <label class="scope">${icon('folder',15)}<select aria-label="Filter recent notes by project" id="scope">
        <option value="">All projects</option>${options(projects(notes), project)}</select></label>
      ${pinned.length ? '<h4>Pinned</h4>' + list(pinned) : ''}
      <h4>Recent</h4>
      ${list(filtered.filter(n => !n.pinned)) || '<p class="hint">New notes appear here.</p>'}
    </div>
    <div class="base">
      ${nav('trash','trash',notes.length-all.length)}
      <div class="row">${button('files','transfer','Import & export','nav')}${button('theme',dark?'sun':'moon',dark?'Light theme':'Dark theme','square')}</div>
    </div>`
}

export function header({page, current: n, edit, status, panel}) {
  const isNote = page === 'notes' && n
  return `<div class="row crumbs">${button('menu','menu','Toggle sidebar','square')}
    <span>${views[page]}</span>${isNote && n.project ? '<span class="slash">/</span><span class="path">'+icon('folder',15)+e(n.project)+'</span>' : ''}</div>
    <div class="row actions"><span id="status" class="quiet" role="status">${status === 'Saved locally' ? icon('check',14) : ''}${e(status)}</span>
    ${isNote ? button('edit',edit?'check':'edit',edit?'Done':'Edit',edit?'primary':'outline') +
      button('more','more','Note options','square') +
      button('panel','panel',panel?'Hide connections':'Show connections','square panel-toggle'+(panel?' on':'')) : ''}
    </div>`
}

function mapView(large) {
  return `<div class="map ${large?'large':''}">
    <svg id="graph" aria-label="Map of linked notes"></svg>
    <div class="zoom">
      <button aria-label="Zoom out" data-zoom="0.8">${icon('minus',15)}</button>
      <button aria-label="Reset map" data-zoom="reset">${icon('reset',15)}</button>
      <button aria-label="Zoom in" data-zoom="1.25">${icon('plus',15)}</button>
    </div></div>`
}

export function connections(notes, current, linksOnly = false) {
  const { edges, missing } = graph(notes)
  const out = edges.filter(edge => edge.from === current).map(edge => edge.to)
  const incoming = edges.filter(edge => edge.to === current).map(edge => edge.from)
  const lost = missing.filter(edge => edge.from === current)
  const frame = `<div class="map-frame"><div class="map-top">Mind${button('page','expand','Open Mind','square','mind')}</div>${mapView(false)}</div>`
  return `${linksOnly ? '' : frame}<section class="links">
      <h3>${icon('link',16)}Links <span>${out.length+lost.length}</span></h3>
      ${out.map(n => openButton(n)).join('')}${lost.map(l => button('follow','plus','Create “'+l.name+'”','missing',l.name)).join('')}
      ${!out.length && !lost.length ? '<p class="hint">Type [[a title]] to link a note.</p>':''}
      <h3>${icon('back',16)}Linked from <span>${incoming.length}</span></h3>
      ${incoming.map(n => openButton(n)).join('') || '<p class="hint">No backlinks yet.</p>'}
    </section>`
}

function editor(n, notes) {
  const tool = (value, label, display) => `<button data-do="format" data-value="${value}" title="${label}" aria-label="${label}">${display}</button>`
  return `<input id="title" aria-label="Note title" value="${e(n.title)}" placeholder="Untitled">
    <div class="meta fields">
      <label>Type<select id="kind">${options(['Note','Task'], n.task?'Task':'Note')}</select></label>
      <label>Project<input id="project" list="projects" value="${e(n.project)}" placeholder="None"></label>
      <datalist id="projects">${options(projects(notes))}</datalist>
      ${n.task?'<label>Due<input id="due" type="date" value="'+e(n.due)+'"></label>':''}
      <label>Cover<select id="cover">${options(covers,n.cover)}</select></label>
    </div>
    <div class="tools" role="group" aria-label="Markdown formatting">
      ${tool('bold','Bold','<b>B</b>')}${tool('italic','Italic','<i>I</i>')}${tool('strike','Strikethrough','<s>S</s>')}
      ${tool('heading','Heading','H2')}${tool('list','List',icon('list'))}${tool('check','Checklist',icon('task'))}
      ${tool('code','Code','&lt;/&gt;')}${tool('link','Link note',icon('link'))}
      <small>Markdown</small>
    </div>
    <div id="suggest" hidden></div>
    <textarea spellcheck="true" id="body" aria-label="Note body" placeholder="Start writing… Type [[ to link a note."></textarea>`
}

function reader(n) {
  return `<h1>${e(n.title)}</h1>
    <div class="meta">
      ${n.task ? button('toggle',n.done?'task':'box',n.done?'Done':'Open','task-state '+(n.done?'done':'todo'),n.id) : '<span>'+icon('note',14)+'Note</span>'}
      ${n.task && n.due ? '<span>'+icon('date',14)+e(n.due)+'</span>':''}
      <span class="dot"></span><span>${wordCount(n.body)}</span>
      ${n.pinned ? '<span class="dot"></span>'+button('pin','pin','Pinned','pin'):''}
    </div>
    ${n.cover ? '<canvas id="coverArt" aria-label="Pixel landscape" role="img"></canvas>':''}
    <article class="prose">${markdown(n.body) || button('edit','edit','Start writing','outline')}</article>`
}

function empty(title, message, action = '') {
  return `<div class="empty"><h2>${title}</h2><p>${message}</p>${action}</div>`
}

function board(all, project) {
  const tasks = all.filter(n => n.task && (!project || project === n.project))
    .sort((a,b) => (a.due || 'z').localeCompare(b.due || 'z'))
  return `<div class="section">
    <div class="heading"><h1>Tasks</h1>${button('new','plus','New task','primary','task')}</div>
    <label class="scope">${icon('folder')}<select id="taskProject" aria-label="Filter tasks"><option value="">All projects</option>${options(projects(all),project)}</select></label>
    <div class="columns">${[false,true].map(done => {
      const group = tasks.filter(n => n.done === done)
      return `<section><h3 class="${done?'done':''}">${done?'Done':'Open'} <span>${group.length}</span></h3>
        ${group.map(n => `<div class="card row">
          ${button('toggle',done?'task':'box',done?'Reopen '+n.title:'Complete '+n.title,'square',n.id)}
          <button class="task-open" data-do="open" data-value="${n.id}">${e(n.title)}
            <small class="${!done && n.due && n.due < today()?'late':''}">${e([n.due,n.project].filter(Boolean).join(' · '))}</small>
          </button></div>`).join('') || '<div class="empty-slot">No '+(done?'completed':'open')+' tasks</div>'}
        </section>`
    }).join('')}</div></div>`
}

function sparks(all, pair) {
  if (all.length < 2) return empty('Sparks','Write two notes to compare them here.',button('new','plus','New note','primary'))
  return `<div class="section">
    <div class="heading"><h1>Sparks</h1>${button('shuffle','spark','Another pair','outline')}</div>
    <p>Read two notes together. What connects them?</p>
    <div class="columns">${pair.map((n, i) => `<section class="card source">
      <select id="pair${i}" aria-label="Source note ${i+1}">${all.filter(opt => opt !== pair[1-i]).map(opt =>
        `<option value="${opt.id}" ${n === opt?'selected':''}>${e(opt.title)}</option>`).join('')}</select>
      <div class="excerpt">${e(n.body || 'Empty note')}</div></section>`).join('')}</div>
    <label for="idea"><h3>Your idea</h3></label>
    <textarea id="idea" placeholder="Write a thought that links both notes…"></textarea>
    <div class="heading"><small>Both sources will be linked in the new note.</small>${button('spark','plus','Save as note','primary')}</div>
  </div>`
}

export function content(state) {
  const { page, current, notes, edit, panel, taskProject, pair } = state
  const all = recent(active(notes))
  if (page === 'tasks') return board(all, taskProject)
  if (page === 'sparks') return sparks(all, pair)
  if (page === 'trash') {
    const trash = recent(notes.filter(n => n.trashed))
    if (!trash.length) return empty('Trash is empty','Deleted notes stay here until you remove them permanently.')
    return `<div class="section"><h1>Trash</h1>${trash.map(n => `<div class="removed row"><span>${e(n.title)}</span>
      ${button('restore','history','Restore','outline',n.id)}${button('delete','trash','Delete forever','square danger',n.id)}</div>`).join('')}</div>`
  }
  if (!current) return empty('Your workspace is empty','Write a note or bring your Markdown files.',button('new','plus','New note','primary') + button('files','transfer','Import','outline'))
  if (page === 'mind') return `<div class="mind">
    <div class="heading"><h1>Mind</h1>${button('search','search','Find a note','outline')}</div>
    <small>${count(all.length,'note')} · ${count(graph(all).edges.length,'link')} · Drag to pan, select a star to open its note</small>
    ${mapView(true)}</div>`
  return `<div class="paper ${edit?'editing':''}"><main>${edit?editor(current,notes):reader(current) + '<div class="mobile-links">' + connections(notes,current,true) + '</div>'}</main></div>
    ${panel ? '<aside id="related" aria-label="Connections">'+connections(notes,current)+'</aside>':''}`
}
