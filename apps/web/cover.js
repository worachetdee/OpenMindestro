// A small, reproducible pixel landscape. All three covers share the same shore.
const palettes = {
  Twilight: ['#393b74','#8377ad','#efa398','#ffd19a','#e5a1b1','#ad85a3','#726d99','#4d537e','#323957','#191f39','#ffefb7','#f8986d'],
  Morning: ['#679aba','#accbd2','#f1d8ad','#ffde9a','#f7debf','#abb7ac','#819e99','#4f7a7b','#28525c','#163746','#fffbd2','#f6b04d'],
  Midnight: ['#101737','#273969','#5270a0','#93a8c2','#556f96','#485989','#344679','#27345e','#182444','#0e142a','#fff8de','#efbc88'],
}

export function landscape(canvas, cover) {
  const ctx = canvas.getContext('2d')
  const w = canvas.width = 480, h = canvas.height = 100, water = 68
  const p = palettes[cover]
  let seed = 1823
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  function box(x, y, width, height, color) {
    ctx.fillStyle = p[color] || color
    ctx.fillRect(Math.floor(x), Math.floor(y), Math.ceil(width), Math.ceil(height))
  }
  const sky = ctx.createLinearGradient(0, 0, 0, water)
  for (let i = 0; i < 4; i++) sky.addColorStop([0, .46, .83, 1][i], p[i])
  box(0, 0, w, h, sky)
  if (cover !== 'Morning') {
    for (let i = 0; i < 115; i++) {
      const x = random()*w, y = random()*41
      ctx.globalAlpha = .25 + random()*.6
      box(x, y, 1, 1, 10)
      if (i % 13 === 1) {
        box(x-1, y, 3, 1, 10)
        box(x, y-1, 1, 3, 10)
      }
    }
  }
  const sun = cover === 'Morning' ? 164 : 316
  for (const radius of [23, 16, 10]) {
    ctx.globalAlpha = radius === 10 ? 1 : .06
    for (let y = -radius; y <= radius; y++) {
      const r = Math.round(Math.sqrt((radius+.3)**2 - y*y))
      box(sun-r, 28+y, 2*r+1, 1, 10)
    }
  }
  for (let i = 0; i < 22; i++) {
    const x = random()*w, y = 12 + random()*35
    for (let j = 0; j < 8; j++) {
      ctx.globalAlpha = .16 + random()*.25
      box(x + random()*31, y + random()*4, random()*26, 1, j % 4 ? 4 : 3)
    }
  }
  ctx.globalAlpha = 1

  // Successive ridgelines, then their broken reflections.
  for (let layer = 0; layer < 4; layer++) {
    let drift = 0
    for (let x = 0; x < w; x++) {
      drift = drift*.91 + random()*2.1 - 1
      const jag = 3*Math.sin(x/10 + layer) + 5*Math.sin(x/28 - layer*2)
      const edge = Math.abs(x-275)/270
      const y = Math.min(water, 55 + layer*6 - edge*23 + drift + jag)
      box(x, y, 1, water-y + 1, 5+layer)
      if (layer >= 2) {
        const tip = random() * (3+layer*edge*3)
        if (y < water - 1) box(x, y-tip, 1, tip+1, 5+layer)
      }
    }
  }
  for (let y = water; y < h; y++) {
    const shift = Math.round(random()*6 - 3)
    ctx.drawImage(canvas, 0, water-1-(y-water), w, 1, shift, y, w, 1)
    ctx.globalAlpha = .26
    box(0, y, w, 1, 6)
    ctx.globalAlpha = 1
    for (let i = 0; i < 48; i++) {
      ctx.globalAlpha = random()*.55
      box(random()*w, y, random()*12, 1, i%2 ? 7 : 4)
    }
    ctx.globalAlpha = .72
    box(sun + (random()-.5)*(y-water+10)-5, y, random()*12, 1, y%3 ? 3 : 10)
    ctx.globalAlpha = 1
  }

  function pine(x, y, height, color) {
    box(x, y-height, 1, height, color)
    for (let i = 2; i < height*.91; i++) {
      const spread = i * (.08 + .14 * ((i%7)/7))
      for (const dir of [-1,1]) {
        const end = spread*(.6+random()*.65)
        for (let j = 0; j < end; j++) box(x+dir*j, y-height+i+j*.52+random()*2, 1, 2, color)
      }
    }
  }
  for (let x = 0; x < 173; x++) {
    const shore = 76 - x*.04 + Math.sin(x*.07)
    box(x, shore-2, 1, 4+random()*2, 8)
    if (x % 5 === 0 && (x < 102 || x > 137)) pine(x, shore, 6+random()*15, 8)
  }
  box(108, 60, 27, 11, 9)
  for (let i = 0; i < 9; i++) box(114-i, 52+i, 15+i*2, 1, 9)
  box(129, 51, 3, 7, 9)
  for (const x of [111, 116, 124, 129]) {
    box(x, 63, 3, 4, 11)
    box(x, 63, 2, 3, 10)
    for (let i = 0; i < 5; i++) box(x+random()*6-3, 74+random()*10, random()*4, 1, 11)
  }
  for (let x = 0; x < w; x++) {
    const y = 104 - Math.max(0, Math.abs(x-221)-105)*.19 + 2*Math.sin(x/21)
    box(x, y-random()*4, 1, 28, 9)
    if (x%7 === 0 && (x < 82 || x > 381)) pine(x, y, 10 + random()*Math.abs(x-240)*.23, 9)
    if (y < 100 && random() < .13) box(x, y-random()*6, 2, 2, 11)
  }
  for (const [x,y,size] of [[18,86,83],[49,93,65],[410,91,54],[454,86,82],[474,83,95]]) pine(x,y,size,9)
}
