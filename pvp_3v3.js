/* =====================================================================
   【独立 3v3 阵营对决模块：pvp_3v3.js】
   完美对接 game_main.js & multiplayer.js：
   1. 自动适配 camera / CELL_SIZE / window.mpState / window.accountState
   2. 复用 Level 0 迷宫对角安全出生点：融合派 (4,4) vs 武器派 (20,20)
   3. 支持 ?role=referee 隐形裁判节点（禁用重渲染省电 + 接管全局倒计时防房主掉线）
   4. 按 F 键释放阵营攻击（融合派短距突进斩击 / 武器派中距穿刺射击）
   ===================================================================== */
(function () {
  if (window.__backrooms3v3Loaded) return;
  window.__backrooms3v3Loaded = true;

  const MAX_PER_TEAM = 3;
  const WIN_SCORE = 10;
  const MATCH_SECONDS = 300;
  const isReferee = new URLSearchParams(location.search).get('role') === 'referee';

  const state = {
    active: false,
    myTeam: null, // 'fusion' (融合派) | 'weapon' (武器派)
    scores: { fusion: 0, weapon: 0 },
    rosters: { fusion: [], weapon: [] },
    timeLeft: MATCH_SECONDS,
    deadUntil: 0,
    lastAttack: 0
  };

  function getMyId() {
    return window.accountState?.username || window.mpState?.peer?.id || '探索者';
  }

  function getCellSize() {
    return typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
  }

  // 1. 注入暗金风格 3v3 顶部记分牌 HUD
  function injectUI() {
    if (document.getElementById('pvp-3v3-hud')) return;
    const style = document.createElement('style');
    style.textContent = `
      #pvp-3v3-hud {
        position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
        z-index: 9500; display: none; align-items: center; gap: 12px;
        background: rgba(16, 18, 13, 0.88); border: 1.5px solid #d4be6a;
        padding: 6px 16px; border-radius: 4px; color: #f0e6c8;
        font-family: "Courier New", monospace; font-size: 13px; user-select: none;
        box-shadow: 0 4px 16px rgba(0,0,0,0.75);
      }
      .pvp-fusion { color: #ffd954; font-weight: bold; }
      .pvp-weapon { color: #ff6b6b; font-weight: bold; }
      .pvp-btn {
        background: #2b3324; color: #ffd954; border: 1px solid #8ca868;
        padding: 3px 10px; border-radius: 3px; cursor: pointer; font-weight: bold;
      }
      .pvp-btn:hover { background: #3d4a33; }
      #pvp-banner {
        position: fixed; top: 32%; left: 50%; transform: translate(-50%, -50%);
        z-index: 9990; background: rgba(10, 12, 9, 0.92); border: 2px solid #ffd954;
        color: #ffd954; padding: 16px 32px; font-size: 18px; font-weight: bold;
        border-radius: 5px; display: none; text-align: center; letter-spacing: 1.5px;
        pointer-events: none;
      }
    `;
    document.head.appendChild(style);

    const hud = document.createElement('div');
    hud.id = 'pvp-3v3-hud';
    hud.innerHTML = `
      <span class="pvp-fusion">融合派 <b id="pvp-s-fusion">0</b> (<span id="pvp-c-fusion">0</span>/3)</span>
      <span id="pvp-timer" style="color:#9ce673; font-weight:bold;">05:00</span>
      <span class="pvp-weapon">(<span id="pvp-c-weapon">0</span>/3) <b id="pvp-s-weapon">0</b> 武器派</span>
      <button class="pvp-btn" id="pvp-join-btn">${isReferee ? '⚖️ 隐形裁判运行中' : '⚔️ 加入3v3'}</button>
    `;
    document.body.appendChild(hud);

    const banner = document.createElement('div');
    banner.id = 'pvp-banner';
    document.body.appendChild(banner);

    if (!isReferee) {
      document.getElementById('pvp-join-btn').onclick = () => joinMatch();
    }
  }

  function showBanner(html, ms = 2200) {
    const el = document.getElementById('pvp-banner');
    if (!el) return;
    el.innerHTML = html;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.style.display = 'none'; }, ms);
  }

  function updateHUD() {
    const hud = document.getElementById('pvp-3v3-hud');
    if (!hud) return;
    const playing = typeof isPlaying !== 'undefined' ? !!isPlaying : false;
    hud.style.display = (playing || isReferee) ? 'flex' : 'none';

    document.getElementById('pvp-s-fusion').textContent = state.scores.fusion;
    document.getElementById('pvp-s-weapon').textContent = state.scores.weapon;
    document.getElementById('pvp-c-fusion').textContent = state.rosters.fusion.length;
    document.getElementById('pvp-c-weapon').textContent = state.rosters.weapon.length;

    const m = String(Math.floor(state.timeLeft / 60)).padStart(2, '0');
    const s = String(state.timeLeft % 60).padStart(2, '0');
    document.getElementById('pvp-timer').textContent = `${m}:${s}`;
  }

  // 2. 自动平衡加入 3v3 并传送至 Level 0 对角出生点
  function joinMatch(preferTeam) {
    if (isReferee) return;
    const myId = getMyId();
    if (state.myTeam) {
      teleportToSpawn(state.myTeam);
      return showBanner(`你已属于【${state.myTeam === 'fusion' ? '融合派' : '武器派'}】`);
    }

    // 清理已离线的旧名单
    pruneDisconnectedRosters();

    let team = preferTeam || (state.rosters.fusion.length <= state.rosters.weapon.length ? 'fusion' : 'weapon');
    if (state.rosters[team].length >= MAX_PER_TEAM) {
      team = team === 'fusion' ? 'weapon' : 'fusion';
    }
    if (state.rosters[team].length >= MAX_PER_TEAM) {
      return showBanner('当前 3v3 对决席位已满 (6/6)');
    }

    state.myTeam = team;
    state.active = true;
    if (!state.rosters[team].includes(myId)) state.rosters[team].push(myId);

    const btn = document.getElementById('pvp-join-btn');
    if (btn) btn.textContent = team === 'fusion' ? '融合派 [F突袭]' : '武器派 [F射击]';

    teleportToSpawn(team);
    sendMesh({ type: 'PVP_JOIN', id: myId, team });
    updateHUD();
    showBanner(`已加入【${team === 'fusion' ? '融合派' : '武器派'}】<br><small style="color:#ccc;">按 F 键攻击视野内敌方玩家</small>`);
  }

  function teleportToSpawn(team) {
    if (typeof camera === 'undefined') return;
    const cs = getCellSize();
    // Level 0 迷宫对角安全区：融合派 (4,4)，武器派 (20,20)
    if (team === 'fusion') {
      camera.position.set(4 * cs, 1.65, 4 * cs);
      if (typeof yaw !== 'undefined') yaw = -Math.PI * 0.75;
    } else {
      camera.position.set(20 * cs, 1.65, 20 * cs);
      if (typeof yaw !== 'undefined') yaw = Math.PI * 0.25;
    }
  }

  function pruneDisconnectedRosters() {
    if (!window.mpState?.remotePlayers) return;
    const activeNames = new Set([getMyId()]);
    for (const rec of window.mpState.remotePlayers.values()) {
      if (rec.state?.username) activeNames.add(rec.state.username);
    }
    state.rosters.fusion = state.rosters.fusion.filter(n => activeNames.has(n));
    state.rosters.weapon = state.rosters.weapon.filter(n => activeNames.has(n));
  }

  // 3. 阵营差异化攻击判定（按 F 键）
  function triggerAttack() {
    if (!state.active || !state.myTeam || isReferee) return;
    if (typeof isPlaying !== 'undefined' && !isPlaying) return;
    if (Date.now() < state.deadUntil) return;
    if (Date.now() - state.lastAttack < 850) return;
    state.lastAttack = Date.now();

    if (typeof camera === 'undefined' || !window.mpState?.remotePlayers) return;
    const isFusion = state.myTeam === 'fusion';
    const maxRange = isFusion ? 4.2 : 9.5; // 融合派近距爆发，武器派中距穿刺

    // 融合派释放突进位移
    if (isFusion && typeof yaw !== 'undefined') {
      const nx = camera.position.x - Math.sin(yaw) * 1.4;
      const nz = camera.position.z - Math.cos(yaw) * 1.4;
      if (typeof checkWallCollision !== 'function' || !checkWallCollision(nx, nz)) {
        camera.position.x = nx;
        camera.position.z = nz;
      }
    }

    if (typeof playBeep === 'function') playBeep(isFusion ? 260 : 520, 0.12, 0.15);

    const enemyRoster = isFusion ? state.rosters.weapon : state.rosters.fusion;
    for (const rec of window.mpState.remotePlayers.values()) {
      const targetName = rec.state?.username;
      if (!targetName || !enemyRoster.includes(targetName)) continue;

      const dx = rec.mesh.position.x - camera.position.x;
      const dz = rec.mesh.position.z - camera.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > maxRange) continue;

      // 朝向夹角判定（武器派需要更精准瞄准，融合派近身范围更宽）
      if (typeof yaw !== 'undefined') {
        const fx = -Math.sin(yaw);
        const fz = -Math.cos(yaw);
        const dot = (dx / (dist || 1)) * fx + (dz / (dist || 1)) * fz;
        const minDot = isFusion ? 0.45 : 0.86;
        if (dot < minDot) continue;
      }

      const killer = getMyId();
      handleKill(killer, state.myTeam, targetName);
      sendMesh({ type: 'PVP_KILL', killer, team: state.myTeam, victim: targetName });
      break;
    }
  }

  function handleKill(killer, team, victim) {
    if (state.scores[team] === undefined) return;
    state.scores[team] += 1;
    updateHUD();
    showBanner(`⚔️ <b>${killer}</b> 击倒了 <b>${victim}</b>！`, 1600);

    if (victim === getMyId() && state.myTeam) {
      state.deadUntil = Date.now() + 3000;
      if (typeof playBeep === 'function') playBeep(110, 0.4, 0.2);
      setTimeout(() => teleportToSpawn(state.myTeam), 3000);
    }

    if (state.scores[team] >= WIN_SCORE) {
      endMatch(team);
    }
  }

  function endMatch(winTeam) {
    state.active = false;
    const label = winTeam === 'fusion' ? '融合派' : '武器派';
    showBanner(`🏆 【${label}】赢得本场 3v3 阵营对决！`, 4500);
    state.scores = { fusion: 0, weapon: 0 };
    state.timeLeft = MATCH_SECONDS;
    updateHUD();
  }

  // 4. 复用 multiplayer.js 的 Mesh 广播通道
  function sendMesh(payload) {
    if (typeof window.broadcastToMesh === 'function') {
      window.broadcastToMesh(payload);
    }
  }

  // 供 multiplayer.js 的 handleNetworkMessage 调用
  function onMessage(data) {
    if (!data || typeof data.type !== 'string' || !data.type.startsWith('PVP_')) return;

    if (data.type === 'PVP_JOIN') {
      if (state.rosters[data.team] && !state.rosters[data.team].includes(data.id)) {
        state.rosters[data.team].push(data.id);
      }
      state.active = true;
      updateHUD();
    } else if (data.type === 'PVP_KILL') {
      handleKill(data.killer, data.team, data.victim);
    } else if (data.type === 'PVP_SYNC' && !isReferee) {
      state.scores = data.scores || state.scores;
      state.timeLeft = typeof data.timeLeft === 'number' ? data.timeLeft : state.timeLeft;
      state.rosters = data.rosters || state.rosters;
      state.active = !!data.active;
      updateHUD();
    }
  }

  // 5. 初始化与 ?role=referee 隐形裁判守护循环
  function init() {
    injectUI();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyF') triggerAttack();
    });

    if (isReferee) {
      console.log('[Backrooms 3v3] 隐形裁判节点已激活');
      state.active = true;
      // 降低裁判端渲染压力，适配 Chromebook 后台挂机
      if (typeof renderer !== 'undefined' && renderer.setPixelRatio) {
        renderer.setPixelRatio(0.25);
      }
      if (typeof camera !== 'undefined') {
        camera.position.y = 18;
      }
    }

    setInterval(() => {
      updateHUD();
      if (!state.active) return;

      // 裁判节点或字典序最小节点主导倒计时，防房主掉线中断
      const myPeerId = window.mpState?.peer?.id || '';
      const peerIds = window.mpState?.connections ? [myPeerId, ...Array.from(window.mpState.connections.keys())].sort() : [myPeerId];
      const isTimeAuthority = isReferee || (peerIds[0] === myPeerId);

      if (isTimeAuthority) {
        if (state.timeLeft > 0) {
          state.timeLeft -= 1;
        } else {
          const winner = state.scores.fusion >= state.scores.weapon ? 'fusion' : 'weapon';
          endMatch(winner);
        }
        sendMesh({
          type: 'PVP_SYNC',
          active: state.active,
          scores: state.scores,
          timeLeft: state.timeLeft,
          rosters: state.rosters
        });
      }
    }, 1000);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.Backrooms3v3 = { joinMatch, triggerAttack, onMessage, state };
})();
