import { escape } from './markdown.js'
import { graph } from './model.js'

// Place close connections on the inner ring. A larger workspace adds as many
// outer rings as it needs. Layout stays stable until focus or links change.
export function layout(notes, focus) {
  const { nodes, edges } = graph(notes)
  const neighbors = new Set()
  for (const { from, to } of edges) {
    if (from === focus) neighbors.add(to)
    if (to === focus) neighbors.add(from)
  }
  const ordered = [...neighbors, ...nodes.filter(n => n !== focus && !neighbors.has(n))]
  const points = new Map([[focus, { x: 0, y: 0 }]])
  let r = 0
  while (ordered.length) {
    r++
    const ring = ordered.splice(0, 6*r)
    ring.forEach((note, i) => {
      const a = -1.65 + (i * Math.PI * 2 / ring.length) + .15 * (r-1)
      const radius = r*102 + [0, 4, -7, 2, -4, 4][i%6]
      points.set(note, { x: Math.round(radius*Math.cos(a)), y: Math.round(radius*Math.sin(a)) })
    })
  }
  return { edges, points, extent: Math.max(155, r*102 + 60) }
}

const star = 'M-2-10h4v5h3v3h5v4H5v3H2v5h-4V5h-3V2h-5v-4h5v-3h3Z'

export function drawMap(svg, notes, focus, large = false) {
  const { points, edges, extent } = layout(notes, focus)
  const lines = edges.map(({ from, to }) => {
    const a = points.get(from), b = points.get(to)
    const front = from === focus || to === focus
    const cx = (a.x+b.x)/2 + (b.y-a.y)*.14
    const cy = (a.y+b.y)/2 - (b.x-a.x)*.14
    return `<path class="edge${front ? ' direct' : ''}" d="M${a.x} ${a.y}Q${cx} ${cy} ${b.x} ${b.y}"/>`
  })
  const pins = [...points].map(([n, {x,y}]) => {
    const main = n === focus
    const label = Array.from(n.title)
    const limit = main ? 19 : 14
    const text = label.length > limit ? label.slice(0, limit-1).join('')+'…' : n.title
    return `<g transform="translate(${x} ${y})" class="vertex ${main?'center':''} ${n.task?(n.done?'done':'todo'):''}"
      tabindex="0" role="button" aria-label="Open ${escape(n.title)}" data-do="open" data-value="${n.id}">
      <title>${escape(n.title)}</title>
      <circle r="20" class="halo"/>
      <path transform="scale(${main ? 1.28 : .78})" d="${star}"/>
      <text text-anchor="middle" y="${main?36:24}">${escape(text)}</text></g>`
  })
  svg.innerHTML = [...lines, ...pins].join('')
  let x = 0, y = 0, scale = 1, drag
  const base = large ? Math.max(extent, 190) : extent
  function update() {
    const s = base/scale
    svg.setAttribute('viewBox', [x-s, y-s, 2*s, 2*s].join(' '))
  }
  function zoom(factor) {
    scale = Math.max(.45, Math.min(base/42, scale*factor))
    update()
  }
  update()
  svg.parentElement.querySelectorAll('[data-zoom]').forEach(button => {
    button.onclick = () => {
      if (button.dataset.zoom === 'reset') {
        x = y = 0
        scale = 1
        update()
      } else zoom(Number(button.dataset.zoom))
    }
  })
  svg.onwheel = event => {
    if (event.ctrlKey || !large) return
    event.preventDefault()
    zoom(event.deltaY < 0 ? 1.16 : 1/1.16)
  }
  svg.onpointerdown = e => {
    if (e.target.closest('.vertex')) return
    svg.setPointerCapture(e.pointerId)
    drag = { x, y, point: new DOMPoint(e.clientX, e.clientY), inverse: svg.getScreenCTM().inverse() }
  }
  svg.onpointermove = e => {
    if (!drag) return
    const a = drag.point.matrixTransform(drag.inverse)
    const b = new DOMPoint(e.clientX, e.clientY).matrixTransform(drag.inverse)
    x = drag.x + a.x - b.x
    y = drag.y + a.y - b.y
    update()
  }
  svg.onlostpointercapture = svg.onpointercancel = svg.onpointerup = () => { drag = null }
  svg.onkeydown = e => {
    if (['Enter', ' '].includes(e.key) && e.target.closest('.vertex')) {
      e.preventDefault()
      e.target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    }
  }
}
