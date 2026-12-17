// Lightweight 2.5D Medal Pusher Engine for Tokyo Conquest (60FPS Mobile & PC Ready)

class TokyoMedalEngine {
  constructor(canvasId, gameInstance, callbacks = {}) {
    this.canvas = document.getElementById(canvasId);
    this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
    this.game = gameInstance;
    this.callbacks = callbacks;

    this.width = 360;
    this.height = 440;
    if (this.canvas) {
      this.canvas.width = this.width;
      this.canvas.height = this.height;
    }

    // State
    this.isRunning = false;
    this.rafId = null;
    this.tick = 0;

    this.sourceRegionId = null;
    this.targetRegionId = null;
    this.targetRegion = null;
    this.theme = 'ward'; // 'ward' | 'tama' | 'island'

    // Board geometry
    this.boardLeft = 30;
    this.boardRight = 330;
    this.tableTop = 150;
    this.dropEdgeY = 398;

    // Pusher state
    this.pusherMinY = 172;
    this.pusherMaxY = 232;
    this.pusherY = 185;
    this.prevPusherY = 185;
    this.pusherSpeed = 0.045;

    // Chucker (Specialty Bonus Gate)
    this.chuckerX = 180;
    this.chuckerY = 122;
    this.chuckerWidth = 54;
    this.chuckerDir = 1;

    // Pegs in upper drop zone
    this.pegs = [
      { x: 100, y: 65, r: 5 },
      { x: 180, y: 65, r: 5 },
      { x: 260, y: 65, r: 5 },
      { x: 140, y: 95, r: 5 },
      { x: 220, y: 95, r: 5 },
      { x: 75, y: 112, r: 4 },
      { x: 285, y: 112, r: 4 }
    ];

    // Entities
    this.fallingCoins = [];
    this.tableCoins = [];
    this.particles = [];
    this.floatingTexts = [];

    // Stats for current session
    this.coinCost = 100; // 100 funds = 1 coin
    this.coinsDropped = 0;
    this.coinsPushedOut = 0;
    this.isConquered = false;
    this.dropCooldown = 0;
    this.autoFire = false;
    this.pointerX = 180;

    this.initInput();
  }

  initInput() {
    if (!this.canvas) return;

    const getCanvasX = (clientX) => {
      const rect = this.canvas.getBoundingClientRect();
      const scaleX = this.width / rect.width;
      return Math.max(this.boardLeft + 16, Math.min(this.boardRight - 16, (clientX - rect.left) * scaleX));
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.isRunning || this.isConquered) return;
      e.preventDefault();
      this.pointerX = getCanvasX(e.clientX);
      this.autoFire = true;
      this.tryDropPlayerCoin(this.pointerX);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.autoFire) return;
      this.pointerX = getCanvasX(e.clientX);
    });

    window.addEventListener('pointerup', () => {
      this.autoFire = false;
    });
    window.addEventListener('pointercancel', () => {
      this.autoFire = false;
    });
  }

  startSession(sourceId, targetId) {
    this.sourceRegionId = sourceId;
    this.targetRegionId = targetId;
    this.targetRegion = this.game.regions[targetId];
    if (!this.targetRegion) return;

    if (this.targetRegion.domination === undefined) {
      this.targetRegion.domination = 0;
    }

    // Determine theme from area
    const areaStr = this.targetRegion.area || '';
    if (areaStr.includes('島') || ['大島町', '利島村', '新島村', '神津島村', '三宅村', '御蔵島村', '八丈町', '青ヶ島村', '小笠原村'].includes(this.targetRegion.name)) {
      this.theme = 'island';
    } else if (areaStr.includes('多摩') || areaStr.includes('市') || areaStr.includes('町') || areaStr.includes('村')) {
      this.theme = areaStr === '都区部' ? 'ward' : 'tama';
    } else {
      this.theme = 'ward';
    }

    // Specialty gimmick bonus from already conquered regions
    const gimmickCount = (this.game.unlockedMedalGimmicks || []).length;
    this.chuckerWidth = Math.min(96, 54 + gimmickCount * 6);
    this.sideGuardDepth = Math.min(120, gimmickCount * 16);

    this.isConquered = this.targetRegion.domination >= 100;
    this.coinsDropped = 0;
    this.coinsPushedOut = 0;
    this.fallingCoins = [];
    this.particles = [];
    this.floatingTexts = [];
    this.tick = 0;
    this.dropCooldown = 0;

    this.populateInitialTableCoins();
    this.updateDOM();

    this.isRunning = true;
    this.loop();
  }

  stop() {
    this.isRunning = false;
    this.autoFire = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  populateInitialTableCoins() {
    this.tableCoins = [];
    // Place 42 coins densely from pusher front right up to the drop edge so 1-2 drops trigger satisfying cascades!
    for (let i = 0; i < 42; i++) {
      const col = i % 7;
      const row = Math.floor(i / 7);
      const x = 58 + col * 40 + ((row % 2) * 14) + (Math.random() - 0.5) * 6;
      const y = 205 + row * 35 + (Math.random() - 0.5) * 6;
      const isSpecial = (i === 10 || i === 24 || i === 38);
      this.tableCoins.push({
        x: Math.max(this.boardLeft + 18, Math.min(this.boardRight - 18, x)),
        y: Math.min(this.dropEdgeY - 7, y),
        r: isSpecial ? 15 : 13,
        value: isSpecial ? 3 : 1,
        isSpecial,
        shimmer: Math.random() * Math.PI * 2
      });
    }
  }

  getAvailableCoins() {
    if (!this.game) return 0;
    const funds = this.game.funds[this.game.playerFaction] || 0;
    return Math.floor(funds / this.coinCost);
  }

  tryDropPlayerCoin(x) {
    if (this.dropCooldown > 0 || this.isConquered) return false;
    const funds = this.game.funds[this.game.playerFaction] || 0;
    if (funds < this.coinCost) {
      this.autoFire = false;
      this.addFloatingText(180, 130, 'コイン切れ！内政で資金を稼ごう', '#f87171');
      this.updateDOM();
      return false;
    }

    this.game.funds[this.game.playerFaction] = funds - this.coinCost;
    this.coinsDropped++;
    this.dropCooldown = 11; // ~5.5 coins/sec max rapid fire

    const isSpecial = (this.coinsDropped % 10 === 0);
    this.spawnFallingCoin(x, 18, isSpecial ? 3 : 1, isSpecial);

    if (typeof soundManager !== 'undefined' && soundManager.playClick) {
      soundManager.playClick();
    }
    this.updateDOM();
    return true;
  }

  spawnFallingCoin(x, y, value = 1, isSpecial = false) {
    this.fallingCoins.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 1.4,
      vy: 1.5,
      r: isSpecial ? 14 : 12,
      value,
      isSpecial,
      chuckerHit: false
    });
  }

  spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.5 + Math.random() * 3.0;
      this.particles.push({
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 1.2,
        life: 1.0,
        color,
        size: 2 + Math.random() * 2.5
      });
    }
  }

  addFloatingText(x, y, text, color = '#fde047') {
    this.floatingTexts.push({ x, y, text, color, life: 1.0 });
  }

  loop() {
    if (!this.isRunning) return;
    this.update();
    this.render();
    this.rafId = requestAnimationFrame(() => this.loop());
  }

  update() {
    this.tick++;
    if (this.dropCooldown > 0) this.dropCooldown--;

    // Rapid fire while holding pointer
    if (this.autoFire && this.dropCooldown === 0 && !this.isConquered) {
      this.tryDropPlayerCoin(this.pointerX);
    }

    // 1. Move Pusher smoothly back & forth
    this.prevPusherY = this.pusherY;
    const midP = (this.pusherMinY + this.pusherMaxY) / 2;
    const ampP = (this.pusherMaxY - this.pusherMinY) / 2;
    this.pusherY = midP + Math.sin(this.tick * this.pusherSpeed) * ampP;
    const pusherDelta = this.pusherY - this.prevPusherY;

    // 2. Move Specialty Chucker horizontally
    this.chuckerX += this.chuckerDir * 1.15;
    if (this.chuckerX > this.boardRight - this.chuckerWidth / 2 - 12) {
      this.chuckerDir = -1;
    } else if (this.chuckerX < this.boardLeft + this.chuckerWidth / 2 + 12) {
      this.chuckerDir = 1;
    }

    // 3. Update falling coins in upper zone
    for (let i = this.fallingCoins.length - 1; i >= 0; i--) {
      const c = this.fallingCoins[i];
      c.vy += 0.24; // gravity
      c.x += c.vx;
      c.y += c.vy;

      // Wall bounce
      if (c.x < this.boardLeft + c.r) {
        c.x = this.boardLeft + c.r;
        c.vx = Math.abs(c.vx) * 0.7;
      } else if (c.x > this.boardRight - c.r) {
        c.x = this.boardRight - c.r;
        c.vx = -Math.abs(c.vx) * 0.7;
      }

      // Peg collisions
      for (const peg of this.pegs) {
        const dx = c.x - peg.x;
        const dy = c.y - peg.y;
        const dist = Math.hypot(dx, dy);
        const minDist = c.r + peg.r;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          c.x = peg.x + nx * minDist;
          c.y = peg.y + ny * minDist;
          const dot = c.vx * nx + c.vy * ny;
          c.vx = (c.vx - 2 * dot * nx) * 0.7 + (Math.random() - 0.5) * 0.6;
          c.vy = Math.max(0.5, (c.vy - 2 * dot * ny) * 0.6);
        }
      }

      // Chucker hit check!
      if (!c.chuckerHit && Math.abs(c.y - this.chuckerY) < 12 && Math.abs(c.x - this.chuckerX) < this.chuckerWidth / 2) {
        c.chuckerHit = true;
        this.onChuckerActivated(c.x, c.y);
      }

      // Land onto pusher table
      if (c.y >= this.pusherY - 4) {
        // Limit max coins on table to keep 60fps fast
        if (this.tableCoins.length < 75) {
          this.tableCoins.push({
            x: c.x,
            y: Math.max(this.pusherY + 6, Math.min(this.pusherY + 26, c.y)),
            r: c.r,
            value: c.value,
            isSpecial: c.isSpecial,
            shimmer: Math.random() * Math.PI * 2
          });
        }
        this.fallingCoins.splice(i, 1);
      }
    }

    // 4. Pusher & Coin-to-Coin lightweight pushing simulation
    if (pusherDelta > 0) {
      for (const tc of this.tableCoins) {
        if (tc.y - tc.r <= this.pusherY + 8 && tc.y >= this.pusherMinY - 12) {
          tc.y = Math.max(tc.y, this.pusherY + tc.r * 0.8);
        }
      }
    }

    // Pairwise push separation (2 passes for crisp cascade feel)
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.tableCoins.length; i++) {
        const a = this.tableCoins[i];
        for (let j = i + 1; j < this.tableCoins.length; j++) {
          const b = this.tableCoins[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          const minDist = (a.r + b.r) * 0.86; // slight natural overlap for 2.5D stack feel
          if (dist < minDist && dist > 0.01) {
            const overlap = (minDist - dist) * 0.52;
            const nx = dx / dist;
            const ny = dy / dist;
            // Bias pushing forward (downwards) rather than backwards into pusher
            if (a.y < b.y) {
              b.x += nx * overlap;
              b.y += Math.max(0.2, ny * overlap * 1.15);
              a.x -= nx * overlap * 0.3;
              a.y -= ny * overlap * 0.25;
            } else {
              a.x -= nx * overlap;
              a.y += Math.max(0.2, -ny * overlap * 1.15);
              b.x += nx * overlap * 0.3;
              b.y += ny * overlap * 0.25;
            }
          }
        }
      }
    }

    // 5. Check side gutter drops & front edge scoring drops
    const guardEndY = this.tableTop + this.sideGuardDepth;
    for (let i = this.tableCoins.length - 1; i >= 0; i--) {
      const tc = this.tableCoins[i];
      tc.shimmer += 0.08;

      // Clamp against pusher face
      if (tc.y < this.pusherY + tc.r * 0.5) {
        tc.y = this.pusherY + tc.r * 0.5;
      }

      // Side walls / gutters
      if (tc.x < this.boardLeft + tc.r) {
        if (tc.y <= guardEndY) {
          tc.x = this.boardLeft + tc.r;
        } else if (tc.x < this.boardLeft - 4) {
          // Dropped off left gutter
          this.tableCoins.splice(i, 1);
          continue;
        }
      } else if (tc.x > this.boardRight - tc.r) {
        if (tc.y <= guardEndY) {
          tc.x = this.boardRight - tc.r;
        } else if (tc.x > this.boardRight + 4) {
          // Dropped off right gutter
          this.tableCoins.splice(i, 1);
          continue;
        }
      }

      // Front Drop Edge -> SCORE & DOMINATION UP!
      if (tc.y >= this.dropEdgeY) {
        this.onCoinPushedOut(tc);
        this.tableCoins.splice(i, 1);
      }
    }

    // 6. Update particles & floating texts
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.08;
      p.life -= 0.03;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 0.7;
      ft.life -= 0.022;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  onChuckerActivated(x, y) {
    if (typeof soundManager !== 'undefined' && soundManager.playFanfare) {
      soundManager.playFanfare();
    }
    this.spawnBurst(x, y, '#38bdf8', 16);
    const specName = this.targetRegion ? this.targetRegion.specialty : '特産品';
    this.addFloatingText(x, y - 10, `★ ${specName}チャッカー! +3% ★`, '#38bdf8');

    // Drop 3 bonus coins onto the back of the table!
    for (let k = -1; k <= 1; k++) {
      this.tableCoins.push({
        x: Math.max(this.boardLeft + 24, Math.min(this.boardRight - 24, x + k * 24)),
        y: this.pusherY + 12,
        r: k === 0 ? 15 : 13,
        value: k === 0 ? 3 : 1,
        isSpecial: k === 0,
        shimmer: 0
      });
    }

    this.addDomination(3);
  }

  onCoinPushedOut(coin) {
    this.coinsPushedOut += coin.value;
    const domGain = coin.isSpecial ? 6 : 2;
    const fundReward = coin.isSpecial ? 150 : 40;

    if (this.game && this.game.playerFaction) {
      this.game.funds[this.game.playerFaction] = (this.game.funds[this.game.playerFaction] || 0) + fundReward;
    }

    if (typeof soundManager !== 'undefined' && soundManager.playCoin) {
      soundManager.playCoin();
    }

    this.spawnBurst(coin.x, this.dropEdgeY, coin.isSpecial ? '#f472b6' : '#fbbf24', coin.isSpecial ? 18 : 10);
    this.addFloatingText(coin.x, this.dropEdgeY - 14, `+${domGain}% 支配 / +💰${fundReward}`, coin.isSpecial ? '#f472b6' : '#fde047');

    this.addDomination(domGain);
  }

  addDomination(amount) {
    if (!this.targetRegion || this.isConquered) return;
    this.targetRegion.domination = Math.min(100, (this.targetRegion.domination || 0) + amount);
    this.updateDOM();

    if (this.targetRegion.domination >= 100 && !this.isConquered) {
      this.isConquered = true;
      this.autoFire = false;
      this.spawnBurst(180, 220, '#fbbf24', 32);
      this.spawnBurst(120, 180, '#38bdf8', 24);
      this.spawnBurst(240, 180, '#f472b6', 24);

      if (typeof soundManager !== 'undefined' && soundManager.playFanfare) {
        soundManager.playFanfare();
      }

      if (this.callbacks.onConquered) {
        this.callbacks.onConquered(this.sourceRegionId, this.targetRegionId);
      }
    }
  }

  updateDOM() {
    if (this.callbacks.onUpdateUI) {
      this.callbacks.onUpdateUI({
        targetRegion: this.targetRegion,
        availableCoins: this.getAvailableCoins(),
        domination: this.targetRegion ? (this.targetRegion.domination || 0) : 0,
        coinsPushedOut: this.coinsPushedOut
      });
    }
  }

  render() {
    const ctx = this.ctx;
    if (!ctx) return;

    // 1. Background Theme Gradient
    const themes = {
      ward: { top: '#0f172a', mid: '#1e1b4b', accent: '#fbbf24', rail: '#451a03' },
      tama: { top: '#052e16', mid: '#0f172a', accent: '#34d399', rail: '#064e3b' },
      island: { top: '#082f49', mid: '#0f172a', accent: '#38bdf8', rail: '#0c4a6e' }
    };
    const th = themes[this.theme] || themes.ward;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, th.top);
    bgGrad.addColorStop(0.45, th.mid);
    bgGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle arcade neon grid in upper zone
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let x = this.boardLeft; x <= this.boardRight; x += 25) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.tableTop); ctx.stroke();
    }

    // 2. Drop Guide Indicator
    if (!this.isConquered) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.fillRect(this.pointerX - 2, 0, 4, 24);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(this.pointerX, 14, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Pegs (Pins)
    for (const peg of this.pegs) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(peg.x, peg.y, peg.r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = th.accent;
      ctx.beginPath(); ctx.arc(peg.x, peg.y, peg.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(peg.x - 1.5, peg.y - 1.5, 1.5, 0, Math.PI * 2); ctx.fill();
    }

    // 4. Specialty Chucker Gate
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fillRect(this.chuckerX - this.chuckerWidth / 2, this.chuckerY - 8, this.chuckerWidth, 16);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(this.chuckerX - this.chuckerWidth / 2, this.chuckerY - 8, this.chuckerWidth, 16);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ 特産品CHANCE ★', this.chuckerX, this.chuckerY + 3);
    ctx.restore();

    // 5. Lower Pusher Table Surface (2.5D Trapezoid feel)
    const tableGrad = ctx.createLinearGradient(0, this.tableTop, 0, this.dropEdgeY);
    tableGrad.addColorStop(0, '#1e293b');
    tableGrad.addColorStop(0.7, '#334155');
    tableGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = tableGrad;
    ctx.fillRect(this.boardLeft, this.tableTop, this.boardRight - this.boardLeft, this.dropEdgeY - this.tableTop);

    // Side Guard Rails (gimmick bonus extends these!)
    const guardEndY = this.tableTop + this.sideGuardDepth;
    if (this.sideGuardDepth > 0) {
      ctx.fillStyle = '#10b981';
      ctx.fillRect(this.boardLeft - 4, this.tableTop, 5, this.sideGuardDepth);
      ctx.fillRect(this.boardRight - 1, this.tableTop, 5, this.sideGuardDepth);
    }

    // Front Drop Edge Glow
    ctx.fillStyle = 'rgba(251, 191, 36, 0.35)';
    ctx.fillRect(this.boardLeft, this.dropEdgeY - 3, this.boardRight - this.boardLeft, 5);

    // 6. Pusher Block
    const pusherGrad = ctx.createLinearGradient(0, this.pusherMinY - 25, 0, this.pusherY);
    pusherGrad.addColorStop(0, '#92400e');
    pusherGrad.addColorStop(0.85, '#d97706');
    pusherGrad.addColorStop(1, '#fbbf24');
    ctx.fillStyle = pusherGrad;
    ctx.fillRect(this.boardLeft + 2, this.pusherMinY - 30, this.boardRight - this.boardLeft - 4, this.pusherY - (this.pusherMinY - 30));
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(this.boardLeft + 2, this.pusherY - 4, this.boardRight - this.boardLeft - 4, 4);

    // 7. Render Table Coins (sorted by Y for clean 2.5D overlap)
    const sorted = [...this.tableCoins].sort((a, b) => a.y - b.y);
    for (const c of sorted) {
      this.drawCoin(ctx, c.x, c.y, c.r, c.isSpecial, c.shimmer);
    }

    // 8. Render Falling Coins
    for (const c of this.fallingCoins) {
      this.drawCoin(ctx, c.x, c.y, c.r, c.isSpecial, this.tick * 0.2);
    }

    // 9. Bottom Collection Tray
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, this.dropEdgeY + 2, this.width, this.height - this.dropEdgeY);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▼ ここへ押し出すと支配度UP！ ▼', this.width / 2, this.height - 14);

    // 10. Particles & Floating Texts
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const ft of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life);
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  drawCoin(ctx, x, y, r, isSpecial, shimmer = 0) {
    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(x, y + 3, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Coin body (2.5D elliptical coin)
    ctx.fillStyle = isSpecial ? '#be185d' : '#b45309';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isSpecial ? '#f472b6' : '#fbbf24';
    ctx.beginPath();
    ctx.ellipse(x, y - 1.5, r * 0.9, r * 0.64, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner rim
    ctx.strokeStyle = isSpecial ? '#fbcfe8' : '#fef08a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(x, y - 1.5, r * 0.65, r * 0.44, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Shimmer glint
    if (Math.sin(shimmer) > 0.65) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x - r * 0.35, y - r * 0.25, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
