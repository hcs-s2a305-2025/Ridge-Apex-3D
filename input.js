// キー/コントローラー入力とキーコンフィグ
const Input = (() => {
    const SK = 'ridge_apex_3d_keys_v1';
    const ACTIONS = [['ACCEL', 'アクセル'], ['BRAKE', 'ブレーキ/バック'], ['LEFT', 'ステア 左'], ['RIGHT', 'ステア 右'], ['DRIFT', 'ドリフト'], ['CAMERA', '視点切替'], ['RESET', 'コース復帰'], ['PAUSE', 'ポーズ']];
    const PADN = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'L3', 'R3', '十字↑', '十字↓', '十字←', '十字→'];
    const copy = o => JSON.parse(JSON.stringify(o));
    let binds = copy(CONFIG.controls.defaults);
    try { const p = JSON.parse(localStorage.getItem(SK) || 'null'); if (p) ACTIONS.forEach(([a]) => { if (Array.isArray(p[a]) && p[a].length === 3) binds[a] = p[a].map(v => typeof v === 'string' ? v : ''); }); } catch (e) {}
    const save = () => { try { localStorage.setItem(SK, JSON.stringify(binds)); } catch (e) {} };
    const keys = {}, prev = {}, edge = {};
    let capturing = false;
    const pad = () => { const l = navigator.getGamepads ? navigator.getGamepads() : []; for (const g of l) if (g && g.connected) return g; return null; };
    const padVal = (g, b) => {
        if (!g || !b) return 0;
        if (b[0] === 'B') { const x = g.buttons[+b.slice(1)]; return x ? x.value : 0; }
        if (b[0] === 'A') { const v = (g.axes[+b[1]] || 0) * (b.endsWith('-') ? -1 : 1), dz = CONFIG.controls.deadzone; return v > dz ? (v - dz) / (1 - dz) : 0; }
        return 0;
    };
    const value = a => {
        if (capturing) return 0;
        const [k1, k2, p] = binds[a];
        return Math.max(((k1 && keys[k1]) || (k2 && keys[k2]) || keys['@' + a]) ? 1 : 0, padVal(pad(), p));
    };
    const poll = () => ACTIONS.forEach(([a]) => { const on = value(a) > 0.5; edge[a] = on && !prev[a]; prev[a] = on; });
    const hit = a => !!edge[a];

    const keyName = c => !c ? '—' : c === 'Space' ? 'Space' : c === 'Escape' ? 'Esc' : /^Key/.test(c) ? c.slice(3) : /^Digit/.test(c) ? c.slice(5)
        : /^Arrow/.test(c) ? ({ Up: '↑', Down: '↓', Left: '←', Right: '→' })[c.slice(5)] : c.replace(/^(Shift|Control|Alt)(Left|Right)$/, (m, a, s) => (s === 'Left' ? 'L-' : 'R-') + a);
    const padName = b => { if (!b) return '—'; if (b[0] === 'B') return PADN[+b.slice(1)] || 'Btn' + b.slice(1); const ax = +b[1], neg = b.endsWith('-'); return (ax < 2 ? '左スティック' : '右スティック') + (ax % 2 === 0 ? (neg ? '←' : '→') : (neg ? '↑' : '↓')); };
    const hint = () => { const k = a => keyName(binds[a][0]); return `運転: ${k('ACCEL')}${k('LEFT')}${k('BRAKE')}${k('RIGHT')} | ドリフト: ${k('DRIFT')} | 視点: ${k('CAMERA')}`; };
    const refreshHint = () => { const e = document.getElementById('ctrlHint'); if (e) e.textContent = hint(); };

    function openConfig() {
        if (document.getElementById('keyCfg')) return;
        const ov = document.createElement('div'); ov.id = 'keyCfg';
        ov.className = 'fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-3';
        ov.innerHTML = `<div class="glass-panel rounded-2xl w-full max-w-xl max-h-[94dvh] overflow-y-auto p-5 text-white">
            <div class="flex justify-between items-center mb-1"><h2 class="font-orbitron font-black text-cyan-300 text-lg">KEY CONFIG</h2><span id="kcPad" class="text-[11px] text-slate-400"></span></div>
            <p class="text-[11px] text-slate-400 mb-3">ボタンをクリック → 割り当てたいキー/ボタンを押す。Esc: キャンセル / Backspace: 解除。同じ入力は他の項目から自動で外れます。</p>
            <div id="kcRows" class="space-y-1.5"></div>
            <div class="flex justify-between mt-4"><button id="kcReset" class="ridge-btn px-3 py-2 rounded-xl text-xs font-black">初期設定に戻す</button><button id="kcClose" class="ridge-btn ridge-btn-amber px-5 py-2 rounded-xl text-xs font-black">閉じる</button></div></div>`;
        document.body.appendChild(ov);
        const rows = ov.querySelector('#kcRows'), cols = 'grid grid-cols-[1.3fr_1fr_1fr_1.3fr] gap-1.5 items-center';
        let listen = null, base = null;
        const stop = () => { listen = null; capturing = false; base = null; draw(); };
        const assign = (a, i, v) => {
            if (v) ACTIONS.forEach(([o]) => binds[o].forEach((x, j) => { if (x === v && (i < 2) === (j < 2) && !(o === a && j === i)) binds[o][j] = ''; }));
            binds[a][i] = v; save(); refreshHint(); stop();
        };
        const baseline = () => { const g = pad(); base = g ? { b: g.buttons.map(x => x.pressed), a: g.axes.map(x => Math.abs(x) > 0.6) } : null; };
        function draw() {
            rows.innerHTML = `<div class="${cols} text-[10px] text-slate-400"><span></span><span class="text-center">キー1</span><span class="text-center">キー2</span><span class="text-center">コントローラー</span></div>`;
            ACTIONS.forEach(([a, label]) => {
                const row = document.createElement('div'); row.className = cols; row.innerHTML = `<span class="text-xs font-bold">${label}</span>`;
                [0, 1, 2].forEach(i => {
                    const on = listen && listen.a === a && listen.i === i, b = document.createElement('button');
                    b.className = 'ridge-btn py-1.5 rounded-lg text-[11px] font-black' + (on ? ' ridge-btn-amber' : '');
                    b.textContent = on ? '入力待ち…' : (i < 2 ? keyName(binds[a][i]) : padName(binds[a][2]));
                    b.onclick = () => { listen = { a, i }; capturing = true; baseline(); draw(); };
                    row.appendChild(b);
                });
                rows.appendChild(row);
            });
        }
        const close = () => { capturing = false; window.removeEventListener('keydown', onKey, true); ov.remove(); };
        function onKey(e) {
            if (!listen) { if (e.code === 'Escape') { e.stopImmediatePropagation(); close(); } return; }
            e.preventDefault(); e.stopImmediatePropagation();
            if (e.code === 'Escape') stop();
            else if (e.code === 'Backspace' || e.code === 'Delete') assign(listen.a, listen.i, '');
            else if (listen.i < 2) assign(listen.a, listen.i, e.code);
        }
        window.addEventListener('keydown', onKey, true);
        ov.querySelector('#kcClose').onclick = close;
        ov.querySelector('#kcReset').onclick = () => { binds = copy(CONFIG.controls.defaults); save(); refreshHint(); stop(); };
        const loop = () => {
            if (!document.body.contains(ov)) return;
            const g = pad(); ov.querySelector('#kcPad').textContent = g ? '🎮 ' + g.id.slice(0, 28) : '🎮 未検出（ボタンを押してください）';
            if (listen && listen.i === 2 && g && base) {
                let got = '';
                g.buttons.forEach((x, k) => { if (!got && x.pressed && !base.b[k]) got = 'B' + k; });
                g.axes.forEach((x, k) => { if (!got && Math.abs(x) > 0.6 && !base.a[k]) got = 'A' + k + (x < 0 ? '-' : '+'); });
                if (got) assign(listen.a, 2, got);
            } else if (listen && listen.i === 2 && g && !base) baseline();
            requestAnimationFrame(loop);
        };
        draw(); loop();
    }
    const bt = document.getElementById('btnKeyConfig'); if (bt) bt.onclick = openConfig;
    refreshHint();
    return { keys, value, hit, poll, openConfig, refreshHint };
})();
