/* Sizes, fonts, vector graphics and starter templates. All artwork here is original to this project. */

import foundry from './foundry.js'

export const FONTS = ['Figtree', 'Bricolage Grotesque', 'Red Hat Display', 'Red Hat Text', 'Poppins', 'Work Sans', 'Space Grotesk', 'Archivo Black', 'Bebas Neue', 'DM Serif Display', 'Playfair Display', 'Abril Fatface', 'Lora', 'IBM Plex Mono', 'Caveat', 'Pacifico']

export const SIZES = [
  { id: 'square', name: 'Square post', w: 1080, h: 1080, group: 'Social' },
  { id: 'portrait', name: 'Instagram post', w: 1080, h: 1350, group: 'Social' },
  { id: 'story', name: 'Instagram Story', also: 'reel', w: 1080, h: 1920, group: 'Social' },
  { id: 'thumb', name: 'YouTube thumbnail', w: 1280, h: 720, group: 'Social' },
  { id: 'banner', name: 'Profile banner', w: 1500, h: 500, group: 'Social' },
  { id: 'vwide', name: 'Wide video', w: 1920, h: 1080, group: 'Video' },
  { id: 'vtall', name: 'Phone video', w: 1080, h: 1920, group: 'Video' },
  { id: 'vsquare', name: 'Square video', w: 1080, h: 1080, group: 'Video' },
  { id: 'slides', name: 'Presentation', w: 1920, h: 1080, group: 'Work' },
  { id: 'a4', name: 'A4 document', w: 1240, h: 1754, group: 'Work' },
  { id: 'info', name: 'Infographic', w: 1000, h: 2400, group: 'Work' },
  { id: 'web', name: 'Web page', w: 1366, h: 1800, group: 'Work' },
  { id: 'board', name: 'Whiteboard', w: 4000, h: 2400, group: 'Work' },
  { id: 'poster', name: 'Poster', w: 1587, h: 2245, group: 'Print' },
  { id: 'flyer', name: 'Flyer', w: 1240, h: 1754, group: 'Print' },
  { id: 'card', name: 'Business card', w: 1050, h: 600, group: 'Print' },
  { id: 'invite', name: 'Invitation', w: 1050, h: 1470, group: 'Print' },
  { id: 'logo', name: 'Logo', w: 800, h: 800, group: 'Print' },
  { id: 'a3', name: 'A3 page', w: 1754, h: 2480, group: 'Paper' },
  { id: 'a3w', name: 'A3 page, wide', w: 2480, h: 1754, group: 'Paper' },
  { id: 'a4p', name: 'A4 page', w: 1240, h: 1754, group: 'Paper' },
  { id: 'a4w', name: 'A4 page, wide', w: 1754, h: 1240, group: 'Paper' },
  { id: 'a5', name: 'A5 page', w: 874, h: 1240, group: 'Paper' },
  { id: 'letter', name: 'US Letter page', w: 1275, h: 1650, group: 'Paper' },
  { id: 'link', name: 'Link picture', w: 1200, h: 630, group: 'Social' },
  { id: 'email', name: 'Email header', w: 1500, h: 700, group: 'Work' },
  { id: 'efoot', name: 'Email footer', w: 1500, h: 240, group: 'Work' },
  { id: 'postcard', name: 'Postcard', w: 1748, h: 1240, group: 'Print' },
  { id: 'cert', name: 'Certificate', w: 2000, h: 1414, group: 'Print' },
  { id: 'menu', name: 'Menu', w: 1275, h: 1950, group: 'Print' },
  { id: 'desk', name: 'Desktop wallpaper', w: 2560, h: 1440, group: 'Covers' },
  { id: 'phone', name: 'Phone wallpaper', w: 1170, h: 2532, group: 'Covers' },
  { id: 'book', name: 'Book cover', w: 1410, h: 2250, group: 'Covers' },
  { id: 'album', name: 'Album cover', w: 1600, h: 1600, group: 'Covers' }
]

const pt = (r, a, cx = 50, cy = 50) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`
const poly = n => 'M' + Array.from({ length: n }, (_, i) => pt(50, -Math.PI / 2 + i * 2 * Math.PI / n)).join('L') + 'Z'
const star = (n, inner) => 'M' + Array.from({ length: n * 2 }, (_, i) => pt(i % 2 ? inner : 50, -Math.PI / 2 + i * Math.PI / n)).join('L') + 'Z'
const petals = (n, r) => Array.from({ length: n }, (_, i) => {
  const a = i * 2 * Math.PI / n, d = 50 - r
  const [x, y] = [50 + d * Math.cos(a), 50 + d * Math.sin(a)]
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
}).join('') + 'M28 50a22 22 0 1 0 44 0a22 22 0 1 0 -44 0Z'
const wave = (n, amp, y, thick) => {
  const s = 100 / n
  let d = `M0 ${y}`
  for (let i = 0; i < n; i++) d += `Q${i * s + s / 2} ${y + (i % 2 ? amp : -amp)} ${(i + 1) * s} ${y}`
  d += `L100 ${y + thick}`
  for (let i = n - 1; i >= 0; i--) d += `Q${i * s + s / 2} ${y + thick + (i % 2 ? amp : -amp)} ${i * s} ${y + thick}`
  return d + 'Z'
}
const checks = n => { let d = ''; const s = 100 / n; for (let y = 0; y < n; y++) for (let x = y % 2; x < n; x += 2) d += `M${x * s} ${y * s}h${s}v${s}h${-s}Z`; return d }
const dots = n => { let d = ''; const s = 100 / n; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d += `M${x * s + s * .3} ${y * s + s / 2}a${s * .2} ${s * .2} 0 1 0 ${s * .4} 0a${s * .2} ${s * .2} 0 1 0 ${-s * .4} 0Z`; return d }

export const SHAPES = {
  Square: 'M0 0H100V100H0Z', Circle: 'M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50Z', Triangle: 'M50 0L100 100H0Z', 'Right triangle': 'M0 0L100 100H0Z',
  Diamond: poly(4), Pentagon: poly(5), Hexagon: poly(6), Octagon: poly(8), Slant: 'M25 0H100L75 100H0Z',
  'Half circle': 'M0 50A50 50 0 0 1 100 50Z', 'Quarter circle': 'M0 100A100 100 0 0 1 100 0V100Z', Arch: 'M0 100V50A50 50 0 0 1 100 50V100Z',
  Ring: 'M0 50A50 50 0 1 0 100 50A50 50 0 1 0 0 50ZM25 50A25 25 0 1 1 75 50A25 25 0 1 1 25 50Z', Plus: 'M35 0H65V35H100V65H65V100H35V65H0V35H35Z',
  'Block arrow': 'M0 30H60V5L100 50L60 95V70H0Z', Chevron: 'M0 0H60L100 50L60 100H0L40 50Z', Leaf: 'M0 0H50A50 50 0 0 1 100 50V100H50A50 50 0 0 1 0 50Z'
}
export const GRAPHICS = {
  'Star': star(5, 20), 'Spark': star(4, 12), 'Badge': star(16, 42), 'Burst': star(12, 28), 'Sun': star(24, 34), 'Asterisk': star(8, 10),
  'Bloom': petals(6, 20), 'Daisy': petals(10, 13), 'Clover': petals(4, 24),
  'Heart': 'M50 95C10 65 0 45 0 28C0 10 14 2 26 2C38 2 46 10 50 20C54 10 62 2 74 2C86 2 100 10 100 28C100 45 90 65 50 95Z',
  'Bolt': 'M60 0L12 58H46L36 100L88 40H54Z', 'Drop': 'M50 0C50 0 88 42 88 64A38 36 0 0 1 12 64C12 42 50 0 50 0Z',
  'Moon': 'M70 4A48 48 0 1 0 98 66A40 40 0 0 1 70 4Z', 'Cloud': 'M24 82A22 22 0 0 1 20 39A30 30 0 0 1 76 34A24 24 0 0 1 78 82Z',
  'Speech': 'M10 5H90A10 10 0 0 1 100 15V62A10 10 0 0 1 90 72H45L22 95V72H10A10 10 0 0 1 0 62V15A10 10 0 0 1 10 5Z',
  'Pebble': 'M22 12C45 -8 86 4 96 34C106 66 82 98 50 96C18 94 -4 74 2 46C5 30 10 22 22 12Z', 'Puddle': 'M12 30C26 2 48 22 66 8C88 -6 104 22 96 46C90 66 100 84 74 94C52 102 44 82 26 90C4 98 -6 66 6 50C10 44 8 38 12 30Z',
  'Wave': wave(6, 12, 42, 14), 'Ripple': wave(10, 9, 46, 6), 'Checks': checks(6), 'Dots': dots(6), 'Stripes': Array.from({ length: 5 }, (_, i) => `M0 ${i * 22}H100V${i * 22 + 11}H0Z`).join(''),
  'Hills': 'M0 100V62Q18 30 38 58Q58 8 80 46Q90 38 100 52V100Z', 'Ticket': 'M0 20H100V40A10 10 0 0 0 100 60V80H0V60A10 10 0 0 0 0 40Z',
  'Bowtie': 'M0 0L50 50L100 0V100L50 50L0 100Z', 'Hourglass': 'M0 0H100L50 50L100 100H0L50 50Z', 'Pin': 'M50 100C50 100 14 58 14 36A36 36 0 0 1 86 36C86 58 50 100 50 100ZM36 36A14 14 0 1 0 64 36A14 14 0 1 0 36 36Z',
  'Tick': 'M0 52L16 36L38 58L84 10L100 26L38 90Z', 'Bookmark': 'M15 0H85V100L50 74L15 100Z', 'Steps': 'M0 100V75H25V50H50V25H75V0H100V100Z',
  'Mug': 'M5 15H72V30H80A20 20 0 0 1 80 70H72V72A18 18 0 0 1 54 90H23A18 18 0 0 1 5 72ZM72 42V58H78A8 8 0 0 0 78 42Z', 'House': 'M50 5L100 50H86V95H60V65H40V95H14V50H0Z'
}
export const FRAMES = { Rectangle: SHAPES.Square, Circle: SHAPES.Circle, Arch: SHAPES.Arch, Hexagon: SHAPES.Hexagon, Pebble: GRAPHICS.Pebble, Bloom: GRAPHICS.Bloom, Heart: GRAPHICS.Heart, Leaf: SHAPES.Leaf, Star: GRAPHICS.Badge }

/* Photo grids: cells as fractions of the page. */
export const GRIDS = [
  [[0, 0, .5, 1], [.5, 0, .5, 1]], [[0, 0, 1, .5], [0, .5, 1, .5]], [[0, 0, .5, .5], [.5, 0, .5, .5], [0, .5, .5, .5], [.5, .5, .5, .5]],
  [[0, 0, .6, 1], [.6, 0, .4, .5], [.6, .5, .4, .5]], [[0, 0, 1, .6], [0, .6, .33, .4], [.33, .6, .34, .4], [.67, .6, .33, .4]], [[0, 0, .33, 1], [.33, 0, .34, 1], [.67, 0, .33, 1]]
]

export const PALETTES = [
  ['#14241F', '#FF5A36', '#FFC23D', '#F1F4F1'], ['#1B2A6B', '#F26A8D', '#FCE4D8', '#FFFFFF'], ['#0B3C49', '#16A085', '#E1F2EC', '#F7B32B'],
  ['#3A1C32', '#D7263D', '#F5B5A7', '#FFF6F0'], ['#22223B', '#5B7DB1', '#C9D6EA', '#F8FAFD'], ['#2D3A1F', '#7A9E3B', '#E6EDC8', '#F2793A']
]

export const uid = () => Math.random().toString(36).slice(2, 10)

/* ---- compact template language ---- */
const T = (text, x, y, w, fontSize, fontFamily, fill, o = {}) => ({ type: 'Textbox', text, left: x, top: y, width: w, fontSize, fontFamily, fill, lineHeight: 1.08, strokeWidth: 0, ...o })
const R = (x, y, w, h, fill, o = {}) => ({ type: 'Rect', left: x, top: y, width: w, height: h, fill, strokeWidth: 0, ...o })
const S = (d, x, y, w, h, fill, o = {}) => ({ type: 'Path', path: d, left: x, top: y, scaleX: w / 100, scaleY: h / 100, fill, strokeWidth: 0, ...o })
const F = (shape, x, y, w, h, fill = '#C9D3CD') => S(FRAMES[shape], x, y, w, h, fill, { meta: { kind: 'frame', shape } })
const page = (background, objects, extra = {}) => ({ id: uid(), duration: 5, transition: 'none', notes: '', ...extra, json: { background, objects: objects.map(o => ({ id: uid(), ...o })) } })
const C = { textAlign: 'center' }
const B = { fontWeight: 'bold' }
const { Circle: CI, Arch: AR, Leaf: LF } = SHAPES
const G = GRAPHICS

export const blankDoc = (width, height) => ({ width, height, pages: [page('#FFFFFF', [])], audio: null })
/* One page per picture or clip, sized to the first one. */
export const mediaDoc = files => {
  const k = Math.min(1, 4000 / Math.max(files[0].w, files[0].h)), width = Math.round(files[0].w * k), height = Math.round(files[0].h * k)
  return { width, height, audio: null, pages: files.map((f, i) => { const s = i ? Math.min(width / f.w, height / f.h) : k; return page('#FFFFFF', [{ type: f.video ? 'VideoClip' : 'Image', src: f.url, name: f.name, ...(f.video && { clipStart: 0, clipIn: 0, clipOut: Math.min(600, f.duration), clipSpeed: 1 }), width: f.w, height: f.h, scaleX: s, scaleY: s, left: (width - f.w * s) / 2, top: (height - f.h * s) / 2, strokeWidth: 0 }], { duration: f.video ? Math.min(600, Math.max(.5, Math.round(f.duration * 1000) / 1000)) : 5 }) }) }
}
const tpl = (name, size, tags, pages) => { const s = SIZES.find(x => x.id === size); return { name, size, sizeName: s.name, tags, make: () => ({ width: s.w, height: s.h, pages: pages(), audio: null }) } }

export const TEMPLATES = [
  ...foundry({ T, R, S, page, tpl, frame: SHAPES.Square, circle: SHAPES.Circle, graphics: GRAPHICS }),
  tpl('Market morning', 'square', 'food farmers market event green', () => [page('#E6EDC8', [
    S(CI, 540, -120, 700, 700, '#F2793A'), S(LF, 640, 420, 360, 360, '#7A9E3B'), S(LF, 700, 700, 420, 420, '#2D3A1F', { angle: 0 }),
    T('Saturday\nmarket', 70, 90, 800, 170, 'Abril Fatface', '#2D3A1F'), T('Tomatoes, bread, honey and whatever else came up this week.', 76, 520, 470, 42, 'Work Sans', '#2D3A1F', { lineHeight: 1.3 }),
    R(76, 880, 430, 96, '#2D3A1F', { rx: 48, ry: 48 }), T('8am to 1pm, Mill Lane', 76, 907, 430, 34, 'Work Sans', '#E6EDC8', { ...C, ...B })])]),
  tpl('Big sale', 'square', 'shop sale discount retail', () => [page('#D7263D', [
    S(G.Badge, 520, 470, 660, 660, '#FFC9BD'), T('30%', 60, 50, 960, 400, 'Archivo Black', '#FFF6F0', { charSpacing: -40 }), T('off every lamp', 76, 455, 620, 84, 'Bricolage Grotesque', '#FFF6F0', B),
    T('Until\nSunday', 610, 690, 480, 104, 'Archivo Black', '#3A1C32', { ...C, angle: -8 }), T('In store and online', 76, 960, 480, 38, 'Bricolage Grotesque', '#FFF6F0')])]),
  tpl('Quote tile', 'square', 'quote words minimal', () => [page('#1B2A6B', [
    S(CI, 90, 90, 130, 130, '#F26A8D'), S(CI, 250, 90, 130, 130, '#FCE4D8'), T('Finish the small thing first.', 86, 330, 900, 150, 'DM Serif Display', '#FFFFFF'), R(90, 930, 900, 4, '#F26A8D'), T('A note for Monday', 90, 960, 700, 36, 'Figtree', '#FCE4D8')])]),
  tpl('Studio opening', 'portrait', 'photo fashion studio announcement', () => [page('#F8FAFD', [
    F('Arch', 190, 90, 700, 800, '#C9D6EA'), S(G.Spark, 800, 90, 190, 190, '#5B7DB1'), T('We moved.', 90, 930, 900, 170, 'Playfair Display', '#22223B', C), T('Come and see the new studio,\nsecond floor, Harbour Street 14', 140, 1140, 800, 42, 'Figtree', '#22223B', { ...C, lineHeight: 1.35 })])]),
  tpl('Recipe card', 'portrait', 'food recipe cooking', () => [page('#FFF1D6', [
    F('Circle', 330, -140, 860, 860, '#F3C98B'), T('Lemon\nlentil\nsoup', 80, 430, 760, 170, 'Bricolage Grotesque', '#14241F', { ...B, lineHeight: .95 }), R(80, 960, 920, 5, '#14241F'),
    T('25 min', 80, 1000, 300, 58, 'Bricolage Grotesque', '#FF5A36', B), T('Serves 4', 390, 1000, 300, 58, 'Bricolage Grotesque', '#FF5A36', B), T('One pot', 720, 1000, 300, 58, 'Bricolage Grotesque', '#FF5A36', B),
    T('Red lentils, one lemon, cumin, stock, and a spoon of yoghurt at the end.', 80, 1120, 860, 42, 'Work Sans', '#14241F', { lineHeight: 1.35 })])]),
  tpl('Gig story', 'story', 'music concert event night', () => [page('#121212', [
    S(G.Sun, 90, 380, 900, 900, '#FFC23D', { anim: 'spin' }), S(CI, 290, 580, 500, 500, '#121212'), T('LATE\nSET', 60, 90, 960, 330, 'Bebas Neue', '#FFFFFF', { ...C, lineHeight: .82, anim: 'rise' }),
    T('Friday', 290, 760, 500, 130, 'Pacifico', '#FFC23D', { ...C, anim: 'pop' }), T('Doors 9pm\nThe Boiler Room, Quay 3', 90, 1460, 900, 70, 'Space Grotesk', '#FFFFFF', { ...C, lineHeight: 1.3, anim: 'fade' })])]),
  tpl('Three tips', 'story', 'tips howto carousel video', () => [['1', 'Water in the morning', '#0B3C49', '#E1F2EC'], ['2', 'Turn the pot weekly', '#16A085', '#FFFFFF'], ['3', 'Feed only in summer', '#F7B32B', '#0B3C49']].map(([n, t, bg, fg]) =>
    page(bg, [T(n, 60, 100, 960, 900, 'Archivo Black', fg, { ...C, opacity: .22, anim: 'zoom' }), S(G.Leaf || LF, 390, 860, 300, 300, fg, { anim: 'pop' }), T(t, 90, 1240, 900, 140, 'Bricolage Grotesque', fg, { ...C, ...B, anim: 'rise' })], { duration: 3, transition: 'slide' }))),
  tpl('Bold thumbnail', 'thumb', 'video youtube thumbnail', () => [page('#FFC23D', [
    S(SHAPES.Slant, 700, -20, 800, 760, '#14241F'), F('Circle', 760, 110, 480, 480, '#6E7F78'), T('I fixed it\nfor €4', 60, 150, 700, 150, 'Archivo Black', '#14241F', { lineHeight: 1 }), R(60, 540, 330, 76, '#FF5A36', { angle: -2 }), T('no tools', 60, 552, 330, 48, 'Bricolage Grotesque', '#FFFFFF', { ...C, ...B, angle: -2 })])]),
  tpl('Calm banner', 'banner', 'banner cover profile', () => [page('#E1F2EC', [
    S(G.Hills, 700, 110, 900, 400, '#16A085'), S(G.Hills, 460, 260, 1100, 250, '#0B3C49'), S(CI, 1130, 40, 130, 130, '#F7B32B'), T('Slow maps for long walks', 70, 120, 650, 88, 'DM Serif Display', '#0B3C49')])]),
  tpl('Quarterly review', 'slides', 'presentation business report deck', () => [
    page('#14241F', [S(SHAPES['Quarter circle'], 1240, 400, 680, 680, '#FF5A36', { anim: 'fade' }), S(CI, 1080, 120, 280, 280, '#FFC23D', { anim: 'pop' }), T('How the third quarter went', 120, 260, 960, 170, 'Bricolage Grotesque', '#F1F4F1', { ...B, anim: 'rise' }), T('Team review', 126, 900, 700, 44, 'Figtree', '#F1F4F1')], { transition: 'fade', notes: 'Welcome everyone. Keep this to one minute.' }),
    page('#F1F4F1', [T('Orders grew in every region', 120, 100, 1500, 96, 'Bricolage Grotesque', '#14241F', B), ...[['North', 420, '#14241F'], ['East', 560, '#14241F'], ['South', 300, '#14241F'], ['West', 680, '#FF5A36']].flatMap(([n, h, c], i) => [R(140 + i * 270, 960 - h, 210, h, c, { anim: 'rise' }), T(n, 140 + i * 270, 980, 210, 36, 'Figtree', '#14241F', C)]), T('West leads after the new depot opened. Replace these sample bars with your own chart.', 1290, 420, 500, 44, 'Figtree', '#14241F', { lineHeight: 1.35 })], { transition: 'fade' }),
    page('#FFC23D', [T('Next: two depots, one booking system', 120, 300, 1500, 180, 'Bricolage Grotesque', '#14241F', { ...B, anim: 'rise' }), S(SHAPES['Block arrow'], 1560, 800, 240, 160, '#14241F', { anim: 'slideR' })], { transition: 'fade' })]),
  tpl('Pitch in blue', 'slides', 'presentation startup pitch deck', () => [
    page('#C9D6EA', [F('Rectangle', 1060, 0, 860, 1080, '#5B7DB1'), T('Repairs, booked like taxis', 110, 280, 860, 170, 'DM Serif Display', '#22223B'), T('Seed pitch', 116, 900, 600, 42, 'Space Grotesk', '#22223B')]),
    page('#22223B', [T('The problem', 110, 110, 800, 60, 'Space Grotesk', '#C9D6EA'), T('Finding someone to fix a boiler takes longer than fixing it.', 110, 300, 1500, 150, 'DM Serif Display', '#FFFFFF')])]),
  tpl('Plain resume', 'a4', 'resume cv job document', () => [page('#FFFFFF', [
    R(0, 0, 400, 1754, '#0B3C49'), F('Circle', 90, 100, 220, 220, '#5E8791'), T('Contact', 60, 400, 290, 34, 'Work Sans', '#F7B32B', B), T('name@example.com\nYour city', 60, 455, 300, 27, 'Work Sans', '#FFFFFF', { lineHeight: 1.5 }), T('Skills', 60, 620, 290, 34, 'Work Sans', '#F7B32B', B), T('Budgeting\nScheduling\nNegotiation\nFrench', 60, 675, 290, 27, 'Work Sans', '#FFFFFF', { lineHeight: 1.6 }),
    T('Your Name', 470, 100, 700, 110, 'Lora', '#0B3C49', B), T('Operations manager', 474, 240, 700, 40, 'Work Sans', '#16A085'), T('Experience', 474, 400, 700, 42, 'Lora', '#0B3C49', B), R(474, 460, 690, 3, '#0B3C49'),
    T('Job title, Company', 474, 490, 690, 32, 'Work Sans', '#14241F', B), T('Say what you were responsible for, then what changed because of you. Use a number if you have one.', 474, 540, 690, 27, 'Work Sans', '#3B4A45', { lineHeight: 1.5 }), T('Earlier job title, Company', 474, 740, 690, 32, 'Work Sans', '#14241F', B), T('Keep older roles to two lines.', 474, 790, 690, 27, 'Work Sans', '#3B4A45'), T('Education', 474, 940, 700, 42, 'Lora', '#0B3C49', B), R(474, 1000, 690, 3, '#0B3C49'), T('Degree, School', 474, 1030, 690, 32, 'Work Sans', '#14241F', B)])]),
  tpl('Invoice', 'a4', 'invoice business document billing', () => [page('#FFFFFF', [
    T('Invoice', 90, 90, 700, 130, 'Bricolage Grotesque', '#14241F', B), S(CI, 1010, 90, 140, 140, '#FF5A36'), T('Number 001\nDue in 14 days', 90, 280, 500, 30, 'Figtree', '#14241F', { lineHeight: 1.5 }), T('Bill to\nClient name\nClient address', 700, 280, 450, 30, 'Figtree', '#14241F', { lineHeight: 1.5 }), R(90, 520, 1060, 4, '#14241F'), T('Description', 90, 545, 600, 28, 'Figtree', '#14241F', B), T('Amount', 850, 545, 300, 28, 'Figtree', '#14241F', { ...B, textAlign: 'right' }),
    ...['First item', 'Second item', 'Third item'].flatMap((n, i) => [T(n, 90, 640 + i * 90, 700, 30, 'Figtree', '#14241F'), T('0.00', 850, 640 + i * 90, 300, 30, 'Figtree', '#14241F', { textAlign: 'right' }), R(90, 700 + i * 90, 1060, 1, '#B9C4BE')]), T('Total', 600, 960, 250, 54, 'Bricolage Grotesque', '#14241F', B), T('0.00', 850, 960, 300, 54, 'Bricolage Grotesque', '#FF5A36', { ...B, textAlign: 'right' })])]),
  tpl('Film night', 'poster', 'poster event cinema', () => [page('#3A1C32', [
    S(AR, 243, 420, 1100, 1300, '#D7263D'), S(CI, 543, 760, 500, 500, '#F5B5A7'), S(G.Hills, 243, 1300, 1100, 420, '#22101D'), T('Rooftop films', 90, 110, 1400, 220, 'DM Serif Display', '#FFF6F0', C), T('Six Thursdays in July', 100, 1800, 1387, 100, 'DM Serif Display', '#F5B5A7', C), T('Bring a blanket. Popcorn is on us.', 100, 1960, 1387, 50, 'Work Sans', '#FFF6F0', C)])]),
  tpl('Dog walker flyer', 'flyer', 'flyer pets local service', () => [page('#8CC7FF', [
    S(G.Pebble, 200, 560, 860, 780, '#FFFFFF'), F('Pebble', 240, 600, 780, 700, '#D6E9FB'), T('Walks for\ngood dogs', 80, 90, 1080, 210, 'Bricolage Grotesque', '#14241F', { ...B, ...C, lineHeight: .92 }), T('(and the others too)', 80, 1360, 1080, 80, 'Caveat', '#14241F', C), R(270, 1500, 700, 130, '#14241F', { rx: 65, ry: 65 }), T('Call to book a free first walk', 270, 1544, 700, 42, 'Figtree', '#FFFFFF', { ...C, ...B })])]),
  tpl('Tile card', 'card', 'business card contact', () => [
    page('#F1F4F1', [R(0, 0, 200, 200, '#14241F'), S(SHAPES['Quarter circle'], 0, 200, 200, 200, '#FF5A36'), S(CI, 0, 400, 200, 200, '#FFC23D'), T('Your Name', 280, 90, 700, 88, 'Bricolage Grotesque', '#14241F', B), T('What you do', 284, 200, 700, 38, 'Figtree', '#14241F'), T('name@example.com\nexample.com', 284, 430, 700, 34, 'Figtree', '#14241F', { lineHeight: 1.4 })]),
    page('#14241F', [S(G.Bloom, 415, 190, 220, 220, '#FFC23D')])]),
  tpl('Garden wedding', 'invite', 'wedding invitation party', () => [page('#FCE4D8', [
    S(G.Daisy, -130, -130, 430, 430, '#F26A8D'), S(G.Bloom, 790, 1130, 420, 420, '#1B2A6B'), S(G.Clover, 860, -60, 240, 240, '#FFFFFF'), S(G.Clover, -40, 1260, 240, 240, '#FFFFFF'), T('Ana & Jonas', 100, 400, 850, 150, 'Playfair Display', '#1B2A6B', { ...C, fontStyle: 'italic' }), T('are getting married in the garden,\nand would love you there', 125, 760, 800, 46, 'Lora', '#1B2A6B', { ...C, lineHeight: 1.4 }), T('12 June, 4pm', 125, 960, 800, 60, 'Playfair Display', '#F26A8D', { ...C, ...B })])]),
  tpl('Tile monogram', 'logo', 'logo brand mark', () => [page('#FFFFFF', [
    R(220, 130, 170, 170, '#0B3C49'), S(SHAPES['Quarter circle'], 410, 130, 170, 170, '#16A085'), S(CI, 220, 320, 170, 170, '#F7B32B'), S(SHAPES['Right triangle'], 410, 320, 170, 170, '#0B3C49'), T('northfield', 60, 550, 680, 100, 'Space Grotesk', '#0B3C49', { ...C, ...B })])]),
  tpl('Four steps', 'info', 'infographic process steps', () => [page('#F1F4F1', [
    T('From idea to shelf', 80, 90, 840, 130, 'Bricolage Grotesque', '#14241F', B), ...[['Sketch', 'Ten bad drawings before one good one.', '#FF5A36'], ['Sample', 'Make it in card, then in clay.', '#FFC23D'], ['Test', 'Give it to someone who did not ask.', '#8CC7FF'], ['Ship', 'Small batch first, then the rest.', '#7A9E3B']].flatMap(([h, b, c], i) => [S(CI, 80, 480 + i * 450, 260, 260, c), T(String(i + 1), 80, 535 + i * 450, 260, 140, 'Archivo Black', '#14241F', C), T(h, 400, 500 + i * 450, 520, 84, 'Bricolage Grotesque', '#14241F', B), T(b, 400, 610 + i * 450, 500, 40, 'Figtree', '#14241F', { lineHeight: 1.35 }), ...(i < 3 ? [R(206, 760 + i * 450, 8, 150, '#14241F')] : [])])])]),
  tpl('One-page site', 'web', 'website landing page', () => [page('#FFFFFF', [
    T('Fern & Co.', 70, 50, 400, 40, 'Lora', '#2D3A1F', B), T('Plants    Care    Visit', 860, 54, 436, 30, 'Figtree', '#2D3A1F', { textAlign: 'right' }), R(0, 140, 1366, 760, '#E6EDC8'), T('House plants that survive you', 70, 280, 640, 116, 'Lora', '#2D3A1F', B), R(70, 720, 260, 80, '#F2793A', { rx: 10, ry: 10 }), T('See the plants', 70, 742, 260, 32, 'Figtree', '#FFFFFF', { ...C, ...B }), F('Arch', 820, 220, 440, 680, '#7A9E3B'),
    ...['Low light', 'Pet safe', 'Hard to kill'].flatMap((n, i) => [F('Rectangle', 70 + i * 420, 1000, 386, 420, '#D5DFB4'), T(n, 70 + i * 420, 1450, 386, 44, 'Lora', '#2D3A1F', B)])])]),
  tpl('Retro board', 'board', 'whiteboard team retrospective brainstorm', () => [page('#F8FAFD', [
    ...[['Went well', '#C8E6A0'], ['Was hard', '#FFC9BD'], ['Try next', '#BFE0FF']].flatMap(([h, c], i) => [T(h, 160 + i * 1260, 120, 1100, 120, 'Bricolage Grotesque', '#22223B', B), ...[0, 1, 2, 3].flatMap(j => [R(160 + i * 1260 + (j % 2) * 540, 360 + Math.floor(j / 2) * 560, 480, 480, c), T('Add a note', 200 + i * 1260 + (j % 2) * 540, 400 + Math.floor(j / 2) * 560, 400, 56, 'Figtree', '#22223B')])])])])
]

export const TEXT_COMBOS = [
  { name: 'Night headline', items: [{ text: 'OPEN LATE', fontFamily: 'Bebas Neue', fontSize: 1.6, y: 0 }, { text: 'every Friday', fontFamily: 'Pacifico', fontSize: .7, y: 1.5, fill: '#FF5A36' }] },
  { name: 'Editorial', items: [{ text: 'The quiet issue', fontFamily: 'DM Serif Display', fontSize: 1.3, y: 0 }, { text: 'Stories worth sitting down for', fontFamily: 'Work Sans', fontSize: .4, y: 1.55 }] },
  { name: 'Label', items: [{ text: 'Batch 07', fontFamily: 'IBM Plex Mono', fontSize: .5, y: 0 }, { text: 'Oat & honey', fontFamily: 'Bricolage Grotesque', fontWeight: 'bold', fontSize: 1.2, y: .7 }] },
  { name: 'Handwritten', items: [{ text: 'thank you!', fontFamily: 'Caveat', fontWeight: 'bold', fontSize: 1.7, y: 0 }, { text: 'It meant a lot', fontFamily: 'Figtree', fontSize: .45, y: 1.9 }] }
]
