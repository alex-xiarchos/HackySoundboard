const slots = [
  {
    label: "Hell's Kitchen",
    url: './public/sounds/HELLS-KITCHEN.mp3',
    icon: 'bell',
    accent: '#ffce5c',
  },
  {
    label: 'Vine Boom',
    url: './public/sounds/VINE BOOM.mp3',
    icon: 'burst',
    accent: '#ff6b8a',
  },
  {
    label: 'Siren',
    url: './public/sounds/SIREN.mp3',
    icon: 'siren',
    accent: '#4ed7ff',
  },
  {
    label: 'Μην χειροδικείτε',
    url: './public/sounds/MHN XEIRODIKEITE.mp3',
    icon: 'hand',
    accent: '#75f0b5',
  },
  {
    label: 'TSOGLANE',
    url: './public/sounds/TSOGLANE.mp3',
    icon: 'burst',
    accent: '#c48cff',
  },
  {
    label: 'MPASTARDE',
    url: './public/sounds/MPASTARDE.mp3',
    icon: 'bell',
    accent: '#ff9f43',
  },
  {
    label: 'AI GAMHSOU RE TSOGLANE MLK MPASTARDE',
    url: './public/sounds/AI GAMHSOU RE TSOGLANE MLK MPASTARDE.mp3',
    icon: 'siren',
    accent: '#f96fd6',
  },
  {
    label: 'Future sound 1',
    icon: 'plus',
    accent: '#8e9aaf',
  },
]

const iconPaths = {
  bell: '<path d="M6.2 10.4c.2-3.6 2.2-6.3 5.8-6.3s5.6 2.7 5.8 6.3l.2 3.2 1.4 2.4H4.6L6 13.6l.2-3.2Z"/><path d="M9.4 18.1a2.8 2.8 0 0 0 5.2 0"/>',
  burst: '<path d="m12 2 1.5 6.1L19 4.8l-3.3 5.5L22 12l-6.3 1.7L19 19.2l-5.5-3.3L12 22l-1.5-6.1L5 19.2l3.3-5.5L2 12l6.3-1.7L5 4.8l5.5 3.3L12 2Z"/>',
  siren: '<path d="M7 15V9a5 5 0 0 1 10 0v6"/><path d="M5 15h14l1.2 4H3.8L5 15Z"/><path d="M12 2v2"/><path d="m4.4 5 1.4 1.4"/><path d="m19.6 5-1.4 1.4"/>',
  hand: '<path d="M8 12V5.7a1.4 1.4 0 1 1 2.8 0V11"/><path d="M10.8 11V4.7a1.4 1.4 0 1 1 2.8 0V11"/><path d="M13.6 11V6a1.4 1.4 0 1 1 2.8 0v6.2"/><path d="M8 12.2 6.5 10a1.5 1.5 0 0 0-2.4 1.8l3.1 5.1A6.2 6.2 0 0 0 12.6 20h.9a4.9 4.9 0 0 0 4.9-4.9V9a1.4 1.4 0 1 0-2.8 0v3"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
}

function formatLabel(label) {
  const words = label.split(' ')
  return words.length > 2
    ? `${words[0]} ${words[1]}\n${words.slice(2).join(' ')}`
    : label
}

function createIcon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.innerHTML = iconPaths[name]
  return svg
}

function createAudioContext() {
  try {
    return new AudioContext({ latencyHint: 'interactive' })
  } catch {
    return null
  }
}

const context = createAudioContext()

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

function bindPlayback(button, url) {
  const ready = preload(url)

  async function play() {
    button.classList.add('is-playing')
    try {
      // Unlock audio during the gesture, even if the MP3 is still loading.
      if (context && context.state !== 'running') await context.resume()
      const clip = await ready
      if (!clip) {
        await new Audio(url).play()
        return
      }

      // Each press gets its own source so repeated sounds can overlap.
      const source = context.createBufferSource()
      source.buffer = clip.buffer
      source.connect(context.destination)
      source.start(0, clip.offset)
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
  button.addEventListener('animationend', () => button.classList.remove('is-playing'))
}

function createSoundButton({ label, icon, accent, url }) {
  const button = document.createElement('button')
  button.className = 'sound-button'
  button.type = 'button'
  button.style.setProperty('--accent', accent)
  button.disabled = !url
  button.setAttribute('aria-label', url ? `Play ${label}` : label)

  const iconWrapper = document.createElement('span')
  iconWrapper.className = 'sound-button__icon'
  iconWrapper.append(createIcon(icon))
  button.append(iconWrapper)

  if (!url) return button

  const caption = document.createElement('span')
  caption.className = 'sound-button__label'
  caption.textContent = formatLabel(label)
  button.append(caption)

  bindPlayback(button, url)

  return button
}

document.querySelector('.soundboard__grid').append(...slots.map(createSoundButton))
