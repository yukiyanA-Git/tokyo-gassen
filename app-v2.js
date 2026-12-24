// Tokyo Gassen V2: Tama West Vertical Slice Controller
// 4-Screen Flow: Title -> Map -> Medal Board -> Result
// Preserves legacy save key ('tokyo_conquest_save') untouched; uses 'tokyo_gassen_v2_save'

class TamaSliceGame {
  constructor() {
    this.saveKey = TAMA_SLICE_CONFIG.saveKey;
    this.regionsById = {};
    TAMA_SLICE_REGIONS.forEach(r => {
      const reqPts = r.isStartNode ? 0 : this.calcRequiredPoints(r.population);
      this.regionsById[r.id] = { ...r, requiredPoints: reqPts };
    });

    this.state = this.createFreshState();
    this.medalEngine = null;
    this.activeTargetId = null;
    this.beforeDomination = 0;
    this.beforeUnlockedIds = [];
    const params = (typeof window !== 'undefined' && window.location && window.location.search)
      ? new URLSearchParams(window.location.search)
      : null;
    const modeParam = params ? params.get('mode') : null;
    this.boardOrientation = (modeParam === 'top') ? 'top_down' : 'bottom_up';
  }

  calcRequiredPoints(pop) {
    const f = TAMA_SLICE_CONFIG.requiredPointsFormula;
    const val = f.base + f.scale * Math.log10(Math.max(1000, pop) / f.unitDivisor);
    return Math.max(25, Math.round(val));
  }

  createFreshState() {
    const regionStates = {};
    TAMA_SLICE_REGIONS.forEach(r => {
      regionStates[r.id] = {
        domination: r.isStartNode ? 100 : 0,
        points: r.isStartNode ? 100 : 0,
        unlocked: r.isStartNode || r.neighbors.includes('hoshifuru'),
        completed: !!r.isStartNode
      };
    });
    return {
      version: TAMA_SLICE_CONFIG.version,
      savedAt: new Date().toISOString(),
      regions: regionStates
    };
  }

  hasSaveData() {
    try {
      return !!localStorage.getItem(this.saveKey);
    } catch (e) {
      return false;
    }
  }

  saveState() {
    try {
      this.state.savedAt = new Date().toISOString();
      localStorage.setItem(this.saveKey, JSON.stringify(this.state));
      return true;
    } catch (e) {
      console.error('V2 Save failed:', e);
      return false;
    }
  }

  loadState() {
    try {
      const raw = localStorage.getItem(this.saveKey);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.regions) return false;
      // Merge with schema in case new regions are added later
      const fresh = this.createFreshState();
      Object.keys(fresh.regions).forEach(id => {
        if (parsed.regions[id]) {
          fresh.regions[id] = { ...fresh.regions[id], ...parsed.regions[id] };
        }
      });
      // Reconcile domination % and points so existing saves never drop % or mismatch pt/reqPts
      TAMA_SLICE_REGIONS.forEach(r => {
        const st = fresh.regions[r.id];
        if (!st || r.isStartNode) return;
        const dom = Math.max(0, Math.min(100, Number(st.domination) || 0));
        st.domination = Math.round(dom * 10) / 10;
        const regWithPts = this.regionsById[r.id];
        const reqPts = (regWithPts && regWithPts.requiredPoints) || 60;
        st.points = Math.round((st.domination / 100) * reqPts * 10) / 10;
        if (st.domination >= TAMA_SLICE_CONFIG.completeThreshold) st.completed = true;
      });
      this.state = { ...fresh, ...parsed, regions: fresh.regions };
      this.recomputeUnlocks();
      return true;
    } catch (e) {
      console.error('V2 Load failed:', e);
      return false;
    }
  }

  recomputeUnlocks() {
    const newlyUnlocked = [];
    TAMA_SLICE_REGIONS.forEach(r => {
      const st = this.state.regions[r.id];
      if (!st) return;
      if (st.domination >= TAMA_SLICE_CONFIG.unlockThreshold) {
        r.neighbors.forEach(nid => {
          const nst = this.state.regions[nid];
          if (nst && !nst.unlocked) {
            nst.unlocked = true;
            newlyUnlocked.push(nid);
          }
        });
      }
      if (st.domination >= TAMA_SLICE_CONFIG.completeThreshold) {
        st.completed = true;
      }
    });
    return newlyUnlocked;
  }

  getActiveRewards() {
    const counts = { sideout_guard: 0, extra_special: 0, coin_boost: 0 };
    TAMA_SLICE_REGIONS.forEach(r => {
      if (r.isStartNode) return;
      const st = this.state.regions[r.id];
      if (st && (st.completed || st.domination >= TAMA_SLICE_CONFIG.completeThreshold)) {
        const type = r.rewardType;
        if (counts[type] !== undefined && TAMA_REWARD_TYPES[type]) {
          counts[type] = Math.min(TAMA_REWARD_TYPES[type].maxStacks, counts[type] + 1);
        }
      }
    });
    return counts;
  }

  calcBringCoins() {
    let support = 0;
    TAMA_SLICE_REGIONS.forEach(r => {
      if (r.isStartNode) return;
      const st = this.state.regions[r.id];
      if (st && st.domination >= TAMA_SLICE_CONFIG.unlockThreshold) {
        if (r.population < 100000) support += 1;
        else if (r.population < 300000) support += 2;
        else support += 3;
      }
    });
    support = Math.min(TAMA_SLICE_CONFIG.maxSupportCoins, support);
    const rewards = this.getActiveRewards();
    const rewardBonus = (rewards.coin_boost || 0) * 8;
    return {
      base: TAMA_SLICE_CONFIG.baseBringCoins,
      support,
      rewardBonus,
      total: TAMA_SLICE_CONFIG.baseBringCoins + support + rewardBonus
    };
  }

  getFrontierRegions() {
    return TAMA_SLICE_REGIONS.filter(r => {
      if (r.isStartNode) return false;
      const st = this.state.regions[r.id];
      return st && st.unlocked && st.domination < 100;
    });
  }
}

// ============================================================================
// UI CONTROLLER
// ============================================================================
let v2Game = null;

document.addEventListener('DOMContentLoaded', () => {
  v2Game = new TamaSliceGame();
  initTitleScreen();
  initMapScreen();
  initMedalScreen();
  initResultScreen();
  showScreen('title');
});

function showScreen(name) {
  ['title', 'map', 'medal', 'result'].forEach(s => {
    const el = document.getElementById(`screen-${s}`);
    if (el) el.style.display = (s === name) ? 'flex' : 'none';
  });
  if (name === 'map') renderMapScreen();
}

function initTitleScreen() {
  const btnCont = document.getElementById('btn-v2-continue');
  const btnNew = document.getElementById('btn-v2-newgame');
  const btnSound = document.getElementById('btn-v2-sound');

  if (btnCont) {
    btnCont.style.display = v2Game.hasSaveData() ? 'inline-flex' : 'none';
    btnCont.onclick = (e) => {
      e.stopPropagation();
      if (typeof soundManager !== 'undefined' && soundManager.playClick) soundManager.playClick();
      if (v2Game.loadState()) {
        showScreen('map');
      }
    };
  }

  if (btnNew) {
    btnNew.onclick = (e) => {
      e.stopPropagation();
      if (typeof soundManager !== 'undefined' && soundManager.playFanfare) soundManager.playFanfare();
      if (v2Game.hasSaveData()) {
        if (!confirm('新しいデータで星降町からスタートしますか？（現在の進行は上書きされます／旧版セーブは保護されます）')) {
          return;
        }
      }
      v2Game.state = v2Game.createFreshState();
      v2Game.saveState();
      showScreen('map');
    };
  }

  if (btnSound) {
    btnSound.onclick = () => {
      if (typeof soundManager !== 'undefined') {
        const muted = soundManager.toggleMute();
        btnSound.textContent = muted ? '🔇 音声: OFF' : '🔊 音声: ON';
      }
    };
  }
}

function initMapScreen() {
  const btnTitle = document.getElementById('btn-map-to-title');
  if (btnTitle) {
    btnTitle.onclick = () => {
      if (v2Game.medalEngine) v2Game.medalEngine.stop();
      showScreen('title');
      const btnCont = document.getElementById('btn-v2-continue');
      if (btnCont) btnCont.style.display = v2Game.hasSaveData() ? 'inline-flex' : 'none';
    };
  }

  const btnInfoClose = document.getElementById('btn-close-region-info');
  if (btnInfoClose) {
    btnInfoClose.onclick = () => {
      const m = document.getElementById('modal-region-info');
      if (m) m.style.display = 'none';
    };
  }
}

function renderMapScreen() {
  const coinsInfo = v2Game.calcBringCoins();
  const rewards = v2Game.getActiveRewards();

  const coinPreviewEl = document.getElementById('map-bring-coins-preview');
  if (coinPreviewEl) {
    coinPreviewEl.innerHTML = `🪙 次回持ち込み: <b>${coinsInfo.total}枚</b> <span style="font-size:11px; color:#cbd5e1;">(基本${coinsInfo.base} + 応援${coinsInfo.support}${coinsInfo.rewardBonus > 0 ? ` + 特産${coinsInfo.rewardBonus}` : ''})</span>`;
  }

  const rewardsBar = document.getElementById('map-rewards-bar');
  if (rewardsBar) {
    const chips = Object.keys(TAMA_REWARD_TYPES).map(k => {
      const def = TAMA_REWARD_TYPES[k];
      const cnt = rewards[k] || 0;
      return `<span class="v2-reward-chip ${cnt > 0 ? 'active' : ''}" title="${def.desc}">${def.icon} ${def.name}: <b>${cnt}</b></span>`;
    }).join('');
    rewardsBar.innerHTML = chips;
  }

  // Render SVG Map
  const gLines = document.getElementById('v2-map-routes');
  const gRegions = document.getElementById('v2-map-regions');
  const gLabels = document.getElementById('v2-map-labels');
  if (!gLines || !gRegions || !gLabels) return;

  gLines.innerHTML = '';
  gRegions.innerHTML = '';
  gLabels.innerHTML = '';

  // Draw neighbor connection lines
  const drawnPairs = new Set();
  TAMA_SLICE_REGIONS.forEach(r => {
    r.neighbors.forEach(nid => {
      const key = [r.id, nid].sort().join('_');
      if (drawnPairs.has(key)) return;
      drawnPairs.add(key);
      const nReg = v2Game.regionsById[nid];
      if (!nReg) return;
      const stA = v2Game.state.regions[r.id];
      const stB = v2Game.state.regions[nid];
      const isOpen = (stA && stA.unlocked) && (stB && stB.unlocked);

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', r.mapPosition[0]);
      line.setAttribute('y1', r.mapPosition[1]);
      line.setAttribute('x2', nReg.mapPosition[0]);
      line.setAttribute('y2', nReg.mapPosition[1]);
      line.setAttribute('stroke', isOpen ? 'rgba(56, 189, 248, 0.55)' : 'rgba(148, 163, 184, 0.2)');
      line.setAttribute('stroke-width', isOpen ? '3' : '1.5');
      line.setAttribute('stroke-dasharray', isOpen ? 'none' : '4 4');
      gLines.appendChild(line);
    });
  });

  // Draw Region Polygons + Invisible Large Hit Targets for Small Municipalities
  TAMA_SLICE_REGIONS.forEach(r => {
    const st = v2Game.state.regions[r.id];
    const isFrontier = !r.isStartNode && st.unlocked && st.domination < 100;
    const isConquered70 = !r.isStartNode && st.domination >= 70 && st.domination < 100;
    const isCompleted = st.domination >= 100;

    let fill = '#1e293b';
    let stroke = '#475569';
    let strokeW = '1.5';

    if (r.isStartNode) {
      fill = '#0f766e';
      stroke = '#fde047';
      strokeW = '2.5';
    } else if (isCompleted) {
      fill = '#047857';
      stroke = '#34d399';
      strokeW = '2.2';
    } else if (isConquered70) {
      fill = '#0369a1';
      stroke = '#38bdf8';
      strokeW = '2.2';
    } else if (isFrontier) {
      fill = '#701a75';
      stroke = '#f472b6';
      strokeW = '3';
    }

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', r.mapShape);
    path.setAttribute('fill', fill);
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', strokeW);
    path.setAttribute('class', isFrontier ? 'v2-region-frontier' : 'v2-region-path');
    if (st.unlocked && !r.isStartNode) {
      path.style.cursor = 'pointer';
      path.addEventListener('click', (e) => {
        e.stopPropagation();
        launchRegionBoard(r.id);
      });
    }
    gRegions.appendChild(path);

    // Large invisible hit circle for small cities (Fussa, Hamura, Akishima)
    if (st.unlocked && !r.isStartNode) {
      const hitCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      hitCircle.setAttribute('cx', r.mapPosition[0]);
      hitCircle.setAttribute('cy', r.mapPosition[1]);
      hitCircle.setAttribute('r', '26');
      hitCircle.setAttribute('fill', 'transparent');
      hitCircle.style.cursor = 'pointer';
      hitCircle.addEventListener('click', (e) => {
        e.stopPropagation();
        launchRegionBoard(r.id);
      });
      gRegions.appendChild(hitCircle);
    }

    // Map Label (Full official municipality names with collision-free offsets)
    const LABEL_OFFSETS = {
      reg_132276: [0, -18],   // 羽村市
      reg_132187: [-24, 4],   // 福生市
      reg_132071: [-6, 20],   // 昭島市
      reg_132021: [24, -10]   // 立川市
    };
    const [dx, dy] = LABEL_OFFSETS[r.id] || [0, 0];
    const lx = r.mapPosition[0] + dx;
    const ly = r.mapPosition[1] + dy;

    if (dx !== 0 || dy !== 0) {
      const leader = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      leader.setAttribute('x1', r.mapPosition[0]);
      leader.setAttribute('y1', r.mapPosition[1]);
      leader.setAttribute('x2', lx);
      leader.setAttribute('y2', ly - 2);
      leader.setAttribute('stroke', 'rgba(226, 232, 240, 0.55)');
      leader.setAttribute('stroke-width', '1');
      gLabels.appendChild(leader);
    }

    const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    txt.setAttribute('x', lx);
    txt.setAttribute('y', ly - 2);
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('class', 'v2-map-label');
    txt.textContent = r.name;
    gLabels.appendChild(txt);

    if (!r.isStartNode) {
      const pct = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      pct.setAttribute('x', lx);
      pct.setAttribute('y', ly + 10);
      pct.setAttribute('text-anchor', 'middle');
      pct.setAttribute('class', 'v2-map-pct');
      pct.setAttribute('fill', isCompleted ? '#6ee7b7' : (isFrontier ? '#fbcfe8' : '#94a3b8'));
      pct.textContent = st.unlocked ? `${Math.floor(st.domination)}%` : '🔒';
      gLabels.appendChild(pct);
    }
  });

  // Frontier Town Chips (Easy tapping on 390x844 mobile!)
  const chipsContainer = document.getElementById('v2-frontier-chips');
  if (chipsContainer) {
    chipsContainer.innerHTML = '';
    const unlockedRegions = TAMA_SLICE_REGIONS.filter(r => !r.isStartNode && v2Game.state.regions[r.id].unlocked);
    // Show uncompleted frontiers first, then completed towns for retry
    unlockedRegions.sort((a, b) => v2Game.state.regions[a.id].domination - v2Game.state.regions[b.id].domination);

    unlockedRegions.forEach(r => {
      const st = v2Game.state.regions[r.id];
      const preset = MEDAL_STAGE_PRESETS[r.boardArchetype] || MEDAL_STAGE_PRESETS.residential;
      const chipWrap = document.createElement('div');
      chipWrap.className = `v2-town-chip ${st.domination >= 100 ? 'completed' : (st.domination >= 70 ? 'liberated' : 'frontier')}`;

      const mainBtn = document.createElement('button');
      mainBtn.className = 'v2-town-chip-btn';
      mainBtn.innerHTML = `
        <div class="v2-chip-top">
          <span class="v2-chip-name">${r.name}</span>
          <span class="v2-chip-pct">${Math.floor(st.domination)}%</span>
        </div>
        <div class="v2-chip-meta">${preset.badgeName} / ★${r.difficultyTier}</div>
      `;
      mainBtn.onclick = (e) => {
        e.stopPropagation();
        launchRegionBoard(r.id);
      };

      const infoBtn = document.createElement('button');
      infoBtn.className = 'v2-chip-info-btn';
      infoBtn.textContent = 'i';
      infoBtn.title = '詳細を見る';
      infoBtn.onclick = (e) => {
        e.stopPropagation();
        showRegionInfoModal(r);
      };

      chipWrap.appendChild(mainBtn);
      chipWrap.appendChild(infoBtn);
      chipsContainer.appendChild(chipWrap);
    });
  }
}

function showRegionInfoModal(r) {
  const modal = document.getElementById('modal-region-info');
  const body = document.getElementById('region-info-body');
  if (!modal || !body) return;
  const st = v2Game.state.regions[r.id];
  const reqPts = v2Game.regionsById[r.id].requiredPoints;
  const rewardDef = TAMA_REWARD_TYPES[r.rewardType];
  body.innerHTML = `
    <h3 style="margin:0 0 8px 0; color:#fbbf24;">${r.name} <span style="font-size:12px; color:#94a3b8;">(${r.routeHint})</span></h3>
    <div style="font-size:13px; line-height:1.7; color:#e2e8f0;">
      <div>・支配度: <b>${st.domination}%</b> (必要ポイント: ${reqPts}pt)</div>
      <div>・難易度: <b>★${r.difficultyTier}</b> / 系統: <b>${r.landmarkGimmick}</b></div>
      <div>・人口: <b>${r.population.toLocaleString()}人</b></div>
      <div style="font-size:11px; color:#94a3b8;">出典: ${r.populationSource} (${r.populationDate})</div>
      <div style="margin-top:8px; padding:8px; background:rgba(56,189,248,0.12); border-radius:8px;">
        <b>100%完成特産ギミック:</b> ${r.specialtyName}<br>
        <span style="color:#7dd3fc;">${rewardDef ? `${rewardDef.icon} ${rewardDef.name}: ${rewardDef.desc}` : ''}</span>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
}

function initMedalScreen() {
  const btnRetreat = document.getElementById('btn-v2-retreat');
  if (btnRetreat) {
    btnRetreat.onclick = (e) => {
      e.stopPropagation();
      if (!v2Game.medalEngine) return;
      const eng = v2Game.medalEngine;
      eng.stop();
      finishMedalSession({
        reason: 'retreat',
        domination: eng.targetRegion ? eng.targetRegion.domination : 0,
        points: eng.v2CurrentPoints || 0,
        coinsPaidOut: eng.coinsPaidOut || 0,
        coinsReturned: eng.coinsReturned || 0,
        coinsLostSideout: eng.coinsLostSideout || 0
      });
    };
  }

  const btnToggleMode = document.getElementById('btn-v2-toggle-mode');
  if (btnToggleMode) {
    btnToggleMode.onclick = (e) => {
      e.stopPropagation();
      v2Game.boardOrientation = (v2Game.boardOrientation === 'bottom_up') ? 'top_down' : 'bottom_up';
      if (v2Game.medalEngine) {
        v2Game.medalEngine.setBoardOrientation(v2Game.boardOrientation);
      }
      updateOrientationUI();
    };
  }
}

function updateOrientationUI() {
  const btn = document.getElementById('btn-v2-toggle-mode');
  const tip = document.getElementById('v2-medal-tip');
  const isBottom = v2Game.boardOrientation === 'bottom_up';
  if (btn) {
    btn.textContent = isBottom ? '⬆️ 標準:手前から奥' : '⬇️ 比較:上から下';
  }
  if (tip) {
    tip.textContent = isBottom
      ? '画面下部を押しっぱなし＆左右ドラッグで奥へ連続発射！単発タップも可。3灯＋看板2撃でFEVER！'
      : '盤面上部を押しっぱなし＆左右ドラッグで投下！単発タップも可。3灯＋看板2撃でFEVER！';
  }
}

function launchRegionBoard(regionId) {
  const regConfig = v2Game.regionsById[regionId];
  const regState = v2Game.state.regions[regionId];
  if (!regConfig || !regState || !regState.unlocked) return;

  v2Game.activeTargetId = regionId;
  v2Game.beforeDomination = regState.domination || 0;
  v2Game.beforeUnlockedIds = TAMA_SLICE_REGIONS.filter(r => v2Game.state.regions[r.id].unlocked).map(r => r.id);

  const coinsInfo = v2Game.calcBringCoins();
  const rewards = v2Game.getActiveRewards();

  showScreen('medal');

  if (!v2Game.medalEngine && typeof TokyoMedalEngine !== 'undefined') {
    v2Game.medalEngine = new TokyoMedalEngine('v2-medal-canvas', null, {
      onUpdateUI: (info) => {
        const coinsEl = document.getElementById('v2-medal-coins');
        const domTxt = document.getElementById('v2-medal-dom-txt');
        const domBar = document.getElementById('v2-medal-dom-bar');
        const fevEl = document.getElementById('v2-medal-fever');
        const guardEl = document.getElementById('v2-medal-guard');

        if (coinsEl) coinsEl.textContent = `${info.availableCoins}枚`;
        if (domTxt) domTxt.textContent = `${info.domination}% (${Math.floor(info.points)}/${info.requiredPoints}pt)`;
        if (domBar) domBar.style.width = `${info.domination}%`;
        if (guardEl) guardEl.textContent = `🛡️防御: ${info.sideoutGuardCharges}`;

        if (fevEl) {
          if (info.feverActive) {
            fevEl.textContent = '🌟 FEVER RUSH!';
            fevEl.style.color = '#fde047';
          } else if (info.feverStage === 1) {
            fevEl.textContent = `🎯 看板${info.feverSignHitsRequired}撃でFEVER!`;
            fevEl.style.color = '#f472b6';
          } else {
            fevEl.textContent = `⚡ CHANCE ${info.chockersLit || 0}/3`;
            fevEl.style.color = '#38bdf8';
          }
        }
      },
      onSessionEnd: (summary) => {
        if (v2Game.medalEngine) v2Game.medalEngine.stop();
        finishMedalSession(summary);
      }
    });
  }

  if (v2Game.medalEngine) {
    v2Game.medalEngine.setBoardOrientation(v2Game.boardOrientation);
    v2Game.medalEngine.startV2Session(regConfig, regState, coinsInfo.total, rewards);
    updateOrientationUI();
    const nameEl = document.getElementById('v2-medal-name');
    const badgeEl = document.getElementById('v2-medal-badge');
    if (nameEl) nameEl.textContent = regConfig.name;
    if (badgeEl) badgeEl.textContent = v2Game.medalEngine.stageConfig.badgeName;
  }
}

function finishMedalSession(summary) {
  const regId = v2Game.activeTargetId;
  const regConfig = v2Game.regionsById[regId];
  const regState = v2Game.state.regions[regId];

  if (regState) {
    const reqPts = regConfig.requiredPoints || 60;
    regState.domination = Math.max(regState.domination || 0, summary.domination || 0);
    regState.domination = Math.round(regState.domination * 10) / 10;
    regState.points = Math.round((regState.domination / 100) * reqPts * 10) / 10;
    if (regState.domination >= 100) regState.completed = true;
  }

  v2Game.recomputeUnlocks();
  v2Game.saveState();

  const afterUnlocked = TAMA_SLICE_REGIONS.filter(r => v2Game.state.regions[r.id].unlocked).map(r => r.id);
  const newlyUnlockedIds = afterUnlocked.filter(id => !v2Game.beforeUnlockedIds.includes(id));

  renderResultScreen(regConfig, summary, newlyUnlockedIds);
  showScreen('result');
}

function initResultScreen() {
  const btnMap = document.getElementById('btn-result-to-map');
  if (btnMap) {
    btnMap.onclick = (e) => {
      e.stopPropagation();
      showScreen('map');
    };
  }
}

function renderResultScreen(regConfig, summary, newlyUnlockedIds) {
  const titleEl = document.getElementById('v2-result-title');
  const domEl = document.getElementById('v2-result-dom');
  const unlockEl = document.getElementById('v2-result-unlocks');
  const btnNext = document.getElementById('btn-result-next-frontier');
  const btnRetry = document.getElementById('btn-result-retry');

  const reasons = {
    victory_100: '🎉 支配度100% 完全制圧！',
    out_of_coins: '🪙 持ち込みコイン終了',
    retreat: '🏃 撤退（支配度を保持しました）'
  };
  if (titleEl) titleEl.textContent = reasons[summary.reason] || '結果';

  const fmtDom = (v) => Number((v || 0).toFixed(1));
  const newDom = v2Game.state.regions[regConfig.id].domination;
  if (domEl) {
    domEl.innerHTML = `
      <div style="font-size:15px; font-weight:bold; color:#fbbf24; margin-bottom:4px;">${regConfig.name}</div>
      <div>支配度: <b>${fmtDom(v2Game.beforeDomination)}%</b> → <b style="color:#34d399; font-size:18px;">${fmtDom(newDom)}%</b></div>
      <div style="font-size:12px; color:#cbd5e1; margin-top:4px;">正面押し出し: ${summary.coinsPaidOut}枚 / 還元: ${summary.coinsReturned || 0}枚 / サイドアウト: ${summary.coinsLostSideout}枚</div>
    `;
  }

  if (unlockEl) {
    let html = '';
    if (newDom >= 100) {
      const rw = TAMA_REWARD_TYPES[regConfig.rewardType];
      html += `<div class="v2-unlock-box">🎁 <b>特産ギミック完成！</b><br>${regConfig.specialtyName} (${rw ? `${rw.icon} ${rw.name}` : ''})</div>`;
    } else if (newDom >= 70) {
      html += `<div class="v2-unlock-box" style="border-color:#38bdf8;">🚩 <b>70%突破！</b> 隣接する次の自治体へ進めるようになりました（100%まで粘ることも可能です）</div>`;
    }
    if (newlyUnlockedIds.length > 0) {
      const names = newlyUnlockedIds.map(id => v2Game.regionsById[id].name).join('・');
      html += `<div class="v2-unlock-box" style="border-color:#f472b6; margin-top:8px;">🔓 <b>新エリア解放！</b> ${names}</div>`;
    }
    unlockEl.innerHTML = html;
  }

  // Next Frontier Button (if 70%+ and there is an uncompleted unlocked neighbor or frontier)
  const frontiers = v2Game.getFrontierRegions().filter(r => r.id !== regConfig.id);
  const nextTarget = newlyUnlockedIds.length > 0
    ? v2Game.regionsById[newlyUnlockedIds[0]]
    : (newDom >= 70 && frontiers.length > 0 ? frontiers[0] : null);

  if (btnNext) {
    if (nextTarget) {
      btnNext.style.display = 'inline-flex';
      btnNext.textContent = `⚔️ 次の最前線へ進む（${nextTarget.name}）`;
      btnNext.onclick = (e) => {
        e.stopPropagation();
        launchRegionBoard(nextTarget.id);
      };
    } else {
      btnNext.style.display = 'none';
    }
  }

  if (btnRetry) {
    if (newDom < 100) {
      btnRetry.style.display = 'inline-flex';
      btnRetry.textContent = newDom >= 70 ? '🔥 100%まで粘る（再挑戦）' : '🔄 もう一度挑戦する';
      btnRetry.onclick = (e) => {
        e.stopPropagation();
        launchRegionBoard(regConfig.id);
      };
    } else {
      btnRetry.style.display = 'none';
    }
  }
}
