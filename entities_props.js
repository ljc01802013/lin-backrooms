/* =====================================================================
   【模块八：幻觉系统、出口门、马尼拉安全屋与“细菌”实体 AI 建模】
   ===================================================================== */
// 1. 3D 立体幻觉假门（外观与马尼拉木门完全一致：深棕木门框 + 实木门板 + 黄铜圆把手）
const fakeFrameMat = new THREE.MeshLambertMaterial({ color: 0x4a3b28 });    // 深棕木质门框色
const fakeGrayDoorMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 }); // 马尼拉同款深棕木门板色
const fakeHandleMat = new THREE.MeshLambertMaterial({ color: 0xd4af37 });   // 黄铜圆把手色
const fakeSignMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

const fakeDoorGroup = new THREE.Group();
const fakeFrameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 0.22), fakeFrameMat);
fakeFrameLeft.position.set(-0.68, 1.225, 0);
const fakeFrameRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 0.22), fakeFrameMat);
fakeFrameRight.position.set(0.68, 1.225, 0);
const fakeFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 0.22), fakeFrameMat);
fakeFrameTop.position.set(0, 2.40, 0);

// 保留变量名防报错，但设不可见（马尼拉木门顶部没有出口红牌）
const fakeSignBox = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), fakeFrameMat);
fakeSignBox.visible = false;
const fakeSignFace = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), fakeSignMat);
fakeSignFace.visible = false;

const fakeDoorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.26, 2.35, 0.09), fakeGrayDoorMat);
fakeDoorLeaf.position.set(0, 1.175, 0);

const fakeKnob1 = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), fakeHandleMat);
fakeKnob1.position.set(0.48, 1.12, 0.08);
const fakeKnob2 = fakeKnob1.clone();
fakeKnob2.position.z = -0.08;

fakeDoorGroup.add(fakeFrameLeft, fakeFrameRight, fakeFrameTop, fakeSignBox, fakeSignFace, fakeDoorLeaf, fakeKnob1, fakeKnob2);
fakeDoorGroup.visible = false;
scene.add(fakeDoorGroup);


// 2. 马尼拉安全屋专属 3D 可开关木门
function createWoodDoorTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c3a21';
  ctx.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(38, 22, 10, 0.22)' : 'rgba(115, 76, 44, 0.16)';
    ctx.fillRect(Math.random() * 256, 0, 1 + Math.random() * 3, 512);
  }
  ctx.strokeStyle = '#361f0e';
  ctx.lineWidth = 8;
  ctx.strokeRect(28, 36, 200, 190);
  ctx.strokeRect(28, 266, 200, 200);
  return new THREE.CanvasTexture(c);
}

const manilaWoodMat = new THREE.MeshLambertMaterial({ map: createWoodDoorTexture() });
const brassHandleMat = new THREE.MeshLambertMaterial({ color: 0xd4af37 });
const MANILA_C = 20;
const MANILA_R = 20;
// 创建马尼拉安全屋东西南北 4 扇独立可开关木门
const manilaDoors = [];
const halfRoom = CELL_SIZE * 1.48;
const mDoorConfigs = [
  { x: MANILA_C * CELL_SIZE - halfRoom, z: MANILA_R * CELL_SIZE, rotY: Math.PI / 2 },  // 西门
  { x: MANILA_C * CELL_SIZE + halfRoom, z: MANILA_R * CELL_SIZE, rotY: -Math.PI / 2 }, // 东门
  { x: MANILA_C * CELL_SIZE, z: MANILA_R * CELL_SIZE - halfRoom, rotY: 0 },            // 北门
  { x: MANILA_C * CELL_SIZE, z: MANILA_R * CELL_SIZE + halfRoom, rotY: Math.PI }       // 南门
];

mDoorConfigs.forEach(cfg => {
  const root = new THREE.Group();
  const hinge = new THREE.Group();
  hinge.position.set(-0.74, 0, 0);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.92, 0.09), manilaWoodMat);
  leaf.position.set(0.74, 1.46, 0);
  const k1 = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), brassHandleMat);
  k1.position.set(1.32, 1.38, 0.08);
  const k2 = k1.clone();
  k2.position.z = -0.08;

  hinge.add(leaf, k1, k2);
  root.add(hinge);
  root.position.set(cfg.x, 0, cfg.z);
  root.rotation.y = cfg.rotY;
  root.scale.set(0.86, 0.83, 1);
  scene.add(root);

  manilaDoors.push({ root, hinge, open: false, angle: 0 });
});

// 3. 理智值（SAN）、口渴与饥饿状态及幻觉逻辑
let hallucinationTimer = 18;
let sanity = 100;
let thirst = 100;
let hunger = 100;
let isCollapsing = false;
let collapseProgress = 0;
let silenceTimer = 0;
let surgeTimer = 0;
let purpleScreenTimer = 0;
let fakeDoorSpawnTime = 0;

function updateSanityUI() {
  const setArc = (id, pct) => {
    const el = document.getElementById(id);
    if (!el) return;
    const clamped = Math.max(0, Math.min(100, pct));
    el.style.strokeDashoffset = (100 - clamped).toFixed(1);
  };

  setArc('arc-san', sanity);
  setArc('arc-thirst', thirst);
  setArc('arc-hunger', hunger);

  const assim = window.entityAssimilation;
  if (!assim) return; // 加载初期尚未初始化同化状态时直接安全返回

  const digestBox = document.getElementById('digest-gauge-box');
  const arcDigest = document.getElementById('arc-digest');
  const coreDot = document.getElementById('digest-core-dot');
  const btnTrans = document.getElementById('btn-transform');

  if (digestBox && arcDigest && coreDot) {
    const hasEntity = !!assim.activeSlotId || assim.digestedEntities.length > 0;
    digestBox.classList.toggle('active-entity', hasEntity);
    digestBox.classList.toggle('half-entity-pulse', assim.isHalfEntity);

    setArc('arc-digest', assim.digestProgress);

    if (assim.isHalfEntity) {
      arcDigest.setAttribute('stroke', '#ef4444');
      coreDot.setAttribute('fill', '#dc2626');
    } else if (hasEntity) {
      arcDigest.setAttribute('stroke', '#facc15');
      coreDot.setAttribute('fill', '#fde047');
    } else {
      coreDot.setAttribute('fill', '#444');
    }
  }

  if (btnTrans) {
    const canShowBtn = !assim.isHalfEntity && assim.digestedEntities.length > 0;
    btnTrans.style.display = canShowBtn ? 'flex' : 'none';
    btnTrans.disabled = assim.weaknessTimer > 0;
    btnTrans.classList.toggle('transformed', assim.isTransformed);
  }
}

function reduceSanity(amount, reasonText) {
  if (!isPlaying) return;
  sanity = Math.max(0, sanity - amount);
  updateSanityUI();
  if (sanity <= 0 && typeof triggerSanityExhaustion === 'function') {
    triggerSanityExhaustion();
  }
}



function playHallucinationWhisper() {
  purpleScreenTimer = 3.6;
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    const delay = audioCtx.createDelay();
    delay.delayTime.setValueAtTime(0.18, now);
    const feedback = audioCtx.createGain();
    feedback.gain.setValueAtTime(0.45, now);
    const echoFilter = audioCtx.createBiquadFilter();
    echoFilter.type = 'bandpass';
    echoFilter.frequency.setValueAtTime(3200, now);

    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    delay.connect(audioCtx.destination);

    for (let i = 0; i !== 5; i++) {
      const startTime = now + i * 0.24;
      const duration = 0.42 + Math.random() * 0.25;
      const osc = audioCtx.createOscillator();
      const lfo = audioCtx.createOscillator();
      const lfoGain = audioCtx.createGain();
      const gain = audioCtx.createGain();

      osc.type = 'sawtooth';
      const baseFreq = 2700 + Math.random() * 1500;
      osc.frequency.setValueAtTime(baseFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, startTime + duration * 0.4);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.75, startTime + duration);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(45, startTime);
      lfoGain.gain.setValueAtTime(180, startTime);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.032, startTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);
      gain.connect(delay);

      osc.start(startTime);
      lfo.start(startTime);
      osc.stop(startTime + duration + 0.02);
      lfo.stop(startTime + duration + 0.02);
    }
  } catch (e) {}
}

function triggerRandomHallucination() {
  if (currentLevel !== 0) return;
  const roll = Math.random();
  if (Math.min(roll, 0.38) === roll) {
    surgeTimer = 2.0;
    reduceSanity(15, '嗡——...');
  } else if (Math.min(roll, 0.75) === roll) {
    let placed = false;
    for (let d = 8; d <= 18; d += 2) {
      const fx = camera.position.x - Math.sin(yaw) * d;
      const fz = camera.position.z - Math.cos(yaw) * d;
      const c = Math.round(fx / CELL_SIZE);
      const r = Math.round(fz / CELL_SIZE);
      if (r <= 1 || r >= ROWS - 2 || c <= 1 || c >= COLS - 2) continue;
      const inManila = (currentLevel === 0) && (r >= 18 && r <= 22 && c >= 18 && c <= 22);
      if (inManila || MAZE[r][c] !== 0) continue;

      const halfWall = CELL_SIZE / 2 - 0.02;
      const wx = c * CELL_SIZE;
      const wz = r * CELL_SIZE;

      if (MAZE[r - 1][c] === 1) {
        fakeDoorGroup.position.set(wx, 0, wz - halfWall);
        fakeDoorGroup.rotation.y = 0;
        placed = true; break;
      } else if (MAZE[r + 1][c] === 1) {
        fakeDoorGroup.position.set(wx, 0, wz + halfWall);
        fakeDoorGroup.rotation.y = Math.PI;
        placed = true; break;
      } else if (MAZE[r][c - 1] === 1) {
        fakeDoorGroup.position.set(wx - halfWall, 0, wz);
        fakeDoorGroup.rotation.y = Math.PI / 2;
        placed = true; break;
      } else if (MAZE[r][c + 1] === 1) {
        fakeDoorGroup.position.set(wx + halfWall, 0, wz);
        fakeDoorGroup.rotation.y = -Math.PI / 2;
        placed = true; break;
      }
    }
    if (!placed) return;
    fakeDoorGroup.visible = true;
    fakeDoorSpawnTime = performance.now();
    window.fakeDoorLife = 6.0 + Math.random() * 3.0;
  } else {
    playHallucinationWhisper();
    reduceSanity(10, '......??');
  }
}

// 4. 全 3D 建模真出口安全门
const exitPos = new THREE.Vector3(23.48 * CELL_SIZE, 0, 23 * CELL_SIZE);
const exitDoorGroup = new THREE.Group();

const blackFrameMat = new THREE.MeshLambertMaterial({ color: 0x18181a });
const frameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.05, 0.24), blackFrameMat);
frameLeft.position.set(-0.82, 1.525, 0);
const frameRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.05, 0.24), blackFrameMat);
frameRight.position.set(0.82, 1.525, 0);
const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.14, 0.24), blackFrameMat);
frameTop.position.set(0, 3.0, 0);

const signBox = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.18), blackFrameMat);
signBox.position.set(0, 3.28, 0.04);

const signCanvas = document.createElement('canvas');
signCanvas.width = 256; signCanvas.height = 96;
const sCtx = signCanvas.getContext('2d');
sCtx.fillStyle = '#111111';
sCtx.fillRect(0, 0, 256, 96);
sCtx.fillStyle = '#ffffff';
sCtx.font = 'bold 46px Microsoft YaHei, Arial';
sCtx.textAlign = 'center';
sCtx.fillText('出口 EXIT', 128, 64);
const signTex = new THREE.CanvasTexture(signCanvas);

const exitSignMat = new THREE.MeshBasicMaterial({ map: signTex, color: 0xff3333 });
const signFace = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.26), exitSignMat);
signFace.position.set(0, 3.28, 0.135);

const portalMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const whitePortal = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 2.92), portalMat);
whitePortal.position.set(0, 1.46, 0.01);

const doorHingeGroup = new THREE.Group();
doorHingeGroup.position.set(-0.74, 0, 0.06);

const grayDoorMat = new THREE.MeshLambertMaterial({ color: 0x6e7278 });
const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.48, 2.92, 0.1), grayDoorMat);
doorLeaf.position.set(0.74, 1.46, 0);

const handleMat = new THREE.MeshLambertMaterial({ color: 0xcfd4dc });
const handleFront = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.18), handleMat);
handleFront.position.set(1.32, 1.38, 0);
const handleKnob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), handleMat);
handleKnob.position.set(1.36, 1.38, 0.1);

doorHingeGroup.add(doorLeaf, handleFront, handleKnob);
exitDoorGroup.add(frameLeft, frameRight, frameTop, signBox, signFace, whitePortal, doorHingeGroup);
scene.add(exitDoorGroup);

const exitGlow = new THREE.PointLight(0xff2222, 1.0, 9);
scene.add(exitGlow);

let doorOpenAngle = 0;
let exitDoorOpened = false;

// 5. 马尼拉安全屋与 M.E.G. 生存档案（1:1 还原维基平面图：条纹木地板 + 偏左下红木圆桌 + 两把扶正椅子）

const manilaGroup = new THREE.Group();

// 1) 生成维基原图同款横向拼接实木地板纹理
function createManilaWoodFloorTex() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#6e5236';
  ctx.fillRect(0, 0, 512, 512);
  const rows = 16, cols = 4;
  const plankH = 512 / rows, plankW = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (plankW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * plankW + offset;
      const y = r * plankH;
      ctx.fillStyle = (r + col) % 2 === 0 ? '#75573a' : '#664a30';
      ctx.fillRect(x + 1, y + 1, plankW - 2, plankH - 2);
      ctx.strokeStyle = '#3b2816';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, plankW, plankH);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

const manilaWallMat = new THREE.MeshLambertMaterial({
  color: 0xc7b999,
  emissive: 0x1c1810,
  emissiveIntensity: 0.15
});

// 辅助函数：生成正中央带门洞的墙壁（西、东、北、南 4 面通用）
const doorW = 1.35;
const doorH = 2.35;
const jambW = (CELL_SIZE - doorW) / 2;

const frameTrimMat = new THREE.MeshLambertMaterial({ color: 0x4a3b28 });

function createWallWithDoorway(cx, cz, isHorizontal) {
  const g = new THREE.Group();
  const wingGeo = isHorizontal
    ? new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, 0.16)
    : new THREE.BoxGeometry(0.16, WALL_HEIGHT, CELL_SIZE);
  const w1 = new THREE.Mesh(wingGeo, manilaWallMat);
  const w2 = new THREE.Mesh(wingGeo, manilaWallMat);
  if (isHorizontal) {
    w1.position.set(cx - CELL_SIZE, WALL_HEIGHT / 2, cz);
    w2.position.set(cx + CELL_SIZE, WALL_HEIGHT / 2, cz);
  } else {
    w1.position.set(cx, WALL_HEIGHT / 2, cz - CELL_SIZE);
    w2.position.set(cx, WALL_HEIGHT / 2, cz + CELL_SIZE);
  }

  const lintelGeo = isHorizontal
    ? new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT - doorH, 0.24)
    : new THREE.BoxGeometry(0.24, WALL_HEIGHT - doorH, CELL_SIZE);
  const topLintel = new THREE.Mesh(lintelGeo, manilaWallMat);
  topLintel.position.set(cx, doorH + (WALL_HEIGHT - doorH) / 2, cz);

  const jambGeo = isHorizontal
    ? new THREE.BoxGeometry(jambW, doorH, 0.24)
    : new THREE.BoxGeometry(0.24, doorH, jambW);
  const j1 = new THREE.Mesh(jambGeo, manilaWallMat);
  const j2 = new THREE.Mesh(jambGeo, manilaWallMat);
  const offset = doorW / 2 + jambW / 2;
  if (isHorizontal) {
    j1.position.set(cx - offset, doorH / 2, cz);
    j2.position.set(cx + offset, doorH / 2, cz);
  } else {
    j1.position.set(cx, doorH / 2, cz - offset);
    j2.position.set(cx, doorH / 2, cz + offset);
  }

  // 深色木质立体门框（上门框 + 左右门框套）
  const topTrimGeo = isHorizontal
    ? new THREE.BoxGeometry(doorW + 0.18, 0.09, 0.30)
    : new THREE.BoxGeometry(0.30, 0.09, doorW + 0.18);
  const topTrim = new THREE.Mesh(topTrimGeo, frameTrimMat);
  topTrim.position.set(cx, doorH, cz);

  const sideTrimGeo = isHorizontal
    ? new THREE.BoxGeometry(0.09, doorH, 0.30)
    : new THREE.BoxGeometry(0.30, doorH, 0.09);
  const leftTrim = new THREE.Mesh(sideTrimGeo, frameTrimMat);
  const rightTrim = new THREE.Mesh(sideTrimGeo, frameTrimMat);
  if (isHorizontal) {
    leftTrim.position.set(cx - doorW / 2, doorH / 2, cz);
    rightTrim.position.set(cx + doorW / 2, doorH / 2, cz);
  } else {
    leftTrim.position.set(cx, doorH / 2, cz - doorW / 2);
    rightTrim.position.set(cx, doorH / 2, cz + doorW / 2);
  }

  g.add(w1, w2, topLintel, j1, j2, topTrim, leftTrim, rightTrim);
  return g;
}


const roomHalf = CELL_SIZE * 1.48;
const wallWest  = createWallWithDoorway(MANILA_C * CELL_SIZE - roomHalf, MANILA_R * CELL_SIZE, false);
const wallEast  = createWallWithDoorway(MANILA_C * CELL_SIZE + roomHalf, MANILA_R * CELL_SIZE, false);
const wallNorth = createWallWithDoorway(MANILA_C * CELL_SIZE, MANILA_R * CELL_SIZE - roomHalf, true);
const wallSouth = createWallWithDoorway(MANILA_C * CELL_SIZE, MANILA_R * CELL_SIZE + roomHalf, true);

// 实木地板与天花板
const manilaFloorMat = new THREE.MeshLambertMaterial({ map: createManilaWoodFloorTex() });
const manilaFloor = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE * 3, CELL_SIZE * 3), manilaFloorMat);
manilaFloor.rotation.x = -Math.PI / 2;
manilaFloor.position.set(MANILA_C * CELL_SIZE, 0.015, MANILA_R * CELL_SIZE);

const manilaCeilMat = new THREE.MeshLambertMaterial({
  color: 0xe6dcc5,
  emissive: 0x6b6048,
  emissiveIntensity: 0.45
});
const manilaCeil = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE * 3, CELL_SIZE * 3), manilaCeilMat);
manilaCeil.rotation.x = Math.PI / 2;
manilaCeil.position.set(MANILA_C * CELL_SIZE, WALL_HEIGHT - 0.01, MANILA_R * CELL_SIZE);

// 还原原图坐标：红木圆桌偏房间左下方
const MANILA_TABLE_X = MANILA_C * CELL_SIZE - 1.6;
const MANILA_TABLE_Z = MANILA_R * CELL_SIZE + 1.5;

const redWoodMat = new THREE.MeshLambertMaterial({ color: 0x8b1e16 });
const darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x5c120d });

const deskTop = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.08, 24), redWoodMat);
deskTop.position.set(MANILA_TABLE_X, 0.82, MANILA_TABLE_Z);
const deskPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.80, 14), darkWoodMat);
deskPillar.position.set(MANILA_TABLE_X, 0.40, MANILA_TABLE_Z);
const deskBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.06, 16), darkWoodMat);
deskBase.position.set(MANILA_TABLE_X, 0.03, MANILA_TABLE_Z);

// 端正摆放的红木椅子（放大 1.35 倍，比例更真实）
function createUprightChair(x, z, rotY) {
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), redWoodMat);
  seat.position.y = 0.46;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.06), redWoodMat);
  back.position.set(0, 0.74, -0.20);
  const cLegGeo = new THREE.BoxGeometry(0.05, 0.46, 0.05);
  const l1 = new THREE.Mesh(cLegGeo, darkWoodMat); l1.position.set(-0.18, 0.23, -0.18);
  const l2 = new THREE.Mesh(cLegGeo, darkWoodMat); l2.position.set( 0.18, 0.23, -0.18);
  const l3 = new THREE.Mesh(cLegGeo, darkWoodMat); l3.position.set(-0.18, 0.23,  0.18);
  const l4 = new THREE.Mesh(cLegGeo, darkWoodMat); l4.position.set( 0.18, 0.23,  0.18);
  chair.add(seat, back, l1, l2, l3, l4);
  chair.position.set(x, 0, z);
  chair.rotation.y = rotY;
  chair.scale.set(1.35, 1.35, 1.35);
  return chair;
}

const chairNorth = createUprightChair(MANILA_TABLE_X, MANILA_TABLE_Z - 1.35, 0);
const chairEast  = createUprightChair(MANILA_TABLE_X + 1.35, MANILA_TABLE_Z, -Math.PI / 2);

const docMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
const megDocMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 0.50), docMat);
megDocMesh.position.set(MANILA_TABLE_X - 0.18, 0.87, MANILA_TABLE_Z + 0.12);
megDocMesh.rotation.y = 0.25;

// 2. 维基原图同款温暖通透漫射点光源
const manilaLight = new THREE.PointLight(0xfff4d4, 2.3, 22, 0.9);
manilaLight.position.set(MANILA_C * CELL_SIZE, 2.75, MANILA_R * CELL_SIZE);

// 3. 嵌入式正方形吸顶灯板
const manilaLampMat = new THREE.MeshBasicMaterial({ color: 0xfffdf5 });
const manilaLampPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), manilaLampMat);
manilaLampPanel.position.set(MANILA_C * CELL_SIZE, WALL_HEIGHT - 0.02, MANILA_R * CELL_SIZE);
manilaLampPanel.rotation.x = Math.PI / 2;

// 4. 贴合灯板的四向柔和羽化漫射光晕（彻底消除生硬圆锥斜边）
const mGlowCanvas = document.createElement('canvas');
mGlowCanvas.width = 128; mGlowCanvas.height = 128;
const mGlowCtx = mGlowCanvas.getContext('2d');
const mGlowGrad = mGlowCtx.createRadialGradient(64, 64, 10, 64, 64, 64);
mGlowGrad.addColorStop(0.0, 'rgba(255, 250, 230, 0.55)');
mGlowGrad.addColorStop(0.45, 'rgba(255, 245, 210, 0.22)');
mGlowGrad.addColorStop(1.0, 'rgba(255, 240, 195, 0.0)');
mGlowCtx.fillStyle = mGlowGrad;
mGlowCtx.fillRect(0, 0, 128, 128);

const manilaTyndallBeam = new THREE.Mesh(
  new THREE.PlaneGeometry(4.2, 4.2),
  new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(mGlowCanvas),
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  })
);
manilaTyndallBeam.rotation.x = Math.PI / 2;
manilaTyndallBeam.position.set(MANILA_C * CELL_SIZE, WALL_HEIGHT - 0.025, MANILA_R * CELL_SIZE);

manilaGroup.add(
  wallWest, wallEast, wallNorth, wallSouth, manilaFloor, manilaCeil,
  deskTop, deskPillar, deskBase, chairNorth, chairEast,
  megDocMesh, manilaLight, manilaLampPanel, manilaTyndallBeam
);
scene.add(manilaGroup);



let inManilaRoom = false;
let canReadMegDoc = false;
let isNearManilaDoor = false;
let showDoorPrompt = false;
const interactRaycaster = new THREE.Raycaster();
const screenCenter = new THREE.Vector2(0, 0);
const interactPromptEl = document.getElementById('interact-prompt');
let megDocRead = false;
let isReadingDoc = false;

function isInsideManilaRoom(x, z) {
  if (currentLevel !== 0) return false;
  const c = Math.round(x / CELL_SIZE);
  const r = Math.round(z / CELL_SIZE);
  const inCol = Math.max(c, MANILA_C - 1) === c && Math.min(c, MANILA_C + 1) === c;
  const inRow = Math.max(r, MANILA_R - 1) === r && Math.min(r, MANILA_R + 1) === r;
  return inCol && inRow;
}

function openMegDocument() {
  isReadingDoc = true;
  if (document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  document.getElementById('meg-doc-screen').style.display = 'flex';
}

const closeMegBtn = document.getElementById('close-meg-btn');
if (closeMegBtn) {
  closeMegBtn.addEventListener('click', () => {
    document.getElementById('meg-doc-screen').style.display = 'none';
    isReadingDoc = false;
    if (!megDocRead) {
      megDocRead = true;
      sanity = Math.min(100, sanity + 30);
      updateSanityUI();
      playBeep(660, 0.2, 0.12);
      showToast('已阅读 M.E.G. 档案！理智值恢复 +30 SAN');
    }
    if (renderer.domElement.requestPointerLock) {
      try { renderer.domElement.requestPointerLock(); } catch (e) {}
    }
  });
}
