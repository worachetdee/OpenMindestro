// Line icons use a common 20-unit grid. The star also marks notes on the map.
const paths = {
  plus: 'M10 4v12M4 10h12',
  minus: 'M4 10h12',
  search: 'M14 8.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0ZM13 13l4 4',
  note: 'M4 2.5h8L16 7v10.5H4zM11.5 3v4.5H16',
  notes: 'M6 6h11v11H6zM3 14V3h11M9 10h5m-5 3h4',
  mind: 'M4 7h4v4H4zM12 2h4v4h-4zM12 14h4v4h-4zM8 8l4-3m-4 6 4 4',
  task: 'M16.5 10v6.5h-13v-13h9M7 9l3 3 7-8',
  box: 'M3.5 3.5h13v13h-13Z',
  check: 'M3.5 10l4.5 4.5L16.5 6',
  spark: 'M8 3l1.7 5.3L15 10l-5.3 1.7L8 17l-1.7-5.3L1 10l5.3-1.7zM15 2v4m-2-2h4m-1 9v5m-2.5-2.5h5',
  folder: 'M2.5 4h6l2 2h7v10h-15z',
  trash: 'M3 5h14M8 2.5h4M5 5l1 12h8l1-12M8.5 8v6m3-6v6',
  transfer: 'M2 7l4-4 4 4M6 3v13m4-3 4 4 4-4m-4 4V4',
  download: 'M10 2v10m-4-4 4 4 4-4M3 13v4h14v-4',
  moon: 'M16.8 13A7.1 7.1 0 0 1 7 3.2 7.1 7.1 0 1 0 16.8 13Z',
  sun: 'M14 10a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM10 1v2m0 14v2M1 10h2m14 0h2M3.6 3.6 5 5m10 10 1.4 1.4M3.6 16.4 5 15M15 5l1.4-1.4',
  panel: 'M2 3h16v14H2zM12 3v14',
  menu: 'M2 3h16v14H2zM8 3v14',
  expand: 'M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5',
  pin: 'M8 3h9v9l-3-1-4 4-5-5 4-4zM3 17l4.5-4.5',
  edit: 'M3 17l1-5L14 2l4 4L8 16zM11 5l4 4',
  more: 'M4 10h.5m5.3 0h.5m5.3 0h.5',
  back: 'M16 10H4m6-6-6 6 6 6',
  close: 'M5 5l10 10M5 15 15 5',
  arrow: 'M5 15 15 5M6 5h9v9',
  link: 'M8 6l2-2a4.2 4.2 0 0 1 6 6l-2 2M6 8l-2 2a4.2 4.2 0 0 0 6 6l2-2m-5 1 6-6',
  history: 'M3.5 9a7 7 0 1 1 1.4 5M3 4v5h5m2-3v5l3 1',
  cover: 'M2 3h16v14H2zM2 14l5-5 4 4 3-3 4 4M12 7h1',
  date: 'M3 5h14v12H3zM6 3v4m8-4v4M3 9h14',
  reset: 'M7 2v4H3m10-4v4h4M7 18v-4H3m10 4v-4h4',
  list: 'M7 5h10M7 10h10M7 15h10M3 5h.5M3 10h.5M3 15h.5',
}

export function icon(name, size = 17) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="${name === 'more' ? 3 : 1.55}"><path d="${paths[name]}"/></svg>`
}
