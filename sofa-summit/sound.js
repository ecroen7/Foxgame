/* Sofa Summit: every sound is made here with Web Audio. Nothing to download. */
(function () {
  'use strict';
  let ctx = null, out = null, noise = null, roll = null, on = true, dead = false;

  function wake() {   // call from a tap or key press; iPhones need that
    if (dead || !on) return;
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        out = ctx.createGain(); out.gain.value = 0.7; out.connect(ctx.destination);
        noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = 0.9; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); roll = { f, g };
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch (e) { dead = true; ctx = null; }
  }
  const ready = () => ctx && on;

  function rolling(speed, down) {   // wheels on plastic
    if (!ctx) return;
    const t = ctx.currentTime;
    roll.f.frequency.setTargetAtTime(240 + speed * 46, t, 0.05);
    roll.g.gain.setTargetAtTime(on && down ? Math.min(0.34, speed * 0.011) : 0, t, 0.04);
  }
  function tone(type, from, to, len, vol, at = 0) {
    if (!ready()) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  }
  function hiss(freq, len, vol, at = 0, q = 1.2) {
    if (!ready()) return;
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }

  window.Sound = {
    wake, rolling,
    set on(v) { on = v; if (!v) rolling(0, false); }, get on() { return on; },
    snap() { hiss(2600, 0.05, 0.5); tone('triangle', 520, 760, 0.07, 0.22, 0.02); },
    pull() { hiss(1500, 0.06, 0.4); tone('triangle', 420, 240, 0.09, 0.2); },
    go() { hiss(900, 0.09, 0.7); tone('square', 180, 90, 0.08, 0.12); },
    joint() { hiss(3200, 0.03, 0.22); hiss(2100, 0.03, 0.16, 0.035); },
    boost() { tone('sawtooth', 130, 620, 0.4, 0.13); hiss(1800, 0.35, 0.3); },
    brake() { hiss(520, 0.3, 0.5, 0, 3); },
    air() { hiss(700, 0.35, 0.18, 0, 0.6); },
    land(hard) { const v = Math.min(0.8, 0.25 + hard * 0.03); hiss(380, 0.12, v); tone('sine', 150, 60, 0.14, v * 0.6); },
    knock(hard) { const v = Math.min(0.6, hard * 0.04); hiss(900 + Math.random() * 900, 0.06, v, 0, 3); tone('triangle', 260 + Math.random() * 160, 110, 0.07, v * 0.5); },
    smash() { for (let i = 0; i < 8; i++) { const at = i * 0.035 + Math.random() * 0.03; hiss(800 + Math.random() * 1400, 0.07, 0.5, at, 4); tone('triangle', 300 + Math.random() * 380, 140, 0.07, 0.2, at); } },
    crash() { hiss(600, 0.25, 0.7); tone('square', 210, 60, 0.2, 0.12); },
    stall() { tone('triangle', 330, 150, 0.5, 0.2); },
    finish() { [392, 494, 587, 784, 988].forEach((f, i) => tone('triangle', f, f, 0.32, 0.26, i * 0.09)); }
  };
  for (const e of ['touchend', 'pointerup', 'keydown', 'visibilitychange']) document.addEventListener(e, () => { if (ctx && ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {}); }, { passive: true });
})();
