/* sound.js: every sound is made here in code, so there are no audio files to load. */
const Sound = (() => {
  let ctx = null, out = null;
  const START = 60;                                       // volume the first time, 0 to 100
  const volume = () => Store.settings.volume ?? START;
  const on = () => Store.settings.sound !== false && volume() > 0;
  const level = () => volume() / 100 * 1.35;

  function ready() {
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain(); out.connect(ctx.destination);
    }
    out.gain.value = level();
    if (ctx.state === 'suspended') ctx.resume();
  }
  // A soft bell-like note.
  function note(freq, at = 0, length = .5, level = .16, type = 'sine') {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + length);
    o.connect(g).connect(out); o.start(t); o.stop(t + length + .05);
  }
  // A wooden knock: a short burst of noise with a low thump under it.
  function knock(at = 0, pitch = 1, level = .5) {
    const t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * .05);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (n * .16));
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 1500 * pitch; f.Q.value = 1.1; g.gain.value = level;
    s.connect(f).connect(g).connect(out); s.start(t);
    const o = ctx.createOscillator(), h = ctx.createGain();
    o.frequency.setValueAtTime(230 * pitch, t); o.frequency.exponentialRampToValueAtTime(95 * pitch, t + .07);
    h.gain.setValueAtTime(level * .7, t); h.gain.exponentialRampToValueAtTime(.0001, t + .11);
    o.connect(h).connect(out); o.start(t); o.stop(t + .13);
  }
  // Rushing air: noise through a filter that slides from one pitch to another, getting louder until "peak" (0 to 1), then fading.
  function air(from, to, length, level, peak) {
    const t = ctx.currentTime, n = Math.floor(ctx.sampleRate * length), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.6; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(level, t + length * peak); g.gain.exponentialRampToValueAtTime(.0001, t + length);
    s.connect(f).connect(g).connect(out); s.start(t);
  }
  const SOUNDS = {
    tap: () => knock(0, 1.7, .32),
    switch: () => { knock(0, 1.2, .55); note(440, .03, .28, .14); note(660, .1, .34, .12); },
    move: () => knock(),
    capture: () => { knock(0, 1.25, .6); knock(.055, .8, .55); },
    check: () => { knock(); note(740, .04, .5, .1); },
    answer: () => { note(523, 0, .4, .1); note(784, .09, .6, .1); },
    folder: () => { air(700, 2600, .2, .5, .35); knock(.05, 1.45, .3); note(587, .08, .32, .08); },        // paper sliding out
    vacuum: () => { air(260, 3200, .56, .75, .86); knock(.53, 1.9, .4); note(330, .53, .16, .14); },      // sucked in, then a pop. Ends with VACUUM in folder.js
    locked: () => { note(165, 0, .14, .16, 'triangle'); note(139, .11, .2, .16, 'triangle'); },
    added: () => [392, 523, 659].forEach((f, i) => note(f, i * .09, .6, .1)),
    finished: () => [523, 659, 784, 1047].forEach((f, i) => note(f, i * .12, 1.1, .1)),
  };
  const last = {};
  function play(name) {
    const now = Date.now();
    if (!on() || now - (last[name] || 0) < 150) return;       // the same sound cannot pile up on itself
    last[name] = now;
    try { ready(); SOUNDS[name](); } catch { /* no sound available */ }
  }
  const forMove = san => play(/[+#]/.test(san) ? 'check' : san.includes('x') ? 'capture' : 'move');
  function set(v) { Store.set('sound', v); if (v && !volume()) Store.set('volume', START); }
  function setVolume(v) { Store.set('volume', v); Store.set('sound', v > 0); }
  return { play, forMove, on, set, volume, setVolume };
})();
