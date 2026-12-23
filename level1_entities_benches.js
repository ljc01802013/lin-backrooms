/* =====================================================================
   【Level 1 实体 AI 调度与基地双工作台交互模块：level1_entities_benches.js】
   ===================================================================== */
(function () {
  if (window.__level1EntitiesBenchesLoaded) return;
  window.__level1EntitiesBenchesLoaded = true;

  const NEW_ITEMS = {
    moth_dust:      { id: 'moth_dust',      name: '微光磷粉',     size: 1, icon: '✨', desc: '1格 | 1级飞蛾掉落，可净化或制闪光爆弹' },
    flash_bomb:     { id: 'flash_bomb',     name: '磷粉闪光爆弹', size: 1, icon: '💣', desc: '1格 | 武器派造物：按F引爆强光致盲周边实体' },
    beast_core:     { id: 'beast_core',     name: '猎犬兽核',     size: 1, icon: '🔮', desc: '1格 | 2级猎犬核心，融合派净化可获野性冲刺' },
    hound_tooth:    { id: 'hound_tooth',    name: '锯齿犬齿',     size: 1, icon: '🦷', desc: '1格 | 2级猎犬利齿，研发锯齿骨刃关键材料' },
    serrated_blade: { id: 'serrated_blade', name: '锯齿骨刃',     size: 2, icon: '🗡️', desc: '2格 | 武器派异常近战武装：按F高速斩击实体' }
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

  function spawnDrop(itemId, x, z) {
    registerNewItems();
    const def = ITEM_DEFS[itemId];
    if (!def || !window.PropModels) return;
    const mesh = window.PropModels.createDropItemModel(itemId);
    mesh.position.set(x, 0.55, z);
    scene.add(mesh);
    l1LootDrops.push({ itemId, label: `${def.name} (${def.size}格)`, mesh, picked: false });
  }

  window.initLevel1EntitiesAndBenches = function () {
    [...l1Benches, ...l1Props, ...l1Entities, ...l1LootDrops].forEach(o => scene.remove(o.mesh || o));
    l1Benches.length = l1Props.length = l1Entities.length = l1LootDrops.length = 0;
    window.customObstacleBoxes = (window.customObstacleBoxes || []).filter(b => b.level !== 1);
    if (typeof currentLevel === 'undefined' || currentLevel !== 1 || !window.PropModels || !window.EntityModels) return;

    const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
    // 1. 生成净化祭坛与武器研发台（放在出生点正前方左右两侧，一睁眼就能看见）
    const altar = window.PropModels.createPurificationAltar();
    altar.mesh.position.set(1.8 * cs, 0, 2.3 * cs);
    scene.add(altar.mesh);
    l1Benches.push({ type: 'altar', ...altar });
    window.customObstacleBoxes.push({ level: 1, x: 1.8 * cs, z: 2.3 * cs, halfW: 0.85, halfD: 0.85 });

    const wb = window.PropModels.createWeaponsWorkbench();
    wb.mesh.position.set(3.3 * cs, 0, 2.3 * cs);
    scene.add(wb.mesh);
    l1Benches.push({ type: 'workbench', ...wb });
    window.customObstacleBoxes.push({ level: 1, x: 3.3 * cs, z: 2.3 * cs, halfW: 0.45, halfD: 0.76 });

    // 2. 仓库主厅摆放重型金属货架与木箱（带碰撞箱）
    [[8.5, 3.2, 0], [13.5, 3.2, 0], [8.5, 7.2, Math.PI / 2], [13.5, 7.2, Math.PI / 2]].forEach(([rx, rz, rot]) => {
      const rack = window.PropModels.createWarehouseRack();
      rack.position.set(rx * cs, 0, rz * cs);
      rack.rotation.y = rot;
      scene.add(rack);
      l1Props.push(rack);
      window.customObstacleBoxes.push({ level: 1, x: rx * cs, z: rz * cs, halfW: rot ? 0.45 : 1.0, halfD: rot ? 1.0 : 0.45 });
    });

    spawnDrop('crowbar', 3.6 * cs, 3.6 * cs);

    // 3. 投放 1 级飞蛾与 2 级猎犬（调用 entity_manager.js）
    [[5, 3], [9, 7], [4, 11]].forEach(([mx, mz]) => {
      const m = window.EntityModels.createDeathMoth();
      m.mesh.position.set(mx * cs, 2.1, mz * cs);
      scene.add(m.mesh);
      l1Entities.push({ kind: 'moth', ...m, hp: 20, blindTimer: 0, phase: Math.random() * 6, homeX: mx * cs, homeZ: mz * cs });
    });

    [[7, 5], [11, 11]].forEach(([hx, hz]) => {
      const h = window.EntityModels.createHound();
      h.mesh.position.set(hx * cs, 0, hz * cs);
      scene.add(h.mesh);
      l1Entities.push({ kind: 'hound', ...h, hp: 65, stareTime: 0, enraged: false, blindTimer: 0, attackCooldown: 0, wanderAngle: Math.random() * 6 });
    });
  };

   let playerL1Hp = 100;
  const _camFwd = new THREE.Vector3(), _toEnt = new THREE.Vector3();

  window.updateLevel1EntitiesTick = function (dt, nowSec) {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;
    l1Benches.forEach(b => { if (b.orb) b.orb.rotation.y += dt * 1.8; if (b.ring) b.ring.rotation.z -= dt * 2.2; });
    l1LootDrops.forEach((d, idx) => {
      if (!d.picked) {
        d.mesh.position.y = 0.55 + Math.sin(nowSec * 2.8 + idx) * 0.07;
        d.mesh.rotation.y += dt * 1.8;
      }
    });
    if (window.fusionTraits.glimmerSense && typeof ambientLight !== 'undefined') ambientLight.intensity = Math.max(ambientLight.intensity, 0.48);

    camera.getWorldDirection(_camFwd); _camFwd.y = 0; _camFwd.normalize();

    for (const ent of l1Entities) {
      if (ent.blindTimer > 0) { ent.blindTimer = Math.max(0, ent.blindTimer - dt); continue; }
      const dx = camera.position.x - ent.mesh.position.x, dz = camera.position.z - ent.mesh.position.z;
      const dist = Math.hypot(dx, dz) || 0.001;

    
          if (ent.kind === 'moth') {
        ent.phase += dt * 28;
        ent.wingL.rotation.z = Math.sin(ent.phase) * 0.72;
        ent.wingR.rotation.z = -Math.sin(ent.phase) * 0.72;

        // 上下波浪飞行轨迹（1.55m ~ 2.35m 之间自然起伏，不贴天花板也不钻地）
        ent.flyTime = (ent.flyTime || Math.random() * 10) + dt;
        ent.mesh.position.y = 1.95 + Math.sin(ent.flyTime * 2.4) * 0.38;

        // 碰撞检测带 0.65m 安全边距，彻底防止宽翅膀插进墙里
        const isMothBlocked = (tx, tz) => {
          if (typeof checkWallCollision !== 'function') return false;
          return checkWallCollision(tx, tz) ||
            checkWallCollision(tx + 0.55, tz) || checkWallCollision(tx - 0.55, tz) ||
            checkWallCollision(tx, tz + 0.55) || checkWallCollision(tx, tz - 0.55);
        };

        // 如果意外卡在墙里，立即向走廊空地弹开脱困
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
        const isLightOn = (typeof flashlightOn !== 'undefined' && flashlightOn);

        if (!isLightOn && dist < 5.5) {
          // 1. 有人靠近（5.5米内）且没开手电吸引 -> 受惊高速朝反方向逃跑！
          const fleeX = -dx / dist;
          const fleeZ = -dz / dist;
          const sway = Math.sin(ent.flyTime * 6.0) * 0.9;
          vx = fleeX * 4.6 + (-fleeZ) * sway;
          vz = fleeZ * 4.6 + fleeX * sway;
          ent.wanderAngle = Math.atan2(vz, vx);
        } else if (isLightOn && dist < 16) {
          // 2. 开手电筒时 -> 被强光吸引左右蛇形飞向玩家
          const step = typeof getEntityNextStep === 'function'
            ? getEntityNextStep(ent.mesh.position.x, ent.mesh.position.z, camera.position.x, camera.position.z)
            : { x: camera.position.x, z: camera.position.z };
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

        // 1. 扑空后硬直 2 秒（原地趴伏喘息，无法移动和攻击）
        if (ent.stunTimer > 0) {
          ent.stunTimer = Math.max(0, ent.stunTimer - dt);
          ent.mesh.position.y = 0;
          ent.mesh.rotation.x = 0.22; // 扑空趴地姿态
          continue;
        }
        ent.mesh.rotation.x = 0;

        // 2. 正在执行飞扑突进（0.38秒高速腾空扑向锁定落点）
        if (ent.pounceTimer > 0) {
          ent.pounceTimer -= dt;
          const pProgress = 1 - Math.max(0, ent.pounceTimer) / 0.38;
          ent.mesh.position.x += ent.pounceVx * dt;
          ent.mesh.position.z += ent.pounceVz * dt;
          ent.mesh.position.y = Math.sin(pProgress * Math.PI) * 0.85; // 腾空弧线
          ent.mesh.rotation.x = -0.35 * Math.sin(pProgress * Math.PI);

          // 飞扑落地瞬间判定是否扑中玩家
          if (ent.pounceTimer <= 0) {
            ent.mesh.position.y = 0;
            ent.mesh.rotation.x = 0;
            const hitDist = Math.hypot(camera.position.x - ent.mesh.position.x, camera.position.z - ent.mesh.position.z);
            if (hitDist < 1.55) {
              playerL1Hp -= 55;
              if (typeof sanity !== 'undefined') { sanity = Math.max(0, sanity - 25); if (typeof updateSanityUI === 'function') updateSanityUI(); }
              if (typeof playBeep === 'function') playBeep(95, 0.35, 0.25);
              if (playerL1Hp <= 0) {
                playerL1Hp = 100;
                if (window.mpState && window.mpState.mode !== 'solo' && typeof window.enterDownedState === 'function') {
                  window.enterDownedState();
                } else if (typeof endGame === 'function') {
                  endGame(false);
                }
                return;
              }
              showToast(`🩸 被猎犬飞扑撕咬！重伤（剩余生命 ${playerL1Hp}%）`);
            } else {
              // 没扑到 -> 进入 2.0 秒硬直停顿！
              ent.stunTimer = 2.0;
              showToast('💨 猎犬飞扑落空，陷入 2 秒硬直！');
            }
          }
          continue;
        }

        // 3. 久视狂暴检测
        _toEnt.set(-dx / dist, 0, -dz / dist);
        const isStaring = dist < 15 && _camFwd.dot(_toEnt) > 0.82;
        if (isStaring && !ent.enraged) {
          ent.stareTime += dt;
          if (ent.stareTime >= 2.6) { ent.enraged = true; ent.eyeMat.color.setHex(0xff1111); showToast('⚠️ 猎犬久视狂暴！'); }
          else { ent.mesh.lookAt(camera.position.x, 0, camera.position.z); continue; }
        }

        // 4. 追击与巡逻（完全采用老版细菌 BFS 迷宫绕障寻路 getEntityNextStep）
        const chaseRange = (typeof flashlightOn !== 'undefined' && flashlightOn) ? 18 : 11;
        let targetX = camera.position.x, targetZ = camera.position.z;
        let moveSpd = 2.1;

        if (ent.enraged || dist < chaseRange) {
          // 距离玩家很近（<= 3.8m）且冷却完毕 -> 发动腾空飞扑！
          if (dist <= 3.8 && ent.attackCooldown <= 0) {
            ent.pounceTimer = 0.38;
            ent.attackCooldown = 2.6;
            const pounceSpeed = 11.5;
            ent.pounceVx = (dx / dist) * pounceSpeed;
            ent.pounceVz = (dz / dist) * pounceSpeed;
            ent.mesh.lookAt(camera.position.x, 0, camera.position.z);
            if (typeof playBeep === 'function') playBeep(160, 0.18, 0.2);
            continue;
          }
          moveSpd = ent.enraged ? 5.8 : 3.5;
          ent.patrolPt = { x: camera.position.x, z: camera.position.z };
        } else {
          // 脱战随机巡逻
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
  };


    window.getLevel1SmallEntities = () => l1Entities.filter(e => e.kind === 'hound');
  window.damageLevel1Entity = (ent, dmg) => damageEntity(ent, dmg);
  function damageEntity(ent, dmg) {
    ent.hp -= dmg;
    if (ent.hp <= 0) {
      l1Entities.splice(l1Entities.indexOf(ent), 1);
      scene.remove(ent.mesh);
      if (ent.kind === 'moth') spawnDrop('moth_dust', ent.mesh.position.x, ent.mesh.position.z);
      else if (ent.kind === 'hound') { spawnDrop('beast_core', ent.mesh.position.x - 0.25, ent.mesh.position.z); spawnDrop('hound_tooth', ent.mesh.position.x + 0.25, ent.mesh.position.z); }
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
          for (const d of l1LootDrops) if (!d.picked && Math.hypot(camera.position.x - d.mesh.position.x, camera.position.z - d.mesh.position.z) < 2.4 && tryPickupItem(d.itemId)) { d.picked = true; scene.remove(d.mesh); return; }
          for (const b of l1Benches) if (Math.hypot(camera.position.x - b.mesh.position.x, camera.position.z - b.mesh.position.z) < 2.6) { window.openLevel1BenchModal(b.type); return; }
          for (const e of l1Entities) if (e.kind === 'moth' && Math.hypot(camera.position.x - e.mesh.position.x, camera.position.z - e.mesh.position.z) < 2.5) { damageEntity(e, 20); return; }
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
        if (item && (item.id === 'serrated_blade' || item.id === 'crowbar')) {
          const dmg = item.id === 'serrated_blade' ? 35 : 18;
          for (const e of l1Entities) if (Math.hypot(camera.position.x - e.mesh.position.x, camera.position.z - e.mesh.position.z) < 3.0) { damageEntity(e, dmg); break; }
          return;
        }
        return origUse.apply(this, arguments);
      };
      window.useActiveHandItem.__l1Patched = true;
    }
  }, 300);
})();
