// RIDGE APEX 3D — ゲーム本体。数値の調整は config.js で行えます。
(() => {
    // =========================================================================
    // 1. SAVE DATA & VEHICLE / COURSE DEFINITIONS
    // =========================================================================
    const SAVE_KEY = 'ridge_apex_3d_save_v1';

    // Akina-style downhill: 12 hairpins + S-curves, ~8.4km, 170m drop (turtle-generated from a corner table)
    function genTouge(str) {
        let x = 0, z = 0, h = 0; const P = [[0, 0]];
        str.split(' ').forEach(t => {
            if (t.includes('/')) {
                const [a, r] = t.split('/').map(Number), A = a * Math.PI / 180, n = Math.ceil(Math.abs(A) / 0.38), d = A / n;
                for (let i = 0; i < n; i++) { h += d / 2; const q = 2 * r * Math.sin(Math.abs(d) / 2); x += q * Math.sin(h); z -= q * Math.cos(h); h += d / 2; P.push([x, z]); }
            } else {
                const l = +t, n = Math.ceil(l / 40), q = l / n;
                for (let i = 0; i < n; i++) { x += q * Math.sin(h); z -= q * Math.cos(h); P.push([x, z]); }
            }
        });
        let L = 0; const c = [0];
        for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); c.push(L); }
        return P.map((p, i) => [Math.round(p[0]), Math.round(170 * (1 - c[i] / L) + 3 * Math.sin(c[i] / 130) * Math.sin(Math.PI * c[i] / L)), Math.round(p[1])]);
    }

    const COURSES = {
        oval: {
            id: 'oval', name: 'SUNSET BAY OVAL', laps: CONFIG.courses.oval.laps, closed: true, prizeMult: CONFIG.courses.oval.prizeMult,
            roadWidth: CONFIG.courses.oval.roadWidth, sky: 0x38bdf8, fog: 0x7dd3fc, fogDensity: CONFIG.courses.oval.fogDensity,
            sunColor: 0xfff7ed, groundColor: 0x0ea5e9,
            // ~3900m perimeter -> ~52s/lap at 270km/h
            points: [
                [0, 0, 0], [450, 0, 0], [820, 4, -180], [920, 8, -500],
                [820, 4, -820], [450, 0, -1000], [0, 0, -1000], [-450, 0, -1000],
                [-820, 4, -820], [-920, 8, -500], [-820, 4, -180], [-450, 0, 0]
            ]
        },
        circuit: {
            id: 'circuit', name: 'RIDGE GRAND CIRCUIT', laps: CONFIG.courses.circuit.laps, closed: true, prizeMult: CONFIG.courses.circuit.prizeMult,
            roadWidth: CONFIG.courses.circuit.roadWidth, sky: 0xea580c, fog: 0x9a3412, fogDensity: CONFIG.courses.circuit.fogDensity,
            sunColor: 0xffb380, groundColor: 0x2d3a2e,
            // ~4100m technical circuit with S-curves, hairpin, chicane
            points: [
                [0, 0, 0], [500, 0, 0], [880, 6, -120], [1020, 12, -420],
                [760, 14, -660], [420, 8, -520], [180, 4, -760], [320, 10, -1120],
                [-120, 16, -1300], [-620, 12, -1160], [-880, 6, -820],
                [-680, 2, -460], [-820, 0, -160], [-460, 0, 0]
            ]
        },
        touge: {
            id: 'touge', name: 'MIDNIGHT TOUGE PASS', laps: 1, closed: false, prizeMult: CONFIG.courses.touge.prizeMult,
            roadWidth: CONFIG.courses.touge.roadWidth, sky: 0x090d1f, fog: 0x0b1126, fogDensity: CONFIG.courses.touge.fogDensity,
            sunColor: 0x93c5fd, groundColor: 0x111a14,
            // ~8.4km downhill mountain pass (~3min)
            points: genTouge('160 -70/60 160 60/95 40 45/150 220 -150/30 40 90/55 -70/60 220 110/42 -70/60 40 176/27 70 -176/27 110/42 70 -176/27 160 110/42 220 -80/70 70 80/70 -80/70 100 150/30 -180/24 40 -90/55 220 70/60 70 -80/70 40 70/60 220 -45/150 40 -150/30 100 176/27 220 90/55 220 -60/95 70 60/95 100 -176/27 220 45/150 220 -80/70 100 180/24 -45/150 220 80/70 160 -60/95 220 -80/70 220 90/55 70 -150/30 70 -110/42 150/30 -45/150 220 80/70')
        }
    };

    function createDefaultSave() {
        const upgrades = {};
        const colors = {};
        CAR_DB.forEach(c => {
            upgrades[c.id] = { engine: 1, chassis: 1, tires: 1 };
            colors[c.id] = c.defaultColor;
        });
        return {
            credits: CONFIG.game.startCredits, diff: CONFIG.game.defaultDifficulty, cc: CONFIG.game.defaultCC, laps: CONFIG.game.defaultLaps, rev: false,
            owned: ['sports'],
            selectedCar: 'sports',
            upgrades,
            colors,
            bestTimes: { oval: null, circuit: null, touge: null },
            glow: {}
        };
    }

    let saveData = createDefaultSave();
    function loadSave() {
        try {
            const raw = localStorage.getItem(SAVE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                const d = createDefaultSave();
                saveData = { ...d, ...parsed };
                ['upgrades', 'colors', 'bestTimes', 'glow'].forEach(k => { saveData[k] = { ...d[k], ...(parsed[k] || {}) }; });
                saveData.version = 3;
            }
        } catch (e) {}
    }
    function writeSave() {
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(saveData)); } catch (e) { window.xToast && xToast('⚠ 保存に失敗しました（容量不足/プライベートモード）'); }
    }
    loadSave();

    // =========================================================================
    // 2. WEB AUDIO API ENGINE (RPM SYNTH, TIRE SCREECH, SFX, SYNTH BGM)
    // =========================================================================
    class RacingAudio {
        constructor() {
            this.ctx = null;
            this.enabled = true;
            this.engineOsc = null;
            this.engineGain = null;
            this.screechGain = null;
            this.bgmInterval = null;
            this.bgmStep = 0;
        }
        init() {
            try {
                if (!this.ctx) {
                    const AC = window.AudioContext || window.webkitAudioContext;
                    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = CONFIG.audio.master; this.master.connect(this.ctx.destination);
                }
                if (this.ctx.state === 'suspended') this.ctx.resume();
                if (!this.engineOsc) this.setupContinuousNodes();
            } catch (e) {}
        }
        setupContinuousNodes() {
            // Engine Sawtooth + Lowpass
            this.engineOsc = this.ctx.createOscillator();
            this.engineOsc.type = 'sawtooth';
            const flt = this.ctx.createBiquadFilter();
            flt.type = 'lowpass'; flt.frequency.value = 600;
            this.engineGain = this.ctx.createGain();
            this.engineGain.gain.value = 0;
            this.engineOsc.connect(flt);
            flt.connect(this.engineGain);
            this.engineGain.connect(this.master);
            this.engineOsc.start();

            // Tire Screech (Filtered Noise)
            const buf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
            const d = buf.getChannelData(0);
            for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            const noise = this.ctx.createBufferSource();
            noise.buffer = buf; noise.loop = true;
            const bp = this.ctx.createBiquadFilter();
            bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 6;
            this.screechGain = this.ctx.createGain();
            this.screechGain.gain.value = 0;
            noise.connect(bp); bp.connect(this.screechGain);
            this.screechGain.connect(this.master);
            noise.start();
        }
        updateEngine(rpmRatio, drifting, active) {
            if (!this.ctx || !this.engineGain) return;
            const now = this.ctx.currentTime;
            if (!this.enabled || !active) {
                this.engineGain.gain.setTargetAtTime(0, now, 0.08);
                this.screechGain.gain.setTargetAtTime(0, now, 0.06);
                return;
            }
            const freq = 58 + rpmRatio * 185;
            this.engineOsc.frequency.setTargetAtTime(freq, now, 0.04);
            this.engineGain.gain.setTargetAtTime((0.055 + rpmRatio * 0.04) * CONFIG.audio.engine, now, 0.06);
            this.screechGain.gain.setTargetAtTime(drifting ? 0.075 * CONFIG.audio.screech : 0, now, 0.05);
        }
        beep(freq, dur = 0.14, type = 'square', vol = 0.12) {
            if (!this.enabled || !this.ctx) return;
            const now = this.ctx.currentTime;
            const o = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            o.type = type; o.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(vol, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + dur);
            o.connect(g); g.connect(this.master);
            o.start(now); o.stop(now + dur);
        }
        crash() {
            this.beep(95, 0.22, 'sawtooth', 0.18);
        }
        startBGM() {
            if (this.bgmInterval) return;
            const bassNotes = [110, 110, 146.8, 130.8, 110, 110, 164.8, 146.8];
            const leadNotes = [440, 0, 523.2, 587.3, 659.2, 0, 587.3, 523.2];
            this.bgmInterval = setInterval(() => {
                if (!this.enabled || !this.ctx || appState !== 'RACE') return;
                const b = bassNotes[this.bgmStep % bassNotes.length];
                const l = leadNotes[this.bgmStep % leadNotes.length];
                this.beep(b, 0.13, 'sawtooth', 0.045 * CONFIG.audio.raceBgm);
                if (l > 0 && this.bgmStep % 2 === 0) this.beep(l, 0.11, 'triangle', 0.035 * CONFIG.audio.raceBgm);
                this.bgmStep++;
            }, 155);
        }
    }
    const audio = new RacingAudio();
    const music = new TitleMusic(audio);
    ['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => audio.init(), { once: true }));

    // =========================================================================
    // 3. THREE.JS SCENE & PROCEDURAL HIGH-POLY 6 CAR BUILDER
    // =========================================================================
    const container = document.getElementById('canvasContainer');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, 1800);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);
    const speedFx = document.createElement('canvas'); speedFx.width = 320; speedFx.height = 180;
    speedFx.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:5;pointer-events:none';
    document.body.appendChild(speedFx);
    const _sfx = speedFx.getContext('2d'); let _sfLv = 0;
    function drawSpeedFx(lv, t) {
        if (lv < 0.03) { if (_sfLv >= 0.03) _sfx.clearRect(0, 0, 320, 180); _sfLv = lv; return; }
        _sfLv = lv; _sfx.clearRect(0, 0, 320, 180); _sfx.strokeStyle = 'rgba(255,255,255,' + Math.min(0.7, lv * 1.2) + ')'; _sfx.lineWidth = 1; _sfx.beginPath();
        for (let k = 0; k < 36; k++) { const a = k * 2.399963, f = (k * 0.618 + t * 1.6) % 1, r0 = 70 + f * 110, r1 = r0 + 14 + lv * 50; _sfx.moveTo(160 + Math.cos(a) * r0 * 1.7, 90 + Math.sin(a) * r0); _sfx.lineTo(160 + Math.cos(a) * r1 * 1.7, 90 + Math.sin(a) * r1); }
        _sfx.stroke();
    }

    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 0.8);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xffffff, 1.35);
    sunLight.position.set(80, 140, 60);
    sunLight.castShadow = true;
    const _touch = 'ontouchstart' in window; sunLight.shadow.mapSize.set(CONFIG.graphics.shadowMap, CONFIG.graphics.shadowMap);
    const _sc = sunLight.shadow.camera; _sc.left = _sc.bottom = -CONFIG.graphics.shadowRange; _sc.right = _sc.top = CONFIG.graphics.shadowRange; _sc.near = 10; _sc.far = 400; _sc.updateProjectionMatrix(); sunLight.shadow.bias = -0.0005;
    const SUN_OFF = new THREE.Vector3(80, 140, 60);
    scene.add(sunLight, sunLight.target);
    let ENV = null; // 環境マップは無効化(塗装が黒くなる不具合の回避)
    let envK = 1, carLite = false;

    const showroomGroup = new THREE.Group();
    scene.add(showroomGroup);
    const _im = (...a) => { const m = new THREE.InstancedMesh(...a); m.frustumCulled = false; return m; };
    const raceGroup = new THREE.Group();
    scene.add(raceGroup);

    // Build High-Poly Procedural Car (ExtrudeGeometry beveled body + Multi-spoke wheels + Details)
    function createHighPolyCar(carId, colorHex) {
        const root = new THREE.Group();
        const bodyTilt = new THREE.Group(); // For roll & pitch
        root.add(bodyTilt);

        const paintMat = new THREE.MeshPhysicalMaterial({
            color: colorHex, metalness: 0.45, roughness: 0.18,
            clearcoat: 1.0, clearcoatRoughness: 0.08
        });
        const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55, metalness: 0.35 });
        const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15, metalness: 0.92 });
        const glassMat = new THREE.MeshPhysicalMaterial({
            color: 0x0f172a, metalness: 0.2, roughness: 0.05, clearcoat: 1.0, transparent: true, opacity: 0.85
        });
        const headLightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xe0f2fe, emissiveIntensity: 2.2 });
        const tailLightMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0xef4444, emissiveIntensity: 1.2 });
        const caliperMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });
        const lite = carLite;
        

        // Helper: Extrude side profile along X axis
        const extrudeProfile = (pts, width, bevel = 0.12, rad = 0.16) => {
            const shape = new THREE.Shape(), n = pts.length;
            const L = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
            const mid = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
            for (let i = 0; i < n; i++) { // filleted corners -> smooth silhouette
                const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
                const sp = mid(p, a, Math.min(0.5, rad / L(p, a))), ep = mid(p, b, Math.min(0.5, rad / L(p, b)));
                if (i) shape.lineTo(sp[0], sp[1]); else shape.moveTo(sp[0], sp[1]);
                shape.quadraticCurveTo(p[0], p[1], ep[0], ep[1]);
            }
            shape.closePath();
            const geo = new THREE.ExtrudeGeometry(shape, {
                depth: width, bevelEnabled: true, curveSegments: 8,
                bevelSegments: 4, steps: 1, bevelSize: bevel, bevelThickness: bevel
            });
            geo.translate(0, 0, -width / 2);
            geo.rotateY(-Math.PI / 2); // Align profile Z forward
            return geo;
        };

        // Helper: High-detail Multi-spoke Wheel with Brake Disc & Red Caliper
        const wheels = [];
        const frontPivots = [];
        const addWheel = (x, y, z, r, w, isFront) => {
            const pivot = new THREE.Group();
            pivot.position.set(x, y, z);
            const wheelGrp = new THREE.Group();

            // Tire
            const tire = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 24), darkTrimMat);
            tire.rotation.z = Math.PI / 2; tire.castShadow = true;
            wheelGrp.add(tire);

            // Alloy Rim
            const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.66, r * 0.66, w + 0.02, 20), chromeMat);
            rim.rotation.z = Math.PI / 2;
            wheelGrp.add(rim);

            // 5 Spokes
            const nSp = lite ? 2 : 6; for (let i = 0; i < nSp; i++) {
                const sp = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, r * 1.15, 0.045), chromeMat);
                sp.rotation.x = (i / nSp) * Math.PI;
                wheelGrp.add(sp);
            }
            if (!lite) [-1, 1].forEach(sd => { const lip = new THREE.Mesh(new THREE.TorusGeometry(r * 0.66, 0.025, 8, 28), chromeMat); lip.rotation.y = Math.PI / 2; lip.position.x = sd * w / 2; wheelGrp.add(lip); });
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.15, r * 0.15, w + 0.06, 12), chromeMat); hub.rotation.z = Math.PI / 2; wheelGrp.add(hub);
            // Brake Disc & Caliper
            const disc = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 }));
            disc.rotation.z = Math.PI / 2;
            disc.position.x = x > 0 ? -w * 0.25 : w * 0.25;
            wheelGrp.add(disc);

            const cal = new THREE.Mesh(new THREE.BoxGeometry(0.09, r * 0.38, r * 0.24), caliperMat);
            cal.position.set(x > 0 ? -w * 0.25 : w * 0.25, r * 0.25, -r * 0.22);
            pivot.add(cal);

            pivot.add(wheelGrp);
            root.add(pivot);
            wheels.push(wheelGrp);
            if (isFront) frontPivots.push(pivot);
        };

        const wellMat = new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.9 });
        const plateMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
        const bx = (w, h, d, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.x = rx; bodyTilt.add(o); return o; };

        if (carId === 'f1') {
            // ===== F1 OPEN-WHEEL FORMULA CAR =====
            // Monocoque + Sharp Nose
            const noseGeo = extrudeProfile([
                [-2.3, 0.28], [0.8, 0.25], [2.45, 0.26], [2.4, 0.42],
                [0.6, 0.68], [-0.4, 0.92], [-1.5, 0.88], [-2.25, 0.55]
            ], 0.62, 0.08);
            const nose = new THREE.Mesh(noseGeo, paintMat);
            nose.castShadow = true; bodyTilt.add(nose);

            // Sidepods
            const podGeo = new THREE.BoxGeometry(0.55, 0.42, 1.85);
            const podL = new THREE.Mesh(podGeo, paintMat); podL.position.set(-0.62, 0.44, -0.35);
            const podR = new THREE.Mesh(podGeo, paintMat); podR.position.set(0.62, 0.44, -0.35);
            bodyTilt.add(podL, podR);

            // Multi-tier Front Wing
            const fw1 = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.06, 0.48), paintMat); fw1.position.set(0, 0.22, 2.35);
            const fw2 = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.05, 0.28), darkTrimMat); fw2.position.set(0, 0.30, 2.25); fw2.rotation.x = 0.22;
            bodyTilt.add(fw1, fw2);

            // Rear Wing + Endplates
            const rw = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.08, 0.48), darkTrimMat); rw.position.set(0, 1.12, -2.2); rw.rotation.x = 0.18;
            const epGeo = new THREE.BoxGeometry(0.06, 0.68, 0.55);
            const epL = new THREE.Mesh(epGeo, paintMat); epL.position.set(-0.88, 0.86, -2.2);
            const epR = new THREE.Mesh(epGeo, paintMat); epR.position.set(0.88, 0.86, -2.2);
            bodyTilt.add(rw, epL, epR);

            // Driver Helmet & HALO Protection Bar
            const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 16), chromeMat);
            helmet.position.set(0, 0.84, -0.15);
            const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 10, 20, Math.PI), darkTrimMat);
            halo.rotation.x = Math.PI / 2; halo.position.set(0, 0.94, -0.05);
            bodyTilt.add(helmet, halo);

            // Rear Rain Light
            const rl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.08), tailLightMat);
            rl.position.set(0, 0.46, -2.35);
            bodyTilt.add(rl);

            // ---- F1 detail pass ----
            bx(0.9, 0.05, 3.6, darkTrimMat, 0, 0.2, 0.1); bx(0.5, 0.12, 0.6, darkTrimMat, 0, 0.3, -2.3, 0.25);
            bx(0.28, 0.32, 0.5, darkTrimMat, 0, 1.05, -0.6);
            [-1, 1].forEach(sd => {
                bx(0.04, 0.4, 0.58, paintMat, sd * 1.07, 0.34, 2.35); bx(0.03, 0.35, 0.7, darkTrimMat, sd * 0.4, 0.38, 0.9);
                bx(0.5, 0.22, 0.04, darkTrimMat, sd * 0.62, 0.5, 0.62);
                [1.55, 1.75, -1.55, -1.75].forEach(z => { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.8, 6), darkTrimMat); a.rotation.z = Math.PI / 2; a.position.set(sd * 0.7, 0.45, z); bodyTilt.add(a); });
            });
            // Wide Slick Tires
            addWheel(-1.05, 0.40, 1.65, 0.40, 0.42, true);
            addWheel(1.05, 0.40, 1.65, 0.40, 0.42, true);
            addWheel(-1.08, 0.43, -1.65, 0.43, 0.52, false);
            addWheel(1.08, 0.43, -1.65, 0.43, 0.52, false);
        } else {
            // ===== 5 CLOSED-BODY VEHICLES (Distinct Silhouettes) =====
            let prof, cabinProf, width = 1.85, wheelZ = [1.42, -1.42], wheelR = 0.39;
            if (carId === 'sports') {
                width = 1.92;
                prof = [[-2.25, 0.28], [2.25, 0.26], [2.30, 0.54], [1.45, 0.78], [0.4, 0.84], [-1.7, 0.86], [-2.28, 0.72]];
                cabinProf = [[-1.35, 0.82], [0.85, 0.80], [0.25, 1.24], [-0.75, 1.22]];
            } else if (carId === 'sedan') {
                width = 1.84;
                prof = [[-2.32, 0.30], [2.32, 0.30], [2.35, 0.64], [1.4, 0.86], [-1.8, 0.88], [-2.35, 0.76]];
                cabinProf = [[-1.35, 0.84], [1.05, 0.84], [0.55, 1.38], [-0.85, 1.38]];
            } else if (carId === 'wagon') {
                width = 1.84;
                prof = [[-2.38, 0.30], [2.32, 0.30], [2.35, 0.64], [1.4, 0.86], [-2.15, 0.90], [-2.40, 0.76]];
                cabinProf = [[-2.18, 0.86], [1.05, 0.84], [0.55, 1.40], [-1.88, 1.38]];
            } else if (carId === 'minivan') {
                width = 1.92; wheelR = 0.41;
                prof = [[-2.35, 0.34], [2.30, 0.34], [2.34, 0.92], [1.55, 1.08], [-2.32, 1.05]];
                cabinProf = [[-2.28, 0.98], [1.55, 1.00], [1.05, 1.84], [-2.12, 1.82]];
            } else { // Commercial Van (HiAce style)
                width = 1.82; wheelZ = [1.52, -1.38]; wheelR = 0.38;
                prof = [[-2.38, 0.34], [2.25, 0.34], [2.30, 1.05], [-2.38, 1.05]];
                cabinProf = [[-2.32, 1.00], [2.20, 1.00], [1.85, 1.92], [-2.22, 1.92]];
            }

            const lowerBody = new THREE.Mesh(extrudeProfile(prof, width, 0.11, 0.24), paintMat);
            lowerBody.castShadow = true; lowerBody.receiveShadow = true;
            bodyTilt.add(lowerBody);

            const cabin = new THREE.Mesh(extrudeProfile(cabinProf, width * 0.82, 0.08, 0.4), glassMat);
            cabin.castShadow = true;
            bodyTilt.add(cabin);

            // Roof Cap in Paint Color
            cabin.updateMatrixWorld(true); const cbox = new THREE.Box3().setFromObject(cabin);
            const roofH = cbox.max.y + 0.025; // sits on top of the bevelled glass
            const roofLen = carId === 'sports' ? 1.15 : carId === 'sedan' ? 1.45 : carId === 'wagon' ? 2.45 : carId === 'minivan' ? 3.15 : 3.95;
            const roofZ = carId === 'sports' ? -0.25 : carId === 'sedan' ? -0.15 : carId === 'wagon' ? -0.65 : carId === 'minivan' ? -0.55 : -0.18;
            const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(Math.max(width * 0.78, (cbox.max.x - cbox.min.x) * 0.88), 0.07, roofLen), paintMat);
            roofMesh.position.set(0, roofH, roofZ);
            bodyTilt.add(roofMesh);

            // Front Grille & Bumpers
            const grilleH = carId === 'minivan' ? 0.52 : 0.24;
            const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.65, grilleH, 0.1), darkTrimMat);
            grille.position.set(0, 0.52, 2.38);
            bodyTilt.add(grille);

            // Commercial Van Black Bumpers + Roof Carrier + Side Stripes
            if (carId === 'van') {
                const fBump = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.34, 0.22), darkTrimMat);
                fBump.position.set(0, 0.42, 2.34);
                const rBump = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.34, 0.22), darkTrimMat);
                rBump.position.set(0, 0.42, -2.42);
                const rack = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.1, 3.2), darkTrimMat);
                rack.position.set(0, 2.08, -0.2);
                const stripeL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 4.1), new THREE.MeshStandardMaterial({ color: 0x0284c7 }));
                stripeL.position.set(-width / 2 - 0.1, 0.72, -0.05);
                const stripeR = stripeL.clone(); stripeR.position.x = width / 2 + 0.1;
                bodyTilt.add(fBump, rBump, rack, stripeL, stripeR);
            }

            // Wagon Roof Rails
            if (carId === 'wagon') {
                const railGeo = new THREE.BoxGeometry(0.06, 0.08, 2.2);
                const rl = new THREE.Mesh(railGeo, chromeMat); rl.position.set(-0.66, 1.50, -0.65);
                const rr = new THREE.Mesh(railGeo, chromeMat); rr.position.set(0.66, 1.50, -0.65);
                bodyTilt.add(rl, rr);
            }

            // Sports Car Large Rear Wing & Dual Exhaust
            if (carId === 'sports') {
                const wing = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.07, 0.36), darkTrimMat);
                wing.position.set(0, 1.24, -2.18); wing.rotation.x = 0.12;
                const stL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.24), darkTrimMat); stL.position.set(-0.68, 1.02, -2.15);
                const stR = stL.clone(); stR.position.x = 0.68;
                bodyTilt.add(wing, stL, stR);
            }

            // Side Mirrors
            const mirGeo = new THREE.BoxGeometry(0.24, 0.12, 0.18);
            const mL = new THREE.Mesh(mirGeo, paintMat); mL.position.set(-width / 2 - 0.12, 0.96, 0.78);
            const mR = new THREE.Mesh(mirGeo, paintMat); mR.position.set(width / 2 + 0.12, 0.96, 0.78);
            bodyTilt.add(mL, mR);

            // LED Headlights & Taillights
            const hlGeo = new THREE.BoxGeometry(0.42, 0.14, 0.12);
            const hlL = new THREE.Mesh(hlGeo, headLightMat); hlL.position.set(-width * 0.34, 0.64, 2.34);
            const hlR = new THREE.Mesh(hlGeo, headLightMat); hlR.position.set(width * 0.34, 0.64, 2.34);
            const tlGeo = new THREE.BoxGeometry(0.52, 0.16, 0.14);
            const tlZ = Math.min(...prof.map(p => p[0])) - 0.14, tlY = prof[prof.length - 1][1] - 0.13; // outside the bevelled rear face
            const tlL = new THREE.Mesh(tlGeo, tailLightMat); tlL.position.set(-width * 0.32, tlY, tlZ);
            const tlR = new THREE.Mesh(tlGeo, tailLightMat); tlR.position.set(width * 0.32, tlY, tlZ);
            bodyTilt.add(hlL, hlR, tlL, tlR);

            // Dual Mufflers
            const exhGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.3, 12);
            const exL = new THREE.Mesh(exhGeo, chromeMat); exL.rotation.x = Math.PI / 2; exL.position.set(-0.55, 0.32, -2.42);
            const exR = exL.clone(); exR.position.x = 0.55;
            bodyTilt.add(exL, exR);

            // ---- detail pass ----
            if (!lite) {
            const sx = width / 2 + 0.12, czs = cabinProf.map(p => p[0]), cMin = Math.min(...czs), cMax = Math.max(...czs), cM = (cMin + cMax) / 2;
            const px = width * 0.41 + 0.07;
            [-1, 1].forEach(sd => {
                wheelZ.forEach(z => { const wl = new THREE.Mesh(new THREE.CylinderGeometry(wheelR + 0.07, wheelR + 0.07, 0.3, 24), wellMat); wl.rotation.z = Math.PI / 2; wl.position.set(sd * (width / 2 + 0.02), wheelR, z); bodyTilt.add(wl); });
                bx(0.05, 0.1, 2.7, darkTrimMat, sd * sx, 0.32, 0);
                bx(0.05, roofH - 0.86, 0.08, paintMat, sd * px, (roofH + 0.86) / 2, cM);
                bx(0.03, 0.03, cMax - cMin, chromeMat, sd * px, 0.88, cM);
                bx(0.02, 0.42, 0.015, darkTrimMat, sd * sx, 0.62, cM + 0.6);
                bx(0.02, 0.42, 0.015, darkTrimMat, sd * sx, 0.62, cM - 0.6);
                bx(0.05, 0.03, 0.2, chromeMat, sd * sx, 0.8, cM - 0.35);
                const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16), chromeMat); lens.rotation.x = Math.PI / 2; lens.position.set(sd * width * 0.34, 0.64, 2.41); bodyTilt.add(lens);
                bx(0.16, 0.07, 0.04, headLightMat, sd * width * 0.2, 0.42, 2.41);
            });
            bx(width * 0.9, 0.08, 4.4, darkTrimMat, 0, 0.24, 0);
            bx(width * 0.7, 0.1, 0.06, darkTrimMat, 0, 0.4, 2.41);
            bx(0.5, 0.13, 0.03, plateMat, 0, 0.5, 2.43); bx(0.5, 0.13, 0.03, plateMat, 0, 0.5, -2.44);
            if (carId === 'sports') {
                bx(width * 0.92, 0.04, 0.36, darkTrimMat, 0, 0.27, 2.4); bx(width * 0.7, 0.18, 0.5, darkTrimMat, 0, 0.33, -2.3);
                bx(0.5, 0.02, 0.55, darkTrimMat, -0.42, 0.815, 1.0); bx(0.5, 0.02, 0.55, darkTrimMat, 0.42, 0.815, 1.0);
            }
            }
            // Wheels
            const wx = width * 0.52;
            addWheel(-wx, wheelR, wheelZ[0], wheelR, 0.28, true);
            addWheel(wx, wheelR, wheelZ[0], wheelR, 0.28, true);
            addWheel(-wx, wheelR, wheelZ[1], wheelR, 0.30, false);
            addWheel(wx, wheelR, wheelZ[1], wheelR, 0.30, false);
        }

        // Turbo Flame Cones (hidden unless boosting)
        const flameMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9 });
        const flameL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 8), flameMat);
        flameL.rotation.x = -Math.PI / 2; flameL.position.set(-0.45, 0.34, -2.85); flameL.visible = false;
        const flameR = flameL.clone(); flameR.position.x = 0.45;
        bodyTilt.add(flameL, flameR);

        return { root, bodyTilt, wheels, frontPivots, tailLightMat, flames: [flameL, flameR] };
    }

    // =========================================================================
    // 4. SHOWROOM / TITLE TURNTABLE
    // =========================================================================
    let showroomCar = null, showroomKey = '';
    function disposeTree(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); }); while (g.children.length) g.remove(g.children[0]); }
    let showroomAngle = 0.6;
    let isDraggingShowroom = false;
    let dragStartX = 0;

    function buildShowroomScene(carId) {
        envK = 0.8;
        scene.background = new THREE.Color(0x070b16);
        scene.fog = new THREE.FogExp2(0x070b16, 0.025);
        const _k = carId + '|' + saveData.colors[carId] + '|' + saveData.glow[carId];
        if (showroomCar && showroomKey === _k && showroomGroup.children.length) return;
        showroomKey = _k; disposeTree(showroomGroup);

        // Turntable Disc
        const disc = new THREE.Mesh(
            new THREE.CylinderGeometry(4.2, 4.5, 0.28, 48),
            new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.7, roughness: 0.25 })
        );
        disc.position.y = -0.14; disc.receiveShadow = true;
        const neonRing = new THREE.Mesh(
            new THREE.TorusGeometry(4.25, 0.06, 12, 64),
            new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
        );
        neonRing.rotation.x = Math.PI / 2; neonRing.position.y = 0.02;
        showroomGroup.add(disc, neonRing);

        // Floor Grid
        const grid = new THREE.GridHelper(60, 40, 0x1e3a8a, 0x0f172a);
        grid.position.y = -0.28;
        showroomGroup.add(grid);

        const col = saveData.colors[carId] || CAR_DB.find(c => c.id === carId).defaultColor;
        showroomCar = createHighPolyCar(carId, col, saveData.glow[carId]);
        showroomCar.root.rotation.y = showroomAngle;
        showroomGroup.add(showroomCar.root);
    }

    container.addEventListener('mousedown', (e) => {
        if (appState === 'DEALER' || appState === 'TITLE') {
            isDraggingShowroom = true; dragStartX = e.clientX;
        }
    });
    window.addEventListener('mousemove', (e) => {
        if (isDraggingShowroom && showroomCar) {
            showroomAngle += (e.clientX - dragStartX) * 0.01;
            dragStartX = e.clientX;
        }
    });
    window.addEventListener('mouseup', () => { isDraggingShowroom = false; });

    // =========================================================================
    // 5. PROCEDURAL 3D TRACK GENERATOR (CatmullRomCurve3 + Asphalt Canvas Texture)
    // =========================================================================
    function createRoadTexture() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const g = c.getContext('2d');
        g.fillStyle = '#262b33'; g.fillRect(0, 0, 512, 512);
        // Subtle asphalt grain
        for (let i = 0; i < 4500; i++) {
            const v = 30 + Math.random() * 28;
            g.fillStyle = `rgb(${v},${v},${v + 4})`;
            g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
        }
        // Red/White Curbs on edges
        for (let y = 0; y < 512; y += 64) {
            g.fillStyle = (y / 64) % 2 === 0 ? '#dc2626' : '#f8fafc';
            g.fillRect(0, y, 22, 64);
            g.fillRect(490, y, 22, 64);
        }
        // Side White Lines
        g.fillStyle = '#e2e8f0';
        g.fillRect(28, 0, 8, 512);
        g.fillRect(476, 0, 8, 512);
        // Dashed Center Line
        g.fillStyle = '#fbbf24';
        for (let y = 16; y < 512; y += 128) g.fillRect(251, y, 10, 64);

        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        return tex;
    }
    const roadTex = createRoadTexture();

    let activeCourse = null;
    let trackCurve = null;
    let trackLength = 1000;
    let trackSamples = []; // Precomputed points, tangents, rights, curvatures

    function buildTrack(courseId) {
        raceGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
        while (raceGroup.children.length > 0) raceGroup.remove(raceGroup.children[0]);
        const c = COURSES[courseId];
        activeCourse = c; envK = c.sky === 0x090d1f ? 0.35 : 1;

        scene.background = new THREE.Color(c.sky);
        scene.fog = new THREE.FogExp2(c.fog, c.fogDensity);
        sunLight.color.setHex(c.sunColor);

        const pts = c.points.map(p => new THREE.Vector3(p[0], p[1], p[2]));
        trackCurve = new THREE.CatmullRomCurve3(pts, c.closed, 'catmullrom', 0.5);
        trackLength = trackCurve.getLength();

        const segs = c.closed ? 480 : 620;
        trackSamples = [];
        const up = new THREE.Vector3(0, 1, 0);

        for (let i = 0; i <= segs; i++) {
            const u = i / segs;
            const pos = trackCurve.getPointAt(u);
            const tan = trackCurve.getTangentAt(u).normalize();
            const right = new THREE.Vector3().crossVectors(tan, up).normalize();
            trackSamples.push({ u, s: u * trackLength, pos, tan, right, curve: 0 });
        }
        // Signed curvature (heading change per metre, track-length independent)
        const ds = trackLength / segs, K = Math.max(1, Math.round(16 / ds));
        for (let i = 0; i <= segs; i++) {
            const ia = c.closed ? (i - K + segs) % segs : Math.max(0, i - K);
            const ib = c.closed ? (i + K) % segs : Math.min(segs, i + K);
            const p = trackSamples[ia].tan, n = trackSamples[ib].tan;
            const span = c.closed ? 2 * K * ds : Math.max(1, (ib - ia) * ds);
            trackSamples[i].curve = (p.z * n.x - p.x * n.z) / span;
        }

        // Build Road Ribbon Geometry
        const halfW = c.roadWidth / 2;
        const positions = [];
        const uvs = [];
        const indices = [];
        const wallPosL = [], wallPosR = [], wallIdx = [];

        for (let i = 0; i <= segs; i++) {
            const smp = trackSamples[i];
            const L = smp.pos.clone().addScaledVector(smp.right, -halfW);
            const R = smp.pos.clone().addScaledVector(smp.right, halfW);
            positions.push(L.x, L.y + 0.05, L.z, R.x, R.y + 0.05, R.z);
            const vCoord = (smp.s / 18);
            uvs.push(0, vCoord, 1, vCoord);

            // Guardrails
            const wL = smp.pos.clone().addScaledVector(smp.right, -halfW - 0.6);
            const wR = smp.pos.clone().addScaledVector(smp.right, halfW + 0.6);
            wallPosL.push(wL.x, wL.y, wL.z, wL.x, wL.y + 1.25, wL.z);
            wallPosR.push(wR.x, wR.y, wR.z, wR.x, wR.y + 1.25, wR.z);

            if (i < segs) {
                const a = i * 2, b = i * 2 + 1, cIdx = (i + 1) * 2, d = (i + 1) * 2 + 1;
                indices.push(a, b, cIdx, b, d, cIdx);
                wallIdx.push(a, cIdx, b, b, cIdx, d);
            }
        }

        const roadGeo = new THREE.BufferGeometry();
        roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        roadGeo.setIndex(indices);
        roadGeo.computeVertexNormals();
        const roadMesh = new THREE.Mesh(roadGeo, new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.78 }));
        roadMesh.receiveShadow = true;
        raceGroup.add(roadMesh);

        // Guardrail Meshes
        const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.5, roughness: 0.4, side: THREE.DoubleSide });
        const mkRail = (arr) => {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
            g.setIndex(wallIdx); g.computeVertexNormals();
            return new THREE.Mesh(g, railMat);
        };
        raceGroup.add(mkRail(wallPosL), mkRail(wallPosR));

        // Base Terrain / Ocean Plane
        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(9000, 9000),
            new THREE.MeshStandardMaterial({ color: c.groundColor, roughness: 0.9 })
        );
        ground.rotation.x = -Math.PI / 2; ground.position.y = -4;
        raceGroup.add(ground);

        // Start / Goal Arch
        const addArch = (smp, col) => {
            const arch = new THREE.Group();
            const pMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5 });
            const pL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.5, 1.4), pMat); pL.position.set(-halfW - 1, 4.75, 0);
            const pR = pL.clone(); pR.position.x = halfW + 1;
            const top = new THREE.Mesh(new THREE.BoxGeometry(c.roadWidth + 3.6, 2.2, 1.8), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.4 }));
            top.position.set(0, 9.2, 0);
            arch.add(pL, pR, top);
            arch.position.copy(smp.pos);
            arch.lookAt(smp.pos.clone().add(smp.tan));
            raceGroup.add(arch);
        };
        addArch(trackSamples[0], 0x0284c7);
        if (!c.closed) addArch(trackSamples[segs - 2], 0xef4444);

        // Embankment: terrain skirt that follows the road height (no more floating roads)
        const bid = courseId.replace(/_r$/, ''), SL = 0.4, isOval = bid === 'oval', isTouge = bid === 'touge';
        {
            const P = [], I = [], W = halfW + 2.6, FAR = halfW + 80;
            trackSamples.forEach((sm, i) => {
                [-FAR, -W, W, FAR].forEach((d, k) => {
                    P.push(sm.pos.x + sm.right.x * d, sm.pos.y - 0.15 - (k % 3 === 0 ? SL * (FAR - W) : 0), sm.pos.z + sm.right.z * d);
                });
                if (i < segs) for (let q = 0; q < 3; q++) { const a = i * 4 + q; I.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
            });
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
            raceGroup.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: isOval ? 0xd6c08a : c.groundColor, roughness: 0.95, side: THREE.DoubleSide })));
        }

        // Scenery: instanced trees, per-course props, tunnel
        const treeMat = new THREE.MeshStandardMaterial({ color: isOval ? 0x16a34a : 0x14532d, flatShading: true });
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f });
        const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const chevronMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
        const trunkGeo = new THREE.CylinderGeometry(0.35, 0.55, 4.5, 6);
        const crownGeo = isOval ? new THREE.IcosahedronGeometry(2.6, 0).scale(1, 0.55, 1) : new THREE.ConeGeometry(2.8, 5.5, 7);
        const poleGeo = new THREE.CylinderGeometry(0.15, 0.2, 7, 6), bulbGeo = new THREE.SphereGeometry(0.45, 8, 8);
        const signGeo = new THREE.BoxGeometry(2.2, 1.4, 0.2), boardGeo = new THREE.BoxGeometry(10, 3.5, 0.3);
        const adCols = [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b];
        const inTunnel = i => isTouge && i >= 250 && i < 320;
        const dummy = new THREE.Object3D(), trees = [];

        for (let i = 4; i < segs; i += 6) {
            const smp = trackSamples[i];
            const side = (i % 12 === 0) ? 1 : -1;
            const d = halfW + 6 + (i % 5) * 2;
            if (!inTunnel(i)) trees.push(smp.pos.clone().addScaledVector(smp.right, side * d).setY(smp.pos.y - SL * (d - halfW - 2.6)));
            if (isTouge && !inTunnel(i)) {
                if (i % 12 === 0) {
                    const pole = new THREE.Mesh(poleGeo, new THREE.MeshStandardMaterial({ color: 0xcbd5e1 }));
                    pole.position.copy(smp.pos).addScaledVector(smp.right, side * (halfW + 1.5)); pole.position.y += 3.5;
                    const bulb = new THREE.Mesh(bulbGeo, lampMat);
                    bulb.position.set(pole.position.x, pole.position.y + 3.5, pole.position.z);
                    raceGroup.add(pole, bulb);
                }
                if (Math.abs(smp.curve) > 0.00125) {
                    const sign = new THREE.Mesh(signGeo, chevronMat);
                    sign.position.copy(smp.pos).addScaledVector(smp.right, (smp.curve > 0 ? -1 : 1) * (halfW + 1.2)); sign.position.y += 1.6;
                    sign.lookAt(smp.pos); raceGroup.add(sign);
                }
            }
            if (bid === 'circuit' && i % 24 === 0) {
                const b = new THREE.Mesh(boardGeo, new THREE.MeshStandardMaterial({ color: adCols[(i / 24) % 4 | 0], emissive: adCols[(i / 24) % 4 | 0], emissiveIntensity: 0.6 }));
                b.position.copy(smp.pos).addScaledVector(smp.right, -side * (halfW + 5)); b.position.y += 3;
                b.lookAt(smp.pos.x, b.position.y, smp.pos.z); raceGroup.add(b);
            }
        }
        const it = _im(trunkGeo, trunkMat, trees.length), ic = _im(crownGeo, treeMat, trees.length);
        trees.forEach((p, k) => {
            dummy.position.set(p.x, p.y + 2.2, p.z); dummy.updateMatrix(); it.setMatrixAt(k, dummy.matrix);
            dummy.position.y = p.y + (isOval ? 5 : 6.5); dummy.updateMatrix(); ic.setMatrixAt(k, dummy.matrix);
        });
        raceGroup.add(it, ic);

        if (isTouge) { // concrete tunnel section
            const n = 70, cm = new THREE.MeshStandardMaterial({ color: 0x3f4650, roughness: 0.9, emissive: 0x1a2230 });
            const roof = _im(new THREE.BoxGeometry(c.roadWidth + 2.4, 0.9, 10.6), cm, n);
            const pil = _im(new THREE.BoxGeometry(0.9, 6.4, 10.6), cm, n * 2);
            for (let k = 0; k < n; k++) {
                const sm = trackSamples[250 + k];
                const put = (m, idx, pos) => { dummy.position.copy(pos); dummy.lookAt(pos.x + sm.tan.x, pos.y + sm.tan.y, pos.z + sm.tan.z); dummy.updateMatrix(); m.setMatrixAt(idx, dummy.matrix); };
                put(roof, k, sm.pos.clone().setY(sm.pos.y + 6.8));
                [-1, 1].forEach((sd, j) => put(pil, k * 2 + j, sm.pos.clone().addScaledVector(sm.right, sd * (halfW + 0.6)).setY(sm.pos.y + 3.2)));
            }
            raceGroup.add(roof, pil);
        }

        {
            const step = Math.max(1, Math.round(14 / (trackLength / segs))), pts = [];
            for (let i = 0; i < segs; i += step) { if (inTunnel(i)) continue; const sm = trackSamples[i]; [-1, 1].forEach(sd => pts.push(sm.pos.clone().addScaledVector(sm.right, sd * (halfW + 1.4)))); }
            const pm = _im(new THREE.BoxGeometry(0.22, 1.1, 0.22), new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0x334155 }), pts.length);
            dummy.quaternion.identity(); dummy.scale.set(1, 1, 1);
            pts.forEach((p, k) => { dummy.position.set(p.x, p.y + 0.55, p.z); dummy.updateMatrix(); pm.setMatrixAt(k, dummy.matrix); });
            raceGroup.add(pm);
        }
        // Grandstand near start
        if (courseId !== 'touge') {
            const stand = new THREE.Mesh(new THREE.BoxGeometry(14, 10, 65), new THREE.MeshStandardMaterial({ color: 0x334155 }));
            stand.position.copy(trackSamples[10].pos).addScaledVector(trackSamples[10].right, -halfW - 14);
            stand.position.y += 5;
            stand.lookAt(stand.position.clone().add(trackSamples[10].tan));
            raceGroup.add(stand);
        }
    }

    const _tp = Array.from({ length: 24 }, () => ({ pos: new THREE.Vector3(), tan: new THREE.Vector3(), right: new THREE.Vector3(), curve: 0 }));
    let _ti = 0;
    function sampleTrackAtS(s) {
        const cs = activeCourse.closed ? ((s % trackLength) + trackLength) % trackLength : Math.max(0, Math.min(trackLength - 0.1, s));
        const f = (cs / trackLength) * (trackSamples.length - 1), i0 = Math.floor(f), t = f - i0;
        const a = trackSamples[i0], b = trackSamples[Math.min(trackSamples.length - 1, i0 + 1)], o = _tp[_ti++ % 24];
        o.pos.copy(a.pos).lerp(b.pos, t); o.tan.copy(a.tan).lerp(b.tan, t).normalize(); o.right.copy(a.right).lerp(b.right, t).normalize();
        o.curve = a.curve * (1 - t) + b.curve * t;
        return o;
    }

    // =========================================================================
    // 6. RACE SIMULATION (PLAYER + 5 COM AI + DRIFT PHYSICS + PARTICLES)
    // =========================================================================
    let appState = 'TITLE'; // TITLE | COURSE | DEALER | RACE | PAUSE | RESULT
    let raceMode = 'COM';   // COM | TA
    let racers = [];
    let playerRacer = null;
    let countdownTimer = 0;
    let raceTime = 0;
    let lapStartTime = 0;
    let bestLapTime = Infinity;
    let cameraMode = 0; // 0: Chase, 1: Close, 2: Bumper
    let smokeParticles = [];
    let shake = 0;

    function getUpgradedStats(carId, isAI = false) {
        const base = CAR_DB.find(c => c.id === carId);
        const _pu = saveData.upgrades[saveData.selectedCar], _L = Math.max(1, Math.min(5, Math.round((_pu.engine + _pu.chassis + _pu.tires) / 3) + ((saveData.diff ?? 1) >= 2 ? 1 : 0)));
        const upg = isAI ? { engine: _L, chassis: _L, tires: _L } : saveData.upgrades[carId];
        return {
            maxSpeed: (base.baseSpeed + (upg.engine - 1) * CONFIG.upgrade.engineSpeed) / 3.6 * xCC().sp, // m/s
            accel: (base.baseAccel + (upg.engine - 1) * CONFIG.upgrade.engineAccel + (upg.chassis - 1) * CONFIG.upgrade.chassisAccel) * xCC().ac,
            ck: xCC().sp,
            grip: base.baseGrip + (upg.tires - 1) * CONFIG.upgrade.tiresGrip,
            weight: Math.max(0.6, base.baseWeight - (upg.chassis - 1) * CONFIG.upgrade.chassisWeight),
            driftBonus: base.driftBonus
        };
    }

    function startRace(courseId) {
        audio.init();
        audio.startBGM();
        buildTrack(courseId);
        showroomGroup.visible = false;
        raceGroup.visible = true;

        racers = [];
        smokeParticles = [];
        const totalRacers = raceMode === 'COM' ? 6 : raceMode === 'BTL' ? 2 : 1;
        const pool = CAR_DB.filter(c => c.id !== 'f1' || saveData.selectedCar === 'f1' || (saveData.diff ?? 1) >= 2);
        const gridSlot = raceMode === 'COM' ? Math.floor(Math.random() * Math.min(totalRacers, 4)) : 0;

        for (let i = 0; i < totalRacers; i++) {
            const isPlayer = (i === 0);
            const carId = (isPlayer || raceMode === 'BTL') ? saveData.selectedCar : pool[(i * 7 + 1) % pool.length].id;
            const col = isPlayer ? saveData.colors[carId] : PAINT_COLORS[(i * 2) % PAINT_COLORS.length];
            carLite = !isPlayer; const meshObj = createHighPolyCar(carId, col, isPlayer ? saveData.glow[carId] : null); carLite = false;
            if (!isPlayer) meshObj.root.traverse(o => { o.castShadow = false; });
            raceGroup.add(meshObj.root);

            const stats = getUpgradedStats(carId, !isPlayer);
            const gi = i === 0 ? gridSlot : ((i - 1) < gridSlot ? i - 1 : i);
            const startS = activeCourse.closed ? (trackLength - 18 - gi * 11) : (12 + (totalRacers - 1 - gi) * 10);
            const startOff = (gi % 2 === 0 ? -3.6 : 3.6);

            const r = {
                isPlayer, carId, meshObj, stats,
                s: startS,
                totalS: activeCourse.closed ? (-18 - gi * 11) : startS,
                offset: startOff,
                speed: 0, // m/s
                steer: 0,
                driftAngle: 0,
                drifting: false,
                driftCharge: 0,
                boostTimer: 0,
                lap: 1,
                finished: false,
                finishTime: 0,
                aiTargetOff: startOff,
                aiSpeedFactor: (raceMode === 'BTL' ? CONFIG.ai.battleSpeed : CONFIG.ai.speedBase + (i * CONFIG.ai.speedStep)) * xDiff().sp,
                pers: isPlayer ? null : xPers(raceMode === 'BTL' ? 1 + Math.floor(Math.random() * 5) : i),
                hp: 100
            };
            racers.push(r);
            if (isPlayer) playerRacer = r;
        }

        if (activeCourse.sky === 0x090d1f) {
            if (!window._headTex) { const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d'); let gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(210,230,255,0.6)'); gr.addColorStop(1, 'rgba(210,230,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 256); g.globalCompositeOperation = 'destination-in'; gr = g.createLinearGradient(0, 0, 128, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 256); window._headTex = new THREE.CanvasTexture(c); }
            const hp = new THREE.Mesh(new THREE.PlaneGeometry(9, 34), new THREE.MeshBasicMaterial({ map: window._headTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
            hp.rotation.x = -Math.PI / 2; hp.position.set(0, 0.07, 20); hp.renderOrder = 2; playerRacer.meshObj.root.add(hp);
        }
        countdownTimer = CONFIG.race.countdownSec; lastCountdownInt = 4;
        raceTime = 0;
        lapStartTime = 0;
        bestLapTime = Infinity;
        appState = 'RACE';

        document.getElementById('titleScreen').classList.add('hidden-ui');
        document.getElementById('courseScreen').classList.add('hidden-ui');
        document.getElementById('resultModal').classList.add('hidden-ui');
        document.getElementById('pauseModal').classList.add('hidden-ui');
        document.getElementById('raceHud').classList.remove('hidden-ui');
        document.getElementById('hudPosTotal').textContent = `/ ${totalRacers}`;
    }

    const smokeGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.65 });
    function spawnSmoke(pos, color = 0xe2e8f0) {
        const m = new THREE.Mesh(smokeGeo, smokeMat.clone());
        m.material.color.setHex(color);
        m.position.copy(pos);
        raceGroup.add(m);
        smokeParticles.push({ mesh: m, life: 0.45, maxLife: 0.45 });
    }

    // Input Tracking
    const keys = Input.keys;
    window.addEventListener('keydown', (e) => { keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { keys[e.code] = false; });
    const _release = () => { for (const k in keys) keys[k] = false; if (appState === 'RACE') togglePause(); };
    window.addEventListener('blur', _release);
    document.addEventListener('visibilitychange', () => { if (document.hidden) _release(); });

        function togglePause() {
        if (appState === 'RACE') {
            appState = 'PAUSE';
            document.getElementById('pauseModal').classList.remove('hidden-ui');
            audio.updateEngine(0, false, false);
        } else if (appState === 'PAUSE') {
            appState = 'RACE';
            document.getElementById('pauseModal').classList.add('hidden-ui');
        }
    }

    let lastCountdownInt = 4;
    function updateRace(dt) {
        const bannerMain = document.getElementById('raceBannerMain');
        const bannerSub = document.getElementById('raceBannerSub');

        if (countdownTimer > 0) {
            countdownTimer -= dt;
            const cInt = Math.ceil(countdownTimer);
            if (cInt !== lastCountdownInt && cInt > 0 && cInt <= 3) {
                lastCountdownInt = cInt;
                audio.beep(440, 0.18, 'square', 0.14);
                bannerMain.textContent = String(cInt);
                bannerMain.classList.remove('hidden-ui');
            }
            if (countdownTimer <= 0) {
                audio.beep(880, 0.35, 'square', 0.18);
                bannerMain.textContent = 'GO!!';
                setTimeout(() => bannerMain.classList.add('hidden-ui'), 750);
                lastCountdownInt = 4;
            }
            updateRacerVisuals(dt);
            return;
        }

        raceTime += dt;
        if (playerRacer.speed < -3) { bannerSub.textContent = 'WRONG WAY'; bannerSub.classList.remove('hidden-ui'); }
        else if (bannerSub.textContent === 'WRONG WAY') bannerSub.classList.add('hidden-ui');
        const halfRoad = activeCourse.roadWidth / 2 - 1.5;

        racers.forEach(r => {
            const smp = sampleTrackAtS(r.s);
            let throttle = 0, brake = 0, steerIn = 0, handbrake = false;

            if (r.isPlayer && !r.finished) {
                throttle = Input.value('ACCEL'); brake = Input.value('BRAKE'); steerIn = Input.value('RIGHT') - Input.value('LEFT'); handbrake = Input.value('DRIFT') > 0.5;
            } else {
                // COM AI Controller
                const ahead = sampleTrackAtS(r.s + 38);
                const sharp = Math.abs(ahead.curve), k = Math.min(1, sharp / 0.002);
                throttle = sharp > 0.0015 ? 0.6 : 1.0;
                if (sharp > (r.pers ? r.pers.brk : 0.0022) && r.speed > 55 * r.stats.ck) brake = 0.9;
                if (Math.random() < 0.6 * dt) r.aiJitter = (Math.random() - 0.5) * halfRoad * 0.8 * xDiff().jit * (r.pers ? r.pers.jit : 1) * (r.pers && r.pers.panic && playerRacer.totalS > r.totalS && playerRacer.totalS - r.totalS < 30 ? 2.5 : 1);
                r.aiTargetOff = -Math.sign(ahead.curve) * k * halfRoad * 0.65 + (r.aiJitter || 0) * (1 - k);
                if (r.pers && r.pers.block && r.totalS > playerRacer.totalS && r.totalS - playerRacer.totalS < 30) r.aiTargetOff = playerRacer.offset * 0.9; // blocker line
                steerIn = Math.max(-1, Math.min(1, (r.aiTargetOff - r.offset) * 0.25));
                handbrake = sharp > (r.pers ? r.pers.hb : 0.0018) && r.speed > 45 * r.stats.ck;
                if (handbrake) steerIn = Math.max(-1, Math.min(1, steerIn - Math.sign(ahead.curve) * 0.5));
            }

            // Ridge Racer Arcade Drift Physics
            const isBoost = r.boostTimer > 0;
            if (isBoost) r.boostTimer -= dt;
            const curMax = r.stats.maxSpeed * (r.isPlayer ? 1.0 : r.aiSpeedFactor * (1 + Math.max(-1, Math.min(1, (playerRacer.totalS - r.totalS) / 300)) * xDiff().rb)) * (isBoost ? CONFIG.physics.boostSpeed : 1.0);

            if (throttle > 0) {
                const accelForce = r.stats.accel * CONFIG.physics.accelScale / Math.sqrt(r.stats.weight) * (isBoost ? CONFIG.physics.boostAccel : 1.0) * throttle * (1 - (r.speed / (curMax * CONFIG.physics.speedCurve)));
                r.speed += Math.max(0, accelForce) * dt;
            } else {
                r.speed -= CONFIG.physics.engineBrake * dt; // Engine braking
            }

            if (brake > 0) {
                if (r.speed > 2) r.speed -= CONFIG.physics.brakePower * brake * dt;
                else r.speed = Math.max(-18, r.speed - 18 * dt);
            }
            if (r.speed < 0 && throttle === 0 && brake === 0) r.speed = Math.min(0, r.speed + 15 * dt);
            r.speed = Math.min(curMax, r.speed);

            // Drift Initiation & Arcade Assist
            if (handbrake && Math.abs(steerIn) > 0.1 && r.speed > CONFIG.physics.driftStartSpeed * r.stats.ck) {
                r.drifting = true;
            }
            if (r.drifting) {
                if ((!handbrake && (!r.isPlayer || Math.abs(steerIn) < 0.1)) || r.speed < CONFIG.physics.driftEndSpeed * r.stats.ck) {
                    r.drifting = false;
                    if (r.isPlayer && r.driftCharge >= CONFIG.physics.driftMinCharge) {
                        r.boostTimer = CONFIG.physics.boostBaseTime + r.driftCharge * CONFIG.physics.boostChargeTime;
                        audio.beep(660, 0.22, 'sawtooth', 0.12);
                    }
                    r.driftCharge = 0;
                } else {
                    const targetAngle = steerIn * CONFIG.physics.driftAngleMax;
                    r.driftAngle += (targetAngle - r.driftAngle) * Math.min(1, dt * CONFIG.physics.driftAngleResponse);
                    r.driftCharge = Math.min(1, r.driftCharge + dt * CONFIG.physics.driftChargeRate * r.stats.driftBonus);
                    r.speed *= (1 - CONFIG.physics.driftSpeedLoss * dt);
                }
            } else {
                r.driftAngle *= Math.pow(0.02, dt);
            }

            // Lateral movement & centrifugal force on curves
            r.steer += (steerIn - r.steer) * Math.min(1, dt * 10);
            const turnPower = (r.drifting ? CONFIG.physics.turnDrift : CONFIG.physics.turnNormal) * r.stats.grip * Math.min(1, Math.abs(r.speed) / CONFIG.physics.turnSpeedRef);
            const centrifugal = smp.curve * r.speed * r.speed * CONFIG.physics.centrifugal * Math.sqrt(r.stats.weight) * (r.drifting ? CONFIG.physics.centrifugalDrift : 1) / r.stats.grip;
            const latTarget = r.steer * turnPower + centrifugal;
            r.latV = (r.latV || 0) + (latTarget - (r.latV || 0)) * Math.min(1, dt * (r.drifting ? CONFIG.physics.latResponseDrift : CONFIG.physics.latResponseNormal));
            r.offset += r.latV * dt;
            if (Math.abs(smp.curve) > 1e-4) { const lim = 0.85 / Math.abs(smp.curve); if (-r.offset * Math.sign(smp.curve) > lim) { r.offset = -Math.sign(smp.curve) * lim; r.latV = 0; } }

            // Guardrail slide collision
            if (Math.abs(r.offset) <= halfRoad) r._wall = false;
            if (Math.abs(r.offset) > halfRoad) {
                if (!r._wall) { r.speed *= CONFIG.physics.wallHitSpeed; r._wall = true; }
                r.offset = Math.sign(r.offset) * halfRoad; r.latV = 0;
                r.speed *= (1 - CONFIG.physics.wallScrape * dt);
                if (r.isPlayer && r.speed > 25 && Math.random() < 15 * dt) {
                    audio.crash(); shake = 0.6;
                    spawnSmoke(r.meshObj.root.position.clone().add(new THREE.Vector3(0, 0.6, 0)), 0xfacc15);
                }
            }

            // Advance along track
            const ds = r.speed * dt;
            r.s += ds;
            r.totalS += ds;

            // Lap & Finish Detection
            if (activeCourse.closed) {
                if (r.s >= trackLength) {
                    r.s -= trackLength;
                    if (r.totalS > trackLength * 0.5) {
                        if (r.isPlayer) {
                            const lapT = raceTime - lapStartTime;
                            if (lapT < bestLapTime) bestLapTime = lapT;
                            lapStartTime = raceTime;
                        }
                        r.lap++;
                        if (r.isPlayer && r.lap === activeCourse.laps) {
                            bannerSub.textContent = 'FINAL LAP!!';
                            bannerSub.classList.remove('hidden-ui');
                            setTimeout(() => bannerSub.classList.add('hidden-ui'), 2200);
                        }
                        if (r.lap > activeCourse.laps && !r.finished) {
                            r.finished = true; r.finishTime = raceTime;
                            if (r.isPlayer) finishRace();
                        }
                    }
                }
            } else {
                if (r.s >= trackLength - 15 && !r.finished) {
                    r.finished = true; r.finishTime = raceTime;
                    if (r.isPlayer) {
                        bestLapTime = raceTime;
                        finishRace();
                    }
                }
            }

            // Brake light & Turbo flame & Tire smoke
            r.meshObj.tailLightMat.emissiveIntensity = brake > 0 ? 3.5 : 1.0;
            r.meshObj.flames.forEach(f => { f.visible = isBoost; if (isBoost) f.scale.y = 0.8 + Math.random() * 0.5; });
            if (r.drifting && Math.random() < 27 * dt) {
                spawnSmoke(r.meshObj.root.position.clone().add(new THREE.Vector3(0, 0.25, 0)));
            }
        });

        // (car contact is handled in section 11)
        // Update Smoke Particles
        for (let i = smokeParticles.length - 1; i >= 0; i--) {
            const p = smokeParticles[i];
            p.life -= dt;
            p.mesh.position.y += dt * 1.4;
            const s = 1 + (1 - p.life / p.maxLife) * 2.2;
            p.mesh.scale.set(s, s, s);
            p.mesh.material.opacity = Math.max(0, (p.life / p.maxLife) * 0.6);
            if (p.life <= 0) {
                raceGroup.remove(p.mesh); p.mesh.material.dispose();
                smokeParticles.splice(i, 1);
            }
        }

        updateRacerVisuals(dt);
        updateRaceHUD();
    }

    function updateRacerVisuals(dt) {
        racers.forEach(r => {
            const smp = sampleTrackAtS(r.s);
            const worldPos = smp.pos.clone().addScaledVector(smp.right, r.offset);
            r.meshObj.root.position.copy(worldPos);
            const lookTarget = worldPos.clone().add(smp.tan);
            r.meshObj.root.lookAt(lookTarget);
            r._yw = (r._yw || 0) + (Math.max(-0.35, Math.min(0.35, Math.atan2(r.latV || 0, Math.max(10, r.speed)) * 0.7)) - (r._yw || 0)) * Math.min(1, dt * 8);
            r.meshObj.root.rotateY(-r.driftAngle - r._yw);

            // Body Roll & Pitch
            r.meshObj.bodyTilt.rotation.z = r.steer * 0.075;
            r.meshObj.bodyTilt.rotation.x = (r.boostTimer > 0 ? -0.04 : 0);

            // Wheel spin & Front steer
            r.meshObj.wheels.forEach(w => { w.rotation.x += r.speed * dt * 2.4; });
            r.meshObj.frontPivots.forEach(p => { p.rotation.y = -r.steer * 0.42; });
        });

        // Dynamic Chase / Close / Bumper Camera
        if (playerRacer) {
            const pr = playerRacer;
            const smp = sampleTrackAtS(pr.s);
            const carPos = pr.meshObj.root.position;
            const targetFov = pr.boostTimer > 0 ? 74 : 60 + Math.min(10, (pr.speed / 90) * 10);
            camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
            camera.updateProjectionMatrix();

            let camPos, lookAtPos;
            if (cameraMode === 0) {
                camPos = carPos.clone().addScaledVector(smp.tan, -CONFIG.camera.chaseBack).add(new THREE.Vector3(0, CONFIG.camera.chaseHeight, 0));
                lookAtPos = carPos.clone().addScaledVector(smp.tan, 14).add(new THREE.Vector3(0, 1.4, 0));
            } else if (cameraMode === 1) {
                camPos = carPos.clone().addScaledVector(smp.tan, -CONFIG.camera.closeBack).add(new THREE.Vector3(0, CONFIG.camera.closeHeight, 0));
                lookAtPos = carPos.clone().addScaledVector(smp.tan, 16).add(new THREE.Vector3(0, 1.2, 0));
            } else {
                camPos = carPos.clone().addScaledVector(smp.tan, 1.6).add(new THREE.Vector3(0, 1.25, 0));
                lookAtPos = carPos.clone().addScaledVector(smp.tan, 28).add(new THREE.Vector3(0, 1.1, 0));
            }
            if (cameraMode < 2) {
                lookAtPos.lerp(sampleTrackAtS(pr.s + 45).pos.clone().setY(carPos.y + 1.4), Math.min(0.45, (Math.abs(smp.curve) || 0) * 45));
                camPos.addScaledVector(smp.right, -pr.driftAngle * 4);
            }
            pr.meshObj.root.visible = cameraMode !== 2;
            sunLight.target.position.copy(carPos); sunLight.position.copy(carPos).add(SUN_OFF);
            drawSpeedFx(Math.min(0.5, Math.max(0, pr.speed / (pr.stats.maxSpeed || 80) - 0.65) * 1.4) + (pr.boostTimer > 0 ? 0.3 : 0), performance.now() / 1000);
            camera.position.lerp(camPos, 1 - Math.exp(-CONFIG.camera.follow * dt));
            if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.3) * shake * 0.6; shake = Math.max(0, shake - dt * 1.5); }
            camera.lookAt(lookAtPos);

            // Engine Audio
            const kmh = Math.max(0, pr.speed * 3.6);
            const gear = xRpm(pr).gear;
            if (pr._g !== undefined && pr._g !== gear && pr.speed > 5) audio.beep(140 + gear * 30, 0.05, 'square', 0.04);
            pr._g = gear;
            const rpmRatio = xRpm(pr).rpm;
            audio.updateEngine(rpmRatio, pr.drifting, countdownTimer <= 0 && !pr.finished);
        }
    }

    function formatTime(sec) {
        if (!isFinite(sec) || sec === null) return '--:--.--';
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        const cs = Math.floor((sec % 1) * 100);
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    }

    function ordinal(n) { return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`; }

    function updateRaceHUD() {
        const pr = playerRacer;
        // Position Rank
        const sorted = [...racers].sort((a, b) => b.totalS - a.totalS);
        const rank = sorted.indexOf(pr) + 1;
        document.getElementById('hudPosNum').textContent = ordinal(rank);

        if (activeCourse.closed) {
            document.getElementById('hudLapLabel').textContent = 'LAP';
            document.getElementById('hudLapVal').textContent = `${Math.min(pr.lap, activeCourse.laps)} / ${activeCourse.laps}`;
        } else {
            document.getElementById('hudLapLabel').textContent = 'PROGRESS';
            const pct = Math.min(100, Math.round((pr.s / trackLength) * 100));
            document.getElementById('hudLapVal').textContent = `${pct}%`;
        }

        document.getElementById('hudTotalTime').textContent = formatTime(raceTime);
        document.getElementById('hudLapTime').textContent = formatTime(raceTime - lapStartTime);
        document.getElementById('hudBestLap').textContent = formatTime(bestLapTime);

        // Speed & Boost
        const kmh = Math.max(0, Math.round(pr.speed * 3.6));
        document.getElementById('hudSpeed').textContent = kmh;
        const boostPct = pr.boostTimer > 0 ? 100 : Math.round(pr.driftCharge * 100);
        document.getElementById('hudBoostPct').textContent = `${boostPct}%`;
        document.getElementById('hudBoostBar').style.width = `${boostPct}%`;
        document.getElementById('driftBadge').classList.toggle('hidden-ui', !pr.drifting);

        // Corner Warning Sign
        const ahead = sampleTrackAtS(pr.s + Math.max(60, pr.speed * 2.5));
        const cSign = document.getElementById('cornerSign');
        if (Math.abs(ahead.curve) > 0.006) {
            cSign.style.opacity = '1';
            document.getElementById('cornerArrow').textContent = ahead.curve > 0 ? '↱' : '↰';
            document.getElementById('cornerText').textContent = Math.abs(ahead.curve) > 0.018 ? '超急ヘアピン！' : '急カーブ';
        } else {
            cSign.style.opacity = '0';
        }

        // Tachometer Arc
        const tc = document.getElementById('tachoCanvas').getContext('2d');
        tc.clearRect(0, 0, 110, 110);
        const _t = xRpm(pr), gear = _t.gear, rpm = _t.rpm;
        tc.beginPath(); tc.arc(55, 55, 42, Math.PI * 0.75, Math.PI * 2.25);
        tc.strokeStyle = 'rgba(148,163,184,0.25)'; tc.lineWidth = 10; tc.stroke();
        tc.beginPath(); tc.arc(55, 55, 42, Math.PI * (0.75 + 0.9 * 1.5), Math.PI * 2.25); tc.strokeStyle = 'rgba(239,68,68,0.5)'; tc.stroke();
        tc.beginPath(); tc.arc(55, 55, 42, Math.PI * 0.75, Math.PI * (0.75 + rpm * 1.5));
        tc.strokeStyle = rpm > 0.9 ? '#ef4444' : '#38bdf8'; tc.lineWidth = 10; tc.stroke();
        tc.fillStyle = '#fff'; tc.font = '900 28px Orbitron'; tc.textAlign = 'center';
        tc.fillText(String(gear), 55, 64);
        tc.fillStyle = '#94a3b8'; tc.font = '700 9px Orbitron';
        tc.fillText('GEAR', 55, 80);

        // Minimap
        drawMinimap();
    }

    let miniFor = null, miniBg = null, miniT = null;
    function drawMinimap() {
        const mc = document.getElementById('minimapCanvas'), g = mc.getContext('2d');
        if (!trackSamples.length) return;
        if (miniFor !== trackSamples) {
            miniFor = trackSamples; miniBg = document.createElement('canvas'); miniBg.width = mc.width; miniBg.height = mc.height;
            let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
            trackSamples.forEach(q => { x0 = Math.min(x0, q.pos.x); x1 = Math.max(x1, q.pos.x); z0 = Math.min(z0, q.pos.z); z1 = Math.max(z1, q.pos.z); });
            const pad = 16, k = (mc.width - pad * 2) / (Math.max(x1 - x0, z1 - z0) || 1);
            miniT = { x: x => pad + (x - x0) * k, y: z => pad + (z - z0) * k };
            const b = miniBg.getContext('2d'); b.strokeStyle = '#64748b'; b.lineWidth = 5; b.beginPath();
            trackSamples.forEach((q, i) => { i ? b.lineTo(miniT.x(q.pos.x), miniT.y(q.pos.z)) : b.moveTo(miniT.x(q.pos.x), miniT.y(q.pos.z)); }); b.stroke();
        }
        g.clearRect(0, 0, mc.width, mc.height); g.drawImage(miniBg, 0, 0);
        racers.forEach(r => { const p = r.meshObj.root.position; g.fillStyle = r.isPlayer ? '#38bdf8' : '#ef4444'; g.beginPath(); g.arc(miniT.x(p.x), miniT.y(p.z), r.isPlayer ? 5 : 3.5, 0, Math.PI * 2); g.fill(); });
    }

    function finishRace() {
        appState = 'RESULT';
        audio.updateEngine(0, false, false);
        [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => audio.beep(f, 0.22, 'triangle', 0.14), i * 90));

        const sorted = [...racers].sort((a, b) => b.totalS - a.totalS);
        const rank = sorted.indexOf(playerRacer) + 1;
        const basePrizes = CONFIG.economy.prizes;
        let prize = raceMode === 'COM'
            ? Math.round(basePrizes[Math.min(5, rank - 1)] * activeCourse.prizeMult)
            : raceMode === 'BTL' ? Math.round((rank === 1 ? 9000 : 1000) * activeCourse.prizeMult) : Math.round(3500 * activeCourse.prizeMult);

        prize = Math.round(prize * xDiff().pm * xCC().pm * (activeCourse.closed ? activeCourse.laps / 3 : 1) * (activeCourse.custom ? Math.max(0.3, Math.min(1.5, trackLength / 4000)) : 1));
        let isNewRecord = false;
        const bk = xBK(activeCourse); const prevBest = saveData.bestTimes[bk];
        if (raceMode === 'TA' && (prevBest == null || raceTime < prevBest)) {
            saveData.bestTimes[bk] = raceTime;
            isNewRecord = true;
            prize += activeCourse.custom ? 0 : 3000;
        }
        saveData.credits += prize;
        writeSave();

        document.getElementById('resMainRank').textContent = raceMode === 'COM' ? `${ordinal(rank)} PLACE` : raceMode === 'BTL' ? (rank === 1 ? 'WIN!!' : 'LOSE...') : 'GOAL!!';
        document.getElementById('resTotalTime').textContent = formatTime(raceTime);
        document.getElementById('resBestLap').textContent = formatTime(bestLapTime);
        document.getElementById('resPrize').textContent = `+${prize.toLocaleString()} Cr.`;
        document.getElementById('resNewRecord').classList.toggle('hidden-ui', !isNewRecord);
        document.getElementById('resultModal').classList.remove('hidden-ui');
    }

    // =========================================================================
    // 7. DEALER & TITLE UI LOGIC
    // =========================================================================
    let dealerPreviewId = saveData.selectedCar;

    function openTitle() {
        appState = 'TITLE';
        audio.updateEngine(0, false, false);
        raceGroup.visible = false;
        showroomGroup.visible = true;
        buildShowroomScene(saveData.selectedCar);

        document.getElementById('raceHud').classList.add('hidden-ui');
        document.getElementById('courseScreen').classList.add('hidden-ui');
        document.getElementById('dealerScreen').classList.add('hidden-ui');
        document.getElementById('pauseModal').classList.add('hidden-ui');
        document.getElementById('resultModal').classList.add('hidden-ui');
        document.getElementById('titleScreen').classList.remove('hidden-ui');

        document.getElementById('titleCredits').textContent = saveData.credits.toLocaleString();
        const cur = CAR_DB.find(c => c.id === saveData.selectedCar);
        document.getElementById('titleCurrentCar').textContent = cur.jpName;
    }

    function openCourseSelect(mode) {
        raceMode = mode;
        appState = 'COURSE';
        document.getElementById('courseModeLabel').textContent = mode === 'COM' ? 'COM RACE (6 CARS)' : 'TIME ATTACK (SOLO)';
        document.getElementById('bestOval').textContent = `BEST: ${formatTime(saveData.bestTimes[xBK(COURSES.oval)])}`;
        document.getElementById('bestCircuit').textContent = `BEST: ${formatTime(saveData.bestTimes[xBK(COURSES.circuit)])}`;
        document.getElementById('bestTouge').textContent = `BEST: ${formatTime(saveData.bestTimes[xBK(COURSES.touge)])}`;
        window.xRenderCustom && xRenderCustom();
        document.getElementById('titleScreen').classList.add('hidden-ui');
        document.getElementById('courseScreen').classList.remove('hidden-ui');
    }

    function openDealer() {
        appState = 'DEALER';
        raceGroup.visible = false;
        showroomGroup.visible = true;
        dealerPreviewId = saveData.selectedCar;
        document.getElementById('titleScreen').classList.add('hidden-ui');
        document.getElementById('resultModal').classList.add('hidden-ui');
        document.getElementById('raceHud').classList.add('hidden-ui');
        document.getElementById('dealerScreen').classList.remove('hidden-ui');
        renderDealerUI();
    }

    function renderDealerUI() {
        document.getElementById('dealerCredits').textContent = saveData.credits.toLocaleString();
        buildShowroomScene(dealerPreviewId);

        const listEl = document.getElementById('dealerCarList');
        listEl.innerHTML = '';
        CAR_DB.forEach(c => {
            const owned = saveData.owned.includes(c.id);
            const active = dealerPreviewId === c.id;
            const eq = saveData.selectedCar === c.id;
            const row = document.createElement('div');
            row.className = `p-2.5 rounded-xl border cursor-pointer flex items-center justify-between transition ${active ? 'bg-cyan-500/25 border-cyan-400' : 'bg-slate-900/70 border-slate-700 hover:border-slate-500'}`;
            row.innerHTML = `
                <div>
                    <div class="text-xs font-black text-white">${c.jpName} <span class="text-[10px] text-slate-400">${c.name}</span></div>
                    <div class="text-[10px] ${eq ? 'text-emerald-400 font-bold' : owned ? 'text-cyan-300' : 'text-amber-300'}">${eq ? '★ 搭乗中' : owned ? '所有済み' : `${c.price.toLocaleString()} Cr.`}</div>
                </div>`;
            row.addEventListener('click', () => { dealerPreviewId = c.id; renderDealerUI(); });
            listEl.appendChild(row);
        });

        const car = CAR_DB.find(c => c.id === dealerPreviewId);
        const owned = saveData.owned.includes(car.id);
        document.getElementById('dealerCarClass').textContent = car.cls;
        document.getElementById('dealerCarName').textContent = `${car.jpName} (${car.name})`;
        document.getElementById('dealerCarDesc').textContent = car.desc;
        document.getElementById('dealerPriceTag').textContent = owned ? 'OWNED' : `${car.price.toLocaleString()} Cr.`;

        // Paint Swatches
        const swEl = document.getElementById('dealerColorSwatches');
        swEl.innerHTML = '';
        PAINT_COLORS.forEach(hex => {
            const b = document.createElement('button');
            b.className = 'w-5 h-5 rounded-full border-2 cursor-pointer';
            b.style.background = hex;
            b.style.borderColor = saveData.colors[car.id] === hex ? '#38bdf8' : '#475569';
            b.addEventListener('click', () => { saveData.colors[car.id] = hex; writeSave(); renderDealerUI(); });
            swEl.appendChild(b);
        });

        { // free colour + underglow
            const mkc = (v, t, fn) => { const i = document.createElement('input'); i.type = 'color'; i.value = v; i.title = t; i.className = 'w-6 h-5 cursor-pointer bg-transparent'; i.onchange = () => { fn(i.value); writeSave(); renderDealerUI(); }; swEl.appendChild(i); };
            mkc(saveData.colors[car.id], '自由カラー', v => saveData.colors[car.id] = v);
            mkc(saveData.glow[car.id] || '#38bdf8', 'アンダーグロー', v => saveData.glow[car.id] = v);
            const x = document.createElement('button'); x.textContent = 'UG✕'; x.title = 'グロー解除'; x.className = 'text-[10px] text-slate-400 cursor-pointer';
            x.onclick = () => { delete saveData.glow[car.id]; writeSave(); renderDealerUI(); }; swEl.appendChild(x);
        }
        // 3 Upgrade Stats
        const stArea = document.getElementById('dealerStatsArea');
        const upg = saveData.upgrades[car.id];
        {
            const sp = car.baseSpeed + (upg.engine - 1) * 14, ac = car.baseAccel + (upg.engine - 1) * CONFIG.upgrade.engineAccel + (upg.chassis - 1) * CONFIG.upgrade.chassisAccel, gr = car.baseGrip + (upg.tires - 1) * CONFIG.upgrade.tiresGrip;
            const bar = (l, v, mx, t) => `<div class="flex items-center gap-2 text-[10px]"><span class="w-12 font-orbitron text-slate-400">${l}</span><div class="flex-1 h-1.5 bg-slate-800 rounded"><div class="h-1.5 rounded bg-emerald-400" style="width:${Math.min(100, v / mx * 100)}%"></div></div><span class="font-orbitron text-slate-200 w-16 text-right">${t}</span></div>`;
            stArea.innerHTML = bar('SPEED', sp, 400, Math.round(sp) + 'km/h') + bar('ACCEL', ac, 60, ac.toFixed(1)) + bar('GRIP', gr, 1.9, gr.toFixed(2));
        }
        const statDefs = [
            { key: 'engine', label: 'エンジン (最高速+14km/h・加速+3.5)' },
            { key: 'chassis', label: '車体 (加速+2.2・軽量化)' },
            { key: 'tires', label: 'タイヤ (グリップ+0.12)' }
        ];
        statDefs.forEach(sd => {
            const lv = upg[sd.key];
            const cost = lv * CONFIG.economy.upgradeCostPerLevel;
            const canUpg = owned && lv < 5 && saveData.credits >= cost;
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-2 text-xs';
            row.innerHTML = `
                <div class="flex-1">
                    <div class="flex justify-between mb-0.5"><span class="font-bold text-slate-200">${sd.label}</span><span class="font-orbitron text-cyan-300">Lv.${lv} / 5</span></div>
                    <div class="grid grid-cols-5 gap-1">${[1, 2, 3, 4, 5].map(n => `<div class="h-2 rounded-sm ${n <= lv ? 'bg-cyan-400' : 'bg-slate-800'}"></div>`).join('')}</div>
                </div>
                <button class="px-2.5 py-1.5 rounded-lg font-orbitron text-[10px] font-bold cursor-pointer ${lv >= 5 ? 'bg-slate-800 text-emerald-400' : canUpg ? 'bg-amber-500 text-slate-950 hover:bg-amber-400' : 'bg-slate-800 text-slate-500'}" ${canUpg ? '' : 'disabled'}>${lv >= 5 ? 'MAX' : `${cost.toLocaleString()}Cr`}</button>`;
            if (canUpg) {
                row.querySelector('button').addEventListener('click', () => {
                    saveData.credits -= cost;
                    upg[sd.key]++;
                    writeSave();
                    audio.beep(780, 0.16, 'triangle', 0.14);
                    renderDealerUI();
                });
            }
            stArea.appendChild(row);
        });

        const actBtn = document.getElementById('btnDealerAction');
        if (owned) {
            actBtn.textContent = saveData.selectedCar === car.id ? '現在この車に搭乗中' : 'この車に乗り換える';
            actBtn.disabled = saveData.selectedCar === car.id;
            actBtn.onclick = () => { saveData.selectedCar = car.id; writeSave(); renderDealerUI(); };
        } else {
            actBtn.textContent = `${car.price.toLocaleString()} Cr. で購入する`;
            actBtn.disabled = saveData.credits < car.price;
            actBtn.onclick = () => {
                if (saveData.credits >= car.price) {
                    saveData.credits -= car.price;
                    saveData.owned.push(car.id);
                    saveData.selectedCar = car.id;
                    writeSave();
                    audio.beep(880, 0.25, 'triangle', 0.16);
                    renderDealerUI();
                }
            };
        }
    }

    // =========================================================================
    // 8. BUTTON EVENTS & MAIN RENDER LOOP
    // =========================================================================
    document.getElementById('btnModeCom').addEventListener('click', () => { audio.init(); openCourseSelect('COM'); });
    document.getElementById('btnModeTA').addEventListener('click', () => { audio.init(); openCourseSelect('TA'); });
    document.getElementById('btnModeDealer').addEventListener('click', () => { audio.init(); openDealer(); });
    document.getElementById('btnCourseBack').addEventListener('click', openTitle);
    document.getElementById('btnDealerBack').addEventListener('click', openTitle);
    document.getElementById('btnHudCam').addEventListener('click', () => { cameraMode = (cameraMode + 1) % 3; });
    document.getElementById('btnHudPause').addEventListener('click', togglePause);
    document.getElementById('btnResume').addEventListener('click', togglePause);
    document.getElementById('btnRestartRace').addEventListener('click', () => startRace(activeCourse.id));
    document.getElementById('btnPauseTitle').addEventListener('click', openTitle);
    document.getElementById('btnResRetry').addEventListener('click', () => startRace(activeCourse.id));
    document.getElementById('btnResDealer').addEventListener('click', openDealer);
    document.getElementById('btnResTitle').addEventListener('click', openTitle);

    document.querySelectorAll('.course-card').forEach(card => {
        card.addEventListener('click', () => startRace(card.dataset.course));
    });

    const toggleAudio = () => {
        audio.init();
        audio.enabled = !audio.enabled;
        document.getElementById('btnTitleAudio').textContent = audio.enabled ? '🔊 SOUND: ON' : '🔇 SOUND: OFF';
        document.getElementById('btnHudAudio').textContent = audio.enabled ? '🔊' : '🔇';
    };
    document.getElementById('btnTitleAudio').addEventListener('click', toggleAudio);
    document.getElementById('btnHudAudio').addEventListener('click', toggleAudio);

    document.getElementById('btnResetSave').addEventListener('click', () => {
        saveData = createDefaultSave();
        writeSave();
        openTitle();
    });

    container.addEventListener('touchstart', e => { if (appState === 'DEALER' || appState === 'TITLE') { isDraggingShowroom = true; dragStartX = e.touches[0].clientX; } }, { passive: true });
    window.addEventListener('touchmove', e => { if (isDraggingShowroom && showroomCar) { showroomAngle += (e.touches[0].clientX - dragStartX) * 0.01; dragStartX = e.touches[0].clientX; } }, { passive: true });
    window.addEventListener('touchend', () => { isDraggingShowroom = false; });
    if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:20;display:none;justify-content:space-between;align-items:flex-end;padding:12px 14px calc(12px + env(safe-area-inset-bottom,0px));pointer-events:none';
        const mk = (label, code, css = '') => {
            const b = document.createElement('button'); b.textContent = label;
            b.style.cssText = 'pointer-events:auto;touch-action:none;width:68px;height:68px;margin:4px;border-radius:50%;font:800 13px sans-serif;color:#fff;background:rgba(2,132,199,.55);border:2px solid #38bdf8;' + css;
            b.addEventListener('pointerdown', e => { e.preventDefault(); keys[code] = true; });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(t => b.addEventListener(t, () => { keys[code] = false; }));
            return b;
        };
        const L = document.createElement('div'), Rr = document.createElement('div');
        L.append(mk('◀', '@LEFT'), mk('▶', '@RIGHT'));
        Rr.append(mk('DRIFT', '@DRIFT', 'background:rgba(217,119,6,.6);border-color:#fbbf24'), mk('BRAKE', '@BRAKE'), mk('GAS', '@ACCEL', 'width:84px;height:84px'));
        box.append(L, Rr); document.body.append(box);
        const small = (t, fn, pos) => {
            const b = document.createElement('button'); b.textContent = t; b.className = 'touchSmall'; b.onclick = fn;
            b.style.cssText = 'position:fixed;z-index:20;top:calc(8px + env(safe-area-inset-top,0px));' + pos + ';padding:6px 10px;border-radius:8px;color:#fff;background:rgba(15,23,42,.7);border:1px solid #38bdf8;display:none';
            document.body.append(b);
        };
        small('⏸', () => togglePause(), 'right:10px');
        const _st = document.createElement('style'); _st.textContent = '#raceHud > div:last-child { margin-bottom: 108px; }'; document.head.append(_st); small('📷', () => { cameraMode = (cameraMode + 1) % 3; }, 'right:56px');
        setInterval(() => {
            box.style.display = appState === 'RACE' ? 'flex' : 'none';
            document.querySelectorAll('.touchSmall').forEach(b => { b.style.display = (appState === 'RACE' || appState === 'PAUSE') ? 'block' : 'none'; });
        }, 200);
    }
    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    let lastTime = performance.now();
    function animate(now) {
        requestAnimationFrame(animate);
        const dt = Math.min((now - lastTime) / 1000, 0.05);
        lastTime = now;
        music.sync(appState);
        Input.poll();
        if ((appState === 'RACE' || appState === 'PAUSE') && Input.hit('PAUSE')) togglePause();
        if (appState === 'RACE') {
            if (Input.hit('CAMERA')) cameraMode = (cameraMode + 1) % 3;
            if (Input.hit('RESET') && playerRacer) { playerRacer.offset = 0; playerRacer.driftAngle = 0; playerRacer.latV = 0; playerRacer.speed *= 0.4; playerRacer.drifting = false; }
        }

        if (appState === 'TITLE' || appState === 'DEALER' || appState === 'COURSE') {
            if (!isDraggingShowroom) showroomAngle += dt * 0.45;
            if (showroomCar) showroomCar.root.rotation.y = showroomAngle;
            camera.fov = 48; camera.updateProjectionMatrix();
            camera.position.set(0, 2.5, 6.8);
            camera.lookAt(0, 0.75, 0);
            sunLight.target.position.set(0, 0, 0); sunLight.position.copy(SUN_OFF);
        } else if (appState === 'RACE') {
            updateRace(dt);
        }

        if (appState !== 'RACE') drawSpeedFx(0, 0);
        try { renderer.render(scene, camera); } catch (e) { console.error(e); }
    }

    window.onload = () => {
        openTitle();
        lastTime = performance.now();
        requestAnimationFrame(animate);
    };

    // =========================================================================
    // 9. EXTENSIONS: difficulty / course editor / custom courses / backup / underglow
    // =========================================================================
    (() => {
        const $ = id => document.getElementById(id), CK = 'ridge_apex_3d_courses_v1', TH = ['oval', 'circuit', 'touge'];
        let custom = [];
        function toast(m) { const t = document.createElement('div'); t.textContent = m; t.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] glass-panel px-4 py-2 rounded-xl text-sm font-bold text-amber-300'; document.body.appendChild(t); setTimeout(() => t.remove(), 2600); }
        window.xToast = toast;
        // ---- difficulty
        const DF = CONFIG.difficulty;
        window.xDiff = () => DF[Math.max(0, Math.min(3, saveData.diff ?? 1))];
        const updD = () => $('btnDiff').textContent = `難易度: ${xDiff().n} (賞金x${xDiff().pm})`;
        $('btnDiff').onclick = () => { saveData.diff = ((saveData.diff ?? 1) + 1) % 4; writeSave(); updD(); }; updD();
        // ---- custom course data
        function clean(c) {
            try {
                const p = (c.points || []).map(q => q.map(Number)).filter(q => q.length === 3 && q.every(isFinite));
                if (p.length < 4 || p.length > 80) return null;
                let id = String(c.id || 'c_' + Date.now().toString(36)).replace(/\W/g, '').slice(0, 20); if (!/^c_/.test(id)) id = 'c_' + id;
                const closed = !!c.closed;
                return { id, name: String(c.name || 'MY COURSE').slice(0, 24), laps: closed ? Math.max(1, Math.min(9, c.laps | 0 || 3)) : 1, closed, roadWidth: Math.max(12, Math.min(30, +c.roadWidth || 20)), theme: TH.includes(c.theme) ? c.theme : 'oval', points: p.map(q => q.map(v => Math.max(-9000, Math.min(9000, Math.round(v))))) };
            } catch (e) { return null; }
        }
        const reg = c => { COURSES[c.id] = Object.assign({}, COURSES[c.theme], { id: c.id, name: c.name, laps: c.laps, closed: c.closed, roadWidth: c.roadWidth, points: c.points, prizeMult: 1, custom: true }); };
        const persist = () => { try { localStorage.setItem(CK, JSON.stringify(custom)); } catch (e) { toast('⚠ コースの保存に失敗しました'); } };
        try { custom = JSON.parse(localStorage.getItem(CK) || '[]').map(clean).filter(Boolean); } catch (e) { custom = []; }
        custom.forEach(reg);
        const encode = c => 'RA1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ name: c.name, laps: c.laps, closed: c.closed, roadWidth: c.roadWidth, theme: c.theme, points: c.points }))));
        const decode = t => { try { const c = clean(JSON.parse(decodeURIComponent(escape(atob(t.trim().replace(/^RA1:/, '')))))); if (c) c.id = 'c_' + Date.now().toString(36); return c; } catch (e) { return null; } };
        const addCourse = c => { custom.push(c); reg(c); persist(); };
        if (location.hash.startsWith('#course=')) { const c = decode(decodeURIComponent(location.hash.slice(8))); if (c) { addCourse(c); toast(`共有コース「${c.name}」を追加しました`); } }
        // ---- course select cards
        window.xRenderCustom = () => {
            let b = $('cust');
            if (!b) { b = document.createElement('div'); b.id = 'cust'; b.className = 'grid grid-cols-1 md:grid-cols-3 gap-3 mt-4'; document.querySelector('.course-card').parentElement.after(b); }
            b.innerHTML = '';
            custom.forEach(c => {
                const d = document.createElement('div'); d.className = 'glass-panel rounded-xl p-3 cursor-pointer hover:border-emerald-400 text-xs';
                d.innerHTML = `<div class="font-orbitron text-[10px] text-emerald-300">MY COURSE${c.closed ? ' / ' + c.laps + ' LAPS' : ' / POINT TO POINT'}</div><div class="nm font-black text-white text-base"></div><div class="flex justify-between items-center mt-2"><span class="font-orbitron text-slate-300">BEST: ${formatTime(saveData.bestTimes[xBK(c)])}</span><button class="ed px-2 py-0.5 rounded bg-slate-700">編集</button></div>`;
                d.querySelector('.nm').textContent = c.name; d.onclick = () => startRace(c.id); d.querySelector('.ed').onclick = e => { e.stopPropagation(); openEditor(c.id); }; b.appendChild(d);
            });
            const n = document.createElement('div'); n.className = 'glass-panel rounded-xl p-3 cursor-pointer hover:border-emerald-400 text-sm font-black text-emerald-300 flex items-center justify-center min-h-[64px]'; n.textContent = '＋ 新規コースを作る'; n.onclick = () => openEditor(null); b.appendChild(n);
        };
        // ---- backup menu
        function dataMenu() {
            const m = document.createElement('div'); m.className = 'fixed inset-0 z-50 bg-black/70 flex items-center justify-center'; m.style.pointerEvents = 'auto';
            m.innerHTML = `<div class="glass-panel rounded-2xl p-5 space-y-2 w-72 text-center"><div class="font-orbitron text-cyan-300 text-sm">DATA BACKUP</div><button class="dx ridge-btn w-full py-2 rounded-xl text-sm font-bold text-white">📤 書き出し (JSON)</button><button class="di ridge-btn w-full py-2 rounded-xl text-sm font-bold text-white">📥 読み込み</button><button class="dc w-full py-1.5 rounded-xl bg-slate-800 text-xs">閉じる</button></div>`;
            document.body.appendChild(m);
            m.querySelector('.dc').onclick = () => m.remove();
            m.querySelector('.dx').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'ridge_apex_3d', save: saveData, courses: custom }, null, 1)], { type: 'application/json' })); a.download = 'ridge_apex_backup.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };
            m.querySelector('.di').onclick = () => {
                const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
                f.onchange = async () => {
                    try {
                        const o = JSON.parse(await f.files[0].text()); if (o.app !== 'ridge_apex_3d' || typeof o.save !== 'object') throw 0;
                        const d = createDefaultSave(), p = o.save; saveData = { ...d, ...p };
                        ['upgrades', 'colors', 'bestTimes', 'glow'].forEach(k => { saveData[k] = { ...d[k], ...(p[k] || {}) }; });
                        saveData.credits = Math.max(0, Number(saveData.credits) || 0); if (!Array.isArray(saveData.owned) || !saveData.owned.length) saveData.owned = ['sports'];
                        if (!CAR_DB.some(c => c.id === saveData.selectedCar)) saveData.selectedCar = 'sports';
                        custom.forEach(c => delete COURSES[c.id]); custom = (o.courses || []).map(clean).filter(Boolean); custom.forEach(reg);
                        writeSave(); persist(); updD(); openTitle(); m.remove(); toast('読み込み完了');
                    } catch (e) { toast('⚠ 無効なバックアップファイルです'); }
                }; f.click();
            };
        }
        $('btnData').onclick = dataMenu;
        // ---- course editor
        const E = { pts: [], sel: -1, k: .2, cx: 0, cz: 0, id: null }, ev = document.createElement('div');
        ev.id = 'editor'; ev.className = 'hidden-ui fixed inset-0 z-50 bg-slate-950/95 flex flex-col p-3 gap-2 text-xs'; ev.style.pointerEvents = 'auto';
        ev.innerHTML = `<div class="flex flex-wrap gap-2 items-center"><b class="font-orbitron text-emerald-300">COURSE EDITOR</b><input id="edName" maxlength="24" placeholder="コース名" class="bg-slate-800 rounded px-2 py-1 w-36"><input id="edLaps" style="display:none" type="number" min="1" max="9" value="3" class="w-12 bg-slate-800 rounded px-1 py-1">道幅<input id="edW" type="number" min="12" max="30" value="20" class="w-14 bg-slate-800 rounded px-1 py-1"><label><input id="edClosed" type="checkbox" checked> 周回コース</label><select id="edTheme" class="bg-slate-800 rounded px-1 py-1"><option value="oval">昼</option><option value="circuit">夕</option><option value="touge">夜</option></select><span id="edInfo" class="text-cyan-300 font-bold"></span></div><canvas id="edCv" class="flex-1 w-full min-h-0 rounded-xl bg-slate-900 border border-slate-700" style="touch-action:none"></canvas><div class="flex flex-wrap gap-2 items-center">高さ<input id="edH" type="range" min="0" max="200" value="0" class="w-32"><span id="edHv" class="w-10">0m</span><button id="edDelPt" class="px-2 py-1 rounded bg-slate-700">選択点削除</button><button id="edTest" class="px-3 py-1 rounded bg-emerald-600 font-bold">保存して走る</button><button id="edSave" class="px-3 py-1 rounded bg-sky-600 font-bold">保存</button><button id="edShare" class="px-2 py-1 rounded bg-slate-700">共有コード</button><button id="edLoad" class="px-2 py-1 rounded bg-slate-700">コード読込</button><button id="edDel" class="px-2 py-1 rounded bg-rose-800">コース削除</button><button id="edClose" class="px-3 py-1 rounded bg-slate-600">閉じる</button></div><div class="text-[10px] text-slate-400">空き地クリック:点を追加（選択点の次） / 点ドラッグ:移動 / 空き地ドラッグ:移動 / ホイール:拡大縮小 / ダブルクリック:点削除。緑=スタート。</div>`;
        document.body.appendChild(ev);
        ['keydown', 'keyup'].forEach(t => ev.addEventListener(t, e => e.stopPropagation()));
        const cv = $('edCv');
        const curve = () => E.pts.length < 3 ? null : new THREE.CatmullRomCurve3(E.pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), $('edClosed').checked, 'catmullrom', .5);
        function check() {
            if (E.pts.length < 4) return { err: '点が4つ以上必要です' };
            const cu = curve(), L = cu.getLength(), w = +$('edW').value || 20, cl = $('edClosed').checked;
            if (L < 600) return { err: '短すぎます（600m以上）' }; if (L > 12000) return { err: '長すぎます（12km以下）' };
            const N = Math.ceil(L / 12), q = []; for (let i = 0; i < N; i++) q.push(cu.getPointAt(i / N));
            let minR = 1e9;
            for (let i = 0; i < N; i++) {
                if (!cl && (i < 1 || i > N - 2)) continue;
                const a = q[(i + N - 1) % N], b = q[i], c = q[(i + 1) % N], ar = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) / 2;
                if (ar > 1e-6) minR = Math.min(minR, a.distanceTo(b) * b.distanceTo(c) * c.distanceTo(a) / (4 * ar));
            }
            if (minR < w * .7) return { err: `急すぎるカーブ（最小R ${minR | 0}m、道幅の70%以上が必要）` };
            for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const d = cl ? Math.min(j - i, N - (j - i)) : j - i; if (d > 8 && Math.hypot(q[i].x - q[j].x, q[i].z - q[j].z) < w * 1.1) return { err: 'コースが交差/接近しすぎています' }; }
            return { L, minR };
        }
        function draw() {
            const g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H);
            const S = p => [(p[0] - E.cx) * E.k + W / 2, (p[2] - E.cz) * E.k + H / 2], cu = curve();
            if (cu) { const q = cu.getSpacedPoints(400); g.lineJoin = 'round'; g.beginPath(); q.forEach((p, i) => { const s = S([p.x, 0, p.z]); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.lineWidth = Math.max(2, (+$('edW').value || 20) * E.k); g.strokeStyle = '#334155'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = '#38bdf8'; g.stroke(); }
            E.pts.forEach((p, i) => { const s = S(p); g.fillStyle = i === E.sel ? '#facc15' : i === 0 ? '#22c55e' : '#f8fafc'; g.beginPath(); g.arc(s[0], s[1], 8, 0, 7); g.fill(); g.fillStyle = '#0f172a'; g.font = '10px sans-serif'; g.textAlign = 'center'; g.fillText(i + 1, s[0], s[1] + 3.5); });
        }
        function upd() {
            const r = check(); draw();
            $('edInfo').textContent = r.err ? '⚠ ' + r.err : `✔ ${(r.L / 1000).toFixed(2)}km / 最小R ${r.minR > 1e8 ? '-' : r.minR | 0}m`;
            $('edInfo').style.color = r.err ? '#fb7185' : '#67e8f9';
            const h = E.sel >= 0 ? E.pts[E.sel][1] : 0; $('edH').value = h; $('edHv').textContent = h + 'm'; return r;
        }
        function fit() {
            cv.width = cv.clientWidth; cv.height = cv.clientHeight;
            const xs = E.pts.map(p => p[0]), zs = E.pts.map(p => p[2]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
            E.cx = (x0 + x1) / 2; E.cz = (z0 + z1) / 2; E.k = Math.min(cv.width / (x1 - x0 + 300), cv.height / (z1 - z0 + 300));
        }
        window.openEditor = id => {
            const c = id && custom.find(x => x.id === id); E.id = c ? c.id : null; E.sel = -1;
            E.pts = c ? c.points.map(p => [...p]) : [[0, 0, 0], [300, 0, 0], [430, 0, -180], [300, 0, -360], [0, 0, -360], [-130, 0, -180]];
            $('edName').value = c ? c.name : 'MY COURSE'; $('edLaps').value = c ? c.laps : 3; $('edW').value = c ? c.roadWidth : 20; $('edClosed').checked = c ? c.closed : true; $('edTheme').value = c ? c.theme : 'oval';
            $('titleScreen').classList.add('hidden-ui'); $('courseScreen').classList.add('hidden-ui'); ev.classList.remove('hidden-ui'); fit(); upd();
        };
        $('btnEditor').onclick = () => openEditor(null);
        const hit = (x, y) => E.pts.findIndex(p => Math.hypot((p[0] - E.cx) * E.k + cv.width / 2 - x, (p[2] - E.cz) * E.k + cv.height / 2 - y) < 14);
        const xy = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        let dr = null;
        cv.onpointerdown = e => { const [x, y] = xy(e), i = hit(x, y); cv.setPointerCapture(e.pointerId); if (i >= 0) { E.sel = i; dr = { i }; } else dr = { pan: 1, x, y, cx: E.cx, cz: E.cz, m: 0 }; upd(); };
        cv.onpointermove = e => {
            if (!dr) return; const [x, y] = xy(e);
            if (dr.i != null) { const p = E.pts[dr.i]; p[0] = Math.round((x - cv.width / 2) / E.k + E.cx); p[2] = Math.round((y - cv.height / 2) / E.k + E.cz); upd(); }
            else { if (Math.hypot(x - dr.x, y - dr.y) > 5) dr.m = 1; if (dr.m) { E.cx = dr.cx - (x - dr.x) / E.k; E.cz = dr.cz - (y - dr.y) / E.k; draw(); } }
        };
        cv.onpointerup = e => {
            if (dr && dr.pan && !dr.m) {
                const [x, y] = xy(e), at = E.sel >= 0 ? E.sel + 1 : E.pts.length, yy = E.pts[E.sel] ? E.pts[E.sel][1] : 0;
                if (E.pts.length < 80) { E.pts.splice(at, 0, [Math.round((x - cv.width / 2) / E.k + E.cx), yy, Math.round((y - cv.height / 2) / E.k + E.cz)]); E.sel = at; }
            } dr = null; upd();
        };
        cv.ondblclick = e => { const i = hit(...xy(e)); if (i >= 0 && E.pts.length > 3) { E.pts.splice(i, 1); E.sel = -1; upd(); } };
        cv.onwheel = e => { e.preventDefault(); E.k = Math.max(.02, Math.min(2, E.k * (e.deltaY < 0 ? 1.15 : .87))); draw(); };
        window.addEventListener('resize', () => { if (!ev.classList.contains('hidden-ui')) { cv.width = cv.clientWidth; cv.height = cv.clientHeight; draw(); } });
        $('edH').oninput = e => { if (E.sel >= 0) { E.pts[E.sel][1] = +e.target.value; upd(); } };
        ['edW', 'edClosed', 'edLaps'].forEach(i => $(i).onchange = upd);
        $('edDelPt').onclick = () => { if (E.sel >= 0 && E.pts.length > 3) { E.pts.splice(E.sel, 1); E.sel = -1; upd(); } };
        const form = () => clean({ id: E.id, name: $('edName').value, laps: +$('edLaps').value, closed: $('edClosed').checked, roadWidth: +$('edW').value, theme: $('edTheme').value, points: E.pts });
        function save(run) {
            const r = check(); if (r.err) return toast('⚠ ' + r.err); const c = form(); if (!c) return toast('保存できません');
            const i = custom.findIndex(x => x.id === c.id); if (i < 0) custom.push(c); else custom[i] = c; E.id = c.id; reg(c); persist(); toast('保存しました');
            if (run) { ev.classList.add('hidden-ui'); raceMode = 'TA'; startRace(c.id); }
        }
        $('edSave').onclick = () => save(false); $('edTest').onclick = () => save(true);
        $('edShare').onclick = () => { const c = form(); if (c) prompt('共有コード（コピーして渡してください）', encode(c)); };
        $('edLoad').onclick = () => { const t = prompt('共有コードを貼り付け'); if (!t) return; const c = decode(t); if (!c) return toast('⚠ 無効なコードです'); addCourse(c); openEditor(c.id); };
        $('edDel').onclick = () => { if (!E.id || !confirm('このコースを削除しますか？')) return; custom = custom.filter(c => c.id !== E.id); delete COURSES[E.id]; Object.keys(saveData.bestTimes).forEach(k => { if (k.startsWith(E.id + ':') || k.startsWith(E.id + '_r:')) delete saveData.bestTimes[k]; }); persist(); writeSave(); E.id = null; $('edClose').onclick(); };
        $('edClose').onclick = () => { ev.classList.add('hidden-ui'); openCourseSelect(raceMode || 'COM'); };
        // ---- underglow wrapper
        const baseCar = createHighPolyCar;
        createHighPolyCar = (id, col, glow) => {
            const m = baseCar(id, col);
            if (glow) { const g = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.4), new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending })); g.rotation.x = -Math.PI / 2; g.position.y = .06; m.root.add(g); }
            return m;
        };
    })();

    // =========================================================================
    // 10. RACE OPTIONS: displacement class / laps / reverse / rpm model
    // =========================================================================
    (() => {
        const $ = id => document.getElementById(id);
        const CC = CONFIG.engineClass;
        window.xCC = () => CC[saveData.cc] || CC[100];
        // 6 equal gears across 0..maxSpeed; top gear reaches the red zone exactly at top speed; drift boost pins the needle at the limit
        window.xRpm = pr => {
            const r = Math.max(0, Math.min(1, pr.speed / pr.stats.maxSpeed)), g = Math.min(5, Math.floor(r * 6)), f = r * 6 - g;
            let rpm = g === 0 ? .2 + .66 * f : g < 5 ? .36 + .5 * f : .36 + .49 * f;
            if (pr.boostTimer > 0) rpm = .965 + Math.random() * .03;
            return { gear: g + 1, rpm: Math.min(1, rpm) };
        };
        const _sr = startRace;
        startRace = id => {
            const base = id.replace(/_r$/, ''), c0 = COURSES[base]; if (!c0) return _sr(id);
            let want = base;
            if (saveData.rev) { want = base + '_r'; COURSES[want] = Object.assign({}, c0, { id: want, name: c0.name + ' (REVERSE)', points: c0.points.slice().reverse() }); }
            COURSES[want].laps = c0.closed ? saveData.laps : 1;
            return _sr(want);
        };
        function opts() {
            const par = document.querySelector('.course-card').parentElement; let o = $('raceOpts');
            if (!o) {
                o = document.createElement('div'); o.id = 'raceOpts'; o.className = 'flex flex-wrap items-center gap-x-3 gap-y-2 mb-3 text-xs text-slate-200'; par.before(o);
                o.onclick = e => {
                    const t = e.target, d = t.dataset || {};
                    if (d.cc) saveData.cc = +d.cc; else if (d.lap) saveData.laps = Math.max(1, Math.min(9, saveData.laps + +d.lap)); else if ('rev' in d) saveData.rev = t.checked; else return;
                    writeSave(); window.xRenderCustom(); xBestLabels();
                };
            }
            const on = 'bg-cyan-600 text-white', off = 'bg-slate-800 text-slate-300';
            o.innerHTML = `<span class="font-orbitron text-cyan-300">排気量</span>${[50, 100, 150, 200].map(v => `<button data-cc="${v}" class="px-2 py-1 rounded font-bold ${saveData.cc === v ? on : off}">${v}cc</button>`).join('')}<span class="font-orbitron text-cyan-300 ml-2">周回</span><button data-lap="-1" class="px-2 py-1 rounded bg-slate-700">−</button><b class="w-4 text-center text-sm">${saveData.laps}</b><button data-lap="1" class="px-2 py-1 rounded bg-slate-700">＋</button><label class="ml-2 cursor-pointer"><input type="checkbox" data-rev ${saveData.rev ? 'checked' : ''}> 逆走 REVERSE</label><span class="text-[10px] text-slate-400">（周回数は周回コースのみ）</span>`;
        }
        const _rc = window.xRenderCustom; window.xRenderCustom = () => { _rc(); opts(); };
    })();

    // =========================================================================
    // 11. BATTLE / RIVALS / CONTACT / SLIPSTREAM / OVERTAKE FEEDBACK / GHOST / BEST DELTA
    // =========================================================================
    (() => {
        const $ = id => document.getElementById(id), GK = 'ridge_apex_3d_ghosts_v1';
        const PERS = [{ n: 'DRIFTER', jp: 'ドリフト巧者', brk: .0022, hb: .0013, jit: 1 }, { n: 'BRAKER', jp: '突っ込み型', brk: .0034, hb: .0018, jit: 1.3 }, { n: 'STEADY', jp: '安定型', brk: .0020, hb: .0018, jit: .4 }, { n: 'BLOCKER', jp: 'ブロック型', brk: .0022, hb: .0018, jit: .8, block: 1 }, { n: 'NERVOUS', jp: '焦り型', brk: .0022, hb: .0018, jit: 1, panic: 1 }];
        window.xPers = i => PERS[(i - 1) % 5];
        // best-time key: course (+reverse) : displacement : laps (closed courses only)
        window.xBK = c => c.id + (saveData.rev && !/_r$/.test(c.id) ? '_r' : '') + ':' + saveData.cc + (c.closed ? ':' + saveData.laps : '');
        window.xBestLabels = () => [['bestOval', 'oval'], ['bestCircuit', 'circuit'], ['bestTouge', 'touge']].forEach(([e, k]) => $(e).textContent = 'BEST: ' + formatTime(saveData.bestTimes[xBK(COURSES[k])]));
        const loadG = () => { try { return JSON.parse(localStorage.getItem(GK) || '{}'); } catch (e) { return {}; } };
        const saveG = (k, a) => { try { const G = loadG(); delete G[k]; G[k] = a; Object.keys(G).slice(0, -10).forEach(x => delete G[x]); localStorage.setItem(GK, JSON.stringify(G)); } catch (e) { xToast('⚠ ゴーストの保存に失敗しました'); } };
        let rec = { a: [], t: 0 }, ghost = null, lastRank = 0, ot = 0;
        // HUD (gap to cars ahead/behind, battle SP bars)
        const hud = document.createElement('div'); hud.className = 'fixed top-24 left-1/2 -translate-x-1/2 z-20 text-center font-orbitron text-xs text-white pointer-events-none'; hud.style.textShadow = '0 0 4px #000'; hud.style.display = 'none';
        hud.innerHTML = '<div id="xGap"></div><div id="xSp" class="hidden-ui mt-1"><div class="flex items-center gap-2 justify-center"><span class="text-cyan-300 w-10">YOU</span><div class="w-44 h-2 bg-slate-800 rounded"><div id="xSpP" class="h-2 rounded bg-cyan-400"></div></div></div><div class="flex items-center gap-2 justify-center mt-1"><span class="text-rose-300 w-10">RIVAL</span><div class="w-44 h-2 bg-slate-800 rounded"><div id="xSpR" class="h-2 rounded bg-rose-500"></div></div></div></div>';
        document.body.appendChild(hud);
        setInterval(() => { hud.style.display = (appState === 'RACE' || appState === 'PAUSE') ? '' : 'none'; }, 200);
        // title button: 1v1 battle
        const bb = document.createElement('button'); bb.id = 'btnModeBTL'; bb.className = $('btnModeTA').className; bb.textContent = '⚔ 1対1 峠バトル';
        bb.onclick = () => { audio.init(); openCourseSelect('BTL'); }; $('btnModeTA').after(bb);
        // race start: reset recorder, load ghost, announce rival
        const _s2 = startRace;
        startRace = id => {
            const r = _s2(id); rec = { a: [], t: 0 }; lastRank = 0; ghost = null;
            if (raceMode === 'TA') {
                const G = loadG()[xBK(activeCourse)];
                if (G && G.length > 8) { carLite = true; const m = createHighPolyCar(saveData.selectedCar, '#ffffff'); carLite = false; m.root.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = .35; o.material.depthWrite = false; } }); raceGroup.add(m.root); m.root.visible = false; ghost = { arr: G, m }; }
            }
            if (raceMode === 'BTL') xToast(`RIVAL: ${racers[1].pers.n}（${racers[1].pers.jp}）`);
            return r;
        };
        // per-frame extras after the core simulation
        const _ur = updateRace;
        updateRace = dt => {
            _ur(dt);
            if (appState !== 'RACE' || countdownTimer > 0) return;
            const pr = playerRacer;
            if (raceMode === 'TA' && raceTime >= rec.t) { rec.a.push(Math.round(pr.totalS * 10), Math.round(pr.offset * 10)); rec.t += 0.1; }
            if (ghost) {
                const f = raceTime / 0.1, i = Math.floor(f), u = f - i, A = ghost.arr;
                if (i * 2 + 3 < A.length) { const sm = sampleTrackAtS((A[i * 2] * (1 - u) + A[i * 2 + 2] * u) / 10), wp = sm.pos.clone().addScaledVector(sm.right, (A[i * 2 + 1] * (1 - u) + A[i * 2 + 3] * u) / 10); ghost.m.root.position.copy(wp); ghost.m.root.lookAt(wp.clone().add(sm.tan)); ghost.m.root.visible = true; } else ghost.m.root.visible = false;
            }
            racers.forEach(r => { r._cd = (r._cd || 0) - dt; r.draft = false; });
            // slipstream: tuck in behind a car ahead for extra speed
            racers.forEach(r => racers.forEach(c => {
                const d = c.totalS - r.totalS;
                if (c !== r && d > 3 && d < 26 && Math.abs(c.offset - r.offset) < 2.6 && r.speed > 0.5 * r.stats.maxSpeed) { r.speed = Math.min(r.stats.maxSpeed * 1.06, r.speed + 5 * dt * (1 - d / 26)); r.draft = true; }
            }));
            // contact: push apart sideways, rear car loses speed
            for (let i = 0; i < racers.length; i++) for (let j = i + 1; j < racers.length; j++) {
                const a = racers[i], b = racers[j], dT = a.totalS - b.totalS, dO = a.offset - b.offset;
                if (Math.abs(dT) < 4.3 && Math.abs(dO) < 2.0) {
                    const dir = Math.sign(dO) || 1, push = (2.0 - Math.abs(dO)) * 0.5;
                    a.offset += dir * push; b.offset -= dir * push; a.latV = (a.latV || 0) + dir * 2; b.latV = (b.latV || 0) - dir * 2;
                    if (!(a._cd > 0) && !(b._cd > 0)) { const rear = dT < 0 ? a : b, front = rear === a ? b : a; rear.speed *= 0.94; front.speed *= 1.01; a._cd = b._cd = 0.4; if (a.isPlayer || b.isPlayer) { shake = Math.max(shake, 0.5); audio.crash(); } }
                }
            }
            // ranking, overtake feedback, gap HUD
            const sorted = [...racers].sort((a, b) => b.totalS - a.totalS), rank = sorted.indexOf(pr) + 1;
            if (lastRank && rank < lastRank && raceTime > 2) {
                const bn = $('raceBannerSub'), v = sorted[rank]; bn.textContent = 'OVERTAKE!! ' + (v && v.pers ? v.pers.n : ''); bn.classList.remove('hidden-ui');
                clearTimeout(ot); ot = setTimeout(() => bn.classList.add('hidden-ui'), 1100); audio.beep(880, 0.1, 'triangle', 0.12); shake = Math.max(shake, 0.25);
            }
            lastRank = rank;
            const sec = d => (Math.abs(d) / Math.max(15, pr.speed)).toFixed(1), ah = sorted[rank - 2], bh = sorted[rank];
            $('xGap').innerHTML = (ah ? `<span class="text-rose-300">▲ ${ah.pers ? ah.pers.n : ''} +${sec(ah.totalS - pr.totalS)}s</span>` : '<span class="text-amber-300">TOP</span>') + (bh ? `　<span class="text-cyan-300">▼ ${bh.pers ? bh.pers.n : ''} -${sec(pr.totalS - bh.totalS)}s</span>` : '') + (pr.draft ? '　<span class="text-emerald-300">SLIPSTREAM</span>' : '');
            // 1v1 battle: leader's SP drains while the chaser is close, chaser's SP drains if left behind; 0 = KO
            $('xSp').classList.toggle('hidden-ui', raceMode !== 'BTL');
            if (raceMode === 'BTL') {
                const rv = racers[1], g = rv.totalS - pr.totalS, d = Math.abs(g), ld = g > 0 ? rv : pr, fl = g > 0 ? pr : rv;
                if (d < 35) ld.hp -= (35 - d) / 35 * 2.2 * dt; else if (d > 80) fl.hp -= 1.5 * dt;
                $('xSpP').style.width = Math.max(0, pr.hp) + '%'; $('xSpR').style.width = Math.max(0, rv.hp) + '%';
                if (rv.hp <= 0) { pr.totalS = Math.max(pr.totalS, rv.totalS + 1); finishRace(); }
                else if (pr.hp <= 0) { rv.totalS = Math.max(rv.totalS, pr.totalS + 1); finishRace(); }
            }
        };
        // result: best-time comparison + ghost save
        const _f = finishRace;
        finishRace = () => {
            const bk = xBK(activeCourse), prev = saveData.bestTimes[bk], t = raceTime, isRec = raceMode === 'TA' && (prev == null || t < prev);
            _f(); if (isRec) saveG(bk, rec.a);
            let e = $('resDelta');
            if (!e) { const row = document.createElement('div'); row.className = 'flex justify-between'; row.innerHTML = '<span class="text-slate-400">ベスト比</span><span id="resDelta" class="font-orbitron font-bold"></span>'; $('resTotalTime').parentElement.after(row); e = $('resDelta'); }
            let L = $('resList');
        if (!L) { L = document.createElement('div'); L.id = 'resList'; L.className = 'text-[11px] font-orbitron space-y-0.5 mb-4 text-left'; $('resTotalTime').closest('.space-y-2').after(L); }
        L.style.display = racers.length > 1 ? '' : 'none';
        L.innerHTML = [...racers].sort((a, b) => b.totalS - a.totalS).map((r, k) => `<div class="flex justify-between gap-2 ${r.isPlayer ? 'text-cyan-300 font-black' : 'text-slate-300'}"><span>${k + 1}. ${r.isPlayer ? 'YOU' : (r.pers ? r.pers.n : 'COM')}</span><span>${CAR_DB.find(c => c.id === r.carId).jpName}</span><span>${r.finished ? formatTime(r.finishTime) : '—'}</span></div>`).join('');
        if (prev == null || raceMode === 'BTL') { e.textContent = prev == null && raceMode === 'TA' ? '初記録' : '—'; e.style.color = '#94a3b8'; }
            else { const d = t - prev; e.textContent = (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(2) + 's'; e.style.color = d < 0 ? '#34d399' : '#fb7185'; }
        };
    })();
})();
