// The reader only emits known elements. External URLs and raw HTML remain text.
export function escape(text) {
  return String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

function inline(text) {
  return escape(text).replace(
    /`([^`]+)`|\[\[([^\[\]]+)\]\]|\*\*([^*]+)\*\*|\*([^*]+)\*|~~([^~]+)~~|(^|\s)(#[\p{L}\p{N}_-]+)/gu,
    (all, code, link, bold, italic, strike, space, tag) => {
      if (code) return '<code>' + code + '</code>'
      if (link?.trim()) return '<button class="wiki" data-do="follow" data-value="' + link.trim() + '">' + link + '</button>'
      if (bold) return '<strong>' + bold + '</strong>'
      if (italic) return '<em>' + italic + '</em>'
      if (strike) return '<s>' + strike + '</s>'
      if (tag) return space + '<button class="tag" data-do="tag" data-value="' + tag + '">' + tag + '</button>'
      return all
    },
  )
}

export function markdown(body) {
  const html = []
  let group = '', inCode = false
  function switchTo(next) {
    if (group === next) return
    if (group) html.push('</' + group + '>')
    if (next) html.push('<' + next + '>')
    group = next
  }
  for (const [i, line] of body.split('\n').entries()) {
    if (line.startsWith('```')) {
      switchTo('')
      html.push(inCode ? '</code></pre>' : '<pre><code>')
      inCode = !inCode
    } else if (inCode) {
      html.push(escape(line) + '\n')
    } else if (!line.trim()) {
      switchTo('')
    } else if (/^#{1,3} /.test(line)) {
      switchTo('')
      const h = line.indexOf(' ') + 1
      html.push('<h' + h + '>' + inline(line.slice(h)) + '</h' + h + '>')
    } else if (/^[-*] \[[ xX]\] /.test(line)) {
      switchTo('')
      html.push('<div class="checkline"><input type="checkbox" aria-label="Toggle checklist item" data-line="' +
        i + '"' + (line[3] !== ' ' ? ' checked' : '') + '><span>' + inline(line.slice(6)) + '</span></div>')
    } else if (/^([-*]|\d+\.) /.test(line)) {
      switchTo(/^\d/.test(line) ? 'ol' : 'ul')
      html.push('<li>' + inline(line.slice(line.indexOf(' ') + 1)) + '</li>')
    } else if (line.startsWith('> ')) {
      switchTo('')
      html.push('<blockquote>' + inline(line.slice(2)) + '</blockquote>')
    } else {
      if (group === 'p') html.push('<br>')
      switchTo('p')
      html.push(inline(line))
    }
  }
  if (inCode) html.push('</code></pre>')
  switchTo('')
  return html.join('')
}
