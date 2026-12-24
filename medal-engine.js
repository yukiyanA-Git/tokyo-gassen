// Extensible 2.5D Medal Pusher Engine for Tokyo Conquest
// Incorporates Pillowfort prototype core mechanics + 7 gameplay/balance improvements

// ============================================================================
// 1. EXTENSIBLE DATA REGISTRIES (Coin Types, Gimmicks, Stage Themes)
// ============================================================================
const MEDAL_COIN_TYPES = {
  normal: {
    id: 'normal',
    label: '通常メダル',
    radiusScale: 1.0,
    dominationGain: 1.6,
    fundReward: 40,
    baseColor: '#b45309',
    faceColor: '#fde047',
    faceMid: '#f59e0b',
    rimColor: '#fef9c3',
    onPayout: null
  },
  gold3: {
    id: 'gold3',
    label: '大判メダル',
    radiusScale: 1.15,
    dominationGain: 4.5,
    fundReward: 140,
    baseColor: '#be185d',
    faceColor: '#f9a8d4',
    faceMid: '#ec4899',
    rimColor: '#fdf2f8',
    onPayout: (engine, coin) => {
      engine.addFloatingText(coin.x, coin.y - 26, '💎 大判ボーナス! +💰140', '#f472b6');
    }
  },
  shock: {
    id: 'shock',
    label: '衝撃メダル',
    radiusScale: 1.08,
    dominationGain: 2.5,
    fundReward: 80,
    baseColor: '#0284c7',
    faceColor: '#67e8f9',
    faceMid: '#06b6d4',
    rimColor: '#ecfeff',
    onLand: (engine, coin) => {
      engine.spawnBurst(coin.x, coin.y, '#22d3ee', 22);
      engine.addFloatingText(coin.x, coin.y - 16, '⚡ SHOCK WAVE!', '#67e8f9');
      for (const c of engine.coins) {
        if (c === coin || c.state !== 'table') continue;
        const dx = c.x - coin.x;
        const dy = c.y - coin.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 76 && dist > 0.1) {
          c.vx += (dx / dist) * 95;
          c.vy += Math.max(45, (dy / dist) * 115);
        }
      }
    },
    onPayout: null
  },
  breaker: {
    id: 'breaker',
    label: '盾割りメダル',
    radiusScale: 1.08,
    dominationGain: 2.2,
    fundReward: 60,
    baseColor: '#6d28d9',
    faceColor: '#ddd6fe',
    faceMid: '#8b5cf6',
    rimColor: '#f5f3ff',
    onLand: (engine, coin) => {
      if (engine.defenseShield && engine.defenseShield.active) {
        engine.damageDefenseShield(2);
        engine.spawnBurst(coin.x, coin.y, '#c4b5fd', 20);
        engine.addFloatingText(coin.x, coin.y - 16, '🛡️ 防衛シールド破壊!', '#ddd6fe');
      }
    },
    onPayout: null
  },
  core: {
    id: 'core',
    label: 'コアコイン',
    radiusScale: 1.38,
    dominationGain: 22.0,
    fundReward: 500,
    baseColor: '#b91c1c',
    faceColor: '#fda4af',
    faceMid: '#ef4444',
    rimColor: '#fef08a',
    isCore: true,
    onPayout: (engine, coin) => {
      engine.coreCoinsCollected++;
      engine.spawnBurst(coin.x, coin.y, '#fde047', 36);
      engine.addFloatingText(coin.x, coin.y - 28, '👑 CORE GET! 支配度+22%!', '#fde047');
      if (engine.targetRegion && engine.targetRegion.domination + 22 < 100) {
        setTimeout(() => engine.spawnCoreCoinOnTable(), 900);
      }
    }
  }
};

const MEDAL_STAGE_PRESETS = {
  mountain: {
    id: 'mountain',
    badgeName: '山間・農村盤面',
    theme: { top: '#064e3b', mid: '#1e1b4b', bot: '#0f172a', accent: '#34d399', glow: '#6ee7b7', tableTop: '#1f4b43', tableBot: '#0f2e2a' },
    signText: '奥多摩山風',
    signWidth: 126,
    signSpeed: 1.35,
    signRange: 132,
    tableInset: 0,
    sideoutWidth: 14,
    sideoutYStart: 645,
    specialRate: 0.16,
    hasDefenseShield: true,
    gimmickType: 'wind'
  },
  residential: {
    id: 'residential',
    badgeName: '住宅街・標準盤面',
    theme: { top: '#1e3a8a', mid: '#312e81', bot: '#0f172a', accent: '#fbbf24', glow: '#38bdf8', tableTop: '#334155', tableBot: '#1e293b' },
    signText: '多摩住宅街',
    signWidth: 130,
    signSpeed: 1.48,
    signRange: 140,
    tableInset: 4,
    sideoutWidth: 15,
    sideoutYStart: 635,
    specialRate: 0.18,
    hasDefenseShield: true,
    gimmickType: 'none'
  },
  river: {
    id: 'river',
    badgeName: '河川・橋盤面',
    theme: { top: '#0c4a6e', mid: '#164e63', bot: '#0f172a', accent: '#22d3ee', glow: '#67e8f9', tableTop: '#155e75', tableBot: '#0f172a' },
    signText: '多摩川激流',
    signWidth: 132,
    signSpeed: 1.55,
    signRange: 142,
    tableInset: 6,
    sideoutWidth: 16,
    sideoutYStart: 625,
    specialRate: 0.20,
    hasDefenseShield: true,
    gimmickType: 'river_current'
  },
  shopping: {
    id: 'shopping',
    badgeName: '商店街・ネオン盤面',
    theme: { top: '#4a044e', mid: '#3b0764', bot: '#1e1b4b', accent: '#f472b6', glow: '#fde047', tableTop: '#3b264d', tableBot: '#1e1b4b' },
    signText: '駅前商店街',
    signWidth: 134,
    signSpeed: 1.70,
    signRange: 130,
    tableInset: 10,
    sideoutWidth: 18,
    sideoutYStart: 620,
    specialRate: 0.30,
    hasDefenseShield: true,
    gimmickType: 'none'
  },
  tachikawa: {
    id: 'tachikawa',
    badgeName: '特別盤面・立川駅改札',
    theme: { top: '#064e3b', mid: '#0f766e', bot: '#0f172a', accent: '#10b981', glow: '#38bdf8', tableTop: '#1e3a3a', tableBot: '#0f172a' },
    signText: '立川駅改札',
    signWidth: 140,
    signSpeed: 1.75,
    signRange: 140,
    tableInset: 10,
    sideoutWidth: 16,
    sideoutYStart: 625,
    specialRate: 0.24,
    hasDefenseShield: true,
    gimmickType: 'station_gate'
  },
  shinjuku: {
    id: 'shinjuku',
    badgeName: '新宿・ネオン狂想盤面',
    theme: { top: '#2e1065', mid: '#3b0764', bot: '#1e1b4b', accent: '#f472b6', glow: '#22d3ee', tableTop: '#334155', tableBot: '#1e293b' },
    signText: '新宿不夜城',
    signWidth: 142,
    signSpeed: 1.65,
    signRange: 146,
    tableInset: 0,
    sideoutWidth: 24,
    sideoutYStart: 445,
    specialRate: 0.18,
    hasDefenseShield: true,
    gimmickType: 'none'
  }
};

// ============================================================================
// 2. MEDAL PUSHER ENGINE CLASS
// ============================================================================
class TokyoMedalEngine {
  constructor(canvasId, gameInstance, callbacks = {}) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.game = gameInstance;
    this.callbacks = callbacks;

    // Logical Board Size (Portrait mobile-friendly)
    this.W = 540;
    this.H = 820;
    if (this.canvas) {
      this.canvas.width = this.W;
      this.canvas.height = this.H;
    }

    // Geometry constants (smaller coin radius = 13.5 for dense layered mountain)
    this.COIN_R = 13.5;
    this.TABLE_LEFT = 42;
    this.TABLE_RIGHT = 498;
    this.SIDEOUT_LEFT_X = 66;
    this.SIDEOUT_RIGHT_X = 474;
    this.PAYOUT_Y = 742;
    this.DROP_RAIL_Y = 108;
    this.DROP_MIN_X = 72;
    this.DROP_MAX_X = 468;
    this.SIGN_Y = 166;
    this.CHOCKER_Y = 232;
    this.CHOCKER_XS = [118, 270, 422];
    this.CHOCKER_R = 24;
    this.PUSHER_BACK_Y = 266;
    this.PUSHER_MIN_FRONT_Y = 336;
    this.PUSHER_MAX_FRONT_Y = 418;
    this.PUSHER_FEVER_MAX_Y = 426;

    // State
    this.isRunning = false;
    this.rafId = null;
    this.lastTime = 0;
    this.simTime = 0;
    this.coinCost = 100;
    this.boardOrientation = 'bottom_up';
    this.recentDropActivityTimer = 0;
    this.isPreSettling = false;

    this.sourceRegionId = null;
    this.targetRegionId = null;
    this.targetRegion = null;
    this.stageConfig = MEDAL_STAGE_PRESETS.shinjuku;

    // Entities
    this.coins = [];
    this.nextCoinId = 1;
    this.chockers = [];
    this.neonSign = { x: 270, y: this.SIGN_Y, width: 136, height: 34, angle: 0, vx: 0, hitFlash: 0 };
    this.pegs = [];
    this.defenseShield = { active: true, hp: 3, maxHp: 3, downTimer: 0, x: 270, y: 585, width: 112 };

    // Pusher & Multi-Stage Fever
    this.pusherFrontY = this.PUSHER_MIN_FRONT_Y;
    this.pusherPhase = 0;
    this.feverStage = 0; // 0: collecting 3 chockers, 1: chockers lit -> hit sign/bonus gate to ignite fever!
    this.feverActive = false;
    this.feverTimer = 0;
    this.feverDropsRemaining = 0;
    this.feverDropCooldown = 0;

    // Input & Anti-Center-Spam
    this.aimX = 270;
    this.isPointerHeld = false;
    this.dropCooldown = 0;
    this.inputLockTimer = 0; // Prevents accidental coin drop when clicking Start / Retry
    this.centerSpamHeat = 0; // 0..1 increases scatter & cooldown when spamming center

    // Stats & VFX
    this.coinsDropped = 0;
    this.coinsPaidOut = 0;
    this.coinsLostSideout = 0;
    this.coreCoinsCollected = 0;
    this.isConquered = false;
    this.particles = [];
    this.floatingTexts = [];
    this.shakeTimer = 0;
    this.sideoutFlashL = 0;
    this.sideoutFlashR = 0;

    this.initInput();
    this.backdropCache = {};
    this.coinSpriteCache = {};
    this.initVisualCaches();
  }

  initVisualCaches() {
    if (typeof document === 'undefined') return;
    // 1. Pre-bake Coin Sprites with luminous metallic gradient & shine
    Object.values(MEDAL_COIN_TYPES).forEach(t => {
      const r = this.COIN_R * t.radiusScale;
      const pad = 6;
      const w = Math.ceil((r + pad) * 2);
      const h = Math.ceil((r * 0.78 + pad) * 2 + 4);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const xctx = c.getContext('2d');
      const cx = w / 2;
      const cy = h / 2 - 1;
      const ry = r * 0.76;

      // Soft drop shadow
      xctx.fillStyle = 'rgba(0,0,0,0.48)';
      xctx.beginPath();
      xctx.ellipse(cx, cy + 4, r, ry, 0, 0, Math.PI * 2);
      xctx.fill();

      // 3D rim thickness
      xctx.fillStyle = t.baseColor;
      xctx.beginPath();
      xctx.ellipse(cx, cy + 2.5, r, ry, 0, 0, Math.PI * 2);
      xctx.fill();

      // Metallic radiant face gradient
      const g = xctx.createRadialGradient(cx - r * 0.3, cy - ry * 0.35, 1, cx, cy, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.28, t.faceColor);
      g.addColorStop(0.85, t.faceMid || t.faceColor);
      g.addColorStop(1, t.baseColor);
      xctx.fillStyle = g;
      xctx.beginPath();
      xctx.ellipse(cx, cy, r * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
      xctx.fill();

      // Crisp inner ring
      xctx.strokeStyle = t.rimColor;
      xctx.lineWidth = t.isCore ? 2.2 : 1.3;
      xctx.beginPath();
      xctx.ellipse(cx, cy, r * 0.68, ry * 0.68, 0, 0, Math.PI * 2);
      xctx.stroke();

      if (t.isCore) {
        xctx.fillStyle = '#ffffff';
        xctx.font = 'bold 10px sans-serif';
        xctx.textAlign = 'center';
        xctx.textBaseline = 'middle';
        xctx.fillText('CORE', cx, cy);
      } else if (t.id === 'shock') {
        xctx.fillStyle = '#ffffff';
        xctx.font = 'bold 10px sans-serif';
        xctx.textAlign = 'center';
        xctx.textBaseline = 'middle';
        xctx.fillText('⚡', cx, cy);
      } else if (t.id === 'breaker') {
        xctx.fillStyle = '#ffffff';
        xctx.font = 'bold 10px sans-serif';
        xctx.textAlign = 'center';
        xctx.textBaseline = 'middle';
        xctx.fillText('🛡️', cx, cy);
      }

      this.coinSpriteCache[t.id] = { canvas: c, halfW: cx, halfH: cy };
    });
  }

  getBackdropForPreset(preset) {
    if (this.backdropCache[preset.id]) return this.backdropCache[preset.id];
    if (typeof document === 'undefined') return null;

    const c = document.createElement('canvas');
    c.width = this.W;
    c.height = this.H;
    const xctx = c.getContext('2d');
    const th = preset.theme;

    // Bright luminous neon skyline gradient
    const bg = xctx.createLinearGradient(0, 0, 0, this.H);
    bg.addColorStop(0, th.top);
    bg.addColorStop(0.35, th.mid);
    bg.addColorStop(1, th.bot || '#0f172a');
    xctx.fillStyle = bg;
    xctx.fillRect(0, 0, this.W, this.H);

    // Ambient Pink & Cyan Neon Glow Blobs in upper sky
    const gPink = xctx.createRadialGradient(120, 120, 10, 120, 120, 200);
    gPink.addColorStop(0, 'rgba(244, 114, 182, 0.32)');
    gPink.addColorStop(1, 'rgba(244, 114, 182, 0)');
    xctx.fillStyle = gPink;
    xctx.fillRect(0, 0, this.W, 340);

    const gCyan = xctx.createRadialGradient(420, 140, 10, 420, 140, 210);
    gCyan.addColorStop(0, 'rgba(34, 211, 238, 0.30)');
    gCyan.addColorStop(1, 'rgba(34, 211, 238, 0)');
    xctx.fillStyle = gCyan;
    xctx.fillRect(0, 0, this.W, 340);

    // Archetype-specific upper background scenery (Mountain, Residential, River, Shopping, Tachikawa, Shinjuku)
    if (preset.id === 'mountain') {
      // Starry mountain sky + layered forest peaks + subtle valley river
      xctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      for (let s = 0; s < 26; s++) {
        const sx = (s * 73 + 29) % (this.W - 40) + 20;
        const sy = (s * 41 + 17) % 130 + 14;
        xctx.fillRect(sx, sy, (s % 3 === 0) ? 2.2 : 1.4, (s % 3 === 0) ? 2.2 : 1.4);
      }
      // Far mountain ridge
      xctx.fillStyle = 'rgba(6, 78, 59, 0.72)';
      xctx.beginPath();
      xctx.moveTo(0, 266);
      xctx.lineTo(0, 175); xctx.lineTo(95, 112); xctx.lineTo(190, 170);
      xctx.lineTo(295, 98); xctx.lineTo(410, 165); xctx.lineTo(495, 118); xctx.lineTo(this.W, 162);
      xctx.lineTo(this.W, 266); xctx.closePath(); xctx.fill();
      // Near forested ridge + pine silhouettes
      xctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
      xctx.beginPath();
      xctx.moveTo(0, 266);
      xctx.lineTo(0, 210); xctx.lineTo(120, 165); xctx.lineTo(255, 212);
      xctx.lineTo(395, 158); xctx.lineTo(this.W, 205);
      xctx.lineTo(this.W, 266); xctx.closePath(); xctx.fill();
      xctx.fillStyle = 'rgba(52, 211, 153, 0.32)';
      for (let tx = 24; tx < this.W - 20; tx += 34) {
        const thTree = 22 + (tx % 15);
        xctx.beginPath();
        xctx.moveTo(tx, 264 - thTree);
        xctx.lineTo(tx - 11, 264);
        xctx.lineTo(tx + 11, 264);
        xctx.closePath();
        xctx.fill();
      }
    } else if (preset.id === 'residential') {
      // Suburban pitched-roof houses + warm glowing windows + crescent moon
      xctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
      xctx.beginPath(); xctx.arc(462, 58, 16, 0, Math.PI * 2); xctx.fill();
      xctx.fillStyle = th.top;
      xctx.beginPath(); xctx.arc(469, 54, 14, 0, Math.PI * 2); xctx.fill();
      const houses = [
        { x: 24, w: 68, h: 72 }, { x: 102, w: 58, h: 58 }, { x: 168, w: 74, h: 66 },
        { x: 304, w: 70, h: 62 }, { x: 384, w: 62, h: 74 }, { x: 454, w: 64, h: 60 }
      ];
      houses.forEach((hb, idx) => {
        const by = 266 - hb.h;
        xctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        xctx.fillRect(hb.x, by + 20, hb.w, hb.h - 20);
        xctx.beginPath();
        xctx.moveTo(hb.x - 5, by + 22);
        xctx.lineTo(hb.x + hb.w * 0.5, by);
        xctx.lineTo(hb.x + hb.w + 5, by + 22);
        xctx.closePath();
        xctx.fill();
        xctx.strokeStyle = idx % 2 === 0 ? 'rgba(56, 189, 248, 0.35)' : 'rgba(251, 191, 36, 0.35)';
        xctx.lineWidth = 1.5;
        xctx.stroke();
        // Warm house windows
        xctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
        xctx.fillRect(hb.x + 12, by + 32, 12, 12);
        xctx.fillRect(hb.x + hb.w - 24, by + 32, 12, 12);
      });
    } else if (preset.id === 'river') {
      // Arched bridge truss + shimmering cyan river waves
      xctx.fillStyle = 'rgba(14, 116, 144, 0.48)';
      xctx.fillRect(0, 218, this.W, 48);
      xctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
      xctx.lineWidth = 2;
      for (let wy = 228; wy <= 258; wy += 12) {
        xctx.beginPath();
        for (let wx = 0; wx <= this.W; wx += 36) {
          if (wx === 0) xctx.moveTo(wx, wy);
          else xctx.quadraticCurveTo(wx - 18, wy - 5, wx, wy);
        }
        xctx.stroke();
      }
      // Bridge arch & deck
      xctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
      xctx.lineWidth = 4;
      xctx.beginPath();
      xctx.moveTo(20, 218);
      xctx.quadraticCurveTo(this.W / 2, 118, this.W - 20, 218);
      xctx.stroke();
      xctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
      xctx.fillRect(0, 206, this.W, 12);
    } else if (preset.id === 'shopping') {
      // Festive shopping arcade arch + glowing shop lanterns
      xctx.strokeStyle = 'rgba(244, 114, 182, 0.65)';
      xctx.lineWidth = 4;
      xctx.beginPath();
      xctx.arc(this.W / 2, 256, 215, Math.PI, 0);
      xctx.stroke();
      xctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      xctx.lineWidth = 2;
      xctx.beginPath();
      xctx.arc(this.W / 2, 256, 198, Math.PI, 0);
      xctx.stroke();
      // Hanging neon lanterns along the arcade
      for (let a = 0.12; a <= 0.88; a += 0.095) {
        const ang = Math.PI + a * Math.PI;
        const lx = this.W / 2 + Math.cos(ang) * 206;
        const ly = 256 + Math.sin(ang) * 206;
        xctx.fillStyle = (Math.round(a * 10) % 2 === 0) ? 'rgba(244, 114, 182, 0.75)' : 'rgba(253, 224, 71, 0.75)';
        xctx.beginPath(); xctx.arc(lx, ly, 6.5, 0, Math.PI * 2); xctx.fill();
      }
      // Shopfronts
      for (let sx = 24; sx < this.W - 40; sx += 96) {
        xctx.fillStyle = 'rgba(15, 23, 42, 0.6)';
        xctx.fillRect(sx, 196, 76, 70);
        xctx.fillStyle = 'rgba(244, 114, 182, 0.35)';
        xctx.fillRect(sx, 196, 76, 16);
      }
    } else if (preset.id === 'tachikawa') {
      // Tachikawa Station canopy roof + elevated monorail silhouette
      xctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      xctx.fillRect(0, 198, this.W, 68);
      xctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
      xctx.lineWidth = 3;
      xctx.beginPath(); xctx.moveTo(0, 198); xctx.lineTo(this.W, 198); xctx.stroke();
      // Station roof trusses
      for (let rx = 30; rx < this.W; rx += 60) {
        xctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
        xctx.lineWidth = 2;
        xctx.beginPath(); xctx.moveTo(rx, 198); xctx.lineTo(rx + 30, 152); xctx.lineTo(rx + 60, 198); xctx.stroke();
      }
      // Monorail train silhouette
      xctx.fillStyle = 'rgba(30, 58, 138, 0.8)';
      xctx.fillRect(110, 122, 320, 26);
      xctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
      xctx.lineWidth = 2;
      xctx.strokeRect(110, 122, 320, 26);
      xctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
      for (let wx = 128; wx <= 395; wx += 36) {
        xctx.fillRect(wx, 128, 22, 11);
      }
    } else {
      // Stylized Neon Skyline Buildings in Upper Background (Shinjuku / Urban fallback)
      const buildings = [
        { x: 18, w: 48, h: 150, col: 'rgba(244, 114, 182, 0.25)' },
        { x: 70, w: 62, h: 195, col: 'rgba(34, 211, 238, 0.22)' },
        { x: 138, w: 54, h: 135, col: 'rgba(251, 191, 36, 0.20)' },
        { x: 348, w: 54, h: 145, col: 'rgba(244, 114, 182, 0.22)' },
        { x: 406, w: 66, h: 200, col: 'rgba(34, 211, 238, 0.24)' },
        { x: 476, w: 46, h: 160, col: 'rgba(251, 191, 36, 0.20)' }
      ];
      buildings.forEach(b => {
        const by = 266 - b.h;
        xctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        xctx.fillRect(b.x, by, b.w, b.h);
        xctx.strokeStyle = b.col;
        xctx.lineWidth = 1.5;
        xctx.strokeRect(b.x, by, b.w, b.h);
        xctx.fillStyle = b.col;
        for (let wy = by + 12; wy < 252; wy += 16) {
          for (let wx = b.x + 8; wx < b.x + b.w - 10; wx += 12) {
            if ((wx + wy) % 3 !== 0) xctx.fillRect(wx, wy, 6, 8);
          }
        }
      });
    }

    // Subtle arcade perspective grid in upper zone
    xctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    xctx.lineWidth = 1;
    for (let x = this.TABLE_LEFT; x <= this.TABLE_RIGHT; x += 38) {
      xctx.beginPath(); xctx.moveTo(x, 0); xctx.lineTo(x, this.PUSHER_BACK_Y); xctx.stroke();
    }

    this.backdropCache[preset.id] = c;
    return c;
  }

  initInput() {
    if (!this.canvas) return;

    const getBoardX = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.W / rect.width;
      return Math.max(this.DROP_MIN_X, Math.min(this.DROP_MAX_X, (clientX - rect.left) * scaleX));
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.isRunning || this.isConquered || this.inputLockTimer > 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (this.canvas.setPointerCapture && e.pointerId !== undefined) {
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      }
      this.aimX = getBoardX(e.clientX);
      this.isPointerHeld = true;
      this.tryDropPlayerCoin(this.aimX);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isRunning) return;
      this.aimX = getBoardX(e.clientX);
    });

    const releaseHold = (e) => {
      this.isPointerHeld = false;
      if (e && this.canvas.releasePointerCapture && e.pointerId !== undefined) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      }
    };
    window.addEventListener('pointerup', releaseHold);
    window.addEventListener('pointercancel', releaseHold);
  }

  resolveStagePreset(targetRegion) {
    if (!targetRegion) return MEDAL_STAGE_PRESETS.shinjuku;
    if (targetRegion.boardArchetype && MEDAL_STAGE_PRESETS[targetRegion.boardArchetype]) {
      return MEDAL_STAGE_PRESETS[targetRegion.boardArchetype];
    }
    if (targetRegion.name && targetRegion.name.includes('新宿')) return MEDAL_STAGE_PRESETS.shinjuku;
    return MEDAL_STAGE_PRESETS.residential;
  }

  // V2 Vertical Slice Session Entry
  startV2Session(regionConfig, regionState, bringCoins, activeRewards = {}) {
    this.v2Mode = true;
    this.v2CoinsLeft = bringCoins;
    this.v2RequiredPoints = regionConfig.requiredPoints || 60;
    const rawDom = regionState ? Math.max(0, Math.min(100, Number(regionState.domination) || 0)) : 0;
    this.v2StartDomination = Math.round(rawDom * 10) / 10;
    const syncedPts = Math.round((this.v2StartDomination / 100) * this.v2RequiredPoints * 10) / 10;
    const rawPts = regionState ? (Number(regionState.points) || 0) : 0;
    this.v2CurrentPoints = Math.abs((rawPts / this.v2RequiredPoints) * 100 - this.v2StartDomination) > 0.2
      ? syncedPts
      : rawPts;
    this.v2ReturnRate = (typeof TAMA_SLICE_CONFIG !== 'undefined' ? TAMA_SLICE_CONFIG.frontReturnRate : 0.70);
    this.v2ReturnCredit = 0;
    this.sideoutGuardCharges = Math.min(3, activeRewards.sideout_guard || 0);
    this.extraSpecialCount = Math.min(3, activeRewards.extra_special || 0);
    this.difficultyTier = regionConfig.difficultyTier || 1;
    this.zeroCoinsGraceTimer = 0;
    this.sessionEnded = false;

    this.targetRegion = {
      id: regionConfig.id,
      name: regionConfig.name,
      specialty: regionConfig.specialtyName || regionConfig.landmarkGimmick,
      domination: this.v2StartDomination,
      boardArchetype: regionConfig.boardArchetype
    };
    this.targetRegionId = regionConfig.id;
    this.sourceRegionId = null;

    this._initSessionCore(regionConfig);
  }

  startSession(sourceId, targetId) {
    this.v2Mode = false;
    this.sourceRegionId = sourceId;
    this.targetRegionId = targetId;
    this.targetRegion = this.game.regions[targetId];
    if (!this.targetRegion) return;
    if (this.targetRegion.domination === undefined) this.targetRegion.domination = 0;
    this.difficultyTier = 3;
    this.sideoutGuardCharges = 0;
    this.extraSpecialCount = 0;
    this.sessionEnded = false;

    this._initSessionCore(this.targetRegion);
  }

  _initSessionCore(regionObj) {
    this.stop();
    this.stageConfig = this.resolveStagePreset(regionObj);
    this.boardSignText = (regionObj && regionObj.signText) ? regionObj.signText : ((regionObj && regionObj.name) ? regionObj.name : this.stageConfig.signText);

    // Apply board width & sideout geometry per archetype + difficulty
    const inset = (this.stageConfig.tableInset || 0) + Math.max(0, (this.difficultyTier - 2) * 3);
    this.TABLE_LEFT = 42 + inset;
    this.TABLE_RIGHT = 498 - inset;
    const sWidth = this.stageConfig.sideoutWidth || 24;
    this.SIDEOUT_LEFT_X = this.TABLE_LEFT + sWidth;
    this.SIDEOUT_RIGHT_X = this.TABLE_RIGHT - sWidth;
    this.DROP_MIN_X = this.TABLE_LEFT + 26;
    this.DROP_MAX_X = this.TABLE_RIGHT - 26;

    this.isConquered = !this.v2Mode && (this.targetRegion.domination >= 100);
    if (this.v2Mode && this.targetRegion.domination >= 100) {
      // Allow re-challenging 100% conquered towns in V2!
      this.isConquered = false;
    }

    this.coins = [];
    this.nextCoinId = 1;
    this.simTime = 0;
    this.pusherPhase = 0;
    this.pusherFrontY = this.PUSHER_MIN_FRONT_Y;
    this.feverStage = 0;
    this.feverActive = false;
    this.feverTimer = 0;
    this.feverDropsRemaining = 0;
    this.feverSignHitsRequired = this.difficultyTier <= 3 ? 3 : 4;
    this.coinsDropped = 0;
    this.coinsPaidOut = 0;
    this.coinsReturned = 0;
    this.coinsLostSideout = 0;
    this.coreCoinsCollected = 0;
    this.particles = [];
    this.floatingTexts = [];
    this.dropCooldown = 0;
    this.centerSpamHeat = 0;
    this.isPointerHeld = false;
    this.inputLockTimer = 0.40;
    this.zeroCoinsGraceTimer = 0;

    const gimmickCount = this.v2Mode ? 0 : (this.game.unlockedMedalGimmicks || []).length;
    const extraR = Math.min(8, gimmickCount * 1.5);
    this.effectiveChockerR = this.CHOCKER_R + extraR;

    this.chockers = this.CHOCKER_XS.map((x, idx) => ({
      index: idx,
      x,
      y: this.CHOCKER_Y,
      lit: false,
      pulseTimer: 0
    }));

    this.neonSign = {
      x: this.W / 2,
      y: this.SIGN_Y,
      width: Math.max(114, Math.min(124, this.stageConfig.signWidth)),
      height: 28,
      angle: 0,
      vx: 0,
      hitFlash: 0,
      stage2Hits: 0,
      turnWarning: 0,
      cyclePeriod: 14.0,
      dwellTime: 1.6
    };

    this.pegs = [
      { x: 132, y: 196, r: 6 },
      { x: 202, y: 184, r: 6 },
      { x: 270, y: 198, r: 6 },
      { x: 338, y: 184, r: 6 },
      { x: 408, y: 196, r: 6 },
      { x: this.TABLE_LEFT + 44, y: 248, r: 7 },
      { x: this.TABLE_RIGHT - 44, y: 248, r: 7 }
    ];

    const shieldHp = 3 + Math.floor((this.difficultyTier || 1) / 2);
    this.defenseShield = {
      active: this.stageConfig.hasDefenseShield,
      hp: shieldHp,
      maxHp: shieldHp,
      downTimer: 0,
      x: this.W / 2,
      y: 590,
      width: 132 + (this.difficultyTier || 1) * 4
    };

    // Tachikawa Station Gate Flappers
    this.stationGates = [
      { x: this.W / 2 - 78, y: 492, width: 82, open: true },
      { x: this.W / 2 + 78, y: 492, width: 82, open: false }
    ];

    this.populateInitialPile();

    // Inject extra special coins from V2 specialty reward!
    for (let s = 0; s < (this.extraSpecialCount || 0); s++) {
      const sx = this.W / 2 + (s - 1) * 45;
      const sc = this.createCoin(sx, 480 + s * 18, s % 2 === 0 ? 'shock' : 'gold3', 'table', 1);
      this.coins.push(sc);
    }

    this.updateDOM();
    this.isRunning = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  stop() {
    this.isRunning = false;
    this.isPointerHeld = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  isBottomUp() {
    return this.boardOrientation === 'bottom_up';
  }

  setBoardOrientation(mode) {
    this.boardOrientation = (mode === 'top_down') ? 'top_down' : 'bottom_up';
  }

  playSideoutTone() {
    try {
      const AudioCtx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return;
      if (!this._audioCtx) this._audioCtx = new AudioCtx();
      if (this._audioCtx.state === 'suspended') this._audioCtx.resume().catch(() => {});
      const now = this._audioCtx.currentTime;
      const osc = this._audioCtx.createOscillator();
      const gain = this._audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(this._audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch (_) {}
  }

  createCoin(x, y, typeId = 'normal', state = 'table', layer = 0) {
    const type = MEDAL_COIN_TYPES[typeId] || MEDAL_COIN_TYPES.normal;
    return {
      id: this.nextCoinId++,
      typeId: type.id,
      x,
      y,
      vx: 0,
      vy: 0,
      z: layer,
      layer,
      angle: 0,
      vAngle: 0,
      radius: this.COIN_R * type.radiusScale,
      state,
      shimmer: Math.random() * Math.PI * 2,
      hitSignCooldown: 0,
      passedChockers: 0,
      exitTimer: 0,
      tipTilt: 0,
      landedEventDone: false
    };
  }

  populateInitialPile() {
    const r = this.COIN_R;
    const dx = r * 2.04;
    const dy = r * 1.84;

    // 1. Coins on Pusher Shelf (2 rows behind PUSHER_MIN_FRONT_Y so 1st drop immediately pushes forward)
    const shelfMinX = this.SIDEOUT_LEFT_X + 26;
    const shelfMaxX = this.SIDEOUT_RIGHT_X - 26;
    for (let y = 294; y <= 322; y += 26) {
      for (let x = shelfMinX; x <= shelfMaxX; x += dx * 1.15) {
        this.coins.push(this.createCoin(x + (Math.random() - 0.5) * 3, y, 'normal', 'table', 0));
      }
    }

    // 2. Dense Base Layer (Layer 0) clear of max pusher stroke (418 + radius = 431.5)
    let rowIdx = 0;
    for (let y = 432; y <= 720; y += dy) {
      const offset = rowIdx % 2 === 0 ? 0 : dx * 0.5;
      const margin = y > this.stageConfig.sideoutYStart - 24 ? 28 : 16;
      const minX = this.SIDEOUT_LEFT_X + margin;
      const maxX = this.SIDEOUT_RIGHT_X - margin;
      for (let x = minX + offset; x <= maxX; x += dx) {
        let typeId = 'normal';
        const rnd = Math.random();
        if (rnd < 0.05) typeId = 'gold3';
        else if (rnd < 0.08) typeId = 'shock';
        else if (rnd < 0.11) typeId = 'breaker';
        this.coins.push(this.createCoin(x + (Math.random() - 0.5) * 2.5, Math.min(722, y + (Math.random() - 0.5) * 2), typeId, 'table', 0));
      }
      rowIdx++;
    }

    // 3. Upper Stacked Layer (Layer 1) forming a dense mountain
    let upRow = 0;
    for (let y = 456; y <= 676; y += dy * 1.25) {
      const offset = upRow % 2 === 0 ? 10 : 10 + dx * 0.5;
      const taper = Math.abs(y - 565) * 0.22;
      for (let x = 118 + taper + offset; x <= 422 - taper; x += dx * 1.16) {
        if (Math.random() < 0.22) continue;
        const typeId = Math.random() < 0.08 ? 'gold3' : 'normal';
        this.coins.push(this.createCoin(x + (Math.random() - 0.5) * 4, y + (Math.random() - 0.5) * 3, typeId, 'table', 1));
      }
      upRow++;
    }

    // 4. Core Coin in the center of the mountain!
    this.spawnCoreCoinOnTable();

    // 5. Real pre-settling warmup (2.5s of actual pusher strokes + physics) so 0-drop idle is 100% stable from frame 0!
    this.isPreSettling = true;
    const warmupDt = 1 / 60;
    const baseSpeed = 1.65 + ((this.difficultyTier || 3) - 1) * 0.18;
    for (let f = 0; f < 150; f++) {
      const prevY = this.pusherFrontY;
      this.pusherPhase += warmupDt * baseSpeed;
      const stroke01 = 0.5 - 0.5 * Math.cos(this.pusherPhase);
      this.pusherFrontY = this.PUSHER_MIN_FRONT_Y + stroke01 * (this.PUSHER_MAX_FRONT_Y - this.PUSHER_MIN_FRONT_Y);
      const dY = this.pusherFrontY - prevY;

      for (let i = 0; i < this.coins.length; i++) {
        this.stepTableCoin(this.coins[i], warmupDt, dY);
      }
      this.solveCoinCollisions(dY);

      for (let i = this.coins.length - 1; i >= 0; i--) {
        const c = this.coins[i];
        if (c.layer === 1) {
          let hasSup = false;
          for (let j = 0; j < this.coins.length; j++) {
            const o = this.coins[j];
            if (o !== c && o.layer === 0 && Math.hypot(c.x - o.x, c.y - o.y) < c.radius * 1.45) {
              hasSup = true;
              break;
            }
          }
          if (!hasSup) c.layer = 0;
        }
        const isOutY = c.y >= this.PAYOUT_Y - 10;
        const isOutX = c.y > this.stageConfig.sideoutYStart && (c.x < this.SIDEOUT_LEFT_X + 4 || c.x > this.SIDEOUT_RIGHT_X - 4);
        if (isOutY || isOutX) {
          if (c.typeId === 'core') {
            c.x = 270; c.y = 520; c.vx = 0; c.vy = 0;
          } else {
            this.coins.splice(i, 1);
          }
        }
      }
    }

    // Reset pusher to clean starting stroke and zero velocities
    this.isPreSettling = false;
    this.simTime = 0;
    this.pusherPhase = 0;
    this.pusherFrontY = this.PUSHER_MIN_FRONT_Y;
    this.recentDropActivityTimer = 0;
    for (let i = 0; i < this.coins.length; i++) {
      this.coins[i].vx = 0;
      this.coins[i].vy = 0;
    }
  }

  spawnCoreCoinOnTable() {
    // Only 1 core coin at a time
    if (this.coins.some(c => c.typeId === 'core' && c.state === 'table')) return;
    const core = this.createCoin(270 + (Math.random() - 0.5) * 20, 520, 'core', 'table', 1);
    this.coins.push(core);
  }

  getAvailableCoins() {
    if (this.v2Mode) return Math.max(0, this.v2CoinsLeft);
    if (!this.game) return 0;
    const funds = this.game.funds[this.game.playerFaction] || 0;
    return Math.floor(funds / this.coinCost);
  }

  tryDropPlayerCoin(boardX) {
    if (this.dropCooldown > 0 || this.isConquered || this.inputLockTimer > 0 || this.sessionEnded) return false;
    if (this.v2Mode) {
      if (this.v2CoinsLeft <= 0) {
        if (this.zeroCoinsGraceTimer <= 0.1) {
          this.addFloatingText(270, 140, '持ち込みコイン終了！着地待ち…', '#f87171');
        }
        this.dropCooldown = 0.25;
        this.updateDOM();
        return false;
      }
      this.v2CoinsLeft--;
    } else {
      const funds = this.game.funds[this.game.playerFaction] || 0;
      if (funds < this.coinCost) {
        this.isPointerHeld = false;
        this.addFloatingText(270, 140, 'コイン切れ！内政で軍資金を稼ごう', '#f87171');
        this.updateDOM();
        return false;
      }
      this.game.funds[this.game.playerFaction] = funds - this.coinCost;
    }

    // Anti-Center-Spam mechanic: spamming near center builds heat -> wider scatter & slower fire
    const distFromCenter = Math.abs(boardX - this.W / 2);
    if (distFromCenter < 70) {
      this.centerSpamHeat = Math.min(1.0, this.centerSpamHeat + 0.24);
    } else {
      this.centerSpamHeat = Math.max(0, this.centerSpamHeat - 0.15);
    }

    const scatter = (Math.random() - 0.5) * (8 + this.centerSpamHeat * 56);
    const dropX = Math.max(this.DROP_MIN_X, Math.min(this.DROP_MAX_X, boardX + scatter));

    this.coinsDropped++;
    this.recentDropActivityTimer = 4.5;
    this.dropCooldown = 0.48 + this.centerSpamHeat * 0.22;

    // Special coin mix based on stage specialRate
    const spRate = (this.stageConfig && this.stageConfig.specialRate) || 0.18;
    let typeId = 'normal';
    const r = Math.random();
    if (r < spRate * 0.33) typeId = 'breaker';
    else if (r < spRate * 0.66) typeId = 'shock';
    else if (r < spRate) typeId = 'gold3';

    const coin = this.createCoin(dropX, this.DROP_RAIL_Y, typeId, 'falling', 0);
    coin.vx = (Math.random() - 0.5) * 40;
    coin.vy = 45;
    coin.vAngle = (Math.random() - 0.5) * 8;
    this.coins.push(coin);

    if (typeof soundManager !== 'undefined' && soundManager.playClick) {
      soundManager.playClick();
    }
    this.updateDOM();
    return true;
  }

  damageDefenseShield(dmg = 1) {
    if (!this.defenseShield.active) return;
    if (this.isPreSettling || (this.v2Mode && this.coinsDropped === 0 && !this.feverActive)) return;
    this.defenseShield.hp -= dmg;
    if (this.defenseShield.hp <= 0) {
      this.defenseShield.active = false;
      this.defenseShield.downTimer = 10.0; // Shield stays down for 10 seconds!
      this.addFloatingText(this.defenseShield.x, this.defenseShield.y - 20, '🔓 コア防衛解除！(10秒)', '#34d399');
    }
  }

  loop(now) {
    if (!this.isRunning) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.update(dt);
    this.render();
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  update(dt) {
    this.simTime += dt;
    if (this.inputLockTimer > 0) this.inputLockTimer = Math.max(0, this.inputLockTimer - dt);
    if (this.dropCooldown > 0) this.dropCooldown = Math.max(0, this.dropCooldown - dt);
    if (this.recentDropActivityTimer > 0) this.recentDropActivityTimer = Math.max(0, this.recentDropActivityTimer - dt);
    if (this.feverActive) this.recentDropActivityTimer = Math.max(this.recentDropActivityTimer, 2.0);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.sideoutFlashL > 0) this.sideoutFlashL = Math.max(0, this.sideoutFlashL - dt * 2.5);
    if (this.sideoutFlashR > 0) this.sideoutFlashR = Math.max(0, this.sideoutFlashR - dt * 2.5);

    if (!this.isPointerHeld) {
      this.centerSpamHeat = Math.max(0, this.centerSpamHeat - dt * 0.45);
    } else if (this.dropCooldown <= 0 && !this.isConquered && this.inputLockTimer <= 0) {
      this.tryDropPlayerCoin(this.aimX);
    }

    // 1. Update Chockers & Defense Shield recovery
    for (const ch of this.chockers) {
      if (ch.pulseTimer > 0) ch.pulseTimer = Math.max(0, ch.pulseTimer - dt);
    }

    if (this.stageConfig.hasDefenseShield && !this.defenseShield.active) {
      this.defenseShield.downTimer -= dt;
      if (this.defenseShield.downTimer <= 0) {
        this.defenseShield.active = true;
        this.defenseShield.hp = this.defenseShield.maxHp;
      }
    }

    // 2. Slow, Readable Swaying Neon Sign with End-Dwell & Turn Warning
    const prevSignX = this.neonSign.x;
    const tier = this.difficultyTier || 1;
    const basePeriod = Math.max(8.0, 14.0 - (tier - 1) * 1.4);
    const cyclePeriod = this.feverActive ? basePeriod * 0.72 : basePeriod;
    const dwell = Math.max(0.9, 1.6 - (tier - 1) * 0.15);
    const moveT = (cyclePeriod - dwell * 2) * 0.5;
    this.neonSign.cyclePeriod = cyclePeriod;
    this.neonSign.dwellTime = dwell;

    const phaseT = (this.simTime + moveT * 0.5) % cyclePeriod;
    let normPos = 0; // -1 (left) to +1 (right)
    let turnWarn = 0;
    if (phaseT < moveT) {
      // Moving Left -> Right
      const u = phaseT / moveT;
      normPos = -Math.cos(u * Math.PI);
    } else if (phaseT < moveT + dwell) {
      // Dwell at Right end
      normPos = 1;
      if (phaseT >= moveT + dwell - 0.85) turnWarn = -1; // about to move left
    } else if (phaseT < moveT * 2 + dwell) {
      // Moving Right -> Left
      const u = (phaseT - moveT - dwell) / moveT;
      normPos = Math.cos(u * Math.PI);
    } else {
      // Dwell at Left end
      normPos = -1;
      if (phaseT >= cyclePeriod - 0.85) turnWarn = 1; // about to move right
    }
    this.neonSign.x = this.W / 2 + normPos * this.stageConfig.signRange;
    this.neonSign.vx = (this.neonSign.x - prevSignX) / dt;
    this.neonSign.angle = Math.max(-0.08, Math.min(0.08, this.neonSign.vx * 0.0008));
    this.neonSign.turnWarning = turnWarn;
    if (this.neonSign.hitFlash > 0) this.neonSign.hitFlash = Math.max(0, this.neonSign.hitFlash - dt * 3.5);

    // 3. Multi-Stage Fever Logic
    if (this.feverActive) {
      this.feverTimer -= dt;
      if (this.feverDropsRemaining > 0) {
        this.feverDropCooldown -= dt;
        if (this.feverDropCooldown <= 0) {
          this.feverDropsRemaining--;
          this.feverDropCooldown = 0.22;
          const fx = 110 + Math.random() * 320;
          const fType = Math.random() < 0.10 ? 'gold3' : 'normal';
          const fc = this.createCoin(fx, this.DROP_RAIL_Y - 10, fType, 'falling', 0);
          fc.vy = 70;
          this.coins.push(fc);
        }
      }
      if (this.feverTimer <= 0) {
        this.feverActive = false;
        this.feverStage = 0;
        for (const ch of this.chockers) ch.lit = false;
        this.neonSign.stage2Hits = 0;
        this.updateDOM();
      }
    }

    // 4. Pusher reciprocation (difficulty scales speed & slight irregularity)
    const prevPusherY = this.pusherFrontY;
    const baseSpeed = 1.65 + ((this.difficultyTier || 3) - 1) * 0.18;
    const pSpeed = this.feverActive ? baseSpeed * 1.45 : baseSpeed;
    this.pusherPhase += dt * pSpeed;
    const maxY = this.feverActive ? this.PUSHER_FEVER_MAX_Y : this.PUSHER_MAX_FRONT_Y;
    const stroke01 = 0.5 - 0.5 * Math.cos(this.pusherPhase);
    this.pusherFrontY = this.PUSHER_MIN_FRONT_Y + stroke01 * (maxY - this.PUSHER_MIN_FRONT_Y);
    const pusherDeltaY = this.pusherFrontY - prevPusherY;

    // Update Tachikawa station gates (alternating open/close every 2.8s)
    if (this.stageConfig.gimmickType === 'station_gate' && this.stationGates) {
      const gateCycle = Math.floor(this.simTime / 2.8) % 2;
      this.stationGates[0].open = (gateCycle === 0);
      this.stationGates[1].open = (gateCycle === 1);
    }

    // 5. Step individual coins
    let fallingCount = 0;
    for (let i = 0; i < this.coins.length; i++) {
      const c = this.coins[i];
      c.shimmer += dt * 3.5;

      if (c.state === 'falling') {
        fallingCount++;
        this.stepFallingCoin(c, dt);
      } else if (c.state === 'table') {
        this.stepTableCoin(c, dt, pusherDeltaY);
      } else if (c.state === 'payout') {
        c.exitTimer += dt;
        c.vy += 640 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.tipTilt = Math.min(1, c.exitTimer * 4);
      } else if (c.state === 'sideout') {
        c.exitTimer += dt;
        const dir = c.x < this.W / 2 ? -1 : 1;
        c.vx += dir * 240 * dt;
        c.vy += 260 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.tipTilt = Math.min(1, c.exitTimer * 5);
      }
    }

    // 6. Solve coin-to-coin pushing (5 iterations for crisp cascade)
    this.solveCoinCollisions(pusherDeltaY);

    // 7. Resolve settling, layer drops & exits
    this.resolveSettlingAndExits(dt);

    // Prune finished exit animations
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      if ((c.state === 'payout' || c.state === 'sideout') && c.exitTimer > 0.5) {
        this.coins.splice(i, 1);
      }
    }

    // Cap total coins for mobile 60FPS
    if (this.coins.length > 210) {
      let removed = 0;
      for (let i = 0; i < this.coins.length && this.coins.length > 195; i++) {
        const c = this.coins[i];
        if (c.state === 'table' && c.typeId === 'normal' && c.y < 360 && removed < 12) {
          this.coins.splice(i, 1);
          i--;
          removed++;
        }
      }
    }

    // 8. Update VFX
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.life -= dt * 1.8;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += (this.isBottomUp() ? 36 : -36) * dt;
      ft.life -= dt * 1.1;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // 9. V2 Out-of-Coins end condition
    if (this.v2Mode && !this.sessionEnded && !this.isConquered) {
      if (this.v2CoinsLeft <= 0 && fallingCount === 0 && !this.feverActive) {
        this.zeroCoinsGraceTimer += dt;
        if (this.zeroCoinsGraceTimer >= 2.2) {
          this.sessionEnded = true;
          this.isPointerHeld = false;
          if (this.callbacks.onSessionEnd) {
            this.callbacks.onSessionEnd({
              reason: 'out_of_coins',
              domination: this.targetRegion ? this.targetRegion.domination : 0,
              points: this.v2CurrentPoints,
              coinsPaidOut: this.coinsPaidOut,
              coinsReturned: this.coinsReturned,
              coinsLostSideout: this.coinsLostSideout
            });
          }
        }
      } else {
        this.zeroCoinsGraceTimer = 0;
      }
    }
  }

  stepFallingCoin(c, dt) {
    if (c.hitSignCooldown > 0) c.hitSignCooldown -= dt;

    // Mountain Wind gimmick gently drifts falling coins sideways
    if (this.stageConfig.gimmickType === 'wind') {
      c.vx += Math.sin(this.simTime * 1.1) * 55 * dt;
    }

    c.vy += 560 * dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.angle += c.vAngle * dt;

    if (c.x < this.TABLE_LEFT + c.radius) {
      c.x = this.TABLE_LEFT + c.radius;
      c.vx = Math.abs(c.vx) * 0.65 + 25;
    } else if (c.x > this.TABLE_RIGHT - c.radius) {
      c.x = this.TABLE_RIGHT - c.radius;
      c.vx = -Math.abs(c.vx) * 0.65 - 25;
    }

    // Swaying Neon Sign collision
    if (c.hitSignCooldown <= 0) {
      const dx = c.x - this.neonSign.x;
      const dy = c.y - this.neonSign.y;
      const cos = Math.cos(-this.neonSign.angle);
      const sin = Math.sin(-this.neonSign.angle);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const hw = this.neonSign.width * 0.5;
      const hh = this.neonSign.height * 0.5;
      const cx = Math.max(-hw, Math.min(hw, lx));
      const cy = Math.max(-hh, Math.min(hh, ly));
      const distSq = (lx - cx) ** 2 + (ly - cy) ** 2;

      if (distSq < c.radius * c.radius) {
        const dist = Math.sqrt(distSq) || 0.01;
        const nxL = (lx - cx) / dist;
        const nyL = (ly - cy) / dist;
        const cosW = Math.cos(this.neonSign.angle);
        const sinW = Math.sin(this.neonSign.angle);
        const nx = nxL * cosW - nyL * sinW;
        const ny = nxL * sinW + nyL * cosW;
        c.x += nx * (c.radius - dist + 2);
        c.y += ny * (c.radius - dist + 2);

        const sideKick = (lx >= 0 ? 1 : -1) * (145 + Math.random() * 80) + this.neonSign.vx * 0.4;
        c.vx = c.vx * 0.3 + sideKick;
        c.vy = Math.max(80, Math.abs(c.vy) * 0.35) * (ny < -0.3 ? -0.45 : 0.72);
        c.hitSignCooldown = 0.22;
        this.neonSign.hitFlash = 1.0;

        // Multi-Stage Fever Step 2: Hit Neon Sign required times
        if (this.feverStage === 1 && !this.feverActive) {
          const reqHits = this.feverSignHitsRequired || 2;
          this.neonSign.stage2Hits++;
          this.addFloatingText(this.neonSign.x, this.neonSign.y - 24, `看板直撃! (${this.neonSign.stage2Hits}/${reqHits})`, '#38bdf8');
          if (this.neonSign.stage2Hits >= reqHits) {
            this.triggerFever();
          }
        }
      }
    }

    // Peg collisions
    for (const peg of this.pegs) {
      const dx = c.x - peg.x;
      const dy = c.y - peg.y;
      const dist = Math.hypot(dx, dy);
      const minD = c.radius + peg.r;
      if (dist < minD && dist > 0.01) {
        const nx = dx / dist;
        const ny = dy / dist;
        c.x = peg.x + nx * minD;
        c.y = peg.y + ny * minD;
        const dot = c.vx * nx + c.vy * ny;
        c.vx = (c.vx - 2 * dot * nx) * 0.72 + (Math.random() - 0.5) * 40;
        c.vy = Math.max(40, (c.vy - 2 * dot * ny) * 0.65);
      }
    }

    // 3 Chocker Gates (Stage 1 of Fever)
    for (let i = 0; i < this.chockers.length; i++) {
      const bit = 1 << i;
      if (c.passedChockers & bit) continue;
      const ch = this.chockers[i];
      const dx = c.x - ch.x;
      const dy = c.y - ch.y;
      const trigR = this.effectiveChockerR + c.radius * 0.45;
      if (dx * dx + dy * dy <= trigR * trigR) {
        c.passedChockers |= bit;
        ch.pulseTimer = 0.65;
        if (!ch.lit && !this.feverActive && this.feverStage === 0) {
          ch.lit = true;
          const litCount = this.chockers.filter(g => g.lit).length;
          this.spawnBurst(ch.x, ch.y, '#fbbf24', 12);
          if (typeof soundManager !== 'undefined' && soundManager.playCoin) soundManager.playCoin();

          if (litCount >= 3) {
            this.feverStage = 1;
            this.neonSign.stage2Hits = 0;
            this.addFloatingText(270, 200, '🔥 3灯点火！揺れる看板に2回当てろ！', '#fbbf24');
            this.updateDOM();
          } else {
            this.addFloatingText(ch.x, ch.y - 16, `CHANCE ${litCount}/3!`, '#fde047');
            this.updateDOM();
          }
        }
      }
    }

    // Land onto Pusher Table
    const landY = Math.max(this.PUSHER_BACK_Y + c.radius + 10, this.pusherFrontY - 28);
    if (c.y >= landY) {
      c.state = 'table';
      c.vx *= 0.25;
      c.vy = Math.min(80, c.vy * 0.2);

      let overlaps = false;
      for (const other of this.coins) {
        if (other === c || other.state !== 'table' || other.layer !== 0) continue;
        if (Math.hypot(c.x - other.x, c.y - other.y) < c.radius * 1.4) {
          overlaps = true;
          break;
        }
      }
      c.layer = overlaps ? 1 : 0;
      c.z = c.layer;

      const typeDef = MEDAL_COIN_TYPES[c.typeId];
      if (typeDef && typeDef.onLand && !c.landedEventDone) {
        c.landedEventDone = true;
        typeDef.onLand(this, c);
      }
    }
  }

  triggerFever() {
    this.feverActive = true;
    this.feverStage = 2;
    this.feverTimer = 7.5;
    this.feverDropsRemaining = 22;
    this.feverDropCooldown = 0.08;
    this.shakeTimer = 0.55;
    if (typeof soundManager !== 'undefined' && soundManager.playFanfare) soundManager.playFanfare();
    this.spawnBurst(270, 180, '#fde047', 42);
    this.spawnBurst(150, 220, '#f472b6', 28);
    this.spawnBurst(390, 220, '#22d3ee', 28);
    this.addFloatingText(270, 210, '🌟 NEON FEVER RUSH!! 🌟', '#fde047');
    this.updateDOM();
  }

  stepTableCoin(c, dt, pusherDeltaY) {
    c.z += (c.layer - c.z) * Math.min(1, dt * 14);

    if (c.y < this.pusherFrontY - 4) {
      c.y += pusherDeltaY * 0.94;
      const minBack = this.PUSHER_BACK_Y + c.radius;
      if (c.y < minBack) c.y = minBack;
    } else if (c.y < this.pusherFrontY + c.radius * 0.9) {
      if (pusherDeltaY > 0) {
        c.y = Math.max(c.y, this.pusherFrontY + c.radius * 0.85);
        c.vy += pusherDeltaY * 22;
      }
    }

    const damping = Math.pow(0.14, dt);
    c.vx *= damping;
    c.vy *= damping;

    // River Current gimmick pushes table coins sideways in y=470..550 zone
    if (this.stageConfig.gimmickType === 'river_current' && c.y > 470 && c.y < 550) {
      const flowDir = Math.sin(this.simTime * 0.7) >= 0 ? 1 : -1;
      c.vx += flowDir * (14 + (this.difficultyTier || 2) * 4) * dt;
    }

    // Tachikawa Station Gate Flappers (blocks when closed, bonus push when open!)
    if (this.stageConfig.gimmickType === 'station_gate' && this.stationGates) {
      for (const gate of this.stationGates) {
        if (!gate.open && c.y > gate.y - 18 && c.y < gate.y + 8) {
          if (Math.abs(c.x - gate.x) < gate.width * 0.5 + c.radius) {
            c.y = gate.y - 18;
            c.vy = Math.min(0, c.vy);
          }
        }
      }
    }

    // Defense Shield blocks center Core Coin / coins behind it when active!
    if (this.defenseShield.active && c.y > this.defenseShield.y - 24 && c.y < this.defenseShield.y + 8) {
      if (Math.abs(c.x - this.defenseShield.x) < this.defenseShield.width * 0.5 + c.radius) {
        c.y = this.defenseShield.y - 24;
        c.vy = Math.min(0, c.vy);
        // Normal coins hitting the shield chip away its HP slowly only during active player play
        if (!this.isPreSettling && this.coinsDropped > 0 && this.recentDropActivityTimer > 0 && pusherDeltaY > 0.3 && Math.random() < 0.012) {
          this.damageDefenseShield(1);
        }
      }
    }

    // Front payout lip tilt
    if (c.y > this.PAYOUT_Y - 12 && c.x > this.SIDEOUT_LEFT_X + 6 && c.x < this.SIDEOUT_RIGHT_X - 6) {
      c.vy += 130 * dt;
      c.tipTilt = Math.min(0.45, (c.y - (this.PAYOUT_Y - 12)) / 24);
    } else {
      c.tipTilt *= 0.85;
    }

    // Side-out slope threat (kept meaningful near edges, without excessive loss in center/sweep)
    if (c.y > this.stageConfig.sideoutYStart) {
      if (c.x < this.SIDEOUT_LEFT_X + 9) {
        c.vx -= 45 * dt;
      } else if (c.x > this.SIDEOUT_RIGHT_X - 9) {
        c.vx += 45 * dt;
      }
    }

    c.x += c.vx * dt;
    c.y += c.vy * dt;

    if (c.y <= this.stageConfig.sideoutYStart) {
      if (c.x < this.TABLE_LEFT + c.radius) c.x = this.TABLE_LEFT + c.radius;
      else if (c.x > this.TABLE_RIGHT - c.radius) c.x = this.TABLE_RIGHT - c.radius;
    }
  }

  solveCoinCollisions(pusherDeltaY) {
    const tableCoins = this.coins.filter(c => c.state === 'table');
    const n = tableCoins.length;

    for (let iter = 0; iter < 7; iter++) {
      for (let i = 0; i < n; i++) {
        const c = tableCoins[i];
        if (c.y < this.PUSHER_BACK_Y + c.radius) c.y = this.PUSHER_BACK_Y + c.radius;
        if (pusherDeltaY > 0 && c.y >= this.pusherFrontY - 4 && c.y < this.pusherFrontY + c.radius * 0.86) {
          c.y = this.pusherFrontY + c.radius * 0.86;
        }
        if (c.y <= this.stageConfig.sideoutYStart) {
          if (c.x < this.TABLE_LEFT + c.radius) c.x = this.TABLE_LEFT + c.radius;
          if (c.x > this.TABLE_RIGHT - c.radius) c.x = this.TABLE_RIGHT - c.radius;
        }
      }

      for (let i = 0; i < n; i++) {
        const a = tableCoins[i];
        for (let j = i + 1; j < n; j++) {
          const b = tableCoins[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distSq = dx * dx + dy * dy;
          const minDist = (a.radius + b.radius) * 0.97;

          if (a.layer === b.layer) {
            if (distSq < minDist * minDist && distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const overlap = (minDist - dist) * 0.60;
              const nx = dx / dist;
              const ny = dy / dist;
              const aW = a.y < b.y ? 0.36 : 0.64;
              const bW = 1 - aW;
              a.x -= nx * overlap * aW;
              a.y -= ny * overlap * aW;
              b.x += nx * overlap * bW;
              b.y += ny * overlap * bW;
            }
          }
        }
      }
    }
  }

  resolveSettlingAndExits(dt) {
    // Do not count or emit any payouts/side-outs before the player drops their first coin
    const allowScoring = !this.v2Mode || this.coinsDropped > 0 || this.feverActive;
    for (const c of this.coins) {
      if (c.state !== 'table') continue;

      if (c.layer === 1) {
        let hasSupport = false;
        for (const other of this.coins) {
          if (other === c || other.state !== 'table' || other.layer !== 0) continue;
          if (Math.hypot(c.x - other.x, c.y - other.y) < c.radius * 1.45) {
            hasSupport = true;
            break;
          }
        }
        if (!hasSupport) c.layer = 0;
      }

      // Check Side-Out loss (or Sideout Guard Specialty Barrier!)
      if (c.y > this.stageConfig.sideoutYStart && (c.x < this.SIDEOUT_LEFT_X - 4 || c.x > this.SIDEOUT_RIGHT_X + 4)) {
        if (this.sideoutGuardCharges > 0 && c.typeId !== 'core') {
          this.sideoutGuardCharges--;
          const pushIn = c.x < this.W / 2 ? 26 : -26;
          c.x = c.x < this.W / 2 ? this.SIDEOUT_LEFT_X + 18 : this.SIDEOUT_RIGHT_X - 18;
          c.vx = pushIn * 3;
          this.spawnBurst(c.x, c.y, '#34d399', 14);
          this.addFloatingText(c.x, c.y - 16, `🛡️ 横落ち防御! (残${this.sideoutGuardCharges})`, '#34d399');
          this.updateDOM();
          continue;
        }
        if (!allowScoring) {
          c.x = c.x < this.W / 2 ? this.SIDEOUT_LEFT_X + 6 : this.SIDEOUT_RIGHT_X - 6;
          c.vx = 0;
          continue;
        }
        c.state = 'sideout';
        c.exitTimer = 0;
        this.coinsLostSideout++;
        const isLeftOut = c.x < this.W / 2;
        if (isLeftOut) this.sideoutFlashL = 1.0;
        else this.sideoutFlashR = 1.0;
        this.spawnBurst(isLeftOut ? this.SIDEOUT_LEFT_X : this.SIDEOUT_RIGHT_X, c.y, '#ef4444', 8);
        this.playSideoutTone();
        if (c.typeId === 'core') {
          this.addFloatingText(c.x, c.y - 16, '💀 コアがサイドアウト！再配置', '#f87171');
          setTimeout(() => this.spawnCoreCoinOnTable(), 1000);
        } else {
          this.addFloatingText(
            isLeftOut ? this.SIDEOUT_LEFT_X + 34 : this.SIDEOUT_RIGHT_X - 34,
            Math.min(c.y, this.PAYOUT_Y - 24),
            'SIDE OUT!',
            '#f87171'
          );
        }
        continue;
      }

      // Check Front Payout!
      if (c.y >= this.PAYOUT_Y) {
        if (!allowScoring) {
          c.y = this.PAYOUT_Y - 14;
          c.vy = 0;
          continue;
        }
        c.state = 'payout';
        c.exitTimer = 0;
        this.onCoinPayout(c);
      }
    }
  }

  onCoinPayout(c) {
    this.coinsPaidOut++;
    const typeDef = MEDAL_COIN_TYPES[c.typeId] || MEDAL_COIN_TYPES.normal;

    if (this.v2Mode) {
      // V2 Mode: Points-based domination + 70% return rate for front-pushed coins!
      let pts = 1.0;
      if (c.typeId === 'gold3') pts = 3.0;
      else if (c.typeId === 'shock' || c.typeId === 'breaker') pts = 2.0;
      else if (c.typeId === 'core') pts = 14.0;

      const gainPct = (pts / (this.v2RequiredPoints || 60)) * 100;
      let returnedCoins = 0;
      const returnMult = c.typeId === 'core' ? 5 : (c.typeId === 'gold3' ? 2 : 1);
      this.v2ReturnCredit += (this.v2ReturnRate || 0.70) * returnMult;
      while (this.v2ReturnCredit >= 1.0) {
        this.v2ReturnCredit -= 1.0;
        this.v2CoinsLeft++;
        this.coinsReturned++;
        returnedCoins++;
      }

      if (typeof soundManager !== 'undefined' && soundManager.playCoin) soundManager.playCoin();
      this.spawnBurst(c.x, this.PAYOUT_Y, typeDef.faceColor, typeDef.isCore ? 26 : 10);

      if (typeDef.isCore) {
        this.coreCoinsCollected++;
        this.addFloatingText(c.x, this.PAYOUT_Y - 26, `👑 CORE! +${gainPct.toFixed(1)}% / +${returnedCoins}枚`, '#fde047');
        if (this.targetRegion && this.targetRegion.domination + gainPct < 100) {
          setTimeout(() => this.spawnCoreCoinOnTable(), 900);
        }
      } else {
        const retTxt = returnedCoins > 0 ? ` / +${returnedCoins}枚還元` : '';
        this.addFloatingText(c.x, this.PAYOUT_Y - 18, `+${gainPct.toFixed(1)}%${retTxt}`, typeDef.rimColor);
      }

      this.v2CurrentPoints += pts;
      this.addDomination(gainPct);
      return;
    }

    if (this.game && this.game.playerFaction) {
      this.game.funds[this.game.playerFaction] = (this.game.funds[this.game.playerFaction] || 0) + typeDef.fundReward;
    }

    if (typeof soundManager !== 'undefined' && soundManager.playCoin) soundManager.playCoin();
    this.spawnBurst(c.x, this.PAYOUT_Y, typeDef.faceColor, typeDef.isCore ? 26 : 10);

    if (typeDef.onPayout) {
      typeDef.onPayout(this, c);
    } else {
      this.addFloatingText(c.x, this.PAYOUT_Y - 18, `+${typeDef.dominationGain.toFixed(1)}% / +💰${typeDef.fundReward}`, typeDef.rimColor);
    }

    this.addDomination(typeDef.dominationGain);
  }

  addDomination(amount) {
    if (!this.targetRegion || this.isConquered) return;
    if (this.v2Mode) {
      const pct = Math.min(100, Math.round((this.v2CurrentPoints / (this.v2RequiredPoints || 60)) * 1000) / 10);
      this.targetRegion.domination = pct;
      this.updateDOM();
      if (pct >= 100 && !this.sessionEnded) {
        this.isConquered = true;
        this.sessionEnded = true;
        this.isPointerHeld = false;
        this.spawnBurst(270, 380, '#fbbf24', 44);
        if (typeof soundManager !== 'undefined' && soundManager.playFanfare) soundManager.playFanfare();
        if (this.callbacks.onSessionEnd) {
          setTimeout(() => {
            this.callbacks.onSessionEnd({
              reason: 'victory_100',
              domination: 100,
              points: this.v2CurrentPoints,
              coinsPaidOut: this.coinsPaidOut,
              coinsReturned: this.coinsReturned,
              coinsLostSideout: this.coinsLostSideout
            });
          }, 900);
        }
      }
      return;
    }

    this.targetRegion.domination = Math.min(100, Math.round(((this.targetRegion.domination || 0) + amount) * 10) / 10);
    this.updateDOM();

    if (this.targetRegion.domination >= 100 && !this.isConquered) {
      this.isConquered = true;
      this.isPointerHeld = false;
      this.spawnBurst(270, 380, '#fbbf24', 40);
      if (typeof soundManager !== 'undefined' && soundManager.playFanfare) soundManager.playFanfare();
      if (this.callbacks.onConquered) {
        this.callbacks.onConquered(this.sourceRegionId, this.targetRegionId);
      }
    }
  }

  spawnBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.6 + Math.random() * 3.4;
      this.particles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd - 1.2, life: 1.0, color, size: 2 + Math.random() * 3 });
    }
  }

  addFloatingText(x, y, text, color = '#fde047') {
    this.floatingTexts.push({ x: Math.max(90, Math.min(this.W - 90, x)), y, text, color, life: 1.0 });
  }

  updateDOM() {
    if (this.callbacks.onUpdateUI) {
      this.callbacks.onUpdateUI({
        targetRegion: this.targetRegion,
        availableCoins: this.getAvailableCoins(),
        domination: this.targetRegion ? (this.targetRegion.domination || 0) : 0,
        points: this.v2CurrentPoints || 0,
        requiredPoints: this.v2RequiredPoints || 60,
        feverActive: this.feverActive,
        feverStage: this.feverStage,
        feverSignHitsRequired: this.feverSignHitsRequired || 2,
        chockersLit: this.chockers.filter(c => c.lit).length,
        sideoutCount: this.coinsLostSideout,
        sideoutGuardCharges: this.sideoutGuardCharges || 0
      });
    }
  }

  // ==========================================================================
  // RENDERING (Luminous Neon Arcade Visuals @ 60FPS via Offscreen Caches)
  // ==========================================================================
  render() {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.save();
    if (this.shakeTimer > 0) {
      ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    }

    const th = this.stageConfig.theme;
    const isBottom = this.isBottomUp();
    const vy = (y) => isBottom ? (this.H - y) : y;
    const rectY = (y1, y2) => Math.min(vy(y1), vy(y2));

    // 1. Blit Pre-baked Luminous Neon Skyline Backdrop (1 drawImage = 60FPS)
    const backdrop = this.getBackdropForPreset(this.stageConfig);
    if (backdrop) {
      ctx.drawImage(backdrop, 0, 0);
    } else {
      ctx.fillStyle = th.mid;
      ctx.fillRect(0, 0, this.W, this.H);
    }

    // 2. Fever Radiant Light Boost & Border Chaser
    if (this.feverActive) {
      const pulse = 0.14 + 0.10 * Math.sin(this.simTime * 14);
      ctx.fillStyle = `rgba(253, 224, 71, ${pulse})`;
      ctx.fillRect(0, 0, this.W, this.H);

      // Ambient Fever Shower Sparks
      if (Math.random() < 0.65) {
        this.particles.push({
          x: 40 + Math.random() * (this.W - 80),
          y: 20 + Math.random() * 120,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 1.8 + Math.random() * 2.2,
          life: 0.9,
          color: Math.random() < 0.5 ? '#fde047' : (Math.random() < 0.5 ? '#f472b6' : '#22d3ee'),
          size: 2.5 + Math.random() * 2.5
        });
      }

      const bAlpha = 0.55 + 0.4 * Math.sin(this.simTime * 16);
      ctx.strokeStyle = `rgba(253, 224, 71, ${bAlpha})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, this.W - 8, this.H - 8);
    }

    // 3. High-Density Side Cabinet Chaser LED Bulbs (36 bulbs per rail, Pink / Cyan / Gold)
    const bulbStep = 20;
    const phaseIdx = Math.floor(this.simTime * (this.feverActive ? 16 : 7));
    for (let i = 0; i < 36; i++) {
      const by = 32 + i * bulbStep;
      const isLit = ((i + phaseIdx) % 3 === 0);
      const col = (i % 3 === 0) ? '#f472b6' : ((i % 3 === 1) ? '#22d3ee' : '#fde047');
      const glowCol = (i % 3 === 0) ? 'rgba(244, 114, 182, 0.34)' : ((i % 3 === 1) ? 'rgba(34, 211, 238, 0.34)' : 'rgba(253, 224, 71, 0.32)');
      // Left rail LED
      ctx.fillStyle = isLit ? col : 'rgba(148, 163, 184, 0.25)';
      ctx.beginPath(); ctx.arc(20, by, isLit ? 4.2 : 2.6, 0, Math.PI * 2); ctx.fill();
      if (isLit) {
        ctx.fillStyle = glowCol;
        ctx.beginPath(); ctx.arc(20, by, 8.5, 0, Math.PI * 2); ctx.fill();
      }
      // Right rail LED
      ctx.fillStyle = isLit ? col : 'rgba(148, 163, 184, 0.25)';
      ctx.beginPath(); ctx.arc(this.W - 20, by, isLit ? 4.2 : 2.6, 0, Math.PI * 2); ctx.fill();
      if (isLit) {
        ctx.fillStyle = glowCol;
        ctx.beginPath(); ctx.arc(this.W - 20, by, 8.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // 4. Drop / Launch Aim Guide
    if (!this.isConquered) {
      if (isBottom) {
        // Bottom-up prototype: launch lane at bottom, reticle slightly ABOVE thumb so finger never hides aim!
        const railY = vy(this.DROP_RAIL_Y); // 712
        const reticleY = railY - 34; // 678 (above thumb)
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(0, railY + 8, this.W, this.H - (railY + 8));
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(this.TABLE_LEFT, railY + 8); ctx.lineTo(this.TABLE_RIGHT, railY + 8); ctx.stroke();

        ctx.fillStyle = 'rgba(253, 224, 71, 0.34)';
        ctx.fillRect(this.aimX - 2, reticleY, 4, 84);
        ctx.fillStyle = this.centerSpamHeat > 0.6 ? '#fb7185' : '#fde047';
        ctx.beginPath();
        ctx.arc(this.aimX, reticleY, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('▲', this.aimX, reticleY + 4);

        ctx.fillStyle = '#7dd3fc';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText('▲ 星降町 発射レーン（左右に狙ってタップ） ▲', this.W / 2, this.H - 22);

        if (this.centerSpamHeat > 0.6) {
          ctx.fillStyle = '#fecdd3';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText('⚠️中央ブレ発生中!', this.aimX, reticleY - 18);
        }
      } else {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.32)';
        ctx.fillRect(this.aimX - 2, 16, 4, 82);
        ctx.fillStyle = this.centerSpamHeat > 0.6 ? '#fb7185' : '#fde047';
        ctx.beginPath();
        ctx.arc(this.aimX, this.DROP_RAIL_Y - 12, 11, 0, Math.PI * 2);
        ctx.fill();
        if (this.centerSpamHeat > 0.6) {
          ctx.fillStyle = '#fecdd3';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('⚠️中央ブレ発生中!', this.aimX, this.DROP_RAIL_Y - 28);
        }
      }
    }

    // 5. Luminous Pegs
    for (const peg of this.pegs) {
      const py = vy(peg.y);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.beginPath(); ctx.arc(peg.x, py, peg.r + 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = th.glow;
      ctx.beginPath(); ctx.arc(peg.x, py, peg.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(peg.x - 1.5, py - 1.5, 2, 0, Math.PI * 2); ctx.fill();
    }

    // 6. 3 Chocker Gates with Outer Bloom Glow
    for (const ch of this.chockers) {
      const cy = vy(ch.y);
      ctx.save();
      ctx.beginPath();
      ctx.arc(ch.x, cy, this.effectiveChockerR + 6, 0, Math.PI * 2);
      ctx.fillStyle = ch.lit ? 'rgba(253, 224, 71, 0.32)' : 'rgba(34, 211, 238, 0.16)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ch.x, cy, this.effectiveChockerR, 0, Math.PI * 2);
      ctx.fillStyle = ch.lit ? 'rgba(251, 191, 36, 0.42)' : 'rgba(15, 23, 42, 0.72)';
      ctx.fill();
      ctx.lineWidth = ch.lit ? 3.5 : 2.5;
      ctx.strokeStyle = ch.lit ? '#fef08a' : th.glow;
      ctx.stroke();

      ctx.fillStyle = ch.lit ? '#ffffff' : '#e0f2fe';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ch.lit ? '★LIT★' : 'CHANCE', ch.x, cy + 4);
      ctx.restore();
    }

    // 7. Swaying Neon Sign with Multi-Layer Pink/Cyan Glow & Crisp Typography
    ctx.save();
    ctx.translate(this.neonSign.x, vy(this.neonSign.y));
    ctx.rotate(isBottom ? -this.neonSign.angle : this.neonSign.angle);
    const hw = this.neonSign.width / 2;
    const hh = this.neonSign.height / 2;
    const signStroke = this.neonSign.turnWarning !== 0
      ? '#fbbf24'
      : (this.feverStage === 1 ? '#fde047' : th.accent);

    // Semi-transparent body so background/mountain stays readable behind the sign
    ctx.globalAlpha = this.neonSign.hitFlash > 0.1 ? 0.96 : 0.78;
    ctx.fillStyle = this.feverStage === 1 ? 'rgba(253, 224, 71, 0.16)' : 'rgba(244, 114, 182, 0.16)';
    ctx.fillRect(-hw - 7, -hh - 7, this.neonSign.width + 14, this.neonSign.height + 14);

    ctx.fillStyle = this.neonSign.hitFlash > 0.1 ? '#fef08a' : (this.feverStage === 1 ? '#7c2d12' : 'rgba(30, 11, 54, 0.85)');
    ctx.fillRect(-hw, -hh, this.neonSign.width, this.neonSign.height);
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = this.neonSign.turnWarning !== 0 ? 3.5 : 2.5;
    ctx.strokeStyle = signStroke;
    ctx.strokeRect(-hw, -hh, this.neonSign.width, this.neonSign.height);

    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const baseLabel = this.feverStage === 1 ? `🎯 狙え! (${this.neonSign.stage2Hits}/${this.feverSignHitsRequired || 2})` : (this.boardSignText || this.stageConfig.signText);
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(baseLabel, 1.5, 1.5);
    ctx.fillStyle = this.neonSign.hitFlash > 0.1 ? '#0f172a' : '#ffffff';
    ctx.fillText(baseLabel, 0, 0);

    // Clear, mobile-readable turn warning arrow outside the sign edge before reversing
    if (this.neonSign.turnWarning !== 0) {
      const pulse = 0.65 + 0.35 * Math.sin(this.simTime * 18);
      const arrowX = this.neonSign.turnWarning === -1 ? (-hw - 15) : (hw + 15);
      const arrowChar = this.neonSign.turnWarning === -1 ? '◀' : '▶';
      ctx.globalAlpha = pulse;
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.arc(arrowX, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.fillText(arrowChar, arrowX, 1);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // 8. Brighter Metallic Table Surface with Contrast Grid
    const tableY0 = rectY(this.PUSHER_BACK_Y, this.PAYOUT_Y);
    const tableH = this.PAYOUT_Y - this.PUSHER_BACK_Y;
    const tGrad = ctx.createLinearGradient(0, vy(this.PUSHER_BACK_Y), 0, vy(this.PAYOUT_Y));
    tGrad.addColorStop(0, th.tableTop);
    tGrad.addColorStop(0.65, '#3b4a62');
    tGrad.addColorStop(1, th.tableBot);
    ctx.fillStyle = tGrad;
    ctx.fillRect(this.TABLE_LEFT, tableY0, this.TABLE_RIGHT - this.TABLE_LEFT, tableH);

    // Subtle table sheen border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.TABLE_LEFT, tableY0, this.TABLE_RIGHT - this.TABLE_LEFT, tableH);

    // 9. Side-out Danger Pits with Crisp Warning Border
    const pitH = this.PAYOUT_Y - this.stageConfig.sideoutYStart;
    const pitY0 = rectY(this.stageConfig.sideoutYStart, this.PAYOUT_Y);
    ctx.fillStyle = this.sideoutFlashL > 0.1 ? 'rgba(248, 113, 113, 0.9)' : 'rgba(153, 27, 27, 0.72)';
    ctx.fillRect(this.TABLE_LEFT, pitY0, this.SIDEOUT_LEFT_X - this.TABLE_LEFT, pitH);
    ctx.fillStyle = this.sideoutFlashR > 0.1 ? 'rgba(248, 113, 113, 0.9)' : 'rgba(153, 27, 27, 0.72)';
    ctx.fillRect(this.SIDEOUT_RIGHT_X, pitY0, this.TABLE_RIGHT - this.SIDEOUT_RIGHT_X, pitH);

    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(this.TABLE_LEFT, pitY0, this.SIDEOUT_LEFT_X - this.TABLE_LEFT, pitH);
    ctx.strokeRect(this.SIDEOUT_RIGHT_X, pitY0, this.TABLE_RIGHT - this.SIDEOUT_RIGHT_X, pitH);

    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const outLabelY = isBottom ? (pitY0 + pitH - 18) : (pitY0 + 24);
    ctx.fillStyle = '#000000';
    ctx.fillText('OUT', (this.TABLE_LEFT + this.SIDEOUT_LEFT_X) / 2 + 1, outLabelY + 1);
    ctx.fillText('OUT', (this.SIDEOUT_RIGHT_X + this.TABLE_RIGHT) / 2 + 1, outLabelY + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('OUT', (this.TABLE_LEFT + this.SIDEOUT_LEFT_X) / 2, outLabelY);
    ctx.fillText('OUT', (this.SIDEOUT_RIGHT_X + this.TABLE_RIGHT) / 2, outLabelY);
    ctx.restore();

    // 10. Front Payout Edge Glow
    ctx.fillStyle = 'rgba(253, 224, 71, 0.75)';
    ctx.fillRect(this.SIDEOUT_LEFT_X, isBottom ? vy(this.PAYOUT_Y) - 2 : (this.PAYOUT_Y - 5), this.SIDEOUT_RIGHT_X - this.SIDEOUT_LEFT_X, 7);

    // 11. 3D Sculpted Metallic Pusher Platform (Bevel, Rivets & Drop Shadow)
    const pH = this.pusherFrontY - this.PUSHER_BACK_Y;
    const pY0 = rectY(this.PUSHER_BACK_Y, this.pusherFrontY);
    const pFrontVis = vy(this.pusherFrontY);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.fillRect(this.TABLE_LEFT + 2, isBottom ? (pFrontVis - 12) : pFrontVis, this.TABLE_RIGHT - this.TABLE_LEFT - 4, 12);

    const pGrad = ctx.createLinearGradient(0, vy(this.PUSHER_BACK_Y), 0, pFrontVis);
    pGrad.addColorStop(0, '#451a03');
    pGrad.addColorStop(0.25, '#92400e');
    pGrad.addColorStop(0.68, '#d97706');
    pGrad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = pGrad;
    ctx.fillRect(this.TABLE_LEFT + 2, isBottom ? (pY0 + 8) : pY0, this.TABLE_RIGHT - this.TABLE_LEFT - 4, Math.max(4, pH - 8));

    // Thick front pushing wall face (vertical bevel)
    ctx.fillStyle = '#78350f';
    ctx.fillRect(this.TABLE_LEFT + 2, isBottom ? pFrontVis : (pFrontVis - 8), this.TABLE_RIGHT - this.TABLE_LEFT - 4, 8);
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(this.TABLE_LEFT + 2, isBottom ? (pFrontVis + 6.5) : (pFrontVis - 9), this.TABLE_RIGHT - this.TABLE_LEFT - 4, 2.5);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(this.TABLE_LEFT + 2, isBottom ? pFrontVis : (pFrontVis - 2), this.TABLE_RIGHT - this.TABLE_LEFT - 4, 2);

    // 11.5 Archetype-Specific Table Visual Gimmicks
    if (this.stageConfig.gimmickType === 'wind') {
      const windDir = Math.sin(this.simTime * 1.1) >= 0 ? '→' : '←';
      ctx.fillStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🍃 山風: ${windDir}`, this.W / 2, isBottom ? 632 : 134);
    }

    if (this.stageConfig.gimmickType === 'river_current') {
      const flowDir = Math.sin(this.simTime * 0.7) >= 0 ? '>>> 水流 >>>' : '<<< 水流 <<<';
      const ry0 = rectY(470, 550);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.18)';
      ctx.fillRect(this.TABLE_LEFT + 2, ry0, this.TABLE_RIGHT - this.TABLE_LEFT - 4, 80);
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(this.TABLE_LEFT + 2, ry0, this.TABLE_RIGHT - this.TABLE_LEFT - 4, 80);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🌊 ${flowDir}`, this.W / 2, ry0 + 16);
    }

    if (this.stageConfig.gimmickType === 'station_gate' && this.stationGates) {
      for (const gate of this.stationGates) {
        const gx = gate.x - gate.width / 2;
        const gy = vy(gate.y);
        ctx.fillStyle = gate.open ? 'rgba(16, 185, 129, 0.22)' : 'rgba(239, 68, 68, 0.55)';
        ctx.fillRect(gx, gy - 10, gate.width, 16);
        ctx.strokeStyle = gate.open ? '#34d399' : '#fca5a5';
        ctx.lineWidth = 2;
        ctx.strokeRect(gx, gy - 10, gate.width, 16);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(gate.open ? '🟢 改札OPEN' : '🔴 改札CLOSE', gate.x, gy + 1);
      }
    }

    if (this.sideoutGuardCharges > 0) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(this.SIDEOUT_LEFT_X, vy(this.stageConfig.sideoutYStart));
      ctx.lineTo(this.SIDEOUT_LEFT_X, vy(this.PAYOUT_Y));
      ctx.moveTo(this.SIDEOUT_RIGHT_X, vy(this.stageConfig.sideoutYStart));
      ctx.lineTo(this.SIDEOUT_RIGHT_X, vy(this.PAYOUT_Y));
      ctx.stroke();
    }

    // 12. Opponent Defense Shield protecting Core Coin
    if (this.defenseShield.active) {
      const sx = this.defenseShield.x - this.defenseShield.width / 2;
      const sy = vy(this.defenseShield.y);
      ctx.fillStyle = 'rgba(167, 139, 250, 0.25)';
      ctx.fillRect(sx - 4, sy - 14, this.defenseShield.width + 8, 22);
      ctx.fillStyle = 'rgba(139, 92, 246, 0.55)';
      ctx.fillRect(sx, sy - 10, this.defenseShield.width, 15);
      ctx.strokeStyle = '#ddd6fe';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(sx, sy - 10, this.defenseShield.width, 15);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🛡️敵コア防衛 (${this.defenseShield.hp}/${this.defenseShield.maxHp})`, this.defenseShield.x, sy + 1);
    }

    // 13. Sort & Render Coins (layer 0 -> layer 1 -> falling/exit, sorted by visual depth)
    const renderList = [...this.coins].sort((a, b) => {
      if (a.state === 'falling' && b.state !== 'falling') return 1;
      if (b.state === 'falling' && a.state !== 'falling') return -1;
      if (a.layer !== b.layer) return a.layer - b.layer;
      return isBottom ? (b.y - a.y) : (a.y - b.y);
    });

    for (const c of renderList) {
      this.drawCoin(ctx, c);
    }

    // 14. Payout Tray Banner (Top in Bottom-Up mode, Bottom in Top-Down mode)
    if (isBottom) {
      const topH = vy(this.PAYOUT_Y); // 78
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, this.W, topH - 2);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.18)';
      ctx.fillRect(28, 14, this.W - 56, 44);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(28, 14, this.W - 56, 44);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      const oppName = (this.targetRegion && this.targetRegion.name) ? this.targetRegion.name : '相手陣地';
      ctx.fillText(`▲ 【${oppName}】側へ押し込め！ (👑コア+22%) ▲`, this.W / 2, 41);
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, this.PAYOUT_Y + 2, this.W, this.H - this.PAYOUT_Y);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.16)';
      ctx.fillRect(28, this.PAYOUT_Y + 14, this.W - 56, 42);
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(28, this.PAYOUT_Y + 14, this.W - 56, 42);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▼ ここへ押し出して制圧！ (👑コアコイン+22%) ▼', this.W / 2, this.PAYOUT_Y + 40);
    }

    // 15. Particles & Floating Texts
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, vy(p.y), p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const ft of this.floatingTexts) {
      const fy = vy(ft.y);
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1.5, fy + 1.5);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, fy);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  drawCoin(ctx, c) {
    const zOffset = c.z * 4;
    const baseY = this.isBottomUp() ? (this.H - c.y) : c.y;
    const drawY = baseY - zOffset;
    const cached = this.coinSpriteCache && this.coinSpriteCache[c.typeId];

    if (cached && c.tipTilt < 0.05) {
      ctx.drawImage(cached.canvas, c.x - cached.halfW, drawY - cached.halfH);
    } else {
      const typeDef = MEDAL_COIN_TYPES[c.typeId] || MEDAL_COIN_TYPES.normal;
      const scaleY = 0.76 * (1 - c.tipTilt * 0.45);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.ellipse(c.x, baseY + 3, c.radius, c.radius * scaleY, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = typeDef.baseColor;
      ctx.beginPath(); ctx.ellipse(c.x, drawY + 2, c.radius, c.radius * scaleY, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = typeDef.faceColor;
      ctx.beginPath(); ctx.ellipse(c.x, drawY, c.radius * 0.94, c.radius * scaleY * 0.94, 0, 0, Math.PI * 2); ctx.fill();
    }

    if (Math.sin(c.shimmer) > 0.65) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(c.x - c.radius * 0.35, drawY - c.radius * 0.25, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
