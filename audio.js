// Procedural mechanical effects. Each contact excites a bank of damped metal resonances.
export function machinery() {
  const button = document.querySelector('#sound')
  let ctx,
    bus,
    echo,
    noise,
    muted = false,
    lastStep = -1,
    lastImpact = -1,
    stage = '',
    nextTick = 0
  const loops = {}
  function init() {
    if (ctx) {
      if (!muted && ctx.state === 'suspended') ctx.resume()
      return
    }
    ctx = new AudioContext()
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -16
    limiter.ratio.value = 5
    bus = ctx.createGain()
    bus.gain.value = 0.72
    bus.connect(limiter).connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
    let samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    const response = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.95), ctx.sampleRate)
    for (let i = 0; i < 2; i++) {
      const channel = response.getChannelData(i)
      for (let n = 0; n < channel.length; n++)
        channel[n] = (Math.random() * 2 - 1) * (1 - n / channel.length) ** 4
    }
    echo = ctx.createGain()
    const reverb = ctx.createConvolver()
    reverb.buffer = response
    echo.gain.value = 0.26
    echo.connect(reverb).connect(bus)
    for (const [name, type, freq] of [
      ['drive', 'triangle', 92],
      ['gear', 'sawtooth', 260],
      ['charge', 'sine', 112],
      ['strain', 'triangle', 60],
      ['fan', 'noise', 512],
      ['wind', 'noise', 190],
      ['weather', 'noise', 2180],
    ]) {
      const n = type === 'noise' ? ctx.createBufferSource() : ctx.createOscillator(),
        filter = ctx.createBiquadFilter(),
        gain = ctx.createGain()
      if (type === 'noise') {
        n.buffer = noise
        n.loop = true
        filter.type = 'bandpass'
        filter.frequency.value = freq
        filter.Q.value = 1.4
      } else {
        n.type = type
        n.frequency.value = freq
        filter.frequency.value = 790
      }
      gain.gain.value = 0
      n.connect(filter).connect(gain).connect(bus)
      n.start()
      loops[name] = { n, gain }
    }
    draw()
    latch()
  }
  function draw() {
    button.classList.toggle('active', !muted)
    button.setAttribute('aria-pressed', String(!muted))
    button.title = muted ? 'Enable sound' : 'Mute sound'
    document
      .querySelector('#waves')
      .setAttribute('d', muted ? 'm16 10 5 5m0-5-5 5' : 'M16 8q4 4 0 8m3-11q6 7 0 14')
  }
  function unlock(e) {
    if (e.isTrusted && !button.contains(e.target)) init()
  }
  window.addEventListener('keydown', unlock)
  window.addEventListener('pointerdown', unlock)
  button.onclick = () => {
    if (!ctx) return init()
    muted = !muted
    draw()
    if (!muted) ctx.resume()
    bus.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.017)
  }
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) ctx.suspend()
    else if (!muted) ctx.resume()
  })
  function tone(f, end, len, volume = 0.05, type = 'sine', delay = 0, pan = 0) {
    if (!ctx || muted || ctx.state !== 'running') return
    let start = ctx.currentTime + delay,
      hit = ctx.createGain(),
      p = ctx.createStereoPanner()
    const hiss = type === 'noise',
      n = hiss ? ctx.createBufferSource() : ctx.createOscillator()
    let pitch
    if (hiss) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 0.94
      n.buffer = noise
      n.connect(filter).connect(hit)
      pitch = filter.frequency
    } else {
      n.type = type
      n.connect(hit)
      pitch = n.frequency
    }
    pitch.setValueAtTime(f, start)
    pitch.exponentialRampToValueAtTime(end, start + len)
    hit.gain.setValueAtTime(0.00001, start)
    hit.gain.exponentialRampToValueAtTime(volume, start + 0.004)
    hit.gain.exponentialRampToValueAtTime(0.00001, start + len)
    p.pan.value = pan
    hit.connect(p)
    p.connect(bus)
    p.connect(echo)
    if (hiss) n.start(start, Math.random() * 1.8)
    else n.start(start)
    n.stop(start + len + 0.01)
  }
  function latch(pan = 0) {
    tone(4500, 840, 0.137, 0.24, 'noise', 0, pan)
    tone(774, 567, 0.124, 0.066, 'triangle', 0.012, pan)
    tone(349, 174, 0.19, 0.09, 'triangle', 0.062, pan)
    tone(2300, 432, 0.134, 0.18, 'noise', 0.06, pan)
  }
  function impact(weight = 1, pan = 0) {
    if (!ctx || ctx.currentTime - lastImpact < 0.072) return
    lastImpact = ctx.currentTime
    const variation = 0.95 + Math.random() * 0.1
    for (const [i, h] of [211, 519, 1172, 2134].entries())
      tone(h * variation, h * 0.91 * variation, 0.49 - i * 0.06, (0.076 * weight) / (1 + i), 'sine', 0, pan)
    tone(2600, 540, 0.21, 0.34 * weight, 'noise', 0, pan)
    tone(143, 43, 0.32, 0.19 * weight, 'triangle', 0, pan)
  }
  function foot(side, load) {
    if (!ctx || ctx.currentTime - lastStep < 0.12) return
    lastStep = ctx.currentTime
    impact(load ? 1.42 : 0.93, side * 0.33)
    tone(728, 190, 0.257, 0.16, 'noise', 0.049, side * 0.28)
    tone(1360, 790, 0.22, 0.025, 'triangle', 0.086, side * 0.36)
  }
  function update({ walk, held, grip, mode, u, out, rain, cut, dt, spin }) {
    if (!ctx || muted || ctx.state !== 'running') return
    let t = ctx.currentTime
    if (t < nextTick) return
    nextTick = t + 0.025
    const moving = Math.min(1, walk + Math.abs(spin) * 0.17),
      load = held ? 0.55 : 0
    function set(name, v, f) {
      const { gain, n } = loops[name]
      gain.gain.setTargetAtTime(v, t, 0.069)
      if (f) n.frequency.setTargetAtTime(f, t, 0.054)
    }
    echo.gain.setTargetAtTime(out ? 0.055 : 0.29, t, 0.2)
    set('fan', 0.036 + grip * 0.016)
    set('wind', out ? 0.123 : 0.036)
    set('weather', rain ? 0.067 : 0)
    set('drive', 0.008 + moving * 0.055 + grip * 0.023, 79 + 49 * moving + 18 * grip + Math.sin(t * 14) * 3)
    set('gear', moving * 0.014 + grip * 0.009, 244 + moving * 158 + grip * 48 + Math.sin(t * 16) * 15)
    set('strain', load * 0.095, 62 + 11 * walk)
    set('charge', mode === 'power' ? 0.085 : 0, 98 + Math.min(1, u) * 28 + Math.sin(t * 8) * 2)
    if (mode !== stage) {
      stage = mode
      if (['lift', 'lower', 'power', 'release', 'repair', 'strip'].includes(mode)) {
        tone(510, 1700, 0.78, 0.137, 'noise')
        tone(mode === 'release' ? 650 : 222, mode === 'release' ? 168 : 610, 0.62, 0.035, 'triangle')
      }
    }
    if (cut) tone(5400, 1430, 0.119, 0.32, 'noise')
  }
  return { tone, impact, latch, foot, update }
}
