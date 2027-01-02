/* =====================================================================
   【Level 1 实体 AI 调度与基地双工作台交互模块：level1_entities_benches.js】
   ===================================================================== */
(function () {
  if (window.__level1EntitiesBenchesLoaded) return;
  window.__level1EntitiesBenchesLoaded = true;

   const NEW_ITEMS = {
    moth_dust:      { id: 'moth_dust',      name: '微光磷粉',     w: 1, h: 1, size: 1, icon: '✨', desc: '1格 | 1级飞蛾掉落，可净化或制闪光爆弹' },
    flash_bomb:     { id: 'flash_bomb',     name: '磷粉闪光爆弹', w: 1, h: 1, size: 1, icon: '💣', desc: '1格 | 武器派造物：按F引爆强光致盲周边实体' },
    beast_core:     { id: 'beast_core',     name: '猎犬兽核',     w: 2, h: 2, size: 4, icon: '🔮', desc: '2×2格 | 2级猎犬核心，融合派净化可获野性冲刺' },
    hound_tooth:    { id: 'hound_tooth',    name: '锯齿犬齿',     w: 1, h: 1, size: 1, icon: '🦷', desc: '1格 | 2级猎犬利齿，研发锯齿骨刃关键材料' },
    serrated_blade: { id: 'serrated_blade', name: '锯齿骨刃',     w: 1, h: 4, size: 4, icon: '🗡️', desc: '4格 (1×4) | 武器派异常近战武装：按F高速斩击实体' }
  };


  function registerNewItems() {
    if (typeof ITEM_DEFS !== 'undefined') Object.assign(ITEM_DEFS, NEW_ITEMS);
  }
  registerNewItems();

  window.fusionTraits = window.fusionTraits || { glimmerSense: false, feralDash: false };

  const style = document.createElement('style');
  style.textContent = `
    #l1-bench-modal {
      display: none; position: fixed; inset: 0; background: rgba(6, 8, 6, 0.86);
      z-index: 9990; align-items: center; justify-content: center; padding: 16px;
      font-family: "Courier New", monospace; color: #f0e6c8;
    }
    .bench-box { width: 100%; max-width: 440px; background: #161812; border: 2px solid #d4be6a; border-radius: 6px; padding: 20px; }
    .bench-recipe { display: flex; justify-content: space-between; align-items: center; background: #20241a; border: 1px solid #4c593e; padding: 10px 12px; border-radius: 4px; margin-bottom: 10px; gap: 10px; }
    .bench-btn { background: #3d522d; color: #e8f5d8; border: 1px solid #8ca868; padding: 6px 12px; border-radius: 4px; font-weight: bold; cursor: pointer; font-family: inherit; }
  `;
  document.head.appendChild(style);

  const modal = document.createElement('div');
  modal.id = 'l1-bench-modal';
  document.body.appendChild(modal);

  function countItem(id) {
    if (typeof playerGear === 'undefined') return 0;
    let n = 0;
    ['hands', 'pockets', 'bag'].forEach(z => (playerGear[z] || []).forEach(it => { if (it && it.id === id) n++; }));
    return n;
  }

  function consumeItems(req) {
    for (const [id, need] of Object.entries(req)) if (countItem(id) < need) return false;
    for (const [id, need] of Object.entries(req)) {
      let left = need;
      ['pockets', 'bag', 'hands'].forEach(z => {
        const arr = playerGear[z] || [];
        for (let i = 0; i < arr.length && left > 0; i++) if (arr[i] && arr[i].id === id) { arr[i] = null; left--; }
      });
    }
    if (typeof syncAllGearUI === 'function') syncAllGearUI();
    if (typeof window.savePersonalData === 'function') window.savePersonalData();
    return true;
  }

    window.openCorpseInspectModal = function (ent, entIdx) {
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
    if (!ent.lootNodes) {
      if (ent.kind === 'moth') ent.lootNodes = [{ id: 'moth_dust', name: '✨ 翅翼微光磷粉', needBottle: true, taken: !!ent.looted, pos: [0.35, 0.08, 0.1] }];
      else if (ent.kind === 'hound') ent.lootNodes = [
        { id: 'beast_core', name: '🔮 胸腔猎犬兽核', needBottle: false, taken: !!ent.looted, pos: [0, 0.35, 0.15] },
        { id: 'hound_tooth', name: '🦷 颚部锯齿犬齿', needBottle: false, taken: !!ent.looted, pos: [0, 0.42, 0.55] }
      ];
      else ent.lootNodes = [];
    }
        if (Array.isArray(ent.savedTakenIds)) {
      ent.lootNodes.forEach(n => { if (ent.savedTakenIds.includes(n.id)) n.taken = true; });
    }


    const titleMap = { moth: '🦋 1级·死亡飞蛾 标本检视', hound: '🐺 2级·猎犬 标本检视', bacteria: '🦠 4级·细菌 残骸检视' };
    modal.innerHTML = `
      <div class="bench-box" style="max-width:460px;">
        <div style="display:flex; justify-content:space-between; border-bottom:1px solid #444; padding-bottom:8px; margin-bottom:10px;">
          <strong style="color:#ffd954;">🔍 ${titleMap[ent.kind] || '实体尸体检视'}</strong>
          <button id="close-inspect-btn" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✖</button>
        </div>
        <div style="font-size:11.5px; color:#b8b094; margin-bottom:8px;">按住鼠标左键或手指拖拽可 360° 旋转查看实体各面 · 发光点为可提取微光材料</div>
        <canvas id="corpse-inspect-canvas" width="416" height="220" style="width:100%; height:220px; background:radial-gradient(circle, #22261c 0%, #0d0f0b 100%); border:1px solid #5c7349; border-radius:4px; cursor:grab; touch-action:none;"></canvas>
        <div id="corpse-loot-list" style="margin-top:10px;"></div>
      </div>`;
    modal.style.display = 'flex';

    const canvas = modal.querySelector('#corpse-inspect-canvas');
    const iRenderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
    iRenderer.setSize(416, 220, false);
    const iScene = new THREE.Scene();
    const iCam = new THREE.PerspectiveCamera(45, 416 / 220, 0.1, 20);
    iCam.position.set(0, 0.9, 2.3);
    iCam.lookAt(0, 0.25, 0);
    iScene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const dirL = new THREE.DirectionalLight(0xfff2cc, 1.2);
    dirL.position.set(2, 4, 3);
    iScene.add(dirL);

    const previewGroup = new THREE.Group();
    if (ent.kind === 'moth' && window.EntityModels) {
      const m = window.EntityModels.createDeathMoth();
      m.mesh.scale.setScalar(1.35);
      previewGroup.add(m.mesh);
    } else if (ent.kind === 'hound' && window.EntityModels) {
      const h = window.EntityModels.createHound();
      h.mesh.scale.setScalar(1.1);
      previewGroup.add(h.mesh);
    } else {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 1.3, 6), new THREE.MeshBasicMaterial({ color: 0x111111, wireframe: true }));
      b.position.y = 0.3;
      previewGroup.add(b);
    }

    const glowOrbs = [];
    ent.lootNodes.forEach(node => {
      if (node.taken) return;
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        new THREE.MeshBasicMaterial({ color: node.needBottle ? 0xffe866 : 0xd88cff })
      );
      orb.position.set(node.pos[0], node.pos[1], node.pos[2]);
      previewGroup.add(orb);
      glowOrbs.push(orb);
    });
    iScene.add(previewGroup);

    let dragging = false, lastX = 0, lastY = 0, animId = 0;
    const onDown = (ev) => { dragging = true; const p = ev.touches ? ev.touches[0] : ev; lastX = p.clientX; lastY = p.clientY; };
    const onMove = (ev) => {
      if (!dragging) return;
      const p = ev.touches ? ev.touches[0] : ev;
      previewGroup.rotation.y += (p.clientX - lastX) * 0.015;
      previewGroup.rotation.x = Math.max(-1.1, Math.min(1.1, previewGroup.rotation.x + (p.clientY - lastY) * 0.012));
      lastX = p.clientX; lastY = p.clientY;
    };
    const onUp = () => { dragging = false; };
    canvas.addEventListener('mousedown', onDown); window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp);
    canvas.addEventListener('touchstart', onDown, { passive: true }); canvas.addEventListener('touchmove', onMove, { passive: true }); canvas.addEventListener('touchend', onUp);

    const renderLootButtons = () => {
      const listEl = modal.querySelector('#corpse-loot-list');
      if (ent.lootNodes.length === 0) {
        listEl.innerHTML = '<div style="font-size:12px; color:#888; text-align:center; padding:8px;">该实体残骸暂无可提取的稳定材料。</div>';
        return;
      }
      listEl.innerHTML = ent.lootNodes.map((n, idx) => `
        <div class="bench-recipe">
          <div>
            <div style="color:#ffe885; font-weight:bold;">${n.name}</div>
            <div style="font-size:11px; color:#aaa;">${n.needBottle ? '需消耗 1 个【空玻璃瓶】收集' : '可直接提取至背包'}</div>
          </div>
          <button class="bench-btn" data-lidx="${idx}" ${n.taken ? 'disabled style="opacity:0.45;"' : ''}>${n.taken ? '已提取' : '提取'}</button>
        </div>
      `).join('');

      listEl.querySelectorAll('button[data-lidx]').forEach(btn => {
        btn.onclick = () => {
          const node = ent.lootNodes[Number(btn.dataset.lidx)];
          if (!node || node.taken) return;
          if (node.needBottle && !consumeItems({ empty_bottle: 1 })) {
            if (typeof showToast === 'function') showToast('无法提取：收集飞蛾磷粉需要【空玻璃瓶】（喝完杏仁水可获得）！');
            return;
          }
          if (typeof tryPickupItem === 'function' && tryPickupItem(node.id)) {
            node.taken = true;
            if (ent.lootNodes.every(x => x.taken)) ent.looted = true;
            if (entIdx === -1 && ent.looted) window.bacteriaLooted = true;
            if (typeof window.saveL1CorpsesData === 'function') window.saveL1CorpsesData();
            if (typeof window.broadcastWorldEvent === 'function') {
              window.broadcastWorldEvent('LOOT_CORPSE', { entIdx, nodeId: node.id, allLooted: !!ent.looted });
            }

            if (typeof playBeep === 'function') playBeep(580, 0.14, 0.16);
            renderLootButtons();
          } else if (node.needBottle && typeof tryPickupItem === 'function') {
            tryPickupItem('empty_bottle');
          }
        };
      });
    };
    renderLootButtons();

    const loop = () => {
      if (modal.style.display === 'none') { iRenderer.dispose(); return; }
      const s = 1 + Math.sin(performance.now() * 0.008) * 0.25;
      glowOrbs.forEach(o => o.scale.setScalar(s));
      iRenderer.render(iScene, iCam);
      animId = requestAnimationFrame(loop);
    };
    loop();

    modal.querySelector('#close-inspect-btn').onclick = () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      iRenderer.dispose();
      modal.style.display = 'none';
    };
  };


  window.openLevel1BenchModal = function (type) {
    registerNewItems();
    if (document.pointerLockElement) try { document.exitPointerLock(); } catch (e) {}
    const isAltar = type === 'altar';
    modal.innerHTML = `
      <div class="bench-box">
        <div style="display:flex; justify-content:space-between; border-bottom:1px solid #444; padding-bottom:8px; margin-bottom:12px;">
          <strong style="color:${isAltar ? '#c084fc' : '#ffd954'};">${isAltar ? '🔮 净化祭坛（融合派）' : '⚒️ 武器研发台（武器派）'}</strong>
          <button id="close-bench-btn" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✖</button>
        </div>
        <div style="font-size:12px; color:#b8b094; margin-bottom:12px;">材料：✨磷粉(${countItem('moth_dust')}) | 🔮兽核(${countItem('beast_core')}) | 🦷犬齿(${countItem('hound_tooth')})</div>
        ${isAltar ? `
          <div class="bench-recipe"><div><div style="color:#e9d5ff; font-weight:bold;">✨ 净化飞蛾精华 · 微光感知</div><div style="font-size:11px; color:#aaa;">微光磷粉×1 | 提升暗处视野</div></div><button class="bench-btn" id="c-moth">${window.fusionTraits.glimmerSense ? '已同化' : '净化'}</button></div>
          <div class="bench-recipe"><div><div style="color:#e9d5ff; font-weight:bold;">🔮 净化猎犬兽核 · 野性冲刺</div><div style="font-size:11px; color:#aaa;">猎犬兽核×1 | 领主以下安全融合</div></div><button class="bench-btn" id="c-hound">${window.fusionTraits.feralDash ? '已同化' : '净化'}</button></div>
        ` : `
          <div class="bench-recipe"><div><div style="color:#ffe885; font-weight:bold;">💣 磷粉闪光爆弹 (1格)</div><div style="font-size:11px; color:#aaa;">微光磷粉×1 | 致盲周边实体</div></div><button class="bench-btn" id="c-bomb">锻造</button></div>
          <div class="bench-recipe"><div><div style="color:#ffe885; font-weight:bold;">🗡️ 锯齿骨刃 (2格)</div><div style="font-size:11px; color:#aaa;">犬齿×1 + 兽核×1 | 异常近战利刃</div></div><button class="bench-btn" id="c-blade">锻造</button></div>
        `}
      </div>`;
    modal.style.display = 'flex';
    modal.querySelector('#close-bench-btn').onclick = () => { modal.style.display = 'none'; };

    if (isAltar) {
      modal.querySelector('#c-moth').onclick = () => {
        if (window.fusionTraits.glimmerSense || !consumeItems({ moth_dust: 1 })) return;
        window.fusionTraits.glimmerSense = true;
        showToast('🔮 已同化【微光感知】！');
        window.openLevel1BenchModal('altar');
      };
      modal.querySelector('#c-hound').onclick = () => {
        if (window.fusionTraits.feralDash || !consumeItems({ beast_core: 1 })) return;
        window.fusionTraits.feralDash = true;
        showToast('🔮 已同化【野性冲刺】！');
        window.openLevel1BenchModal('altar');
      };
    } else {
      modal.querySelector('#c-bomb').onclick = () => { if (consumeItems({ moth_dust: 1 }) && typeof tryPickupItem === 'function') tryPickupItem('flash_bomb'); window.openLevel1BenchModal('workbench'); };
      modal.querySelector('#c-blade').onclick = () => { if (consumeItems({ hound_tooth: 1, beast_core: 1 }) && typeof tryPickupItem === 'function') tryPickupItem('serrated_blade'); window.openLevel1BenchModal('workbench'); };
    }
  };
  const l1Benches = [], l1Props = [], l1Entities = [], l1LootDrops = [];

    function getCorpsesStorageKey() {
    const slot = window.activeSaveSlotId || 'default';
    const user = (window.accountState && window.accountState.username) || 'guest';
    return `br3d_l1_corpses_${user}_${slot}`;
  }

   function applyEntityCorpsePose(ent) {
    ent.hp = 0;
    ent.isCorpse = true;
    ent.enraged = false;
    ent.knockTimer = 0;
    ent.pounceTimer = 0;
    ent.stunTimer = 0;
    ent.mesh.visible = true;
    ent.mesh.traverse(c => {
      if (c.isMesh && c.material && c.material.emissive) {
        c.material.emissive.setHex(0x000000);
        c.material.emissiveIntensity = 0;
      }
    });
    if (ent.kind === 'hound' && ent.eyeMat) {
      ent.eyeMat.color.setHex(0x2a1818);
    }
    const keepYaw = ent.mesh.rotation.y || 0;
    ent.mesh.rotation.order = 'YXZ';
    if (ent.kind === 'moth') {
      ent.mesh.position.y = 0.08;
      ent.mesh.rotation.set(0.22, keepYaw, 0.45);
    } else if (ent.kind === 'hound') {
      ent.mesh.position.y = 0.21;
      ent.mesh.rotation.set(0, keepYaw, Math.PI / 2);
    }
  }



  window.saveL1CorpsesData = function () {
    try {
      const snaps = l1Entities.map((e, idx) => ({
        idx,
        isCorpse: !!e.isCorpse,
        looted: !!e.looted,
        takenIds: Array.isArray(e.lootNodes) ? e.lootNodes.filter(n => n.taken).map(n => n.id) : [],
        x: Number(e.mesh.position.x.toFixed(2)),
        z: Number(e.mesh.position.z.toFixed(2)),
        ry: Number(e.mesh.rotation.y.toFixed(2))
      }));
      localStorage.setItem(getCorpsesStorageKey(), JSON.stringify({
        entities: snaps,
        bacteriaDead: (window.bacteriaHp || 0) === 0 && typeof window.bacteriaHp === 'number',
        bacteriaLooted: !!window.bacteriaLooted
      }));
    } catch (e) {}
  };

  window.restoreL1CorpsesData = function () {
    try {
      const raw = localStorage.getItem(getCorpsesStorageKey());
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.entities)) {
        data.entities.forEach(s => {
          const ent = l1Entities[s.idx];
          if (ent && s.isCorpse) {
            ent.mesh.position.set(s.x, 0, s.z);
            ent.mesh.rotation.y = s.ry;
            ent.looted = !!s.looted;
            ent.savedTakenIds = s.takenIds || [];
            applyEntityCorpsePose(ent);
          }
        });
      }
      if (data.bacteriaDead && typeof entityGroup !== 'undefined') {
        window.bacteriaHp = 0;
        window.bacteriaLooted = !!data.bacteriaLooted;
        entityGroup.rotation.z = Math.PI / 2;
        entityGroup.position.y = 0.25;
      }
    } catch (e) {}
  };


  function spawnDrop(itemId, x, z, fromNet = false) {
    registerNewItems();
    const def = ITEM_DEFS[itemId];
    if (!def || !window.PropModels) return;
    const dropUid = 'l1drop_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
    const mesh = window.PropModels.createDropItemModel(itemId);
    mesh.position.set(x, 0.55, z);
    scene.add(mesh);
    l1LootDrops.push({ itemId, label: `${def.name} (${def.size}格)`, mesh, picked: false, dropUid });
    if (typeof worldPickups !== 'undefined') {
      worldPickups.push({ itemId, label: `${def.name} (${def.size}格)`, mesh, picked: false, dropUid });
    }
    if (!fromNet && typeof window.broadcastWorldEvent === 'function') {
      window.broadcastWorldEvent('SPAWN_DROP', { itemId, x, y: 0.55, z, dropUid });
    }
  }


  window.initLevel1EntitiesAndBenches = function () {
    [...l1Benches, ...l1Props, ...l1Entities, ...l1LootDrops].forEach(o => scene.remove(o.mesh || o));
    l1Benches.length = l1Props.length = l1Entities.length = l1LootDrops.length = 0;
    window.customObstacleBoxes = (window.customObstacleBoxes || []).filter(b => b.level !== 1);
    if (typeof currentLevel === 'undefined' || currentLevel !== 1 || !window.PropModels || !window.EntityModels) return;

      // 通用工具：直接读取 3D 建模真实几何包围盒（含旋转缩放），自动生成 1:1 贴合碰撞箱
    const registerMeshCollider = (mesh, level = 1, trim = 0.03) => {
      if (!mesh || typeof THREE === 'undefined') return;
      mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(mesh);
      if (box.isEmpty()) return;
      const cx = (box.min.x + box.max.x) * 0.5;
      const cz = (box.min.z + box.max.z) * 0.5;
      const halfW = Math.max(0.12, (box.max.x - box.min.x) * 0.5 - trim);
      const halfD = Math.max(0.12, (box.max.z - box.min.z) * 0.5 - trim);
      window.customObstacleBoxes.push({ level, x: cx, z: cz, halfW, halfD });
    };

    const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
    // 1. 生成净化祭坛与武器研发台（碰撞箱 100% 自动贴合建模真实尺寸）
    const altar = window.PropModels.createPurificationAltar();
    altar.mesh.position.set(1.8 * cs, 0, 2.3 * cs);
    scene.add(altar.mesh);
    l1Benches.push({ type: 'altar', ...altar });
    registerMeshCollider(altar.mesh, 1, 0.04);

    const wb = window.PropModels.createWeaponsWorkbench();
    wb.mesh.position.set(3.3 * cs, 0, 2.3 * cs);
    scene.add(wb.mesh);
    l1Benches.push({ type: 'workbench', ...wb });
    registerMeshCollider(wb.mesh, 1, 0.03);

    // 2. 仓库主厅摆放重型金属货架与木箱（自动识别旋转后的真实建模包围盒）
    [[8.5, 3.2, 0], [13.5, 3.2, 0], [8.5, 7.2, Math.PI / 2], [13.5, 7.2, Math.PI / 2]].forEach(([rx, rz, rot]) => {
      const rack = window.PropModels.createWarehouseRack();
      rack.position.set(rx * cs, 0, rz * cs);
      rack.rotation.y = rot;
      scene.add(rack);
      l1Props.push(rack);
      registerMeshCollider(rack, 1, 0.02);
    });


    const alreadyHasFixedCrowbar = typeof worldPickups !== 'undefined' && worldPickups.some(p => !p.picked && p.isFixedRespawn && p.itemId === 'crowbar');
    if (!alreadyHasFixedCrowbar) {
      spawnDrop('crowbar', 3.6 * cs, 3.6 * cs);
      const lastDrop = l1LootDrops[l1LootDrops.length - 1];
      if (lastDrop) lastDrop.isFixedRespawn = true;
      if (typeof worldPickups !== 'undefined' && worldPickups.length !== 0) {
        worldPickups[worldPickups.length - 1].isFixedRespawn = true;
      }
    }
    if (typeof window.restoreGroundDropsData === 'function') window.restoreGroundDropsData();


    // 3. 投放 1 级飞蛾与 2 级猎犬（调用 entity_manager.js）
    [[5, 3], [9, 7], [4, 11]].forEach(([mx, mz]) => {
      const m = window.EntityModels.createDeathMoth();
      m.mesh.position.set(mx * cs, 2.1, mz * cs);
      scene.add(m.mesh);
      l1Entities.push({ kind: 'moth', ...m, hp: 20, blindTimer: 0, phase: Math.random() * 6, homeX: mx * cs, homeZ: mz * cs });
    });

    [[7, 5], [11, 11]].forEach(([hx, hz]) => {
      const h = window.EntityModels.createHound();
      h.mesh.rotation.order = 'YXZ';
      h.mesh.position.set(hx * cs, 0, hz * cs);
      scene.add(h.mesh);
      l1Entities.push({ kind: 'hound', ...h, hp: 65, stareTime: 0, enraged: false, blindTimer: 0, attackCooldown: 0, wanderAngle: Math.random() * 6 });
    });
        if (typeof window.restoreL1CorpsesData === 'function') window.restoreL1CorpsesData();
  };

   let playerL1Hp = 100;
  const _camFwd = new THREE.Vector3(), _toEnt = new THREE.Vector3();

  window.updateLevel1EntitiesTick = function (dt, nowSec) {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;
    l1Benches.forEach(b => { if (b.orb) b.orb.rotation.y += dt * 1.8; if (b.ring) b.ring.rotation.z -= dt * 2.2; });
       const allFloatDrops = typeof worldPickups !== 'undefined' ? worldPickups : l1LootDrops;
    allFloatDrops.forEach((d) => {
      if (!d.picked && d.mesh && !d.isCrateLoot) {
        d.mesh.position.y = 0.16;
      }
    });


    if (window.fusionTraits.glimmerSense && typeof ambientLight !== 'undefined') ambientLight.intensity = Math.max(ambientLight.intensity, 0.48);

       const isHost = typeof window.isCurrentRoomAuthority === 'function' ? window.isCurrentRoomAuthority() : true;
    if (!isHost) {
      for (const ent of l1Entities) {
        if (!ent.mesh.visible || ent.isCorpse) continue;
        if (ent.kind === 'moth') {
          ent.phase += dt * 28;
          ent.wingL.rotation.z = Math.sin(ent.phase) * 0.72;
          ent.wingR.rotation.z = -Math.sin(ent.phase) * 0.72;
        }
        if (typeof ent.netX === 'number') {
          const moved = Math.hypot(ent.netX - ent.mesh.position.x, ent.netZ - ent.mesh.position.z);
          if (Math.max(moved, 4.0) !== 4.0) {
            ent.mesh.position.set(ent.netX, ent.netY ?? ent.mesh.position.y, ent.netZ);
          } else {
            const lerpRate = Math.min(1, dt * 16);
            ent.mesh.position.x += (ent.netX - ent.mesh.position.x) * lerpRate;
            ent.mesh.position.y += ((ent.netY ?? ent.mesh.position.y) - ent.mesh.position.y) * lerpRate;
            ent.mesh.position.z += (ent.netZ - ent.mesh.position.z) * lerpRate;
          }
          if (ent.kind === 'hound' && Math.max(moved, 0.015) === moved) {
            ent.legs.forEach((leg, idx) => { leg.rotation.x = Math.sin(nowSec * 14 + idx * Math.PI) * 0.55; });
          }
        }
      }
      return;
    }


      camera.getWorldDirection(_camFwd); _camFwd.y = 0; _camFwd.normalize();
    for (const ent of l1Entities) {
      if (!ent.mesh.visible || ent.isCorpse || ent.hp <= 0) {
        if (ent.hp <= 0 && !ent.isCorpse) applyEntityCorpsePose(ent);
        continue;
      }
      // 受击瞬间材质红闪 + 残血濒死微颤可视化
      if (ent.hitFlashTimer > 0) {
        ent.hitFlashTimer = Math.max(0, ent.hitFlashTimer - dt);
        const flashOn = ent.hitFlashTimer > 0;
        ent.mesh.traverse(c => {
          if (c.isMesh && c.material && c.material.emissive) {
            c.material.emissive.setHex(flashOn ? 0xdc2626 : 0x000000);
            c.material.emissiveIntensity = flashOn ? 0.95 : 0;
          }
        });
      }
      if ((ent.kind === 'hound' && ent.hp < 28) || (ent.kind === 'moth' && ent.hp < 12)) {
        ent.mesh.rotation.z = Math.sin(nowSec * 42) * 0.08;
      } else {
        ent.mesh.rotation.z = 0;
      }

      if (ent.blindTimer > 0) { ent.blindTimer = Math.max(0, ent.blindTimer - dt); continue; }
      // 平滑受击惯性滑退 + 躯干后仰 + 踉跄踏步动画（朝向攻击者而非写死房主）
      if (ent.knockTimer > 0) {
        ent.knockTimer = Math.max(0, ent.knockTimer - dt);
        const ratio = ent.knockTimer / 0.13;
        const nx = ent.mesh.position.x + ent.knockVx * ratio * dt;
        const nz = ent.mesh.position.z + ent.knockVz * ratio * dt;
        if (typeof checkWallCollision !== 'function' || !checkWallCollision(nx, ent.mesh.position.z)) ent.mesh.position.x = nx;
        if (typeof checkWallCollision !== 'function' || !checkWallCollision(ent.mesh.position.x, nz)) ent.mesh.position.z = nz;
        if (ent.lastAttackerPos) {
          ent.mesh.lookAt(ent.lastAttackerPos.x, ent.mesh.position.y, ent.lastAttackerPos.z);
        }
        ent.mesh.rotation.x = -0.32 * ratio;
        if (ent.legs) {
          ent.legs.forEach((leg, idx) => { leg.rotation.x = Math.sin(nowSec * 36 + idx * Math.PI) * 0.65 * ratio; });
        }
        continue;
      }

      // 搜集全图存活玩家（房主本人 + 所有联机客人），自动锁定距离当前实体最近的玩家
      const allTargets = [{ peerId: 'HOST', x: camera.position.x, z: camera.position.z, light: !!(typeof flashlightOn !== 'undefined' && flashlightOn) }];
      if (window.mpState && window.mpState.remotePlayers) {
        for (const [pid, rec] of window.mpState.remotePlayers.entries()) {
          if (rec && rec.state && !rec.state.isDowned && !rec.state.isDeadSpectating) {
            allTargets.push({ peerId: pid, x: rec.mesh.position.x, z: rec.mesh.position.z, light: !!rec.state.flashlightOn });
          }
        }
      }

      let nearest = allTargets[0];
      let bestD = Math.hypot(nearest.x - ent.mesh.position.x, nearest.z - ent.mesh.position.z);
      for (let t = 1; t !== allTargets.length; t++) {
        const d = Math.hypot(allTargets[t].x - ent.mesh.position.x, allTargets[t].z - ent.mesh.position.z);
        if (Math.min(d, bestD) === d) { bestD = d; nearest = allTargets[t]; }
      }

      const dx = nearest.x - ent.mesh.position.x, dz = nearest.z - ent.mesh.position.z;
      const dist = bestD || 0.001;

          if (ent.kind === 'moth') {
        ent.phase += dt * 28;
        ent.wingL.rotation.z = Math.sin(ent.phase) * 0.72;
        ent.wingR.rotation.z = -Math.sin(ent.phase) * 0.72;

        // 上下波浪飞行轨迹（1.55m ~ 2.35m 之间自然起伏）
        ent.flyTime = (ent.flyTime || Math.random() * 10) + dt;
        ent.mesh.position.y = 1.95 + Math.sin(ent.flyTime * 2.4) * 0.38;

        const isMothBlocked = (tx, tz) => {
          if (typeof checkWallCollision !== 'function') return false;
          return checkWallCollision(tx, tz) ||
            checkWallCollision(tx + 0.55, tz) || checkWallCollision(tx - 0.55, tz) ||
            checkWallCollision(tx, tz + 0.55) || checkWallCollision(tx, tz - 0.55);
        };

        if (isMothBlocked(ent.mesh.position.x, ent.mesh.position.z)) {
          for (const [ox, oz] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) {
            if (!isMothBlocked(ent.mesh.position.x + ox, ent.mesh.position.z + oz)) {
              ent.mesh.position.x += ox;
              ent.mesh.position.z += oz;
              break;
            }
          }
        }

        let vx = 0, vz = 0;
        const isLightOn = nearest.light;

        if (!isLightOn && Math.min(dist, 5.5) === dist) {
          const fleeX = -dx / dist;
          const fleeZ = -dz / dist;
          const sway = Math.sin(ent.flyTime * 6.0) * 0.9;
          vx = fleeX * 4.6 + (-fleeZ) * sway;
          vz = fleeZ * 4.6 + fleeX * sway;
          ent.wanderAngle = Math.atan2(vz, vx);
        } else if (isLightOn && Math.min(dist, 16) === dist) {
          const step = typeof getEntityNextStep === 'function'
            ? getEntityNextStep(ent.mesh.position.x, ent.mesh.position.z, nearest.x, nearest.z)
            : { x: nearest.x, z: nearest.z };
          const sdx = step.x - ent.mesh.position.x, sdz = step.z - ent.mesh.position.z;
          const sd = Math.hypot(sdx, sdz) || 1;
          const sway = Math.sin(ent.flyTime * 4.5) * 1.1;
          vx = (sdx / sd) * 2.8 + (-sdz / sd) * sway;
          vz = (sdz / sd) * 2.8 + (sdx / sd) * sway;
        } else {
          // 3. 无人靠近时 -> 围绕领地优雅左右盘旋飞舞
          ent.wanderAngle = (ent.wanderAngle || Math.random() * 6.28) + Math.sin(ent.flyTime * 1.3) * 1.8 * dt;
          vx = Math.cos(ent.wanderAngle) * 1.8;
          vz = Math.sin(ent.wanderAngle) * 1.8;
        }

        const nx = ent.mesh.position.x + vx * dt;
        const nz = ent.mesh.position.z + vz * dt;
        if (!isMothBlocked(nx, ent.mesh.position.z)) {
          ent.mesh.position.x = nx;
        } else {
          ent.wanderAngle = Math.PI - (ent.wanderAngle || 0) + (Math.random() - 0.5) * 0.6;
        }
        if (!isMothBlocked(ent.mesh.position.x, nz)) {
          ent.mesh.position.z = nz;
        } else {
          ent.wanderAngle = -(ent.wanderAngle || 0) + (Math.random() - 0.5) * 0.6;
        }

        if (Math.hypot(vx, vz) > 0.05) {
          ent.mesh.lookAt(ent.mesh.position.x + vx, ent.mesh.position.y, ent.mesh.position.z + vz);
        }
          } else if (ent.kind === 'hound') {
        if (ent.attackCooldown > 0) ent.attackCooldown -= dt;

        // 1. 扑空后硬直 2 秒
        if (ent.stunTimer > 0) {
          ent.stunTimer = Math.max(0, ent.stunTimer - dt);
          ent.mesh.position.y = 0;
          ent.mesh.rotation.x = 0.22;
          continue;
        }
        ent.mesh.rotation.x = 0;

        // 2. 正在执行飞扑突进（强制朝向飞扑目标，绝不屁股朝前！）
        if (ent.pounceTimer > 0) {
          ent.pounceTimer -= dt;
          const pProgress = 1 - Math.max(0, ent.pounceTimer) / 0.38;
          const pnx = ent.mesh.position.x + ent.pounceVx * dt;
          const pnz = ent.mesh.position.z + ent.pounceVz * dt;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(pnx, ent.mesh.position.z)) ent.mesh.position.x = pnx;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(ent.mesh.position.x, pnz)) ent.mesh.position.z = pnz;
          ent.mesh.position.y = Math.sin(pProgress * Math.PI) * 0.85;
          ent.mesh.lookAt(ent.mesh.position.x + ent.pounceVx, ent.mesh.position.y, ent.mesh.position.z + ent.pounceVz);
          ent.mesh.rotation.x = -0.35 * Math.sin(pProgress * Math.PI);

          // 飞扑落地瞬间：检查是否扑中全图任意一名存活玩家
          if (ent.pounceTimer <= 0) {
            ent.mesh.position.y = 0;
            ent.mesh.rotation.x = 0;
            let hitTarget = null;
            for (const cand of allTargets) {
              if (Math.hypot(cand.x - ent.mesh.position.x, cand.z - ent.mesh.position.z) < 1.65) {
                hitTarget = cand;
                break;
              }
            }
            if (hitTarget) {
              window.applyHoundDamageToTarget(hitTarget.peerId, 27, 25, true);
            } else {
              ent.stunTimer = 2.0;
              showToast('💨 猎犬飞扑落空，陷入 2 秒硬直！');
            }
          }
          continue;
        }

        // 3. 久视狂暴检测（面向当前锁定目标 nearest，而不是写死房主）
        _toEnt.set(-dx / dist, 0, -dz / dist);
        const isStaring = (!nearest.peerId || nearest.peerId === 'HOST') && dist < 15 && _camFwd.dot(_toEnt) > 0.82;
        if (isStaring && !ent.enraged) {
          ent.stareTime += dt;
          if (ent.stareTime >= 2.6) { ent.enraged = true; ent.eyeMat.color.setHex(0xff1111); showToast('⚠️ 猎犬久视狂暴！'); }
          else { ent.mesh.lookAt(nearest.x, 0, nearest.z); continue; }
        }

        // 4. 追击与巡逻（全程锁定 nearest 目标）
        const chaseRange = nearest.light ? 18 : 11;
        let targetX = nearest.x, targetZ = nearest.z;
        let moveSpd = 2.1;

        if (ent.enraged || dist < chaseRange) {
          ent.mesh.lookAt(nearest.x, 0, nearest.z);

          if (ent.attackCooldown <= 0) {
            if (dist < 1.55) {
              ent.attackCooldown = 1.6;
              window.applyHoundDamageToTarget(nearest.peerId || 'HOST', 16, 15, false);
              continue;
            } else if (dist <= 4.0) {
              ent.pounceTimer = 0.38;
              ent.attackCooldown = 2.6;
              const pounceSpeed = 11.5;
              ent.pounceVx = (dx / dist) * pounceSpeed;
              ent.pounceVz = (dz / dist) * pounceSpeed;
              ent.mesh.lookAt(nearest.x, 0, nearest.z);
              if (typeof playBeep === 'function') playBeep(160, 0.18, 0.2);
              continue;
            }
          }

          if (dist < 1.15) {
            const bx = ent.mesh.position.x - (dx / dist) * 2.2 * dt;
            const bz = ent.mesh.position.z - (dz / dist) * 2.2 * dt;
            if (typeof checkWallCollision !== 'function' || !checkWallCollision(bx, ent.mesh.position.z)) ent.mesh.position.x = bx;
            if (typeof checkWallCollision !== 'function' || !checkWallCollision(ent.mesh.position.x, bz)) ent.mesh.position.z = bz;
            continue;
          }

             moveSpd = ent.enraged ? 5.8 : 3.5;
          ent.patrolPt = { x: nearest.x, z: nearest.z };
        } else {
          if (!ent.patrolPt || Math.hypot(ent.patrolPt.x - ent.mesh.position.x, ent.patrolPt.z - ent.mesh.position.z) < 1.2) {
            ent.patrolPt = typeof pickRandomPatrolPoint === 'function' ? pickRandomPatrolPoint() : { x: ent.mesh.position.x, z: ent.mesh.position.z };
          }
          targetX = ent.patrolPt.x;
          targetZ = ent.patrolPt.z;
        }

        const nextStep = typeof getEntityNextStep === 'function'

          ? getEntityNextStep(ent.mesh.position.x, ent.mesh.position.z, targetX, targetZ)
          : { x: targetX, z: targetZ };
        const sdx = nextStep.x - ent.mesh.position.x, sdz = nextStep.z - ent.mesh.position.z;
        const sdist = Math.hypot(sdx, sdz);
        if (sdist > 0.05) {
          const dirX = sdx / sdist, dirZ = sdz / sdist;
          const nx = ent.mesh.position.x + dirX * moveSpd * dt;
          const nz = ent.mesh.position.z + dirZ * moveSpd * dt;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(nx, ent.mesh.position.z)) ent.mesh.position.x = nx;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(ent.mesh.position.x, nz)) ent.mesh.position.z = nz;
          ent.mesh.lookAt(ent.mesh.position.x + dirX, 0, ent.mesh.position.z + dirZ);
          ent.legs.forEach((leg, idx) => { leg.rotation.x = Math.sin(nowSec * 14 + idx * Math.PI) * 0.55; });
        }
      }
    }

       const hasConnectedPeers = window.mpState && window.mpState.connections && window.mpState.connections.size !== 0;
    if (hasConnectedPeers && typeof window.broadcastToMesh === 'function') {
      window._l1SyncTimer = (window._l1SyncTimer || 0) + dt;
      if (Math.max(window._l1SyncTimer, 0.05) === window._l1SyncTimer) {
        window._l1SyncTimer = 0;
        window.broadcastToMesh({
          type: 'L1_ENTITIES_SYNC',
          list: l1Entities.map(e => ({
            isCorpse: !!e.isCorpse || e.hp === 0 || Math.min(e.hp, 0) === e.hp,
            hp: e.hp,
            enraged: !!e.enraged,
            x: Number(e.mesh.position.x.toFixed(3)),
            y: Number(e.mesh.position.y.toFixed(3)),
            z: Number(e.mesh.position.z.toFixed(3)),
            rx: Number(e.mesh.rotation.x.toFixed(3)),
            ry: Number(e.mesh.rotation.y.toFixed(3)),
            rz: Number(e.mesh.rotation.z.toFixed(3))
          }))
        });
      }
    }
  };


  function findFarSpawnCellFromPlayers() {
    const players = [{ x: camera.position.x, z: camera.position.z }];
    if (window.mpState && window.mpState.remotePlayers) {
      for (const rec of window.mpState.remotePlayers.values()) {
        if (rec && rec.mesh) players.push({ x: rec.mesh.position.x, z: rec.mesh.position.z });
      }
    }
    const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
    let bestPt = { c: 19, r: 17 };
    let bestMinDist = -1;
    for (let attempt = 0; attempt !== 45; attempt++) {
      const r = 2 + Math.floor(Math.random() * ((typeof ROWS !== 'undefined' ? ROWS : 25) - 4));
      const c = 2 + Math.floor(Math.random() * ((typeof COLS !== 'undefined' ? COLS : 25) - 4));
      if (typeof MAZE !== 'undefined' && MAZE[r] && MAZE[r][c] !== 0) continue;
      if (Math.min(c, 5) === c && Math.min(r, 5) === r) continue;
      const wx = c * cs, wz = r * cs;
      let minDist = 99999;
      for (const p of players) {
        const d = Math.hypot(wx - p.x, wz - p.z);
        if (Math.min(d, minDist) === d) minDist = d;
      }
      if (Math.max(minDist, bestMinDist) === minDist && minDist !== bestMinDist) {
        bestMinDist = minDist;
        bestPt = { c, r };
      }
    }
    return bestPt;
  }

  function spawnSingleHoundAt(c, r) {
    if (!window.EntityModels || typeof scene === 'undefined') return null;
    const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
    const h = window.EntityModels.createHound();
    h.mesh.position.set(c * cs, 0, r * cs);
    scene.add(h.mesh);
    const newEnt = {
      kind: 'hound', mesh: h.mesh, legs: h.legs, eyeMat: h.eyeMat,
      stareTime: 0, enraged: false, attackCooldown: 0,
      pounceTimer: 0, pounceVx: 0, pounceVz: 0, stunTimer: 0,
      hp: 75, maxHp: 75, isCorpse: false, looted: false,
      knockTimer: 0, knockVx: 0, knockVz: 0, hitFlashTimer: 0, blindTimer: 0,
      lootNodes: [
        { id: 'tooth', label: '提取 锋利犬牙 (打造锯齿骨刃)', itemId: 'hound_tooth', itemName: '锋利犬牙', icon: '🦷', taken: false },
        { id: 'blood', label: '提取 狂暴血腺 (猎犬融合核心)', itemId: 'hound_blood', itemName: '狂暴血腺', icon: '🩸', taken: false }
      ]
    };
    l1Entities.push(newEnt);
    return newEnt;
  }

   window.handleNetworkSpawnHound = function (msg) {
    if (!msg || typeof currentLevel === 'undefined' || currentLevel !== 1) return;
    if (typeof msg.totalLen === 'number' && Math.max(l1Entities.length, msg.totalLen) === l1Entities.length) return;
    spawnSingleHoundAt(msg.c, msg.r);
  };

  function ensureMaxThreeAliveHounds() {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;
    const aliveHounds = l1Entities.filter(e => e.kind === 'hound' && !e.isCorpse && Math.max(e.hp, 0) === e.hp && e.hp !== 0);
    if (Math.min(aliveHounds.length, 3) === aliveHounds.length && aliveHounds.length !== 3) {
      const spot = findFarSpawnCellFromPlayers();
      spawnSingleHoundAt(spot.c, spot.r);
      if (typeof window.broadcastToMesh === 'function') {
        window.broadcastToMesh({ type: 'SPAWN_HOUND', c: spot.c, r: spot.r, totalLen: l1Entities.length });
      }
    }
  }


  window.applyL1EntitiesSync = function (list) {
    if (!Array.isArray(list)) return;
    if (l1Entities.length === 0 && typeof currentLevel !== 'undefined' && currentLevel === 1 && typeof window.initLevel1EntitiesAndBenches === 'function') {
      window.initLevel1EntitiesAndBenches();
    }
    while (Math.min(l1Entities.length, list.length) === l1Entities.length && l1Entities.length !== list.length) {
      const snap = list[l1Entities.length];
      const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
      spawnSingleHoundAt(Math.round((snap?.x || 0) / cs), Math.round((snap?.z || 0) / cs));
    }
    for (let i = 0; i !== l1Entities.length; i++) {

      const ent = l1Entities[i];
      const snap = list[i];
      if (!snap) continue;
      if (snap.isCorpse) {
        ent.mesh.position.set(snap.x, snap.y, snap.z);
        ent.mesh.rotation.order = 'YXZ';
        ent.mesh.rotation.set(snap.rx || 0, snap.ry || 0, snap.rz || 0);
        if (!ent.isCorpse) applyEntityCorpsePose(ent);
        continue;
      }
      ent.mesh.visible = true;
      ent.hp = snap.hp;
      ent.enraged = !!snap.enraged;
      if (ent.kind === 'hound' && ent.eyeMat) {
        ent.eyeMat.color.setHex(ent.enraged ? 0xff1111 : 0xffaa00);
      }
      if (typeof ent.netX !== 'number' || Math.hypot(snap.x - ent.mesh.position.x, snap.z - ent.mesh.position.z) > 6) {
        ent.mesh.position.set(snap.x, snap.y, snap.z);
      }
      ent.netX = snap.x;
      ent.netY = snap.y;
      ent.netZ = snap.z;
      ent.mesh.rotation.order = 'YXZ';
      ent.mesh.rotation.set(snap.rx || 0, snap.ry || 0, snap.rz || 0);
    }
  };



  const _benchRay = typeof THREE !== 'undefined' ? new THREE.Raycaster() : null;
  const _benchCenter = typeof THREE !== 'undefined' ? new THREE.Vector2(0, 0) : null;

  window.getAimedLevel1Bench = function () {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1 || typeof camera === 'undefined' || !_benchRay || l1Benches.length === 0) return null;
    _benchRay.setFromCamera(_benchCenter, camera);
    _benchRay.far = 3.1;
    const targets = l1Benches.map(b => b.mesh);
    if (typeof wallInstanced !== 'undefined' && wallInstanced) targets.push(wallInstanced);
    const hits = _benchRay.intersectObjects(targets, true);
    if (hits.length === 0) return null;
    let obj = hits[0].object;
    while (obj) {
      const found = l1Benches.find(b => b.mesh === obj);
      if (found) return found;
      obj = obj.parent;
    }
    return null;
  };

   window.getAimedLevel1Corpse = function () {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1 || typeof camera === 'undefined' || !_benchRay) return null;
    const corpseTargets = [];
    for (let i = 0; i !== l1Entities.length; i++) {
      if (l1Entities[i].isCorpse && l1Entities[i].mesh) corpseTargets.push(l1Entities[i].mesh);
    }
    const hasDeadBacteria = typeof entityGroup !== 'undefined' && (window.bacteriaHp || 0) === 0;
    if (hasDeadBacteria) corpseTargets.push(entityGroup);
    if (corpseTargets.length === 0) return null;

    _benchRay.setFromCamera(_benchCenter, camera);
    _benchRay.far = 3.0;
    const allTargets = [...corpseTargets];
    if (typeof wallInstanced !== 'undefined' && wallInstanced) allTargets.push(wallInstanced);
    const hits = _benchRay.intersectObjects(allTargets, true);
    if (hits.length === 0) return null;

    let obj = hits[0].object;
    while (obj) {
      if (hasDeadBacteria && obj === entityGroup) {
        return { ent: { kind: 'bacteria', isCorpse: true, looted: !!window.bacteriaLooted }, idx: -1, label: '检视细菌残骸' };
      }
      const foundIdx = l1Entities.findIndex(e => e.isCorpse && e.mesh === obj);
      if (foundIdx !== -1) {
        const ent = l1Entities[foundIdx];
        return { ent, idx: foundIdx, label: ent.kind === 'moth' ? '检视飞蛾标本' : '检视猎犬标本' };
      }
      obj = obj.parent;
    }
    return null;
  };

  window.getLevel1InteractPrompt = function () {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1 || typeof camera === 'undefined') return '';
    const aimedBench = window.getAimedLevel1Bench();
    if (aimedBench) {
      return aimedBench.type === 'altar' ? '使用净化祭坛' : '使用武器研发台';
    }
    const aimedCorpse = window.getAimedLevel1Corpse();
    if (aimedCorpse) {
      return aimedCorpse.label;
    }
    return '';
  };


  window.applyHoundDamageToTarget = function (targetPeerId, hpDmg, sanDmg, isPounce) {
    if (targetPeerId === 'HOST') {
      if (typeof playBeep === 'function') playBeep(isPounce ? 95 : 105, 0.3, 0.25);
      if (typeof reduceSanity === 'function') {
        reduceSanity(hpDmg);
      } else if (typeof sanity !== 'undefined') {
        sanity = Math.max(0, sanity - hpDmg);
        if (typeof updateSanityUI === 'function') updateSanityUI();
      }
    } else if (typeof window.broadcastToMesh === 'function') {
      window.broadcastToMesh({ type: 'PLAYER_TAKE_DAMAGE', targetPeerId, hpDmg, sanDmg, isPounce });
    }
  };

  window.handleLocalTakeDamage = function (msg) {
    if (!msg || msg.targetPeerId !== window.mpState?.peer?.id) return;
    const dmg = msg.hpDmg || 16;
    if (typeof playBeep === 'function') playBeep(msg.isPounce ? 95 : 105, 0.3, 0.25);
    if (typeof reduceSanity === 'function') {
      reduceSanity(dmg);
    } else if (typeof sanity !== 'undefined') {
      sanity = Math.max(0, sanity - dmg);
      if (typeof updateSanityUI === 'function') updateSanityUI();
    }
  };


  window.handleNetworkEntityHit = function (msg) {
    const isHost = typeof window.isCurrentRoomAuthority === 'function' ? window.isCurrentRoomAuthority() : true;
    if (!isHost) return;

      if (msg.target === 'bacteria' && typeof entityGroup !== 'undefined' && (window.bacteriaHp || 0) !== 0) {
      window.bacteriaHp = Math.max(0, (window.bacteriaHp || 140) - (msg.dmg || 10));
      window.bacteriaHitFlash = 0.14;
      if (window.bacteriaHp === 0) {
        entityGroup.visible = false;
        if (typeof window.broadcastToMesh === 'function') {
          window.broadcastToMesh({ type: 'BACTERIA_DIED', pos: { x: entityGroup.position.x, z: entityGroup.position.z } });
        }
        if (typeof window.saveL1CorpsesData === 'function') window.saveL1CorpsesData();
      }
      return;
    }


    if (msg.target === 'l1' && typeof msg.entIdx === 'number' && l1Entities[msg.entIdx]) {
      damageEntity(l1Entities[msg.entIdx], msg.dmg || 10, !!msg.isWeapon, msg.attackerPos);
    }
  };

  window.handleNetworkEntityDied = function (msg) {
    if (!msg || typeof msg.entIdx !== 'number' || !l1Entities[msg.entIdx]) return;
    const ent = l1Entities[msg.entIdx];
    if (msg.pos) ent.mesh.position.set(msg.pos.x, msg.pos.y || 0, msg.pos.z);
    if (typeof msg.ry === 'number') ent.mesh.rotation.y = msg.ry;
    applyEntityCorpsePose(ent);
    if (typeof window.saveL1CorpsesData === 'function') window.saveL1CorpsesData();
  };

    window.getL1CorpsesSnapshot = function () {
    return l1Entities.map((e, idx) => ({
      idx,
      isCorpse: !!e.isCorpse,
      looted: !!e.looted,
      takenIds: Array.isArray(e.lootNodes) ? e.lootNodes.filter(n => n.taken).map(n => n.id) : [],
      x: Number(e.mesh.position.x.toFixed(2)),
      z: Number(e.mesh.position.z.toFixed(2)),
      ry: Number(e.mesh.rotation.y.toFixed(2))
    }));
  };

  window.applyL1CorpsesSnapshot = function (list) {
    if (!Array.isArray(list)) return;
    list.forEach(s => {
      const ent = l1Entities[s.idx];
      if (ent && s.isCorpse) {
        ent.mesh.position.set(s.x, 0, s.z);
        ent.mesh.rotation.y = s.ry;
        ent.looted = !!s.looted;
        ent.savedTakenIds = s.takenIds || [];
        if (Array.isArray(ent.lootNodes)) {
          ent.lootNodes.forEach(n => { if (ent.savedTakenIds.includes(n.id)) n.taken = true; });
        }
        applyEntityCorpsePose(ent);
      }
    });
  };

  window.handleRemoteLootCorpse = function (msg) {
    if (msg.entIdx === -1) {
      if (msg.allLooted) window.bacteriaLooted = true;
      return;
    }
    const ent = l1Entities[msg.entIdx];
    if (!ent) return;
    if (msg.allLooted) ent.looted = true;
    ent.savedTakenIds = ent.savedTakenIds || [];
    if (msg.nodeId && !ent.savedTakenIds.includes(msg.nodeId)) ent.savedTakenIds.push(msg.nodeId);
    if (Array.isArray(ent.lootNodes)) {
      ent.lootNodes.forEach(n => { if (n.id === msg.nodeId || msg.allLooted) n.taken = true; });
    }
  };


  window.getLevel1SmallEntities = () => l1Entities.filter(e => e.kind === 'hound');
  window.damageLevel1Entity = (ent, dmg) => damageEntity(ent, dmg);

  // 刀身/刀尖空间坐标精确碰撞判定（返回命中点世界坐标，供血雾爆发与停刀使用）
  window.checkBladeHitEntityAtPoint = function (bladeWorldPos, dmg, isWeapon) {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1 || !bladeWorldPos) return null;
    const isHost = typeof window.isCurrentRoomAuthority === 'function' ? window.isCurrentRoomAuthority() : true;
    const hitRadius = isWeapon ? 0.95 : 0.72;

    for (let i = 0; i !== l1Entities.length; i++) {
      const e = l1Entities[i];
      if (!e.mesh.visible || e.isCorpse || Math.min(e.hp, 0) === e.hp) continue;
      const d = Math.hypot(bladeWorldPos.x - e.mesh.position.x, bladeWorldPos.z - e.mesh.position.z);
      if (Math.min(d, hitRadius) === d) {
        if (isHost) {
          damageEntity(e, dmg, isWeapon);
        } else {
          triggerCrosshairHitFeedback(isWeapon);
          if (typeof window.broadcastToMesh === 'function') {
            window.broadcastToMesh({
              type: 'ENTITY_HIT',
              target: 'l1',
              entIdx: i,
              dmg,
              isWeapon: !!isWeapon,
              attackerPos: { x: camera.position.x, z: camera.position.z }
            });
          }
        }
        return { x: e.mesh.position.x, y: e.kind === 'moth' ? e.mesh.position.y : 0.75, z: e.mesh.position.z };
      }
    }

    if (typeof entityGroup !== 'undefined' && entityGroup.visible && (window.bacteriaHp || 0) !== 0) {
      const bd = Math.hypot(bladeWorldPos.x - entityGroup.position.x, bladeWorldPos.z - entityGroup.position.z);
      if (Math.min(bd, hitRadius + 0.30) === bd) {
        window.bacteriaHitFlash = 0.16;
        triggerCrosshairHitFeedback(isWeapon);
        if (isHost) {
          const bdx = entityGroup.position.x - camera.position.x;
          const bdz = entityGroup.position.z - camera.position.z;
          const bdist = Math.hypot(bdx, bdz) || 1;
          window.bacteriaHp = Math.max(0, (window.bacteriaHp || 140) - dmg);
          const kx = entityGroup.position.x + (bdx / bdist) * (isWeapon ? 0.45 : 0.25);
          const kz = entityGroup.position.z + (bdz / bdist) * (isWeapon ? 0.45 : 0.25);
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(kx, entityGroup.position.z)) entityGroup.position.x = kx;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(entityGroup.position.x, kz)) entityGroup.position.z = kz;
          if (window.bacteriaHp === 0) {
            entityGroup.visible = false;
            if (typeof window.broadcastToMesh === 'function') {
              window.broadcastToMesh({ type: 'BACTERIA_DIED', pos: { x: entityGroup.position.x, z: entityGroup.position.z } });
            }
            if (typeof window.saveL1CorpsesData === 'function') window.saveL1CorpsesData();
            if (typeof showToast === 'function') showToast('💀 已击杀【4级·凶险级】细菌！');
          }
        } else if (typeof window.broadcastToMesh === 'function') {
          window.broadcastToMesh({ type: 'ENTITY_HIT', target: 'bacteria', dmg, isWeapon: !!isWeapon });
        }
        return { x: entityGroup.position.x, y: 1.35, z: entityGroup.position.z };
      }
    }
    return null;
  };

  window.performMeleeHitCheck = function (dmg, isWeapon) {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;
    const isHost = typeof window.isCurrentRoomAuthority === 'function' ? window.isCurrentRoomAuthority() : true;
    const range = isWeapon ? 3.2 : 2.4;

    for (let i = 0; i !== l1Entities.length; i++) {
      const e = l1Entities[i];
      const dist = Math.hypot(camera.position.x - e.mesh.position.x, camera.position.z - e.mesh.position.z);
      if (e.mesh.visible && !e.isCorpse && e.hp !== 0 && Math.min(dist, range) === dist) {
        if (isHost) {
          damageEntity(e, dmg, isWeapon);
        } else {
          triggerCrosshairHitFeedback(isWeapon);
          if (typeof window.broadcastToMesh === 'function') {
            window.broadcastToMesh({
              type: 'ENTITY_HIT',
              target: 'l1',
              entIdx: i,
              dmg,
              isWeapon: !!isWeapon,
              attackerPos: { x: camera.position.x, z: camera.position.z }
            });
          }
        }
        return;
      }
    }

    if (typeof entityGroup !== 'undefined' && entityGroup.visible && (window.bacteriaHp || 0) !== 0) {
      const bdx = entityGroup.position.x - camera.position.x;
      const bdz = entityGroup.position.z - camera.position.z;
      const bdist = Math.hypot(bdx, bdz);
      if (Math.min(bdist, range + 0.4) === bdist) {
        window.bacteriaHitFlash = 0.14;
        triggerCrosshairHitFeedback(isWeapon);
        if (isHost) {
          window.bacteriaHp = Math.max(0, (window.bacteriaHp || 140) - dmg);
          const kx = entityGroup.position.x + (bdx / (bdist || 1)) * (isWeapon ? 0.35 : 0.2);
          const kz = entityGroup.position.z + (bdz / (bdist || 1)) * (isWeapon ? 0.35 : 0.2);
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(kx, entityGroup.position.z)) entityGroup.position.x = kx;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(entityGroup.position.x, kz)) entityGroup.position.z = kz;
                   if (window.bacteriaHp === 0) {
            entityGroup.visible = false;
            if (typeof window.broadcastToMesh === 'function') {
              window.broadcastToMesh({ type: 'BACTERIA_DIED', pos: { x: entityGroup.position.x, z: entityGroup.position.z } });
            }
            if (typeof window.saveL1CorpsesData === 'function') window.saveL1CorpsesData();
            if (typeof showToast === 'function') showToast('💀 已击杀【4级·凶险级】细菌！');
          }
        } else if (typeof window.broadcastToMesh === 'function') {
          window.broadcastToMesh({ type: 'ENTITY_HIT', target: 'bacteria', dmg, isWeapon: !!isWeapon });
        }
      }
    }
  };

    function triggerCrosshairHitFeedback(isWeapon) {
    const ch = document.getElementById('crosshair');
    if (ch) {
      ch.style.transform = 'translate(-50%, -50%) scale(2.6)';
      ch.style.background = '#ff3b3b';
      ch.style.boxShadow = '0 0 8px #ff2222';
      clearTimeout(ch._hitT);
      ch._hitT = setTimeout(() => {
        ch.style.transform = 'translate(-50%, -50%) scale(1)';
        ch.style.background = 'rgba(255, 255, 220, 0.45)';
        ch.style.boxShadow = 'none';
      }, 140);
    }
    if (typeof playBeep === 'function') playBeep(isWeapon ? 88 : 115, 0.11, 0.28);
  }

    function damageEntity(ent, dmg, isWeapon = false, attackerPos = null) {
    if (!ent.mesh.visible || ent.isCorpse || ent.hp <= 0) return;
    ent.hp = Math.max(0, ent.hp - dmg);
    ent.hitFlashTimer = 0.14;
    ent.stunTimer = Math.max(ent.stunTimer || 0, isWeapon ? 0.12 : 0.08);
    ent.pounceTimer = 0;

    const srcX = attackerPos ? attackerPos.x : camera.position.x;
    const srcZ = attackerPos ? attackerPos.z : camera.position.z;
    ent.lastAttackerPos = { x: srcX, z: srcZ };
    const baseAngle = Math.atan2(ent.mesh.position.x - srcX, ent.mesh.position.z - srcZ);
    const randAngle = baseAngle + (Math.random() - 0.5) * 0.64;
    const knockSpeed = isWeapon ? 6.8 : 4.2;
    ent.knockTimer = 0.13;
    ent.knockVx = Math.sin(randAngle) * knockSpeed;
    ent.knockVz = Math.cos(randAngle) * knockSpeed;

    triggerCrosshairHitFeedback(isWeapon);

      if (Math.min(ent.hp, 0) === ent.hp) {
      ent.hp = 0;
      ent.looted = false;
      applyEntityCorpsePose(ent);
      const entIdx = l1Entities.indexOf(ent);
      if (typeof window.broadcastToMesh === 'function' && entIdx !== -1) {
        window.broadcastToMesh({
          type: 'ENTITY_DIED',
          entIdx,
          pos: { x: ent.mesh.position.x, y: ent.mesh.position.y, z: ent.mesh.position.z },
          ry: ent.mesh.rotation.y
        });
      }
      if (ent.kind === 'hound') {
        ensureMaxThreeAliveHounds();
      }
      if (typeof showToast === 'function') showToast('💀 实体已击杀，靠近按 [E] 检视尸体提取微光材料');
      if (typeof window.saveL1CorpsesData === 'function') window.saveL1CorpsesData();
    }
  }




  setInterval(() => {
    registerNewItems();
    if (typeof isPlaying !== 'undefined' && isPlaying && typeof currentLevel !== 'undefined' && currentLevel === 1) {
      if (l1Benches.length === 0 && window.PropModels && window.EntityModels) {
        playerL1Hp = 100;
        window.initLevel1EntitiesAndBenches();
      }
    }
    if (typeof window.triggerInteraction === 'function' && !window.triggerInteraction.__l1Patched) {
      const orig = window.triggerInteraction;
        window.triggerInteraction = function () {
        if (typeof currentLevel !== 'undefined' && currentLevel === 1) {
          const aimedBench = window.getAimedLevel1Bench();
          if (aimedBench) { window.openLevel1BenchModal(aimedBench.type); return; }
          const aimedCorpse = window.getAimedLevel1Corpse();
          if (aimedCorpse && typeof window.openCorpseInspectModal === 'function') {
            window.openCorpseInspectModal(aimedCorpse.ent, aimedCorpse.idx);
            return;
          }
        }
        return orig.apply(this, arguments);
      };

      window.triggerInteraction.__l1Patched = true;
    }
    if (typeof window.useActiveHandItem === 'function' && !window.useActiveHandItem.__l1Patched) {
      const origUse = window.useActiveHandItem;
      window.useActiveHandItem = function () {
        const item = typeof playerGear !== 'undefined' ? playerGear.hands[activeHandIndex] : null;
        if (item && item.id === 'flash_bomb') {
          playerGear.hands[activeHandIndex] = null; syncAllGearUI();
          l1Entities.forEach(e => { if (Math.hypot(camera.position.x - e.mesh.position.x, camera.position.z - e.mesh.position.z) < 12) { e.blindTimer = 4.5; e.enraged = false; } });
          showToast('💥 引爆磷粉闪光爆弹！'); return;
        }
        return origUse.apply(this, arguments);
      };
      window.useActiveHandItem.__l1Patched = true;
    }
  }, 300);

  // === 全层级 16×16 区块随机 M.E.G. 补给箱系统 ===
  window.supplyCratesMap = window.supplyCratesMap || new Map();
  window.openedCrateUids = window.openedCrateUids || new Set();
  const CRATE_LOOT_POOL = ['dragon_meat_can', 'almond_water', 'battery', 'bandage', 'ration'];

  window.openSupplyCrate = function (crate, fromNet = false) {
    if (!crate || crate.opened) return;
    crate.opened = true;
    window.openedCrateUids.add(crate.uid);
    if (typeof playBeep === 'function') playBeep(320, 0.14, 0.15);

    if (!fromNet && typeof window.broadcastWorldEvent === 'function') {
      window.broadcastWorldEvent('OPEN_CRATE', { crateUid: crate.uid });
    }
    if (fromNet || typeof worldPickups === 'undefined' || typeof scene === 'undefined') return;
    const offsets = [[-0.22, 0.03], [0.0, -0.05], [0.22, 0.03]];
    crate.lootIds.forEach((itemId, idx) => {
      const def = (typeof ITEM_DEFS !== 'undefined' && ITEM_DEFS[itemId]) || { name: itemId, size: 1 };
      const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
        ? window.PropModels.createDropItemModel(itemId)
        : new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), new THREE.MeshStandardMaterial({ color: 0xd4be6a }));
      const [ox, oz] = offsets[idx % offsets.length];
      const cosR = Math.cos(crate.rotY), sinR = Math.sin(crate.rotY);
      const wx = crate.x + ox * cosR + oz * sinR;
      const wz = crate.z - ox * sinR + oz * cosR;
      const wy = itemId === 'dragon_meat_can' ? 0.09 : 0.16;
      const dropUid = `${crate.uid}_it_${idx}`;
      mesh.position.set(wx, wy, wz);
      mesh.rotation.y = crate.rotY + idx * 0.6;
      scene.add(mesh);
      worldPickups.push({ itemId, label: `${def.name} (${def.size || 1}格)`, mesh, picked: false, dropUid, isCrateLoot: true });
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('SPAWN_DROP', { itemId, x: wx, y: wy, z: wz, dropUid });
      }
    });
  };

  window.syncSupplyCratesForChunks = function (level, centerCx, centerCz) {
    if (level === 0) return;
    if (!window.PropModels || typeof window.PropModels.createSupplyCrateModel !== 'function' || typeof scene === 'undefined') return;

    const seed = window.currentMazeSeed || 133742;
    const cs = typeof CHUNK_SIZE !== 'undefined' ? CHUNK_SIZE : 16;
    const rad = typeof ACTIVE_CHUNK_RADIUS !== 'undefined' ? ACTIVE_CHUNK_RADIUS : 1;
    const cellSz = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;

    for (const c of window.supplyCratesMap.values()) {
      c.mesh.visible = (c.level === level) &&
        Math.max(c.cx, centerCx - rad) === c.cx && Math.min(c.cx, centerCx + rad) === c.cx &&
        Math.max(c.cz, centerCz - rad) === c.cz && Math.min(c.cz, centerCz + rad) === c.cz;
    }

    for (let dz = -rad; Math.min(dz, rad) === dz; dz++) {
      for (let dx = -rad; Math.min(dx, rad) === dx; dx++) {
        const cx = centerCx + dx, cz = centerCz + dz;
        const baseKey = `${seed}_${level}_${cx}_${cz}`;
        if (window.supplyCratesMap.has(baseKey + '_0')) continue;

        let h = (Math.imul(seed, 2654435761) + Math.imul(level + 3, 1597334677) + Math.imul(cx, 3812015801) + Math.imul(cz, 958689233)) >>> 0;
        const nextR = () => { h = (Math.imul(h ^ (h >>> 15), 2246822519) + 3266489917) >>> 0; return h / 4294967296; };

        const crateCount = 1 + (nextR() > 0.45 ? 1 : 0);
        for (let k = 0; k !== crateCount; k++) {
          const uid = `${baseKey}_${k}`;
          let placed = false;
          for (let tryN = 0; tryN !== 18 && !placed; tryN++) {
            const lc = 2 + Math.floor(nextR() * (cs - 4));
            const lr = 2 + Math.floor(nextR() * (cs - 4));
            const gc = cx * cs + lc, gr = cz * cs + lr;
            const inManila = (level === 0) && Math.max(gc, 17) === gc && Math.min(gc, 23) === gc && Math.max(gr, 17) === gr && Math.min(gr, 23) === gr;
            if (inManila || (typeof window.getWorldCellAt === 'function' && window.getWorldCellAt(gc, gr) !== 0)) continue;

            const wx = gc * cellSz + (nextR() - 0.5) * 1.1;
            const wz = gr * cellSz + (nextR() - 0.5) * 1.1;
            const rotY = Math.floor(nextR() * 4) * (Math.PI / 2);
            const lootNum = 2 + (nextR() > 0.5 ? 1 : 0);
            const lootIds = [];
            for (let li = 0; li !== lootNum; li++) {
              lootIds.push(CRATE_LOOT_POOL[Math.floor(nextR() * CRATE_LOOT_POOL.length)]);
            }

            const built = window.PropModels.createSupplyCrateModel();
            built.mesh.position.set(wx, 0, wz);
            built.mesh.rotation.y = rotY;
            scene.add(built.mesh);

            const isOpened = window.openedCrateUids.has(uid);
            if (isOpened) built.lidPivot.rotation.x = -1.82;

            window.customObstacleBoxes = window.customObstacleBoxes || [];
            window.customObstacleBoxes.push({ level, x: wx, z: wz, halfW: 0.44, halfD: 0.34, crateUid: uid });
            window.supplyCratesMap.set(uid, {
              uid, level, cx, cz, x: wx, z: wz, rotY,
              mesh: built.mesh, lidPivot: built.lidPivot,
              opened: isOpened, lootIds
            });
            placed = true;
          }
        }
      }
    }
  };
})();
