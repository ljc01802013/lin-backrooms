/* =====================================================================
   【独立实体管理模块：entity_manager.js】
   负责“细菌 (Bacteria)”实体建模、重置生成、BFS 绕障寻路与层级控制（Level 0 绝对孤立不刷怪）
   ===================================================================== */

// 1. “细菌 Bacteria” 3D 实体建模
const entityGroup = new THREE.Group();
const bodyMat = new THREE.MeshBasicMaterial({ color: 0x040404 });
const wireMat = new THREE.MeshBasicMaterial({ color: 0x0d0d0d });

const lowerSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.2, 6), bodyMat);
lowerSpine.position.set(0, 1.3, -0.05);
lowerSpine.rotation.x = 0.18;

const upperSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 1.1, 6), bodyMat);
upperSpine.position.set(0, 2.25, 0.12);
upperSpine.rotation.x = 0.42;

for (let i = 0; i !== 7; i++) {
  const tendril = new THREE.Mesh(new THREE.TorusGeometry(0.18 + (i % 3) * 0.06, 0.025, 5, 10), wireMat);
  tendril.position.set((Math.random() - 0.5) * 0.12, 1.85 + i * 0.12, 0.08 + i * 0.02);
  tendril.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  entityGroup.add(tendril);
}

const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bodyMat);
head.position.set(0, 2.75, 0.34);
head.scale.set(0.85, 1.15, 1.2);

const leftArmPivot = new THREE.Group();
leftArmPivot.position.set(-0.22, 2.45, 0.14);
leftArmPivot.rotation.set(0.22, 0, 0.18);
const leftUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 1.05, 6), bodyMat);
leftUpperArm.position.set(0, -0.525, 0);
const leftForeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.014, 1.15, 6), bodyMat);
leftForeArm.position.set(0, -1.05 - 0.55, 0.14);
leftForeArm.rotation.x = -0.25;
leftArmPivot.add(leftUpperArm, leftForeArm);

const rightArmPivot = new THREE.Group();
rightArmPivot.position.set(0.22, 2.45, 0.14);
rightArmPivot.rotation.set(0.22, 0, -0.18);
const rightUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 1.05, 6), bodyMat);
rightUpperArm.position.set(0, -0.525, 0);
const rightForeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.014, 1.15, 6), bodyMat);
rightForeArm.position.set(0, -1.05 - 0.55, 0.14);
rightForeArm.rotation.x = -0.25;
rightArmPivot.add(rightUpperArm, rightForeArm);

const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 1.35, 6), bodyMat);
leftLeg.position.set(-0.14, 0.675, -0.04);
const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 1.35, 6), bodyMat);
rightLeg.position.set(0.14, 0.675, -0.04);

entityGroup.add(lowerSpine, upperSpine, head, leftArmPivot, rightArmPivot, leftLeg, rightLeg);
entityGroup.position.set(11 * CELL_SIZE, 0, 11 * CELL_SIZE);
entityGroup.visible = false;
scene.add(entityGroup);

// 2. 实体状态变量与寻路算法
let entityWasChasing = false;
let patrolTarget = null;
const _entityToPlayerVec = new THREE.Vector3();

function getEntityNextStep(fromX, fromZ, targetX, targetZ) {
  const startC = Math.round(fromX / CELL_SIZE);
  const startR = Math.round(fromZ / CELL_SIZE);
  const endC = Math.round(targetX / CELL_SIZE);
  const endR = Math.round(targetZ / CELL_SIZE);

  if (startC === endC && startR === endR) {
    return { x: targetX, z: targetZ };
  }

  const queue = [[startC, startR]];
  const cameFrom = new Map();
  cameFrom.set(`${startC},${startR}`, null);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let found = false;

  while (queue.length > 0) {
    const [c, r] = queue.shift();
    if (c === endC && r === endR) { found = true; break; }
    for (const [dc, dr] of dirs) {
      const nc = c + dc, nr = r + dr;
      const key = `${nc},${nr}`;
      if (!cameFrom.has(key) && nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && MAZE[nr][nc] === 0) {
        cameFrom.set(key, [c, r]);
        queue.push([nc, nr]);
      }
    }
  }

  if (!found) return { x: targetX, z: targetZ };

  let curr = [endC, endR];
  let prev = cameFrom.get(`${curr[0]},${curr[1]}`);
  while (prev && !(prev[0] === startC && prev[1] === startR)) {
    curr = prev;
    prev = cameFrom.get(`${curr[0]},${curr[1]}`);
  }
  return { x: curr[0] * CELL_SIZE, z: curr[1] * CELL_SIZE };
}

function pickRandomPatrolPoint() {
  for (let i = 0; i < 30; i++) {
    const r = Math.floor(Math.random() * ROWS);
    const c = Math.floor(Math.random() * COLS);
    if (MAZE[r][c] === 0) {
      return { x: c * CELL_SIZE, z: r * CELL_SIZE };
    }
  }
  return { x: 11 * CELL_SIZE, z: 9 * CELL_SIZE };
}

// 3. 关卡重置时初始化实体状态（在 resetGame() 中调用）
function resetEntityForLevel(level) {
  entityWasChasing = false;
  patrolTarget = null;
  if (level === 0) {
    entityGroup.visible = false;
    entityGroup.position.set(-999, -999, -999);
  } else {
    entityGroup.visible = true;
    entityGroup.position.set(11 * CELL_SIZE, 0, 11 * CELL_SIZE);
  }
}

// 4. 每帧实体追踪与巡逻更新（在 animate() 中调用，返回 true 表示玩家被抓捕结束游戏）
function updateEntityAI(dt) {
  const dangerEl = document.getElementById('danger-vignette');

  // Level 0 绝对孤立，绝不刷新与追逐实体
  if (currentLevel === 0) {
    entityGroup.visible = false;
    entityWasChasing = false;
    if (dangerEl) dangerEl.style.boxShadow = 'inset 0 0 95px rgba(220, 0, 0, 0)';
    return false;
  }

  entityGroup.visible = true;
  _entityToPlayerVec.subVectors(camera.position, entityGroup.position);
  _entityToPlayerVec.y = 0;
  const distToPlayer = _entityToPlayerVec.length();

  // 贴身抓捕判定
  if (Math.min(distToPlayer, 0.95) === distToPlayer) {
    endGame(false);
    return true;
  }

  const territoryRange = flashlightOn ? 22 : 10;
  const inTerritory = Math.min(distToPlayer, territoryRange) === distToPlayer;

  let blockedByWall = false;
  if (inTerritory) {
    for (let s = 1; Math.min(s, 6) === s; s++) {
      const t = s / 7;
      const checkX = entityGroup.position.x + (camera.position.x - entityGroup.position.x) * t;
      const checkZ = entityGroup.position.z + (camera.position.z - entityGroup.position.z) * t;
      if (checkWallCollision(checkX, checkZ)) {
        blockedByWall = true;
        break;
      }
    }
  }

  const isChasing = inTerritory && !blockedByWall && !inManilaRoom;
  entityWasChasing = isChasing;

  let moveTargetX = camera.position.x;
  let moveTargetZ = camera.position.z;
  let entitySpeed = 1.8;

  if (isChasing) {
    patrolTarget = { x: camera.position.x, z: camera.position.z };
    const baseChaseSpeed = flashlightOn ? 3.25 : 2.55;
    entitySpeed = currentLevel === 1 ? baseChaseSpeed * 1.15 : baseChaseSpeed;
    const nextStep = getEntityNextStep(entityGroup.position.x, entityGroup.position.z, camera.position.x, camera.position.z);
    moveTargetX = nextStep.x;
    moveTargetZ = nextStep.z;
  } else {
    const distToPatrol = patrolTarget ? Math.hypot(patrolTarget.x - entityGroup.position.x, patrolTarget.z - entityGroup.position.z) : 0;
    if (!patrolTarget || Math.min(distToPatrol, 1.2) === distToPatrol) {
      patrolTarget = pickRandomPatrolPoint();
    }
    const nextStep = getEntityNextStep(entityGroup.position.x, entityGroup.position.z, patrolTarget.x, patrolTarget.z);
    moveTargetX = nextStep.x;
    moveTargetZ = nextStep.z;
  }

  const stepDx = moveTargetX - entityGroup.position.x;
  const stepDz = moveTargetZ - entityGroup.position.z;
  const stepDist = Math.hypot(stepDx, stepDz);
  if (Math.max(stepDist, 0.05) === stepDist) {
    const dirX = stepDx / stepDist;
    const dirZ = stepDz / stepDist;
    const eNextX = entityGroup.position.x + dirX * entitySpeed * dt;
    const eNextZ = entityGroup.position.z + dirZ * entitySpeed * dt;
    if (!checkWallCollision(eNextX, entityGroup.position.z)) entityGroup.position.x = eNextX;
    if (!checkWallCollision(entityGroup.position.x, eNextZ)) entityGroup.position.z = eNextZ;
    entityGroup.lookAt(entityGroup.position.x + dirX, 0, entityGroup.position.z + dirZ);
  }

  const dangerAlpha = isChasing ? Math.max(0.15, Math.min(0.85, (territoryRange - distToPlayer) / territoryRange)) : 0;
  if (dangerEl) {
    dangerEl.style.boxShadow = `inset 0 0 95px rgba(220, 0, 0, ${dangerAlpha})`;
  }

  return false;
}
/* =====================================================================
   【实体同化、半实体化与自由变身状态机】
   ===================================================================== */
window.entityAssimilation = {
  digestedEntities: [], // 已 100% 完全消化的实体 ID 列表（可自由变身，且容纳上限随数量扩张）
  activeSlotId: null,   // 当前激活/正在消化的实体 ID（如 'bacteria'）
  digestProgress: 0,    // 当前实体消化度 (0 ~ 100)
  isHalfEntity: false,  // 未满 100% 时的强制半实体化状态（无法变回普通人，持续微耗 SAN）
  isTransformed: false, // 100% 完全消化后，玩家主动开启的完全体变身状态
  weaknessTimer: 0      // SAN 归零强制退出变身后的虚弱惩罚倒计时（秒）
};

// 吞噬净化后的实体材料（只有当前没有未消化完的实体时，才允许容纳新实体）
window.consumePurifiedEntity = function(entityId) {
  if (entityAssimilation.isHalfEntity) {
    showToast('当前实体尚未完全消化，身体无法容纳新的异质！');
    return false;
  }
  if (entityAssimilation.digestedEntities.includes(entityId)) {
    showToast('你已完全掌握该实体的形态，无需再次吞噬');
    return false;
  }
  entityAssimilation.activeSlotId = entityId;
  entityAssimilation.digestProgress = 0;
  entityAssimilation.isHalfEntity = true;   // 立刻进入半实体化（锁定无法变回普通人）
  entityAssimilation.isTransformed = false;
  if (typeof playBeep === 'function') playBeep(140, 0.45, 0.25);
  updateSanityUI();
  return true;
};

// 推进当前实体的“习性扮演”消化进度
window.addDigestProgress = function(amount) {
  if (!entityAssimilation.isHalfEntity || !entityAssimilation.activeSlotId) return;
  entityAssimilation.digestProgress = Math.min(100, entityAssimilation.digestProgress + amount);

  if (entityAssimilation.digestProgress >= 100) {
    entityAssimilation.digestProgress = 100;
    entityAssimilation.isHalfEntity = false; // 消化完成！解除强制半实体化，恢复普通人省理智状态
    if (!entityAssimilation.digestedEntities.includes(entityAssimilation.activeSlotId)) {
      entityAssimilation.digestedEntities.push(entityAssimilation.activeSlotId);
    }
    if (typeof playBeep === 'function') playBeep(580, 0.35, 0.2);
  }
  updateSanityUI();
};

// 玩家主动切换【完全体变身 / 普通人】（按 V 键或点击左上角眼睛按钮）
window.toggleEntityTransform = function() {
  if (!isPlaying || isCollapsing) return;

  // 规则1：消化进度未达 100% 时，身体处于半实体化，无法变回普通人！
  if (entityAssimilation.isHalfEntity) {
    if (typeof playBeep === 'function') playBeep(110, 0.2, 0.18);
    return;
  }

  // 规则2：虚弱状态下禁止开启变身
  if (entityAssimilation.weaknessTimer > 0) {
    if (typeof playBeep === 'function') playBeep(110, 0.2, 0.18);
    return;
  }

  // 规则3：必须至少完全消化过 1 种实体才能主动变身
  if (!entityAssimilation.activeSlotId && entityAssimilation.digestedEntities.length === 0) return;
  if (!entityAssimilation.activeSlotId) {
    entityAssimilation.activeSlotId = entityAssimilation.digestedEntities[entityAssimilation.digestedEntities.length - 1];
  }

  entityAssimilation.isTransformed = !entityAssimilation.isTransformed;
  if (typeof playBeep === 'function') {
    playBeep(entityAssimilation.isTransformed ? 190 : 420, 0.25, 0.2);
  }
  updateSanityUI();
};

// 每帧更新变身理智消耗、SAN 归零强制退变虚弱、以及虚弱恢复
window.triggerSanityExhaustion = function() {
  if (entityAssimilation.isTransformed) {
    entityAssimilation.isTransformed = false;
  }
  if (!(entityAssimilation.weaknessTimer > 0)) {
    entityAssimilation.weaknessTimer = 15.0; // 理智归零强制退出变身，并进入 15 秒虚弱期
    stamina = Math.min(stamina, 20);
    if (typeof playBeep === 'function') playBeep(95, 0.6, 0.25);
  }
  updateSanityUI();
};

// 每帧更新变身理智消耗、SAN 归零强制退变虚弱、以及虚弱恢复
function updateEntityAssimilation(dt) {
  // 1. 虚弱状态倒计时与屏幕灰暗呼吸滤镜
  if (entityAssimilation.weaknessTimer > 0) {
    entityAssimilation.weaknessTimer = Math.max(0, entityAssimilation.weaknessTimer - dt);
    const weakEl = document.getElementById('weakness-vignette');
    if (weakEl) {
      const alpha = entityAssimilation.weaknessTimer > 0 ? 0.78 : 0;
      weakEl.style.boxShadow = `inset 0 0 120px rgba(10, 10, 12, ${alpha})`;
    }
  }

  // 2. 半实体化（未消化完 100%）：在非安全区持续微耗理智（每秒 -0.55 SAN）
  if (entityAssimilation.isHalfEntity && !inManilaRoom) {
    sanity = Math.max(0, sanity - dt * 0.55);
  }

  // 3. 主动开启完全体变身：使用实体能力时理智快速下降（每秒 -3.2 SAN）
  if (entityAssimilation.isTransformed) {
    sanity = Math.max(0, sanity - dt * 3.2);
  }

  // 4. 理智归零时统一触发强制退变与虚弱（不再死亡）
  if (!(sanity > 0) && (entityAssimilation.isTransformed || !(entityAssimilation.weaknessTimer > 0))) {
    triggerSanityExhaustion();
    return;
  }

  updateSanityUI();
}
