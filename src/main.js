// Add a sound: drop the MP3 in public/sounds and add a line here.
// `wide` gives long labels a double-width key.
const sounds = [
  { label: "Hell's Kitchen", url: './public/sounds/HELLS-KITCHEN.mp3', icon: 'flame', accent: '#ffc31f' },
  { label: 'Vine Boom', url: './public/sounds/VINE BOOM.mp3', icon: 'burst', accent: '#ff4d6d' },
  { label: 'Siren', url: './public/sounds/SIREN.mp3', icon: 'siren', accent: '#2cb9f5' },
  { label: 'Μην χειροδικείτε', url: './public/sounds/MHN XEIRODIKEITE.mp3', icon: 'hand', accent: '#2fd18b' },
  { label: 'TSOGLANE', url: './public/sounds/TSOGLANE.mp3', icon: 'megaphone', accent: '#a879ff' },
  { label: 'MPASTARDE', url: './public/sounds/MPASTARDE.mp3', icon: 'angry', accent: '#ff8a1f' },
  { label: 'AI GAMHSOU RE TSOGLANE MLK MPASTARDE', url: './public/sounds/AI GAMHSOU RE TSOGLANE MLK MPASTARDE.mp3', icon: 'swear', accent: '#ff6fcf', wide: true },
]

function createAudioContext() {
  try {
    // iOS: keep playing when the ringer switch is on silent.
    if (navigator.audioSession) navigator.audioSession.type = 'playback'
    return new AudioContext({ latencyHint: 'interactive' })
  } catch {
    return null
  }
}

const context = createAudioContext()
const analyser = context?.createAnalyser()
if (analyser) {
  // Side tap for the lights only; clips still go straight to the speakers.
  analyser.fftSize = 512
}
const samples = new Uint8Array(512)

function readLevel() {
  if (!analyser) return 0
  analyser.getByteTimeDomainData(samples)
  let sum = 0
  for (const sample of samples) sum += ((sample - 128) / 128) ** 2
  return Math.min(1, Math.sqrt(sum / samples.length) * 2.4)
}

function startOffset(buffer) {
  // Only skip leading silence. Leave 4 ms before the earliest onset in either channel.
  const { sampleRate, numberOfChannels } = buffer
  const limit = Math.floor(sampleRate * 0.1)
  let first = limit
  for (let channel = 0; channel < numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel).subarray(0, first)
    const onset = samples.findIndex(sample => Math.abs(sample) > 0.001)
    if (onset !== -1) first = onset
  }
  return first === limit ? 0 : Math.max(0, first / sampleRate - 0.004)
}

async function preload(url) {
  if (!context) return null

  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const buffer = await context.decodeAudioData(await response.arrayBuffer())
    return { buffer, offset: startOffset(buffer) }
  } catch (error) {
    console.warn('Preload failed', url, error)
    return null
  }
}

let deck = null

function bindPlayback(button, url, index) {
  const ready = preload(url)
  let voices = 0

  function setVoices(change) {
    voices += change
    button.classList.toggle('is-playing', voices > 0)
    deck?.setPlaying(index, voices > 0)
  }

  async function play() {
    try {
      // Unlock audio during the gesture, even if the MP3 is still loading.
      if (context && context.state !== 'running') await context.resume()
      const clip = await ready
      if (!clip) {
        const audio = new Audio(url)
        await audio.play()
        setVoices(1)
        audio.addEventListener('ended', () => setVoices(-1), { once: true })
        return
      }

      // Each press gets its own source so repeated sounds can overlap.
      const source = context.createBufferSource()
      source.buffer = clip.buffer
      source.connect(context.destination)
      source.connect(analyser)
      source.onended = () => {
        source.disconnect()
        setVoices(-1)
      }
      source.start(0, clip.offset)
      setVoices(1)
    } catch (error) {
      console.warn('Playback failed', url, error)
    }
  }

  let playedOnPress = false
  button.addEventListener('pointerdown', (event) => {
    // The first touch may need a completed tap to unlock audio.
    playedOnPress = event.button === 0 &&
      (event.pointerType === 'mouse' || context?.state === 'running')
    if (playedOnPress) play()
  })
  button.addEventListener('click', (event) => {
    if (!playedOnPress || event.detail === 0) play()
    playedOnPress = false
  })
}

function bindPress(button, index) {
  let releaseTimer
  let pressedAt = 0

  function set(down) {
    button.classList.toggle('is-down', down)
    deck?.setPressed(index, down)
  }

  function press() {
    clearTimeout(releaseTimer)
    pressedAt = performance.now()
    set(true)
  }

  function release() {
    // A quick tap still shows the key reaching the bottom.
    clearTimeout(releaseTimer)
    releaseTimer = setTimeout(set, Math.max(0, 110 - (performance.now() - pressedAt)), false)
  }

  button.addEventListener('pointerdown', (event) => {
    if (event.button === 0) press()
  })
  for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'blur']) {
    button.addEventListener(type, () => {
      if (button.classList.contains('is-down')) release()
    })
  }
  button.addEventListener('click', (event) => {
    // Keyboard and assistive tech activate without a pointer.
    if (event.detail === 0) {
      press()
      release()
    }
  })
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') deck?.setHover(index, true)
  })
  button.addEventListener('pointerleave', () => deck?.setHover(index, false))
  button.addEventListener('contextmenu', event => event.preventDefault())
}

function createSoundButton({ label, accent, url, wide }, index) {
  const button = document.createElement('button')
  button.className = 'sound-button'
  button.classList.toggle('sound-button--wide', Boolean(wide))
  button.type = 'button'
  button.style.setProperty('--accent', accent)

  const caption = document.createElement('span')
  caption.className = 'sound-button__label'
  caption.textContent = label.toLocaleUpperCase('el')
  button.setAttribute('aria-label', label)
  button.append(caption)

  bindPress(button, index)
  bindPlayback(button, url, index)

  return button
}

const buttons = sounds.map(createSoundButton)
document.querySelector('.soundboard__grid').append(...buttons)

// The 3D deck is drawn behind the real buttons. Without WebGL they are shown as flat keys.
const stage = document.querySelector('.soundboard__stage')
if (stage) {
  try {
    const { createDeck } = await import('./deck.js')
    deck = await createDeck({ stage, sounds, buttons, readLevel })
    document.documentElement.dataset.view = 'deck'
  } catch (error) {
    console.warn('3D view unavailable', error)
    document.documentElement.dataset.view = 'flat'
  }
}
