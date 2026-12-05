// タイトル曲（内蔵シンセ。CONFIG.music.file を指定すると音源ファイルを再生）
const _mtof = n => 440 * Math.pow(2, (n - 69) / 12);
class TitleMusic {
    constructor(audio) { this.a = audio; this.timer = null; this.playing = false; this.el = null; this.out = null; this.noise = null; this.step = 0; this.next = 0; }
    sync(state) {
        const M = CONFIG.music, want = M.enabled && this.a.enabled && this.a.ctx && M.states.includes(state);
        if (want && !this.playing) this.start(); else if (!want && this.playing) this.stop();
    }
    start() {
        const M = CONFIG.music, ctx = this.a.ctx; this.playing = true;
        if (M.file) {
            if (!this.el) { this.el = new Audio(M.file); this.el.loop = true; }
            this.el.volume = M.volume; this.el.play().catch(() => {}); return;
        }
        this.out = ctx.createGain(); this.out.gain.value = M.volume; this.out.connect(this.a.master);
        if (!this.noise) { const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = b; }
        this.step = 0; this.next = ctx.currentTime + 0.1;
        this.timer = setInterval(() => this.tick(), 25);
    }
    stop() {
        this.playing = false;
        if (this.el) { this.el.pause(); this.el.currentTime = 0; }
        clearInterval(this.timer); this.timer = null;
        if (this.out) { const o = this.out; o.gain.setTargetAtTime(0, this.a.ctx.currentTime, 0.12); setTimeout(() => o.disconnect(), 900); this.out = null; }
    }
    tick() {
        if (!this.out) return;
        const ctx = this.a.ctx, sp = 60 / CONFIG.music.bpm / 4;
        while (this.next < ctx.currentTime + 0.15) { this.play(this.step, this.next, sp); this.next += sp; this.step = (this.step + 1) % 64; }
    }
    play(step, t, sp) {
        const M = CONFIG.music, v = M.mix, bar = step >> 4, s = step & 15, root = M.roots[bar], tri = M.chords[bar];
        if (s % 4 === 0) this.kick(t, v.drums);
        if (s === 4 || s === 12) this.hat(t, v.drums * 0.9, 0.12, 1800);
        if (s % 2 === 1) this.hat(t, v.drums * 0.4, 0.04, 7000);
        if (s % 2 === 0) this.tone(_mtof(root + (s === 6 || s === 14 ? 12 : 0)), t, sp * 1.7, 'sawtooth', v.bass, 520);
        this.tone(_mtof(tri[[0, 1, 2, 1][s % 4]] + 12), t, sp * 0.9, 'square', v.arp, 2400);
        if (s === 0) tri.forEach(n => this.tone(_mtof(n), t, sp * 15, 'sawtooth', v.pad, 900));
        const l = M.lead[bar][s]; if (l) this.tone(_mtof(l), t, sp * 1.8, 'triangle', v.lead, 4000);
    }
    tone(f, t, d, type, vol, cut) {
        const c = this.a.ctx, o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
        o.type = type; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.value = cut;
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(fl); fl.connect(g); g.connect(this.out); o.start(t); o.stop(t + d + 0.05);
    }
    kick(t, vol) {
        const c = this.a.ctx, o = c.createOscillator(), g = c.createGain();
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
        o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.25);
    }
    hat(t, vol, d, hp) {
        const c = this.a.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        src.buffer = this.noise; f.type = 'highpass'; f.frequency.value = hp;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
        src.connect(f); f.connect(g); g.connect(this.out); src.start(t, Math.random() * 0.5); src.stop(t + d);
    }
}
