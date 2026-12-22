(function () {
  if (window.__backroomsCloudLevelsLoaded) return;
  window.__backroomsCloudLevelsLoaded = true;

  // 已配置你的 Supabase 东京节点云端地址与可发布密钥
  const SUPABASE_URL = 'https://ffhwhpcthcdgntafvoet.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_iRqpW-5Bq5ifxhP8KTZR0g_LpH4iG-g';

  const SB_HEADERS = {
    'apikey': SUPABASE_KEY,
    'Authorization': 'Bearer ' + SUPABASE_KEY,
    'Content-Type': 'application/json',
    'Prefer': 'resolution=merge-duplicates'
  };

  let activeLevelChannel = null;
  let lastCloudPushTime = 0;

  // 1. 从云端读取指定层级的公共世界物资与门状态
  window.fetchCloudLevelObjects = async function (level) {
    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/level_worlds?level_id=eq.${level}&select=*`,
        { headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY } }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      return (Array.isArray(rows) && rows.length > 0) ? rows[0] : null;
    } catch (e) {
      return null;
    }
  };

  // 2. 将本层最新的物资拾取与木门开关状态写入云端（全服共享，防止反复进出刷物资）
  window.pushCloudLevelObjects = async function (level) {
    if (typeof isPlaying === 'undefined' || !isPlaying) return;
    const pickedIndices = typeof worldPickups !== 'undefined'
      ? worldPickups.map(p => !!p.picked)
      : [];
    const doorsOpen = typeof manilaDoors !== 'undefined'
      ? manilaDoors.map(d => !!d.open)
      : [];

    try {
      await fetch(`${SUPABASE_URL}/rest/v1/level_worlds`, {
        method: 'POST',
        headers: SB_HEADERS,
        body: JSON.stringify({
          level_id: level,
          picked_indices: pickedIndices,
          doors_open: doorsOpen,
          updated_by: (window.accountState && window.accountState.username) || 'guest',
          updated_at: Date.now()
        }),
        keepalive: true
      });
    } catch (e) {}
  };

  // 3. 保存玩家退出时的精确坐标、朝向、所在层级与随身背包到云端
  window.pushCloudPlayerSave = async function () {
    if (!window.accountState || !window.accountState.loggedIn) return;
    if (typeof camera === 'undefined' || typeof isPlaying === 'undefined' || !isPlaying) return;

    const payload = {
      username: window.accountState.username,
      current_level: typeof currentLevel !== 'undefined' ? currentLevel : 0,
      pos_x: Number(camera.position.x.toFixed(3)),
      pos_z: Number(camera.position.z.toFixed(3)),
      yaw: typeof yaw !== 'undefined' ? Number(yaw.toFixed(4)) : 0,
      gear: typeof playerGear !== 'undefined' ? {
        hands: playerGear.hands,
        pockets: playerGear.pockets,
        bag: playerGear.bag,
        equippedBackpack: typeof equippedBackpack !== 'undefined' ? equippedBackpack : null
      } : null,
      stats: {
        sanity: typeof sanity !== 'undefined' ? sanity : 100,
        thirst: typeof thirst !== 'undefined' ? thirst : 100,
        hunger: typeof hunger !== 'undefined' ? hunger : 100
      },
      updated_at: Date.now()
    };

    try {
      await fetch(`${SUPABASE_URL}/rest/v1/player_saves`, {
        method: 'POST',
        headers: SB_HEADERS,
        body: JSON.stringify(payload),
        keepalive: true
      });
    } catch (e) {}
  };

  // 4. 从云端读取玩家上次退出时的精确坐标与随身背包
  window.fetchCloudPlayerSave = async function () {
    if (!window.accountState || !window.accountState.loggedIn) return null;
    try {
      const u = encodeURIComponent(window.accountState.username);
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/player_saves?username=eq.${u}&select=*`,
        { headers: { 'apikey': SUPABASE_KEY, 'Authorization': 'Bearer ' + SUPABASE_KEY } }
      );
      if (!res.ok) return null;
      const rows = await res.json();
      return (Array.isArray(rows) && rows.length > 0) ? rows[0] : null;
    } catch (e) {
      return null;
    }
  };
  // 5. 应用云端世界物体状态（销毁全服已被拿走的物资，同步木门开关）
  window.applyCloudObjectsToScene = function (cloudObj) {
    if (!cloudObj) return;
    if (Array.isArray(cloudObj.picked_indices) && typeof worldPickups !== 'undefined') {
      cloudObj.picked_indices.forEach((isPicked, idx) => {
        if (isPicked && worldPickups[idx] && !worldPickups[idx].picked) {
          worldPickups[idx].picked = true;
          if (typeof scene !== 'undefined') scene.remove(worldPickups[idx].mesh);
        }
      });
    }
    if (Array.isArray(cloudObj.doors_open) && typeof manilaDoors !== 'undefined') {
      cloudObj.doors_open.forEach((isOpen, idx) => {
        if (manilaDoors[idx]) {
          manilaDoors[idx].open = !!isOpen;
          manilaDoors[idx].angle = isOpen ? 1.55 : 0;
          manilaDoors[idx].hinge.rotation.y = manilaDoors[idx].angle;
        }
      });
    }
  };

  // 6. 进入【全服公共后室世界】主入口
  window.enterPublicWorld = async function () {
    if (!window.accountState || !window.accountState.loggedIn) {
      if (typeof window.showAuthModal === 'function') window.showAuthModal();
      return;
    }
    if (typeof showToast === 'function') showToast('正在连接云端公共后室服务器...');

    window.activeSaveSlotId = 'PUBLIC_WORLD_01';
    if (typeof window.setMazeSeed === 'function') window.setMazeSeed(888888);

    const playerSave = await window.fetchCloudPlayerSave();
    const targetLvl = (playerSave && typeof playerSave.current_level === 'number') ? playerSave.current_level : 0;
    const cloudLevelObj = await window.fetchCloudLevelObjects(targetLvl);

    startGame(targetLvl, false);

    // 恢复云端全服公共物资与木门状态（拿走的物资绝不重复刷新）
    window.applyCloudObjectsToScene(cloudLevelObj);

    // 恢复该玩家上次退出时的精确坐标与随身装备
    if (playerSave) {
      if (typeof playerSave.pos_x === 'number' && typeof playerSave.pos_z === 'number' && typeof camera !== 'undefined') {
        camera.position.set(playerSave.pos_x, 1.65, playerSave.pos_z);
      }
      if (typeof playerSave.yaw === 'number') yaw = playerSave.yaw;

      if (playerSave.gear && typeof playerGear !== 'undefined') {
        if (Array.isArray(playerSave.gear.hands)) playerGear.hands = playerSave.gear.hands;
        if (Array.isArray(playerSave.gear.pockets)) playerGear.pockets = playerSave.gear.pockets;
        if (Array.isArray(playerSave.gear.bag)) playerGear.bag = playerSave.gear.bag;
        if (playerSave.gear.equippedBackpack) equippedBackpack = playerSave.gear.equippedBackpack;
        if (typeof syncAllGearUI === 'function') syncAllGearUI();
      }
      if (playerSave.stats) {
        if (typeof playerSave.stats.sanity === 'number') sanity = playerSave.stats.sanity;
        if (typeof playerSave.stats.thirst === 'number') thirst = playerSave.stats.thirst;
        if (typeof playerSave.stats.hunger === 'number') hunger = playerSave.stats.hunger;
        if (typeof updateSanityUI === 'function') updateSanityUI();
      }
      if (typeof showToast === 'function') showToast(`已接入 LEVEL ${targetLvl} 云端服务器，恢复上次退出坐标`);
    }

    // 立即接入当前层级的独立后台联机服务器
    connectToLevelShard(targetLvl);
  };

  // 7. 后台静默按层级分服联机（玩家完全看不见房间码，每一层都是独立服务器）
  function connectToLevelShard(level) {
    if (!window.mpState || typeof Peer === 'undefined') return;
    if (activeLevelChannel === level && window.mpState.mode !== 'solo') return;

    // 断开旧层级节点
    if (window.mpState.connections) {
      for (const conn of window.mpState.connections.values()) { try { conn.close(); } catch (e) {} }
      window.mpState.connections.clear();
    }
    if (window.mpState.remotePlayers && typeof scene !== 'undefined') {
      for (const rec of window.mpState.remotePlayers.values()) { try { scene.remove(rec.mesh); } catch (e) {} }
      window.mpState.remotePlayers.clear();
    }
    if (window.mpState.peer && !window.mpState.peer.destroyed) {
      try { window.mpState.peer.destroy(); } catch (e) {}
    }

    activeLevelChannel = level;
    const shardCode = 'SHARD_L' + level;
    const shardHostId = 'BR3D_' + shardCode;

    const peer = new Peer(shardHostId, { debug: 0 });
    peer.on('open', () => {
      window.mpState.mode = 'mesh';
      window.mpState.roomCode = shardCode;
      window.mpState.peer = peer;
      // 如果有全互联连接函数则接入
      if (typeof window._meshAttachPeer === 'function') window._meshAttachPeer(peer, true);
    });

    peer.on('error', err => {
      if (err.type === 'unavailable-id') {
        try { peer.destroy(); } catch (e) {}
        const clientPeer = new Peer({ debug: 0 });
        clientPeer.on('open', () => {
          window.mpState.mode = 'mesh';
          window.mpState.roomCode = shardCode;
          window.mpState.peer = clientPeer;
          if (typeof window._meshAttachPeer === 'function') window._meshAttachPeer(clientPeer, false, shardHostId);
        });
      }
    });
  }

  // 8. 后台定时自动云端存盘 & 切出换层自动转服
  setInterval(async () => {
    if (typeof isPlaying === 'undefined' || !isPlaying) {
      activeLevelChannel = null;
      return;
    }

    const curLvl = typeof currentLevel !== 'undefined' ? currentLevel : 0;

    // 公共世界模式下：如果切出到了新层级，后台静默切换至新层级服务器并拉取该层云端物资
    if (window.activeSaveSlotId === 'PUBLIC_WORLD_01' && activeLevelChannel !== curLvl) {
      connectToLevelShard(curLvl);
      const lvlObj = await window.fetchCloudLevelObjects(curLvl);
      window.applyCloudObjectsToScene(lvlObj);
    }

    if (Date.now() - lastCloudPushTime >= 3500) {
      lastCloudPushTime = Date.now();
      await window.pushCloudPlayerSave();
      if (window.activeSaveSlotId === 'PUBLIC_WORLD_01') {
        await window.pushCloudLevelObjects(curLvl);
      }
    }
  }, 1500);

  window.addEventListener('beforeunload', () => {
    if (typeof isPlaying !== 'undefined' && isPlaying) {
      window.pushCloudPlayerSave();
      if (window.activeSaveSlotId === 'PUBLIC_WORLD_01') {
        window.pushCloudLevelObjects(typeof currentLevel !== 'undefined' ? currentLevel : 0);
      }
    }
  });
})();
