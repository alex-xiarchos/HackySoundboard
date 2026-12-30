import * as THREE from '../public/vendor/three/three.module.min.js'
import { icons } from './icons.js'

const FONT = '"Sofia Sans", "Arial Narrow", sans-serif'
const INK = '#17131c'

// World units: one key is 1 wide.
const GAP = 0.15
const ROW_GAP = 0.23
const PADDING = 0.3
const HEADER = 0.46
const KEY_TOP = 0.36
const TRAVEL = 0.25
const FLOOR = -0.34
const LEDS = 9

const finePointer = matchMedia('(hover: hover) and (pointer: fine)')
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function roundedOutline(width, depth, radius, segments = 10) {
  const x = Math.max(width / 2 - radius, 0)
  const z = Math.max(depth / 2 - radius, 0)
  const points = []
  for (const [corner, sx, sz] of [[0, 1, 1], [1, -1, 1], [2, -1, -1], [3, 1, -1]]) {
    for (let i = 0; i <= segments; i++) {
      const angle = (corner + i / segments) * Math.PI / 2
      points.push([sx * x + Math.cos(angle) * radius, sz * z + Math.sin(angle) * radius])
    }
  }
  // Split the straight sides too, or the dished tops shade unevenly.
  const sides = 8
  return points.flatMap(([px, pz], i) => {
    if (i % (segments + 1) !== segments) return [[px, pz]]
    const [nx, nz] = points[(i + 1) % points.length]
    return Array.from({ length: sides }, (_, k) => [px + (nx - px) * k / sides, pz + (nz - pz) * k / sides])
  })
}

// Lofts a rounded rectangle through [inset, y] rings and closes the last one.
// `dish` hollows out the top by that much.
function loft(width, depth, radius, rings, dish = 0) {
  const position = []
  const uv = []
  const index = []
  const vertex = (x, y, z) => {
    position.push(x, y, z)
    uv.push(x / width + 0.5, 0.5 - z / depth)
  }

  let count = 0
  for (const [inset, y] of rings) {
    const outline = roundedOutline(width - 2 * inset, depth - 2 * inset, Math.max(radius - inset, 0.02))
    count = outline.length
    for (const [x, z] of outline) vertex(x, y, z)
  }
  let ringCount = rings.length
  const [topInset, topY] = rings.at(-1)
  if (dish) {
    const steps = 10
    const halfWidth = width / 2 - topInset
    const halfDepth = depth / 2 - topInset
    const rim = roundedOutline(2 * halfWidth, 2 * halfDepth, Math.max(radius - topInset, 0.02))
    for (let step = 1; step < steps; step++) {
      const scale = 1 - step / steps
      for (const [x, z] of rim) {
        const hollow = (1 - (x * scale / halfWidth) ** 2) * (1 - (z * scale / halfDepth) ** 2)
        vertex(x * scale, topY - dish * hollow, z * scale)
      }
    }
    ringCount += steps - 1
  }
  vertex(0, topY - dish, 0)

  const last = (ringCount - 1) * count
  for (let j = 0; j < count; j++) {
    const next = (j + 1) % count
    for (let ring = 0; ring < last; ring += count) {
      const above = ring + count
      index.push(ring + j, above + j, ring + next, ring + next, above + j, above + next)
    }
    index.push(last + j, last + count, last + next)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

// Quarter-round edge from the wall (inset `from`) to the top.
function bevel(from, size, top, steps = 6) {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = i / steps * Math.PI / 2
    return [from + size * (1 - Math.cos(angle)), top - size * (1 - Math.sin(angle))]
  })
}

function keyGeometry(width, depth) {
  return loft(width, depth, 0.2, [[0, FLOOR + 0.05], [0, -0.02], ...bevel(0.05, 0.08, KEY_TOP)], 0.035)
}

function plateGeometry(width, depth, radius, holes) {
  const path = (Type, points, cx = 0, cz = 0) => new Type(points.map(([x, z]) => new THREE.Vector2(x + cx, -(z + cz))))
  const shape = path(THREE.Shape, roundedOutline(width, depth, radius))
  shape.holes = holes.map(hole => path(THREE.Path, roundedOutline(hole.width, hole.depth, 0.23), hole.x, hole.z))
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.16, bevelEnabled: true, bevelSize: 0.022, bevelThickness: 0.022, bevelOffset: -0.022, bevelSegments: 3,
  })
  return geometry.rotateX(-Math.PI / 2).translate(0, -0.182, 0)
}

function canvasTexture(width, height, draw, anisotropy = 1) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  draw(canvas.getContext('2d'), width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

// Finds the line breaks that allow the largest type.
function fitText(ctx, text, maxWidth, maxHeight) {
  const words = text.split(' ')
  const lineHeight = 0.86
  ctx.font = `900 100px ${FONT}`
  let best = { size: 0, lines: [text] }
  for (let breaks = 0; breaks < 2 ** (words.length - 1); breaks++) {
    const lines = [words[0]]
    for (let i = 1; i < words.length; i++) {
      if (breaks >> (i - 1) & 1) lines.push(words[i])
      else lines[lines.length - 1] += ` ${words[i]}`
    }
    const widest = Math.max(...lines.map(line => ctx.measureText(line).width))
    const size = Math.min(maxWidth / widest * 100, maxHeight / (lines.length * lineHeight))
    if (size > best.size) best = { size, lines }
  }
  return { ...best, step: best.size * lineHeight }
}

function drawKeyTop({ label, icon, accent }) {
  return (ctx, width, height) => {
    ctx.fillStyle = accent
    ctx.fillRect(0, 0, width, height)

    const text = fitText(ctx, label.toLocaleUpperCase('el'), width - height * 0.27, height * 0.42)
    text.size = Math.min(text.size, height * 0.27)
    text.step = text.size * 0.86
    const iconSize = height * 0.27
    const space = height * 0.045
    const total = iconSize + space + text.lines.length * text.step
    let y = (height - total) / 2

    ctx.save()
    ctx.translate((width - iconSize) / 2, y)
    ctx.scale(iconSize / 24, iconSize / 24)
    ctx.strokeStyle = INK
    ctx.lineWidth = 2.5
    ctx.lineCap = ctx.lineJoin = 'round'
    for (const path of icons[icon] ?? []) ctx.stroke(new Path2D(path))
    ctx.restore()

    ctx.font = `900 ${text.size}px ${FONT}`
    ctx.fillStyle = INK
    ctx.textAlign = 'center'
    y += iconSize + space + text.size * 0.76
    for (const line of text.lines) {
      ctx.fillText(line, width / 2, y)
      y += text.step
    }
  }
}

function drawGlow(ctx, size) {
  const edge = size * 0.25
  // Only the shadow lands on the canvas: older Safari has no canvas blur filter.
  ctx.shadowColor = '#fff'
  ctx.shadowBlur = size * 0.15
  ctx.shadowOffsetX = size * 2
  ctx.beginPath()
  ctx.roundRect(edge - size * 2, edge, size - 2 * edge, size - 2 * edge, size * 0.1)
  ctx.fill()
}

// Packs keys into rows; every row is stretched to the full width, so no holes are left.
function packRows(sounds, columns) {
  const rows = []
  let used = Infinity
  sounds.forEach(({ wide }, index) => {
    const span = Math.min(wide ? 2 : 1, columns)
    if (used + span > columns) {
      rows.push([])
      used = 0
    }
    rows.at(-1).push({ index, span })
    used += span
  })
  return rows
}

function chooseLayout(sounds, aspect) {
  let best
  for (let columns = 2; columns <= Math.max(2, sounds.length); columns++) {
    const rows = packRows(sounds, columns)
    const inner = columns + (columns - 1) * GAP
    const width = inner + 2 * PADDING
    const depth = rows.length * (1 + ROW_GAP) - ROW_GAP + HEADER + 2 * PADDING
    const stretch = Math.max(...rows.map(row => columns / row.reduce((sum, key) => sum + key.span, 0)))
    const score = Math.min(aspect / width, 1 / (depth * 0.95)) / Math.sqrt(stretch)
    if (!best || score > best.score * 1.001) best = { score, columns, rows, inner, width, depth }
  }

  const keys = []
  const top = -best.depth / 2 + PADDING + HEADER
  best.rows.forEach((row, r) => {
    const spans = row.reduce((sum, key) => sum + key.span, 0)
    const unit = (best.inner - (row.length - 1) * GAP) / spans
    let x = -best.inner / 2
    for (const { index, span } of row) {
      const width = unit * span
      keys[index] = { x: x + width / 2, z: top + r * (1 + ROW_GAP) + 0.5, width, depth: 1 }
      x += width + GAP
    }
  })
  return { ...best, keys, id: best.columns }
}

function createEnvironment(renderer) {
  // A small softbox studio, only used for reflections.
  const studio = new THREE.Scene()
  studio.background = new THREE.Color('#6d6670')
  const box = (color, power, size, at) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...size), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    mesh.position.set(...at)
    mesh.lookAt(0, 0, 0)
    studio.add(mesh)
  }
  box('#ffffff', 9, [6, 3], [-3, 6, -5])
  box('#ffd9c8', 3, [3, 6], [8, 3, 1])
  box('#ffffff', 2.5, [8, 2], [0, 4, 8])
  const generator = new THREE.PMREMGenerator(renderer)
  const { texture } = generator.fromScene(studio, 0.03)
  generator.dispose()
  return texture
}

const spring = (value = 0) => ({ value, velocity: 0, target: value })

function stepSpring(s, stiffness, damping, dt) {
  s.velocity += ((s.target - s.value) * stiffness - s.velocity * damping) * dt
  s.value += s.velocity * dt
  if (Math.abs(s.target - s.value) < 1e-4 && Math.abs(s.velocity) < 1e-3) {
    s.value = s.target
    s.velocity = 0
    return false
  }
  return true
}

async function loadFont(sounds) {
  const text = sounds.map(({ label }) => label.toLocaleUpperCase('el')).join('') + "Hacky's soundboard"
  await Promise.race([
    document.fonts.load(`900 40px ${FONT}`, text).catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 2500)),
  ])
}

export async function createDeck({ stage, sounds, buttons, readLevel }) {
  const renderer = new THREE.WebGLRenderer({ canvas: stage, alpha: true, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  await loadFont(sounds)

  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  const scene = new THREE.Scene()
  scene.environment = createEnvironment(renderer)
  scene.environmentIntensity = 0.5
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100)

  const sun = new THREE.DirectionalLight('#fff4ea', 2.3)
  sun.position.set(-3.5, 8, -3)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.radius = 5
  sun.shadow.normalBias = 0.02
  sun.shadow.bias = -0.0005
  const fill = new THREE.DirectionalLight('#ffd2c2', 1.1)
  fill.position.set(2, 2.5, 8)
  scene.add(sun, sun.target, fill)

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#5a0d00', opacity: 0.42 }))
  ground.position.y = -0.86
  ground.receiveShadow = true
  scene.add(ground)

  const body = new THREE.Group()
  scene.add(body)

  const shell = new THREE.MeshStandardMaterial({ color: '#37303f', roughness: 0.42 })
  const face = new THREE.MeshStandardMaterial({ color: '#221e28', roughness: 0.62 })
  const glowTexture = canvasTexture(256, 256, drawGlow)

  const keys = sounds.map(({ accent }) => ({
    color: new THREE.Color(accent),
    travel: spring(),
    light: spring(),
    pressed: false,
    playing: false,
    hover: false,
  }))
  const lean = { x: spring(), z: spring() }
  const look = { x: spring(), y: spring() }
  const entrance = spring(reducedMotion.matches ? 0 : 1)
  entrance.target = 0
  let leds = []
  let level = 0
  let layout

  function clearBody() {
    body.traverse((node) => {
      node.geometry?.dispose()
      if (node.material && node.material !== shell && node.material !== face) {
        if (node.material.map !== glowTexture) node.material.map?.dispose()
        node.material.dispose()
      }
    })
    body.clear()
  }

  function add(geometry, material, { cast = false, receive = false } = {}) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    body.add(mesh)
    return mesh
  }

  function buildBody() {
    clearBody()
    const { width, depth, inner } = layout
    const rim = 0.09
    add(loft(width, depth, 0.42, [
      [0.12, -0.84], [0.04, -0.8], [0, -0.7], ...bevel(0, 0.06, 0.03), [0.075, 0.028], [rim, 0], [rim, FLOOR],
    ]), shell, { cast: true, receive: true })
    add(plateGeometry(width - 2 * rim - 0.02, depth - 2 * rim - 0.02, 0.32, layout.keys.map(key => ({
      x: key.x, z: key.z, width: key.width + 0.05, depth: key.depth + 0.05,
    }))), face, { cast: true, receive: true })

    keys.forEach((key, i) => {
      const { x, z, width: w, depth: d } = layout.keys[i]
      const map = canvasTexture(Math.round(512 * w), 512, drawKeyTop(sounds[i]), anisotropy)
      key.mesh = add(keyGeometry(w, d), new THREE.MeshStandardMaterial({
        map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.5,
      }), { cast: true, receive: true })
      key.mesh.position.set(x, 0, z)

      key.halo = add(new THREE.PlaneGeometry(w * 2, d * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
        map: glowTexture, color: key.color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      }))
      key.halo.position.set(x, 0.006, z)

      key.well = add(loft(w + 0.052, d + 0.052, 0.23, [[0, -0.02], [0, FLOOR + 0.01]]), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
      key.well.position.set(x, 0, z)
    })

    const headerZ = -depth / 2 + PADDING + HEADER / 2 - 0.09
    const titleWidth = Math.min(1.36, inner * 0.56)
    const titleMap = canvasTexture(1024, 256, (ctx, w, h) => {
      ctx.font = `900 170px ${FONT}`
      ctx.fillStyle = '#fff6ee'
      ctx.textBaseline = 'middle'
      const text = "Hacky's Soundboard"
      const scale = Math.min(1, w / ctx.measureText(text).width)
      ctx.scale(scale, scale)
      ctx.fillText(text, 0, h / 2 / scale)
    }, anisotropy)
    const title = add(new THREE.PlaneGeometry(titleWidth, titleWidth / 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
      map: titleMap, transparent: true, depthWrite: false,
    }))
    title.position.set(-inner / 2 + 0.04 + titleWidth / 2, 0.004, headerZ)

    const ledGeometry = loft(0.045, 0.17, 0.02, [[0, -0.01], ...bevel(0, 0.015, 0.03, 3)])
    leds = Array.from({ length: LEDS }, (_, i) => {
      const color = new THREE.Color(i < 5 ? '#2fd18b' : i < 7 ? '#ffc31f' : '#ff4d6d')
      const led = add(ledGeometry, new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.16), emissive: color, emissiveIntensity: 0, roughness: 0.3 }))
      led.position.set(inner / 2 - 0.06 - (LEDS - 1 - i) * 0.078, 0, headerZ)
      return led
    })

    const reach = Math.hypot(width, depth) / 2 + 0.6
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 18 })
    sun.shadow.camera.updateProjectionMatrix()
  }

  const point = new THREE.Vector3()
  function projectBox(x, z, width, depth, bottom, top) {
    const box = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity }
    for (const sx of [-0.5, 0.5]) for (const sz of [-0.5, 0.5]) for (const y of [bottom, top]) {
      point.set(x + sx * width, y, z + sz * depth).project(camera)
      box.left = Math.min(box.left, point.x)
      box.right = Math.max(box.right, point.x)
      box.bottom = Math.min(box.bottom, point.y)
      box.top = Math.max(box.top, point.y)
    }
    return box
  }

  function placeCamera(width, height) {
    const portrait = width < height
    const elevation = THREE.MathUtils.degToRad(portrait ? 66 : 57)
    const marginX = Math.min(48, width * 0.045)
    const marginY = Math.min(56, height * 0.06)
    const maxWidth = Math.min(width - 2 * marginX, 1180)
    const fitX = maxWidth / width * 2
    const fitY = (height - 2 * marginY) / height * 2

    camera.aspect = width / height
    camera.clearViewOffset()
    let near = 2
    let far = 80
    let box
    for (let i = 0; i < 24; i++) {
      const distance = (near + far) / 2
      camera.position.set(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance)
      camera.lookAt(0, 0, 0)
      camera.updateMatrixWorld()
      camera.updateProjectionMatrix()
      box = projectBox(0, 0, layout.width, layout.depth, -0.84, KEY_TOP * 0.5)
      if (box.right - box.left > fitX || box.top - box.bottom > fitY) near = distance
      else far = distance
    }
    // Centre what is seen, not the model's origin.
    camera.setViewOffset(width, height, 0, -(box.top + box.bottom) / 4 * height, width, height)
  }

  function placeButtons(width, height) {
    buttons.forEach((button, i) => {
      const key = layout.keys[i]
      const box = projectBox(key.x, key.z, key.width + GAP * 0.6, key.depth + ROW_GAP * 0.6, 0, KEY_TOP)
      Object.assign(button.style, {
        left: `${(box.left + 1) / 2 * width}px`,
        top: `${(1 - box.top) / 2 * height}px`,
        width: `${(box.right - box.left) / 2 * width}px`,
        height: `${(box.top - box.bottom) / 2 * height}px`,
      })
    })
  }

  function resize() {
    const width = stage.clientWidth
    const height = stage.clientHeight
    if (!width || !height) return
    const next = chooseLayout(sounds, width / height)
    if (next.id !== layout?.id) {
      layout = next
      buildBody()
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    placeCamera(width, height)
    placeButtons(width, height)
    render()
    wake()
  }

  function render() {
    keys.forEach((key) => {
      key.mesh.position.y = -key.travel.value
      const glow = Math.max(0, key.light.value) * (0.7 + 0.5 * level)
      key.mesh.material.emissiveIntensity = glow * 0.55
      key.halo.material.opacity = Math.min(1, glow * 0.85)
      key.well.material.color.copy(key.color).multiplyScalar(0.015 + glow)
    })
    leds.forEach((led, i) => {
      led.material.emissiveIntensity = THREE.MathUtils.clamp(level * LEDS - i, 0, 1) * 1.6
    })
    body.rotation.x = lean.x.value + look.x.value + entrance.value * 0.5
    body.rotation.z = lean.z.value - look.y.value * 0.5
    body.rotation.y = look.y.value
    body.position.y = -entrance.value * 0.4
    renderer.render(scene, camera)
  }

  let frame = 0
  let last = 0
  function tick(now) {
    // Fixed small steps keep stiff springs stable on slow phones.
    let time = Math.min(0.05, (now - last) / 1000)
    last = now
    const target = readLevel()
    level += (target - level) * (target > level ? 0.7 : 0.18)
    const playing = keys.some(key => key.playing)
    if (!playing && level < 0.01) level = 0

    const calm = reducedMotion.matches
    let sumX = 0
    let sumZ = 0
    keys.forEach((key, i) => {
      key.travel.target = key.pressed ? TRAVEL : key.hover ? -0.025 : 0
      key.light.target = key.playing ? 1 : key.pressed ? 0.5 : 0
      if (key.pressed && !calm) {
        sumX += layout.keys[i].z / layout.depth
        sumZ -= layout.keys[i].x / layout.width
      }
    })
    lean.x.target = THREE.MathUtils.clamp(sumX * 0.045, -0.03, 0.03)
    lean.z.target = THREE.MathUtils.clamp(sumZ * 0.045, -0.03, 0.03)

    let moving = false
    while (time > 0) {
      const dt = Math.min(time, 1 / 240)
      time -= dt
      moving = false
      for (const key of keys) {
        const damping = key.pressed || calm ? 95 : 34
        moving = stepSpring(key.travel, key.pressed ? 2600 : 1500, damping, dt) || moving
        moving = stepSpring(key.light, key.light.target ? 900 : 120, key.light.target ? 60 : 22, dt) || moving
      }
      for (const s of [lean.x, lean.z]) moving = stepSpring(s, 420, 20, dt) || moving
      for (const s of [look.x, look.y]) moving = stepSpring(s, 60, 15, dt) || moving
      moving = stepSpring(entrance, 70, 13, dt) || moving
    }

    render()
    frame = moving || playing || level > 0 ? requestAnimationFrame(tick) : 0
  }

  // Draw only while something moves, so an idle deck costs no battery.
  function wake() {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }

  addEventListener('pointermove', (event) => {
    if (!finePointer.matches || event.pointerType !== 'mouse' || reducedMotion.matches) return
    look.x.target = (event.clientY / innerHeight - 0.5) * 0.05
    look.y.target = (event.clientX / innerWidth - 0.5) * 0.08
    wake()
  })
  document.documentElement.addEventListener('pointerleave', () => {
    look.x.target = look.y.target = 0
    wake()
  })
  stage.addEventListener('webglcontextrestored', wake)

  resize()
  new ResizeObserver(resize).observe(stage)

  const set = (name) => (index, value) => {
    keys[index][name] = value
    wake()
  }
  return { setPressed: set('pressed'), setPlaying: set('playing'), setHover: set('hover') }
}
