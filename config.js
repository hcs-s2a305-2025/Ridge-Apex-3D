// =====================================================================
//  RIDGE APEX 3D — 設定ファイル（ここの数値を変えるだけで調整できます）
//  ※ 保存後にブラウザを再読み込み(F5)してください
// =====================================================================
const CONFIG = {
    // ---- ゲーム全般 ----
    game: {
        startCredits: 3000,      // 初期所持金
        defaultLaps: 3,          // 周回数の初期値
        defaultDifficulty: 1,    // 難易度の初期値 0:EASY 1:NORMAL 2:HARD 3:EXPERT
        defaultCC: 100           // 排気量クラスの初期値 50/100/150/200
    },
    race: {
        countdownSec: 3.2        // スタート前カウントダウン(秒)
    },
    // ---- 賞金・強化費用 ----
    economy: {
        prizes: [10000, 6000, 4000, 2500, 1500, 800],  // 1位〜6位の賞金
        upgradeCostPerLevel: 2500                       // 強化費用 = 現在Lv × この値
    },
    // ---- 難易度 (sp:AIの速さ rb:追い上げ補正 jit:AIのミス量 pm:賞金倍率) ----
    difficulty: [
        { n: 'EASY',   sp: 0.88, rb: 0.09, jit: 1.6, pm: 0.6 },
        { n: 'NORMAL', sp: 1.0,  rb: 0.05, jit: 1.0, pm: 1.0 },
        { n: 'HARD',   sp: 1.06, rb: 0.03, jit: 0.5, pm: 1.3 },
        { n: 'EXPERT', sp: 1.12, rb: 0.0,  jit: 0.2, pm: 1.6 }
    ],
    // ---- 排気量クラス (sp:最高速倍率 ac:加速倍率 pm:賞金倍率) ----
    engineClass: {
        50:  { sp: 0.5,  ac: 0.6,  pm: 0.5 },
        100: { sp: 0.68, ac: 0.75, pm: 0.75 },
        150: { sp: 0.84, ac: 0.9,  pm: 1.0 },
        200: { sp: 1.0,  ac: 1.0,  pm: 1.4 }
    },
    // ---- コース調整 (laps:周回 roadWidth:道幅 prizeMult:賞金倍率 fogDensity:霧の濃さ) ----
    courses: {
        oval:    { laps: 3, roadWidth: 26, prizeMult: 1.0,  fogDensity: 0.0012 },
        circuit: { laps: 3, roadWidth: 22, prizeMult: 1.25, fogDensity: 0.0015 },
        touge:   {         roadWidth: 16, prizeMult: 1.5,  fogDensity: 0.0022 }
    },
    // ---- 走行物理 ----
    physics: {
        accelScale: 0.33,          // 加速の強さ全体
        speedCurve: 1.25,          // 最高速付近の伸びの鈍り方(大きいほど粘る)
        engineBrake: 14,           // アクセルを離した時の減速
        brakePower: 48,            // ブレーキの強さ
        boostAccel: 1.5,           // ブースト中の加速倍率
        boostSpeed: 1.18,          // ブースト中の最高速倍率
        driftStartSpeed: 32,       // ドリフト開始に必要な速度(m/s基準)
        driftEndSpeed: 24,         // この速度を下回るとドリフト終了
        driftAngleMax: 0.48,       // ドリフト時の車体角度(rad)
        driftAngleResponse: 6,     // 車体角度の追従の速さ
        driftChargeRate: 0.42,     // ドリフトのチャージ速度(1で満タン)
        driftMinCharge: 0.45,      // ブーストに必要な最低チャージ
        boostBaseTime: 1.1,        // ブースト基本時間(秒)
        boostChargeTime: 1.1,      // チャージ満タン時の追加時間(秒)
        driftSpeedLoss: 0.04,      // ドリフト中の速度ロス
        turnNormal: 19,            // 通常時の旋回力
        turnDrift: 25,             // ドリフト時の旋回力
        turnSpeedRef: 28,          // 旋回力が最大になる速度
        centrifugal: 0.3,          // 遠心力(コーナーで外に流れる強さ)
        centrifugalDrift: 1.35,    // ドリフト中の遠心力倍率
        latResponseNormal: 12,     // 横移動の反応(通常)
        latResponseDrift: 2.6,     // 横移動の反応(ドリフト・小さいほど滑る)
        wallHitSpeed: 0.82,        // 壁に当たった瞬間の速度保持率
        wallScrape: 1.8            // 壁沿いに擦る時の減速
    },
    // ---- 車の強化1レベルあたりの効果 ----
    upgrade: {
        engineSpeed: 14,           // エンジン: 最高速(km/h)
        engineAccel: 3.5,          // エンジン: 加速
        chassisAccel: 2.2,         // 車体: 加速
        chassisWeight: 0.06,       // 車体: 軽量化
        tiresGrip: 0.12            // タイヤ: グリップ
    },
    // ---- AI ----
    ai: {
        speedBase: 0.84,           // COM RACE: 2番手AIの速さ(1.0で自車と同等)
        speedStep: 0.032,          // 順位が下のAIほど加算される速さ
        battleSpeed: 0.97          // 1対1バトル相手の速さ
    },
    // ---- カメラ ----
    camera: {
        chaseBack: 10.2, chaseHeight: 4.1,   // 追従視点の距離・高さ
        closeBack: 6.5,  closeHeight: 2.5,   // 近接視点の距離・高さ
        follow: 14                           // カメラの追従の速さ
    },
    // ---- 画質 ----
    graphics: {
        shadowMap: 1024,           // 影の解像度(重い場合は512)
        shadowRange: 36            // 影が出る範囲(m)
    },
    // ---- 音量 ----
    audio: {
        master: 0.9,               // 全体音量 0〜1
        engine: 1.0,               // エンジン音の倍率
        screech: 1.0,              // タイヤ鳴きの倍率
        raceBgm: 1.0               // レース中BGMの倍率
    },
    // ---- タイトル曲 ----
    music: {
        enabled: true,
        file: '',                  // 自作曲を使う場合: 'bgm/title.mp3' のようにパスを指定(空なら内蔵シンセ曲)
        volume: 0.5,               // 曲の音量 0〜1
        bpm: 132,                  // 内蔵曲のテンポ
        states: ['TITLE', 'COURSE', 'DEALER'],   // 曲を流す画面
        mix: { drums: 0.5, bass: 0.35, arp: 0.08, pad: 0.04, lead: 0.12 },  // パート別音量
        roots: [45, 41, 48, 43],   // 各小節のベース音(MIDIノート番号) Am F C G
        chords: [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]],   // 各小節の和音
        lead: [                    // メロディ(1小節=16分音符16個, 0=休み)
            [76, 0, 0, 76, 0, 79, 0, 81, 0, 0, 79, 0, 76, 0, 74, 0],
            [77, 0, 0, 77, 0, 81, 0, 79, 0, 0, 77, 0, 74, 0, 72, 0],
            [76, 0, 0, 79, 0, 84, 0, 83, 0, 0, 79, 0, 76, 0, 72, 0],
            [74, 0, 0, 79, 0, 83, 0, 79, 0, 74, 0, 76, 79, 0, 0, 0]
        ]
    },
    // ---- 操作 (キー2か所 + コントローラー1か所) ----
    // キーは KeyboardEvent.code、コントローラーは B番号=ボタン / A軸番号+-=スティック
    controls: {
        deadzone: 0.15,            // スティックの遊び
        defaults: {
            ACCEL:  ['KeyW', 'ArrowUp',    'B7'],   // RT
            BRAKE:  ['KeyS', 'ArrowDown',  'B6'],   // LT
            LEFT:   ['KeyA', 'ArrowLeft',  'A0-'],  // 左スティック←
            RIGHT:  ['KeyD', 'ArrowRight', 'A0+'],  // 左スティック→
            DRIFT:  ['Space', 'ShiftLeft', 'B0'],   // A
            CAMERA: ['KeyC', '',           'B3'],   // Y
            RESET:  ['KeyR', '',           'B4'],   // LB
            PAUSE:  ['Escape', 'KeyP',     'B9']    // START
        }
    }
};

// =====================================================================
//  車両データ・塗装カラー
// =====================================================================
const PAINT_COLORS = ['#ef4444', '#0284c7', '#f59e0b', '#10b981', '#f8fafc', '#1e293b', '#9333ea', '#ec4899'];

const CAR_DB = [
    {
        id: 'sports', name: 'APEX GT-S', jpName: 'スポーツカー', cls: 'SPORTS COUPE', price: 0,
        defaultColor: '#ef4444',
        desc: '低くワイドなエアロクーペ。大型リアウイングを備えたバランス型マシン。',
        baseSpeed: 288, baseAccel: 34, baseGrip: 1.0, baseWeight: 1.0, driftBonus: 1.05
    },
    {
        id: 'sedan', name: 'SOLARIS 4D', jpName: 'セダン', cls: 'SPORTS SEDAN', price: 8000,
        defaultColor: '#0284c7',
        desc: '流麗な4ドアスポーツセダン。安定感が高く高速コーナーが得意。',
        baseSpeed: 282, baseAccel: 32, baseGrip: 1.08, baseWeight: 1.08, driftBonus: 1.0
    },
    {
        id: 'wagon', name: 'VANGUARD TOURER', jpName: 'ワゴン', cls: 'TOURING WAGON', price: 11000,
        defaultColor: '#10b981',
        desc: '長いルーフとルーフレールを持つツーリングワゴン。直進安定性に優れる。',
        baseSpeed: 278, baseAccel: 31, baseGrip: 1.12, baseWeight: 1.14, driftBonus: 0.98
    },
    {
        id: 'minivan', name: 'GRAND ROYAL V6', jpName: 'ミニバン', cls: 'PREMIUM MINIVAN', price: 14000,
        defaultColor: '#f8fafc',
        desc: '堂々たるプレミアムミニバン。重量級だがエンジン強化で驚異の伸びを見せる。',
        baseSpeed: 272, baseAccel: 29, baseGrip: 1.02, baseWeight: 1.25, driftBonus: 0.95
    },
    {
        id: 'van', name: 'HI-CARGO EXPRESS', jpName: '商用車', cls: 'COMMERCIAL VAN', price: 16000,
        defaultColor: '#f8fafc',
        desc: 'キャブオーバー商用バン。意外にもリアが綺麗に滑る隠れドリフトマシン。',
        baseSpeed: 268, baseAccel: 33, baseGrip: 0.96, baseWeight: 1.18, driftBonus: 1.18
    },
    {
        id: 'f1', name: 'APEX FORMULA-X', jpName: 'F1', cls: 'OPEN-WHEEL F1', price: 160000,
        defaultColor: '#f59e0b',
        desc: 'HALO搭載のオープンホイールF1マシン。異次元の最高速とダウンフォース。',
        baseSpeed: 345, baseAccel: 46, baseGrip: 1.38, baseWeight: 0.72, driftBonus: 1.15
    }
];
