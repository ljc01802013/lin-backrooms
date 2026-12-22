/* =====================================================================
   【Level 1 首批六阶实体（雄性死亡飞蛾 + 猎犬）与基地双工作台模块】
   文件名：level1_entities_benches.js
   ===================================================================== */
(function () {
  if (window.__level1EntitiesBenchesLoaded) return;
  window.__level1EntitiesBenchesLoaded = true;

  // 1. 注册六阶实体掉落物与阵营造物（自动合并进 inventory_controls.js 的 ITEM_DEFS）
  const NEW_ITEMS = {
    moth_dust:      { id: 'moth_dust',      name: '微光磷粉',     size: 1, icon: '✨', desc: '1格 | 1级飞蛾掉落，可净化或制闪光爆弹' },
    flash_bomb:     { id: 'flash_bomb',     name: '磷粉闪光爆弹', size: 1, icon: '💣', desc: '1格 | 武器派造物：按F引爆强光致盲周边实体' },
    beast_core:     { id: 'beast_core',     name: '猎犬兽核',     size: 1, icon: '🔮', desc: '1格 | 2级猎犬核心，融合派净化可获野性冲刺' },
    hound_tooth:    { id: 'hound_tooth',    name: '锯齿犬齿',     size: 1, icon: '🦷', desc: '1格 | 2级猎犬利齿，研发锯齿骨刃关键材料' },
    serrated_blade: { id: 'serrated_blade', name: '锯齿骨刃',     size: 2, icon: '🗡️', desc: '2格 | 武器派异常近战武装：按F高速斩击实体' }
  };

  function registerNewItems() {
    if (typeof ITEM_DEFS !== 'undefined') {
      Object.assign(ITEM_DEFS, NEW_ITEMS);
    }
  }
  registerNewItems();

  // 记录融合派解锁的被动/主动异能状态
  window.fusionTraits = window.fusionTraits || {
    glimmerSense: false, // 1级飞蛾精华：暗处微光感知
    feralDash: false     // 2级猎犬精华：野性冲刺（冲刺速度与爆发提升）
  };

  // 2. 注入双工作台复古暗金 UI 面板
  const style = document.createElement('style');
  style.textContent = `
    #l1-bench-modal {
      display: none; position: fixed; inset: 0; background: rgba(6, 8, 6, 0.86);
      z-index: 9990; align-items: center; justify-content: center; padding: 16px;
      font-family: "Courier New", monospace; color: #f0e6c8;
    }
    .bench-box {
      width: 100%; max-width: 440px; background: #161812; border: 2px solid #d4be6a;
      border-radius: 6px; padding: 20px; box-shadow: 0 12px 35px rgba(0,0,0,0.9);
    }
    .bench-recipe {
      display: flex; justify-content: space-between; align-items: center;
      background: #20241a; border: 1px solid #4c593e; padding: 10px 12px;
      border-radius: 4px; margin-bottom: 10px; gap: 10px;
    }
    .bench-btn {
      background: #3d522d; color: #e8f5d8; border: 1px solid #8ca868;
      padding: 6px 12px; border-radius: 4px; font-weight: bold; cursor: pointer;
      white-space: nowrap; font-family: inherit;
    }
    .bench-btn:hover { background: #526e3c; }
  `;
  document.head.appendChild(style);

  const modal = document.createElement('div');
  modal.id = 'l1-bench-modal';
  document.body.appendChild(modal);

  // 背包材料统计与消耗辅助
  function countItemInAllGear(itemId) {
    if (typeof playerGear === 'undefined') return 0;
    let total = 0;
    ['hands', 'pockets', 'bag'].forEach(z => {
      (playerGear[z] || []).forEach(it => { if (it && it.id === itemId) total++; });
    });
    return total;
  }

  function consumeItemsFromGear(reqMap) {
    for (const [id, need] of Object.entries(reqMap)) {
      if (countItemInAllGear(id) < need) return false;
    }
    for (const [id, need] of Object.entries(reqMap)) {
      let left = need;
      ['pockets', 'bag', 'hands'].forEach(z => {
        const arr = playerGear[z] || [];
        for (let i = 0; i < arr.length && left > 0; i++) {
          if (arr[i] && arr[i].id === id) {
            arr[i] = null;
            left--;
          }
        }
      });
    }
    if (typeof syncAllGearUI === 'function') syncAllGearUI();
    if (typeof window.savePersonalData === 'function') window.savePersonalData();
    return true;
  }

  // 打开【净化祭坛】或【武器研发台】
  window.openLevel1BenchModal = function (benchType) {
    registerNewItems();
    if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }

    const isAltar = benchType === 'altar';
    const dustCnt = countItemInAllGear('moth_dust');
    const coreCnt = countItemInAllGear('beast_core');
    const toothCnt = countItemInAllGear('hound_tooth');

    modal.innerHTML = `
      <div class="bench-box">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #444; padding-bottom:8px; margin-bottom:12px;">
          <strong style="color:${isAltar ? '#c084fc' : '#ffd954'}; font-size:16px;">
            ${isAltar ? '🔮 净化祭坛（融合派 · 扮演消化）' : '⚒️ 武器研发台（武器派 · 解剖炼器）'}
          </strong>
          <button id="close-bench-btn" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✖</button>
        </div>
        <div style="font-size:12px; color:#b8b094; margin-bottom:12px;">
          当前持有材料：✨微光磷粉(${dustCnt}) | 🔮猎犬兽核(${coreCnt}) | 🦷锯齿犬齿(${toothCnt})
        </div>
        ${isAltar ? `
          <div class="bench-recipe">
            <div>
              <div style="color:#e9d5ff; font-weight:bold;">✨ 净化1级飞蛾精华 · 微光感知</div>
              <div style="font-size:11px; color:#aaa;">消耗：微光磷粉 ×1 | 推进消化度并提升暗处视野</div>
            </div>
            <button class="bench-btn" id="craft-purify-moth">${window.fusionTraits.glimmerSense ? '已同化' : '净化吸收'}</button>
          </div>
          <div class="bench-recipe">
            <div>
              <div style="color:#e9d5ff; font-weight:bold;">🔮 净化2级猎犬兽核 · 野性冲刺</div>
              <div style="font-size:11px; color:#aaa;">消耗：猎犬兽核 ×1 | 领主级以下安全融合，解锁高速突进</div>
            </div>
            <button class="bench-btn" id="craft-purify-hound">${window.fusionTraits.feralDash ? '已同化' : '净化吸收'}</button>
          </div>
        ` : `
          <div class="bench-recipe">
            <div>
              <div style="color:#ffe885; font-weight:bold;">💣 磷粉闪光爆弹 (1格)</div>
              <div style="font-size:11px; color:#aaa;">配方：微光磷粉 ×1 | 强光致盲周边实体 4 秒</div>
            </div>
            <button class="bench-btn" id="craft-flash-bomb">锻造</button>
          </div>
          <div class="bench-recipe">
            <div>
              <div style="color:#ffe885; font-weight:bold;">🗡️ 锯齿骨刃 (2格)</div>
              <div style="font-size:11px; color:#aaa;">配方：锯齿犬齿 ×1 + 猎犬兽核 ×1 | 异常近战破甲利刃</div>
            </div>
            <button class="bench-btn" id="craft-serrated-blade">锻造</button>
          </div>
        `}
      </div>
    `;
    modal.style.display = 'flex';
    modal.querySelector('#close-bench-btn').onclick = () => { modal.style.display = 'none'; };

    if (isAltar) {
      modal.querySelector('#craft-purify-moth').onclick = () => {
        if (window.fusionTraits.glimmerSense) return;
        if (!consumeItemsFromGear({ moth_dust: 1 })) return showToast('⚠️ 需要【微光磷粉 ×1】！');
        window.fusionTraits.glimmerSense = true;
        if (typeof window.entityAssimilation !== 'undefined') {
          window.entityAssimilation.digestProgress = Math.min(100, (window.entityAssimilation.digestProgress || 0) + 50);
        }
        if (typeof playBeep === 'function') playBeep(540, 0.25, 0.16);
        showToast('🔮 净化成功！已同化【微光感知】，暗处视野增强！');
        window.openLevel1BenchModal('altar');
      };
      modal.querySelector('#craft-purify-hound').onclick = () => {
        if (window.fusionTraits.feralDash) return;
        if (!consumeItemsFromGear({ beast_core: 1 })) return showToast('⚠️ 需要【猎犬兽核 ×1】！');
        window.fusionTraits.feralDash = true;
        if (typeof window.entityAssimilation !== 'undefined') {
          window.entityAssimilation.digestProgress = 100;
        }
        if (typeof playBeep === 'function') playBeep(620, 0.3, 0.18);
        showToast('🔮 净化成功！已同化【野性冲刺】，移动与爆发大幅提升！');
        window.openLevel1BenchModal('altar');
      };
    } else {
      modal.querySelector('#craft-flash-bomb').onclick = () => {
        if (!consumeItemsFromGear({ moth_dust: 1 })) return showToast('⚠️ 缺少【微光磷粉 ×1】！');
        if (typeof tryPickupItem === 'function') tryPickupItem('flash_bomb');
        if (typeof playBeep === 'function') playBeep(680, 0.15, 0.15);
        window.openLevel1BenchModal('workbench');
      };
      modal.querySelector('#craft-serrated-blade').onclick = () => {
        if (!consumeItemsFromGear({ hound_tooth: 1, beast_core: 1 })) {
          return showToast('⚠️ 需要【锯齿犬齿 ×1 + 猎犬兽核 ×1】！');
        }
        if (typeof tryPickupItem === 'function') tryPickupItem('serrated_blade');
        if (typeof playBeep === 'function') playBeep(720, 0.2, 0.18);
        window.openLevel1BenchModal('workbench');
      };
    }
  };
  // 3. Level 1 基地双工作台 3D 实体（净化祭坛 + 武器研发台）
  const l1Benches = [];
  const l1Entities = [];
  const l1LootDrops = [];

    function buildLevel1Benches() {
    l1Benches.forEach(b => scene.remove(b.mesh));
    l1Benches.length = 0;
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;

    const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;

    // 1) 【净化祭坛】（融合派）贴靠安全基地北墙 (2.5, 1.1)
    const altarGroup = new THREE.Group();
    const altarBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.8, 0.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x262030, roughness: 0.6, metalness: 0.3 })
    );
    altarBase.position.y = 0.45;
    const altarOrb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x9333ea, emissiveIntensity: 1.5 })
    );
    altarOrb.position.y = 1.25;
    altarGroup.add(altarBase, altarOrb);
    altarGroup.position.set(2.8 * cs, 0, 1.05 * cs);
    scene.add(altarGroup);
    l1Benches.push({ type: 'altar', label: '净化祭坛 (融合派)', mesh: altarGroup, orb: altarOrb });

    // 2) 【武器研发台】（武器派）贴靠安全基地西墙 (1.05, 2.8)
    const wbGroup = new THREE.Group();
    const wbTable = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.88, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x3b352c, metalness: 0.7, roughness: 0.35 })
    );
    wbTable.position.y = 0.44;
    const wbLamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.12, 0.5),
      new THREE.MeshStandardMaterial({ color: 0xffd954, emissive: 0xd97706, emissiveIntensity: 1.2 })
    );
    wbLamp.position.set(0, 0.94, 0);
    wbGroup.add(wbTable, wbLamp);
    wbGroup.position.set(1.05 * cs, 0, 2.8 * cs);
    scene.add(wbGroup);
    l1Benches.push({ type: 'workbench', label: '武器研发台 (武器派)', mesh: wbGroup });

    // 3) 基地门口补给点刷出一把初始【撬棍 (crowbar)】，方便开局猎杀第一只猎犬
    spawnEntityDrop('crowbar', 3.6 * cs, 3.6 * cs);
  }


  // 4. 创建【1级·无害级】雄性死亡飞蛾 3D 模型（趋光飞行）
  function createDeathMoth(x, z) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.11, 0.42, 6),
      new THREE.MeshStandardMaterial({ color: 0x8c7b65, roughness: 0.9 })
    );
    body.rotation.x = Math.PI / 2;

    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xd6cbb8, emissive: 0xfff3c4, emissiveIntensity: 0.25,
      side: THREE.DoubleSide, transparent: true, opacity: 0.88
    });
    const wingL = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), wingMat);
    wingL.position.set(-0.22, 0.04, 0);
    const wingR = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), wingMat);
    wingR.position.set(0.22, 0.04, 0);

    group.add(body, wingL, wingR);
    group.position.set(x, 2.1, z);
    scene.add(group);

    return {
      kind: 'moth',
      name: '雄性死亡飞蛾 (1级)',
      mesh: group,
      wingL, wingR,
      hp: 20,
      blindTimer: 0,
      phase: Math.random() * Math.PI * 2,
      homeX: x, homeZ: z
    };
  }

  // 5. 创建【2级·危险级】猎犬 3D 模型（对视僵直、久视狂暴）
  function createHound(x, z) {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x3b2824, roughness: 0.85 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 1.05), skinMat);
    torso.position.y = 0.56;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.42), skinMat);
    head.position.set(0, 0.72, 0.62);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
    eyeL.position.set(-0.1, 0.76, 0.83);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
    eyeR.position.set(0.1, 0.76, 0.83);

    group.add(torso, head, eyeL, eyeR);
    group.position.set(x, 0, z);
    scene.add(group);

    return {
      kind: 'hound',
      name: '猎犬 (2级)',
      mesh: group,
      eyeMat,
      hp: 65,
      stareTime: 0,      // 累计与玩家对视时长
      enraged: false,    // 久视狂暴状态
      blindTimer: 0,
      attackCooldown: 0,
      wanderAngle: Math.random() * Math.PI * 2
    };
  }

  // 生成掉落物光球（可直接对准按 E 拾取）
  function spawnEntityDrop(itemId, x, z) {
    registerNewItems();
    const def = ITEM_DEFS[itemId];
    if (!def) return;
    const colorMap = { moth_dust: 0xfef08a, beast_core: 0xc084fc, hound_tooth: 0xf8fafc };
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({
        color: colorMap[itemId] || 0xffd954,
        emissive: colorMap[itemId] || 0xffd954,
        emissiveIntensity: 0.9
      })
    );
    mesh.position.set(x, 0.35, z);
    scene.add(mesh);
    l1LootDrops.push({ itemId, label: `${def.name} (1格)`, mesh, picked: false });
  }

  // 6. 每次进入 Level 1 初始化工作台与首批 6 阶实体
  window.initLevel1EntitiesAndBenches = function () {
    l1Entities.forEach(e => scene.remove(e.mesh));
    l1Entities.length = 0;
    l1LootDrops.forEach(d => scene.remove(d.mesh));
    l1LootDrops.length = 0;

    buildLevel1Benches();
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;

    const cs = typeof CELL_SIZE !== 'undefined' ? CELL_SIZE : 4;
    // 投放 3 只【1级·雄性死亡飞蛾】
    l1Entities.push(createDeathMoth(5 * cs, 3 * cs));
    l1Entities.push(createDeathMoth(9 * cs, 7 * cs));
    l1Entities.push(createDeathMoth(4 * cs, 11 * cs));

    // 投放 2 只【2级·猎犬】
    l1Entities.push(createHound(7 * cs, 5 * cs));
    l1Entities.push(createHound(11 * cs, 11 * cs));
  };
  // 7. 驱动实体 AI（飞蛾趋光扑翼 + 猎犬“对视僵直、久视狂暴”）
  const _camForward = new THREE.Vector3();
  const _toEnt = new THREE.Vector3();

  window.updateLevel1EntitiesTick = function (dt, nowSec) {
    if (typeof currentLevel === 'undefined' || currentLevel !== 1) return;

    // 旋转净化祭坛浮空水晶与掉落物
    l1Benches.forEach(b => { if (b.orb) b.orb.rotation.y += dt * 1.8; });
    l1LootDrops.forEach(d => { if (!d.picked) d.mesh.rotation.y += dt * 2.2; });

    // 融合派【微光感知】与【野性冲刺】被动增益
    if (window.fusionTraits.glimmerSense && typeof ambientLight !== 'undefined') {
      ambientLight.intensity = Math.max(ambientLight.intensity, 0.45);
    }

    camera.getWorldDirection(_camForward);
    _camForward.y = 0;
    _camForward.normalize();

    for (let i = l1Entities.length - 1; i >= 0; i--) {
      const ent = l1Entities[i];
      if (ent.blindTimer > 0) {
        ent.blindTimer = Math.max(0, ent.blindTimer - dt);
        continue; // 被磷粉闪光爆弹致盲期间原地停滞
      }

      const dx = camera.position.x - ent.mesh.position.x;
      const dz = camera.position.z - ent.mesh.position.z;
      const dist = Math.hypot(dx, dz) || 0.001;

      if (ent.kind === 'moth') {
        // 【1级·无害级】雄性死亡飞蛾：翅膀高频扇动 + 趋光性
        ent.phase += dt * 22;
        ent.wingL.rotation.z = Math.sin(ent.phase) * 0.65;
        ent.wingR.rotation.z = -Math.sin(ent.phase) * 0.65;
        ent.mesh.position.y = 2.0 + Math.sin(nowSec * 3 + ent.phase * 0.1) * 0.22;

        const flOn = typeof flashlightOn !== 'undefined' && flashlightOn;
        if (flOn && dist < 16) {
          // 玩家开手电时，飞蛾受趋光性吸引主动飞向光源
          ent.mesh.position.x += (dx / dist) * 2.6 * dt;
          ent.mesh.position.z += (dz / dist) * 2.6 * dt;
          ent.mesh.lookAt(camera.position.x, ent.mesh.position.y, camera.position.z);
        } else {
          // 未开手电时在领地附近盘旋
          ent.mesh.position.x = ent.homeX + Math.cos(nowSec * 0.9 + i) * 2.2;
          ent.mesh.position.z = ent.homeZ + Math.sin(nowSec * 0.9 + i) * 2.2;
        }
      } else if (ent.kind === 'hound') {
        // 【2级·危险级】猎犬：核心“对视僵直、久视狂暴”机制
        if (ent.attackCooldown > 0) ent.attackCooldown -= dt;

        _toEnt.set(-dx / dist, 0, -dz / dist);
        const lookDot = _camForward.dot(_toEnt); // > 0.82 表示玩家正盯着猎犬看
        const isStaring = dist < 15 && lookDot > 0.82;

        if (isStaring && !ent.enraged) {
          ent.stareTime += dt;
          if (ent.stareTime >= 2.8) {
            // 久视超过 2.8 秒 -> 触发红眼狂暴！
            ent.enraged = true;
            ent.eyeMat.color.setHex(0xff1111);
            if (typeof playBeep === 'function') playBeep(140, 0.35, 0.22);
            if (typeof showToast === 'function') showToast('⚠️ 猎犬因久视陷入狂暴！快用掩体或闪光爆弹摆脱！');
          } else {
            // 对视前 2.8 秒 -> 猎犬进入【对视僵直】状态，原地低吼不敢动弹
            ent.mesh.lookAt(camera.position.x, 0, camera.position.z);
            continue;
          }
        } else if (!isStaring && !ent.enraged) {
          ent.stareTime = Math.max(0, ent.stareTime - dt * 0.8);
        }

        // 追击或巡逻移动
        if (ent.enraged || dist < 9.5) {
          const moveSpd = ent.enraged ? 6.4 : 3.6;
          const nx = ent.mesh.position.x + (dx / dist) * moveSpd * dt;
          const nz = ent.mesh.position.z + (dz / dist) * moveSpd * dt;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(nx, nz)) {
            ent.mesh.position.x = nx;
            ent.mesh.position.z = nz;
          }
          ent.mesh.lookAt(camera.position.x, 0, camera.position.z);

          // 扑咬伤害判定
          if (dist < 1.35 && ent.attackCooldown <= 0) {
            ent.attackCooldown = 1.6;
            if (typeof sanity !== 'undefined') {
              sanity = Math.max(0, sanity - (ent.enraged ? 35 : 20));
              if (typeof updateSanityUI === 'function') updateSanityUI();
              if (sanity <= 0 && typeof window.enterDownedState === 'function') window.enterDownedState();
            }
            if (typeof playBeep === 'function') playBeep(115, 0.25, 0.22);
            showToast('🩸 被猎犬扑咬撕裂！理智大幅下降！');
          }
        } else {
          ent.wanderAngle += (Math.random() - 0.5) * dt * 2;
          const wx = ent.mesh.position.x + Math.cos(ent.wanderAngle) * 1.6 * dt;
          const wz = ent.mesh.position.z + Math.sin(ent.wanderAngle) * 1.6 * dt;
          if (typeof checkWallCollision !== 'function' || !checkWallCollision(wx, wz)) {
            ent.mesh.position.x = wx;
            ent.mesh.position.z = wz;
            ent.mesh.rotation.y = -ent.wanderAngle + Math.PI / 2;
          }
        }
      }
    }
  };

  // 8. 击杀实体与掉落结算
  function damageEntity(ent, dmg) {
    ent.hp -= dmg;
    if (typeof playBeep === 'function') playBeep(420, 0.08, 0.14);
    if (ent.hp <= 0) {
      const idx = l1Entities.indexOf(ent);
      if (idx !== -1) l1Entities.splice(idx, 1);
      scene.remove(ent.mesh);

      if (ent.kind === 'moth') {
        spawnEntityDrop('moth_dust', ent.mesh.position.x, ent.mesh.position.z);
        showToast('✨ 击落【雄性死亡飞蛾】，掉落了微光磷粉！');
      } else if (ent.kind === 'hound') {
        spawnEntityDrop('beast_core', ent.mesh.position.x - 0.25, ent.mesh.position.z);
        spawnEntityDrop('hound_tooth', ent.mesh.position.x + 0.25, ent.mesh.position.z);
        showToast('🔮 击杀【猎犬】，掉落了猎犬兽核与锯齿犬齿！');
      }
    }
  }

  // 9. 自动挂接交互（E 键打开工作台/捡掉落物/徒手拍落飞蛾）与手持武器使用（F 键）
  setInterval(() => {
    registerNewItems();

    // 挂接工作台与掉落物 E 键交互
    if (typeof window.triggerInteraction === 'function' && !window.triggerInteraction.__l1Patched) {
      const origInteract = window.triggerInteraction;
      window.triggerInteraction = function () {
        if (typeof currentLevel !== 'undefined' && currentLevel === 1) {
          // 1) 优先拾取实体掉落物
          for (const d of l1LootDrops) {
            if (!d.picked && Math.hypot(camera.position.x - d.mesh.position.x, camera.position.z - d.mesh.position.z) < 2.4) {
              if (typeof tryPickupItem === 'function' && tryPickupItem(d.itemId)) {
                d.picked = true;
                scene.remove(d.mesh);
                return;
              }
            }
          }
          // 2) 检查是否靠近【净化祭坛】或【武器研发台】
          for (const b of l1Benches) {
            if (Math.hypot(camera.position.x - b.mesh.position.x, camera.position.z - b.mesh.position.z) < 2.6) {
              window.openLevel1BenchModal(b.type);
              return;
            }
          }
          // 3) 近身徒手拍击 1 级无害飞蛾
          for (const ent of l1Entities) {
            if (ent.kind === 'moth' && Math.hypot(camera.position.x - ent.mesh.position.x, camera.position.z - ent.mesh.position.z) < 2.5) {
              damageEntity(ent, 20);
              return;
            }
          }
        }
        return origInteract.apply(this, arguments);
      };
      window.triggerInteraction.__l1Patched = true;
    }

    // 挂接 F 键武器派造物（磷粉闪光爆弹 / 锯齿骨刃）
    if (typeof window.useActiveHandItem === 'function' && !window.useActiveHandItem.__l1Patched) {
      const origUse = window.useActiveHandItem;
      window.useActiveHandItem = function () {
        const item = typeof playerGear !== 'undefined' ? playerGear.hands[activeHandIndex] : null;
        if (item && item.id === 'flash_bomb') {
          playerGear.hands[activeHandIndex] = null;
          if (typeof syncAllGearUI === 'function') syncAllGearUI();
          if (typeof playBeep === 'function') playBeep(980, 0.3, 0.25);
          l1Entities.forEach(ent => {
            if (Math.hypot(camera.position.x - ent.mesh.position.x, camera.position.z - ent.mesh.position.z) < 12) {
              ent.blindTimer = 4.5;
              ent.enraged = false;
            }
          });
          showToast('💥 引爆【磷粉闪光爆弹】！周边实体已致盲！');
          return;
        }
        if (item && item.id === 'serrated_blade') {
          if (typeof playBeep === 'function') playBeep(320, 0.1, 0.16);
          let hit = false;
          for (const ent of l1Entities) {
            if (Math.hypot(camera.position.x - ent.mesh.position.x, camera.position.z - ent.mesh.position.z) < 3.0) {
              damageEntity(ent, 35);
              hit = true;
              break;
            }
          }
          if (!hit) showToast('🗡️ 挥砍【锯齿骨刃】！');
          return;
        }
        return origUse.apply(this, arguments);
      };
      window.useActiveHandItem.__l1Patched = true;
    }
  }, 300);
    // 自动为 Level 1 的所有工作台注册实体碰撞箱
  const _origInitL1 = window.initLevel1EntitiesAndBenches;
  window.initLevel1EntitiesAndBenches = function () {
    if (typeof _origInitL1 === 'function') _origInitL1.apply(this, arguments);
    window.customObstacleBoxes = (window.customObstacleBoxes || []).filter(b => b.level !== 1);
    l1Benches.forEach(b => {
      window.customObstacleBoxes.push({
        level: 1,
        x: b.mesh.position.x,
        z: b.mesh.position.z,
        halfW: 0.75,
        halfD: 0.75
      });
    });
  };

})();
