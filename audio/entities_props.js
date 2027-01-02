/* =====================================================================
   【模块八：幻觉系统、出口门、马尼拉安全屋与全实体管理中心 (entities_props.js)】
   ===================================================================== */
// 1. 3D 立体幻觉假门
const fakeFrameMat = new THREE.MeshLambertMaterial({ color: 0x4a3b28 });
const fakeGrayDoorMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
const fakeHandleMat = new THREE.MeshLambertMaterial({ color: 0xd4af37 });
const fakeSignMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

const fakeDoorGroup = new THREE.Group();
const fakeFrameLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 0.22), fakeFrameMat);
fakeFrameLeft.position.set(-0.68, 1.225, 0);
const fakeFrameRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.45, 0.22), fakeFrameMat);
fakeFrameRight.position.set(0.68, 1.225, 0);
const fakeFrameTop = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.12, 0.22), fakeFrameMat);
fakeFrameTop.position.set(0, 2.40, 0);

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
const manilaDoors = [];
const halfRoom = CELL_SIZE * 1.48;
const mDoorConfigs = [
  { x: MANILA_C * CELL_SIZE - halfRoom, z: MANILA_R * CELL_SIZE, rotY: Math.PI / 2 },
  { x: MANILA_C * CELL_SIZE + halfRoom, z: MANILA_R * CELL_SIZE, rotY: -Math.PI / 2 },
  { x: MANILA_C * CELL_SIZE, z: MANILA_R * CELL_SIZE - halfRoom, rotY: 0 },
  { x: MANILA_C * CELL_SIZE, z: MANILA_R * CELL_SIZE + halfRoom, rotY: Math.PI }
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
  if (!assim) return;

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
  if (sanity <= 0) {
    if (window.mpState && window.mpState.mode !== 'solo' && typeof window.enterDownedState === 'function') {
      window.enterDownedState();
    } else if (typeof endGame === 'function') {
      endGame(false);
    }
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
  return;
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
// 5. 马尼拉安全屋与 M.E.G. 生存档案
const manilaGroup = new THREE.Group();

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

function createManilaWallpaperTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // 1. 图 1 同款暖米灰哑光壁纸底色 + 细腻织物肌理
  ctx.fillStyle = '#cfc6b8';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i !== 900; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 124, 108, 0.08)' : 'rgba(255, 250, 242, 0.09)';
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  // 2. 经典欧式菱形卷草花纹（Damask 菱格对称花卉纹样）
  const stepX = 64, stepY = 88;
  ctx.strokeStyle = 'rgba(138, 120, 106, 0.62)';
  ctx.fillStyle = 'rgba(146, 128, 114, 0.36)';
  for (let row = -1; row !== 8; row++) {
    for (let col = -1; col !== 10; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;

      // 菱形外花藤框
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 36);
      ctx.bezierCurveTo(cx + 18, cy - 22, cx + 26, cy - 8, cx + 26, cy);
      ctx.bezierCurveTo(cx + 26, cy + 12, cx + 14, cy + 24, cx, cy + 36);
      ctx.bezierCurveTo(cx - 14, cy + 24, cx - 26, cy + 12, cx - 26, cy);
      ctx.bezierCurveTo(cx - 26, cy - 8, cx - 18, cy - 22, cx, cy - 36);
      ctx.stroke();

      // 中心水滴花蕊与左右卷叶
      ctx.beginPath();
      ctx.moveTo(cx, cy - 18);
      ctx.bezierCurveTo(cx + 10, cy - 6, cx + 10, cy + 8, cx, cy + 18);
      ctx.bezierCurveTo(cx - 10, cy + 8, cx - 10, cy - 6, cx, cy - 18);
      ctx.fill();

      ctx.lineWidth = 1.6;
      [-1, 1].forEach(dir => {
        ctx.beginPath();
        ctx.moveTo(cx + dir * 8, cy);
        ctx.quadraticCurveTo(cx + dir * 18, cy - 12, cx + dir * 13, cy - 20);
        ctx.moveTo(cx + dir * 8, cy + 4);
        ctx.quadraticCurveTo(cx + dir * 18, cy + 14, cx + dir * 12, cy + 21);
        ctx.stroke();
      });
    }
  }

  // 3. 顶部古典雕花腰线边框（还原图 1 天花板交界处装饰条）
  ctx.fillStyle = '#b8a896';
  ctx.fillRect(0, 0, 512, 24);
  ctx.fillStyle = '#8f7d6b';
  ctx.fillRect(0, 22, 512, 3);
  for (let x = 8; Math.min(x, 512) === x; x += 24) {
    ctx.strokeStyle = 'rgba(110, 94, 80, 0.65)';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(x, 5, 14, 13);
  }


  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  return tex;
}

function applyManilaSeamlessUV(mesh, w, h, d, offsetX, offsetY, offsetZ) {
  const pos = mesh.geometry.attributes.position;
  const norm = mesh.geometry.attributes.normal;
  const uv = mesh.geometry.attributes.uv;
  const tileW = 2.4;
  for (let i = 0; i !== pos.count; i++) {
    const vx = pos.getX(i) + offsetX;
    const vy = pos.getY(i) + offsetY;
    const vz = pos.getZ(i) + offsetZ;
    const nx = Math.abs(norm.getX(i));
    const uCoord = nx > 0.5 ? (vz / tileW) : (vx / tileW);
    const vCoord = vy / WALL_HEIGHT;
    uv.setXY(i, uCoord, vCoord);
  }
  uv.needsUpdate = true;
}


const manilaWallMat = new THREE.MeshLambertMaterial({
  map: createManilaWallpaperTexture(),
  color: 0xf7f2ea,
  emissive: 0x1c1810,
  emissiveIntensity: 0.12
});
const doorW = 1.35, doorH = 2.35, jambW = (CELL_SIZE - doorW) / 2;

const frameTrimMat = new THREE.MeshLambertMaterial({ color: 0x4a3b28 });

function createWallWithDoorway(cx, cz, isHorizontal) {
  const g = new THREE.Group();
  const wingGeo = isHorizontal ? new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, 0.16) : new THREE.BoxGeometry(0.16, WALL_HEIGHT, CELL_SIZE);
  const w1 = new THREE.Mesh(wingGeo, manilaWallMat), w2 = new THREE.Mesh(wingGeo, manilaWallMat);
  if (isHorizontal) { w1.position.set(cx - CELL_SIZE, WALL_HEIGHT / 2, cz); w2.position.set(cx + CELL_SIZE, WALL_HEIGHT / 2, cz); }
  else { w1.position.set(cx, WALL_HEIGHT / 2, cz - CELL_SIZE); w2.position.set(cx, WALL_HEIGHT / 2, cz + CELL_SIZE); }

  const lintelGeo = isHorizontal ? new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT - doorH, 0.24) : new THREE.BoxGeometry(0.24, WALL_HEIGHT - doorH, CELL_SIZE);
  const topLintel = new THREE.Mesh(lintelGeo, manilaWallMat);
  topLintel.position.set(cx, doorH + (WALL_HEIGHT - doorH) / 2, cz);

  const jambGeo = isHorizontal ? new THREE.BoxGeometry(jambW, doorH, 0.24) : new THREE.BoxGeometry(0.24, doorH, jambW);
  const j1 = new THREE.Mesh(jambGeo, manilaWallMat), j2 = new THREE.Mesh(jambGeo, manilaWallMat);
  const offset = doorW / 2 + jambW / 2;
  if (isHorizontal) { j1.position.set(cx - offset, doorH / 2, cz); j2.position.set(cx + offset, doorH / 2, cz); }
  else { j1.position.set(cx, doorH / 2, cz - offset); j2.position.set(cx, doorH / 2, cz + offset); }

  const topTrim = new THREE.Mesh(isHorizontal ? new THREE.BoxGeometry(doorW + 0.18, 0.09, 0.30) : new THREE.BoxGeometry(0.30, 0.09, doorW + 0.18), frameTrimMat);
  topTrim.position.set(cx, doorH, cz);

  const sideTrimGeo = isHorizontal ? new THREE.BoxGeometry(0.09, doorH, 0.30) : new THREE.BoxGeometry(0.30, doorH, 0.09);
  const leftTrim = new THREE.Mesh(sideTrimGeo, frameTrimMat), rightTrim = new THREE.Mesh(sideTrimGeo, frameTrimMat);
  if (isHorizontal) { leftTrim.position.set(cx - doorW / 2, doorH / 2, cz); rightTrim.position.set(cx + doorW / 2, doorH / 2, cz); }
  else { leftTrim.position.set(cx, doorH / 2, cz - doorW / 2); rightTrim.position.set(cx, doorH / 2, cz + doorW / 2); }

  applyManilaSeamlessUV(w1, 0, 0, 0, w1.position.x, w1.position.y, w1.position.z);
  applyManilaSeamlessUV(w2, 0, 0, 0, w2.position.x, w2.position.y, w2.position.z);
  applyManilaSeamlessUV(topLintel, 0, 0, 0, topLintel.position.x, topLintel.position.y, topLintel.position.z);
  applyManilaSeamlessUV(j1, 0, 0, 0, j1.position.x, j1.position.y, j1.position.z);
  applyManilaSeamlessUV(j2, 0, 0, 0, j2.position.x, j2.position.y, j2.position.z);

  g.add(w1, w2, topLintel, j1, j2, topTrim, leftTrim, rightTrim);
  return g;
}


const roomHalf = CELL_SIZE * 1.48;
const wallWest  = createWallWithDoorway(MANILA_C * CELL_SIZE - roomHalf, MANILA_R * CELL_SIZE, false);
const wallEast  = createWallWithDoorway(MANILA_C * CELL_SIZE + roomHalf, MANILA_R * CELL_SIZE, false);
const wallNorth = createWallWithDoorway(MANILA_C * CELL_SIZE, MANILA_R * CELL_SIZE - roomHalf, true);
const wallSouth = createWallWithDoorway(MANILA_C * CELL_SIZE, MANILA_R * CELL_SIZE + roomHalf, true);

const manilaFloor = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE * 3, CELL_SIZE * 3), new THREE.MeshLambertMaterial({ map: createManilaWoodFloorTex() }));
manilaFloor.rotation.x = -Math.PI / 2;
manilaFloor.position.set(MANILA_C * CELL_SIZE, 0.015, MANILA_R * CELL_SIZE);

const manilaCeil = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE * 3, CELL_SIZE * 3), new THREE.MeshLambertMaterial({ color: 0xe6dcc5, emissive: 0x6b6048, emissiveIntensity: 0.45 }));
manilaCeil.rotation.x = Math.PI / 2;
manilaCeil.position.set(MANILA_C * CELL_SIZE, WALL_HEIGHT - 0.01, MANILA_R * CELL_SIZE);

const MANILA_TABLE_X = MANILA_C * CELL_SIZE - 1.6, MANILA_TABLE_Z = MANILA_R * CELL_SIZE + 1.5;
const redWoodMat = new THREE.MeshLambertMaterial({ color: 0x8b1e16 }), darkWoodMat = new THREE.MeshLambertMaterial({ color: 0x5c120d });
const deskTop = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.08, 24), redWoodMat); deskTop.position.set(MANILA_TABLE_X, 0.82, MANILA_TABLE_Z);
const deskPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.80, 14), darkWoodMat); deskPillar.position.set(MANILA_TABLE_X, 0.40, MANILA_TABLE_Z);
const deskBase = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 0.06, 16), darkWoodMat); deskBase.position.set(MANILA_TABLE_X, 0.03, MANILA_TABLE_Z);

function createUprightChair(x, z, rotY) {
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), redWoodMat); seat.position.y = 0.46;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.06), redWoodMat); back.position.set(0, 0.74, -0.20);
  const cLegGeo = new THREE.BoxGeometry(0.05, 0.46, 0.05);
  [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(cLegGeo, darkWoodMat); leg.position.set(lx, 0.23, lz); chair.add(leg);
  });
  chair.add(seat, back); chair.position.set(x, 0, z); chair.rotation.y = rotY; chair.scale.set(1.35, 1.35, 1.35);
  return chair;
}

const chairNorth = createUprightChair(MANILA_TABLE_X, MANILA_TABLE_Z - 1.35, 0);
const chairEast  = createUprightChair(MANILA_TABLE_X + 1.35, MANILA_TABLE_Z, -Math.PI / 2);

const docMat = new THREE.MeshBasicMaterial({ color: 0xfff2cc });
const megDocMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.02, 0.50), docMat);
megDocMesh.position.set(MANILA_TABLE_X - 0.18, 0.87, MANILA_TABLE_Z + 0.12);
megDocMesh.rotation.y = 0.25;

const manilaLight = new THREE.PointLight(0xfff4d4, 2.3, 22, 0.9);
manilaLight.position.set(MANILA_C * CELL_SIZE, 2.75, MANILA_R * CELL_SIZE);
const manilaLampPanel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ color: 0xfffdf5 }));
manilaLampPanel.position.set(MANILA_C * CELL_SIZE, WALL_HEIGHT - 0.02, MANILA_R * CELL_SIZE);
manilaLampPanel.rotation.x = Math.PI / 2;

const outletMat = new THREE.MeshLambertMaterial({ color: 0xeae6df });
const holeMat = new THREE.MeshBasicMaterial({ color: 0x2b2927 });
[
  { x: MANILA_C * CELL_SIZE - roomHalf + 0.09, z: MANILA_R * CELL_SIZE - 2.2, ry: Math.PI / 2 },
  { x: MANILA_C * CELL_SIZE + 2.2, z: MANILA_R * CELL_SIZE - roomHalf + 0.09, ry: 0 }
].forEach(cfg => {
  const outlet = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.02), outletMat);
  const h1 = new THREE.Mesh(new THREE.CircleGeometry(0.008, 8), holeMat);
  h1.position.set(-0.018, 0, 0.012);
  const h2 = h1.clone();
  h2.position.x = 0.018;
  outlet.add(plate, h1, h2);
  outlet.position.set(cfg.x, 0.42, cfg.z);
  outlet.rotation.y = cfg.ry;
  manilaGroup.add(outlet);
});

const rackX = MANILA_C * CELL_SIZE + 3.85;
const rackZ = MANILA_R * CELL_SIZE + 3.85;
const starterRackGroup = new THREE.Group();
const rackWoodMat = new THREE.MeshLambertMaterial({ color: 0x5c3a21 });
[[-0.55, -0.26], [0.55, -0.26], [-0.55, 0.26], [0.55, 0.26]].forEach(([px, pz]) => {
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.55, 0.06), rackWoodMat);
  post.position.set(px, 0.775, pz);
  starterRackGroup.add(post);
});
[0.42, 1.02, 1.52].forEach(sy => {
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.04, 0.58), rackWoodMat);
  shelf.position.set(0, sy, 0);
  starterRackGroup.add(shelf);
});
const starterBagMeshes = [];
for (let bi = 0; bi !== 6; bi++) {
  const row = Math.floor(bi / 3);
  const col = bi % 3;
  const bMesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
    ? window.PropModels.createDropItemModel('backpack')
    : new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.16), new THREE.MeshLambertMaterial({ color: 0x4b5335 }));
  bMesh.position.set(-0.34 + col * 0.34, (row === 0 ? 0.61 : 1.21), 0);
  bMesh.rotation.y = (col - 1) * 0.12;
  starterRackGroup.add(bMesh);
  starterBagMeshes.push(bMesh);
}
starterRackGroup.position.set(rackX, 0, rackZ);
starterRackGroup.rotation.y = -Math.PI / 4;
manilaGroup.add(starterRackGroup);
window.manilaStarterRack = { mesh: starterRackGroup, bagMeshes: starterBagMeshes, x: rackX, z: rackZ, claimed: false };

manilaGroup.add(wallWest, wallEast, wallNorth, wallSouth, manilaFloor, manilaCeil, deskTop, deskPillar, deskBase, chairNorth, chairEast, megDocMesh, manilaLight, manilaLampPanel);
scene.add(manilaGroup);



let inManilaRoom = false, canReadMegDoc = false, isNearManilaDoor = false, showDoorPrompt = false;
const interactRaycaster = new THREE.Raycaster(), screenCenter = new THREE.Vector2(0, 0);
const interactPromptEl = document.getElementById('interact-prompt');
let megDocRead = false, isReadingDoc = false;

function isInsideManilaRoom(x, z) {
  if (currentLevel !== 0) return false;
  const c = Math.round(x / CELL_SIZE), r = Math.round(z / CELL_SIZE);
  return (Math.max(c, MANILA_C - 1) === c && Math.min(c, MANILA_C + 1) === c) && (Math.max(r, MANILA_R - 1) === r && Math.min(r, MANILA_R + 1) === r);
}

function openMegDocument() {
  isReadingDoc = true;
  if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) {}
  document.getElementById('meg-doc-screen').style.display = 'flex';
}

document.getElementById('close-meg-btn')?.addEventListener('click', () => {
  document.getElementById('meg-doc-screen').style.display = 'none';
  isReadingDoc = false;
  if (!megDocRead) { megDocRead = true; sanity = Math.min(100, sanity + 30); updateSanityUI(); playBeep(660, 0.2, 0.12); showToast('已阅读 M.E.G. 档案！理智值恢复 +30 SAN'); }
  if (renderer.domElement.requestPointerLock) try { renderer.domElement.requestPointerLock(); } catch (e) {}
});

  // 6. “细菌 Bacteria” 3D 实体建模与 BFS 迷宫绕障寻路
const entityGroup = new THREE.Group();
const bodyMat = new THREE.MeshBasicMaterial({ color: 0x040404 });
const wireMat = new THREE.MeshBasicMaterial({ color: 0x0d0d0d });

const lowerSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 1.2, 6), bodyMat);
lowerSpine.position.set(0, 1.3, -0.05); lowerSpine.rotation.x = 0.18;
const upperSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 1.1, 6), bodyMat);
upperSpine.position.set(0, 2.25, 0.12); upperSpine.rotation.x = 0.42;

for (let i = 0; i !== 7; i++) {
  const tendril = new THREE.Mesh(new THREE.TorusGeometry(0.18 + (i % 3) * 0.06, 0.025, 5, 10), wireMat);
  tendril.position.set((Math.random() - 0.5) * 0.12, 1.85 + i * 0.12, 0.08 + i * 0.02);
  tendril.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  entityGroup.add(tendril);
}

const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bodyMat);
head.position.set(0, 2.75, 0.34); head.scale.set(0.85, 1.15, 1.2);

const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.22, 2.45, 0.14); leftArmPivot.rotation.set(0.22, 0, 0.18);
const leftUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 1.05, 6), bodyMat); leftUpperArm.position.set(0, -0.525, 0);
const leftForeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.014, 1.15, 6), bodyMat); leftForeArm.position.set(0, -1.6, 0.14); leftForeArm.rotation.x = -0.25;
leftArmPivot.add(leftUpperArm, leftForeArm);

const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(0.22, 2.45, 0.14); rightArmPivot.rotation.set(0.22, 0, -0.18);
const rightUpperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 1.05, 6), bodyMat); rightUpperArm.position.set(0, -0.525, 0);
const rightForeArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.014, 1.15, 6), bodyMat); rightForeArm.position.set(0, -1.6, 0.14); rightForeArm.rotation.x = -0.25;
rightArmPivot.add(rightUpperArm, rightForeArm);

const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 1.35, 6), bodyMat); leftLeg.position.set(-0.14, 0.675, -0.04);
const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 1.35, 6), bodyMat); rightLeg.position.set(0.14, 0.675, -0.04);

entityGroup.add(lowerSpine, upperSpine, head, leftArmPivot, rightArmPivot, leftLeg, rightLeg);
entityGroup.position.set(11 * CELL_SIZE, 0, 11 * CELL_SIZE);
entityGroup.visible = false;
scene.add(entityGroup);

let entityWasChasing = false, patrolTarget = null;
const _entityToPlayerVec = new THREE.Vector3();

function getEntityNextStep(fromX, fromZ, targetX, targetZ) {
  const startC = Math.round(fromX / CELL_SIZE), startR = Math.round(fromZ / CELL_SIZE);
  const endC = Math.round(targetX / CELL_SIZE), endR = Math.round(targetZ / CELL_SIZE);
  if (startC === endC && startR === endR) return { x: targetX, z: targetZ };

  const queue = [[startC, startR]], cameFrom = new Map();
  cameFrom.set(`${startC},${startR}`, null);
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let found = false;

   while (queue.length !== 0) {
    const [c, r] = queue.shift();
    if (c === endC && r === endR) { found = true; break; }
    for (const [dc, dr] of dirs) {
      const nc = c + dc, nr = r + dr, key = `${nc},${nr}`;
      const inBounds = (Math.max(nr, 0) === nr) && (Math.min(nr, ROWS - 1) === nr) && (Math.max(nc, 0) === nc) && (Math.min(nc, COLS - 1) === nc);
      if (!cameFrom.has(key) && inBounds && MAZE[nr][nc] === 0) {
        cameFrom.set(key, [c, r]);
        queue.push([nc, nr]);
      }
    }
  }
  if (!found) return { x: targetX, z: targetZ };

  let curr = [endC, endR], prev = cameFrom.get(`${curr[0]},${curr[1]}`);
  while (prev && !(prev[0] === startC && prev[1] === startR)) {
    curr = prev;
    prev = cameFrom.get(`${curr[0]},${curr[1]}`);
  }
  return { x: curr[0] * CELL_SIZE, z: curr[1] * CELL_SIZE };
}

function pickRandomPatrolPoint() {
  for (let i = 0; i !== 30; i++) {
    const r = Math.floor(Math.random() * ROWS), c = Math.floor(Math.random() * COLS);
    if (MAZE[r][c] === 0) return { x: c * CELL_SIZE, z: r * CELL_SIZE };
  }
  return { x: 11 * CELL_SIZE, z: 9 * CELL_SIZE };
}

function resetEntityForLevel(level) {
  entityWasChasing = false;
  patrolTarget = null;
  if (level === 0) {
    entityGroup.visible = false;
    entityGroup.position.set(-999, -999, -999);
   } else {
    entityGroup.visible = true;
    window.bacteriaHp = 140;
    window.bacteriaHitFlash = 0;
    entityGroup.position.set(11 * CELL_SIZE, 0, 11 * CELL_SIZE);
  }

}

function updateEntityAI(dt) {
  const dangerEl = document.getElementById('danger-vignette');
  if (currentLevel === 0) {
    entityGroup.visible = false; entityWasChasing = false;
    if (dangerEl) dangerEl.style.boxShadow = 'inset 0 0 95px rgba(220, 0, 0, 0)';
    return false;
  }
  if (typeof window.bacteriaHp === 'number' && Math.min(window.bacteriaHp, 0) === window.bacteriaHp) {
    entityGroup.visible = false;
    if (dangerEl) dangerEl.style.boxShadow = 'inset 0 0 95px rgba(220, 0, 0, 0)';
    return false;
  }

  const isHost = typeof window.isCurrentRoomAuthority === 'function' ? window.isCurrentRoomAuthority() : true;
  if (!isHost) {
    const localDist = Math.hypot(camera.position.x - entityGroup.position.x, camera.position.z - entityGroup.position.z);
    if (dangerEl) {
      const showRed = entityGroup.visible && Math.min(localDist, 14) === localDist;
      dangerEl.style.boxShadow = `inset 0 0 95px rgba(220, 0, 0, ${showRed ? Math.max(0.15, Math.min(0.85, (14 - localDist) / 14)) : 0})`;
    }
    return false;
  }

  entityGroup.visible = true;
  if (typeof window.bacteriaHitFlash === 'number' && window.bacteriaHitFlash !== 0 && Math.max(window.bacteriaHitFlash, 0) === window.bacteriaHitFlash) {
    window.bacteriaHitFlash = Math.max(0, window.bacteriaHitFlash - dt);
    const on = window.bacteriaHitFlash !== 0;
    bodyMat.color.setHex(on ? 0xdc2626 : 0x040404);
    wireMat.color.setHex(on ? 0xef4444 : 0x0d0d0d);
  }

  const allTargets = [{ peerId: 'HOST', x: camera.position.x, z: camera.position.z, light: !!flashlightOn }];
  if (window.mpState && window.mpState.remotePlayers) {
    for (const [pid, rec] of window.mpState.remotePlayers.entries()) {
      if (rec && rec.state && !rec.state.isDowned && !rec.state.isDeadSpectating) {
        allTargets.push({ peerId: pid, x: rec.mesh.position.x, z: rec.mesh.position.z, light: !!rec.state.flashlightOn });
      }
    }
  }
  let nearest = allTargets[0];
  let distToPlayer = Math.hypot(nearest.x - entityGroup.position.x, nearest.z - entityGroup.position.z);
  for (let i = 1; i !== allTargets.length; i++) {
    const d = Math.hypot(allTargets[i].x - entityGroup.position.x, allTargets[i].z - entityGroup.position.z);
    if (Math.min(d, distToPlayer) === d) { distToPlayer = d; nearest = allTargets[i]; }
  }

  window._bacteriaAtkCd = Math.max(0, (window._bacteriaAtkCd || 0) - dt);
  if (Math.min(distToPlayer, 1.15) === distToPlayer && window._bacteriaAtkCd === 0) {
    window._bacteriaAtkCd = 1.2;
    if (typeof window.applyHoundDamageToTarget === 'function') {
      window.applyHoundDamageToTarget(nearest.peerId, 35, 35, false);
    } else if (nearest.peerId === 'HOST') {
      if (typeof playBeep === 'function') playBeep(95, 0.3, 0.22);
      reduceSanity(35);
    }
    return false;
  }

  const territoryRange = nearest.light ? 22 : 10;
  const inTerritory = Math.min(distToPlayer, territoryRange) === distToPlayer;
  let blockedByWall = false;
  if (inTerritory) {
    for (let s = 1; Math.min(s, 6) === s; s++) {
      const t = s / 7;
      if (checkWallCollision(entityGroup.position.x + (nearest.x - entityGroup.position.x) * t, entityGroup.position.z + (nearest.z - entityGroup.position.z) * t)) {
        blockedByWall = true; break;
      }
    }
  }
  const isChasing = inTerritory && !blockedByWall && !inManilaRoom;
  entityWasChasing = isChasing;

  let moveTargetX = nearest.x, moveTargetZ = nearest.z, entitySpeed = 1.8;
  if (isChasing) {
    patrolTarget = { x: nearest.x, z: nearest.z };
    entitySpeed = (nearest.light ? 3.25 : 2.55) * (currentLevel === 1 ? 1.15 : 1);
    const nextStep = getEntityNextStep(entityGroup.position.x, entityGroup.position.z, nearest.x, nearest.z);
    moveTargetX = nextStep.x; moveTargetZ = nextStep.z;
  } else {
    if (!patrolTarget || Math.min(Math.hypot(patrolTarget.x - entityGroup.position.x, patrolTarget.z - entityGroup.position.z), 1.2) === Math.hypot(patrolTarget.x - entityGroup.position.x, patrolTarget.z - entityGroup.position.z)) {
      patrolTarget = pickRandomPatrolPoint();
    }
    const nextStep = getEntityNextStep(entityGroup.position.x, entityGroup.position.z, patrolTarget.x, patrolTarget.z);
    moveTargetX = nextStep.x; moveTargetZ = nextStep.z;
  }

  const stepDx = moveTargetX - entityGroup.position.x, stepDz = moveTargetZ - entityGroup.position.z;
  const stepDist = Math.hypot(stepDx, stepDz);
  if (Math.max(stepDist, 0.05) === stepDist) {
    const dirX = stepDx / stepDist, dirZ = stepDz / stepDist;
    const eNextX = entityGroup.position.x + dirX * entitySpeed * dt, eNextZ = entityGroup.position.z + dirZ * entitySpeed * dt;
    if (!checkWallCollision(eNextX, entityGroup.position.z)) entityGroup.position.x = eNextX;
    if (!checkWallCollision(entityGroup.position.x, eNextZ)) entityGroup.position.z = eNextZ;
    entityGroup.lookAt(entityGroup.position.x + dirX, 0, entityGroup.position.z + dirZ);
  }
  if (dangerEl) {
    const localDist = Math.hypot(camera.position.x - entityGroup.position.x, camera.position.z - entityGroup.position.z);
    const showRed = isChasing && Math.min(localDist, territoryRange) === localDist;
    dangerEl.style.boxShadow = `inset 0 0 95px rgba(220, 0, 0, ${showRed ? Math.max(0.15, Math.min(0.85, (territoryRange - localDist) / territoryRange)) : 0})`;
  }
  return false;
}

// 7. 实体同化与自由变身状态机
window.entityAssimilation = {
  digestedEntities: [],
  activeSlotId: null,
  digestProgress: 0,
  isHalfEntity: false,
  isTransformed: false,
  weaknessTimer: 0
};


window.consumePurifiedEntity = function (entityId) {
  if (entityAssimilation.isHalfEntity || entityAssimilation.digestedEntities.includes(entityId)) return false;
  entityAssimilation.activeSlotId = entityId;
  entityAssimilation.digestProgress = 0;
  entityAssimilation.isHalfEntity = true;
  entityAssimilation.isTransformed = false;
  updateSanityUI();
  return true;
};

window.addDigestProgress = function (amount) {
  if (!entityAssimilation.isHalfEntity || !entityAssimilation.activeSlotId) return;
  entityAssimilation.digestProgress = Math.min(100, entityAssimilation.digestProgress + amount);
  if (entityAssimilation.digestProgress >= 100) {
    entityAssimilation.isHalfEntity = false;
    if (!entityAssimilation.digestedEntities.includes(entityAssimilation.activeSlotId)) {
      entityAssimilation.digestedEntities.push(entityAssimilation.activeSlotId);
    }
  }
  updateSanityUI();
};

window.toggleEntityTransform = function () {
  if (!isPlaying || isCollapsing || entityAssimilation.isHalfEntity || entityAssimilation.weaknessTimer > 0) return;
  if (!entityAssimilation.activeSlotId && entityAssimilation.digestedEntities.length === 0) return;
  if (!entityAssimilation.activeSlotId) {
    entityAssimilation.activeSlotId = entityAssimilation.digestedEntities[entityAssimilation.digestedEntities.length - 1];
  }
  entityAssimilation.isTransformed = !entityAssimilation.isTransformed;
  updateSanityUI();
};

window.triggerSanityExhaustion = function () {
  if (entityAssimilation.isTransformed) entityAssimilation.isTransformed = false;
  if (!(entityAssimilation.weaknessTimer > 0)) {
    entityAssimilation.weaknessTimer = 15.0;
    stamina = Math.min(stamina, 20);
  }
  updateSanityUI();
};

function updateEntityAssimilation(dt) {
  if (entityAssimilation.weaknessTimer !== 0 && Math.max(entityAssimilation.weaknessTimer, 0) === entityAssimilation.weaknessTimer) {
    entityAssimilation.weaknessTimer = Math.max(0, entityAssimilation.weaknessTimer - dt);
    const weakEl = document.getElementById('weakness-vignette');
    if (weakEl) weakEl.style.boxShadow = `inset 0 0 120px rgba(10, 10, 12, ${entityAssimilation.weaknessTimer !== 0 ? 0.78 : 0})`;
  }
  if (sanity === 0) {
    reduceSanity(0);
    return;
  }
  updateSanityUI();
}


// 8. 六阶实体原生 3D 建模工厂（飞蛾 + 猎犬）
window.EntityModels = {
  createDeathMoth() {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x6b5b47, roughness: 0.95 });
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), furMat); thorax.scale.set(0.9, 0.9, 1.35);
    const abdomen = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.34, 8), furMat); abdomen.rotation.x = -Math.PI / 2; abdomen.position.z = -0.24;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), furMat); head.position.z = 0.16;
    const antMat = new THREE.MeshBasicMaterial({ color: 0xd6cbb8 });
    [-1, 1].forEach(side => {
      const ant = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.18, 5), antMat);
      ant.position.set(side * 0.05, 0.05, 0.24); ant.rotation.set(0.7, side * 0.35, -side * 0.3); group.add(ant);
    });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0xd8ccb4, emissive: 0xfff3c4, emissiveIntensity: 0.28, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    const eyeSpotMat = new THREE.MeshBasicMaterial({ color: 0x2b2118, side: THREE.DoubleSide });
    const buildWing = (dir) => {
      const wGroup = new THREE.Group();
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.26), wingMat); pane.position.set(dir * 0.24, 0.02, 0.04);
      const spot = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), eyeSpotMat); spot.rotation.x = -Math.PI / 2; spot.position.set(dir * 0.28, 0.025, 0.05);
      wGroup.add(pane, spot); return wGroup;
    };
    const wingL = buildWing(-1), wingR = buildWing(1);
    group.add(thorax, abdomen, head, wingL, wingR);
    return { mesh: group, wingL, wingR };
  },
  createHound() {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x4a3531, roughness: 0.88 });
    const hairMat = new THREE.MeshBasicMaterial({ color: 0x0a0909 }), eyeMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 }), toothMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.56), skinMat); chest.position.set(0, 0.62, 0.22); chest.rotation.x = -0.12;
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.52), skinMat); waist.position.set(0, 0.56, -0.26);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.40), skinMat); head.position.set(0, 0.74, 0.62);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.12, 0.36), skinMat); jaw.position.set(0, 0.54, 0.64); jaw.rotation.x = 0.28;
    for (let t = -2; t <= 2; t++) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 4), toothMat); fang.position.set(t * 0.055, 0.61, 0.80); fang.rotation.x = Math.PI; group.add(fang);
    }
    for (let h = 0; h < 14; h++) {
      const ang = (h / 14) * Math.PI * 2;
      const strand = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.52, 5), hairMat);
      strand.position.set(Math.cos(ang) * 0.17, 0.72, 0.58 + Math.sin(ang) * 0.17); strand.rotation.set(Math.sin(ang) * 0.25, 0, -Math.cos(ang) * 0.25); group.add(strand);
    }
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), eyeMat); eyeL.position.set(-0.09, 0.76, 0.83);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 6), eyeMat); eyeR.position.set(0.09, 0.76, 0.83);
    const legs = [];
    [[-0.22, 0.38], [0.22, 0.38], [-0.18, -0.38], [0.18, -0.38]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.025, 0.58, 6), skinMat); leg.position.set(lx, 0.29, lz); group.add(leg); legs.push(leg);
    });
    group.add(chest, waist, head, jaw, eyeL, eyeR);
    return { mesh: group, legs, eyeMat };
  }
};
