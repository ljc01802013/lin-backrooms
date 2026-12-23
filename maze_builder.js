/* =====================================================================
   【模块七：二维数组迷宫建模与 InstancedMesh 高性能批量渲染】
   ===================================================================== */
const CELL_SIZE = 4;
const WALL_HEIGHT = 3.8;
const ROWS = 25;
const COLS = 25;
const MAZE = Array.from({ length: ROWS }, () => Array(COLS).fill(1));

  // 生成宽敞的后室 Level 0 空间（基础连通 + 随机大开间 + 稀疏隔断墙 + 柱子与窥视缝）
// 生成宽敞的后室 Level 0 空间（基础连通 + 随机大开间 + 稀疏隔断墙 + 柱子与窥视缝）
function generateRandomLevel0Maze() {
    if (typeof window.setMazeSeed === 'function' && !window.activeSaveSlotId && window.mpState && window.mpState.mode === 'solo') {
    window.setMazeSeed(Math.floor(100000 + Math.random() * 900000));
  }
  const rand = typeof window.seededRandom === 'function' ? window.seededRandom : Math.random;

  for (let r = 0; r !== ROWS; r++) {
    for (let c = 0; c !== COLS; c++) {
      MAZE[r][c] = 1;
    }
  }

  function carve(r, c) {
    MAZE[r][c] = 0;
    const dirs = [
      { dr: -2, dc: 0 },
      { dr: 2, dc: 0 },
      { dr: 0, dc: -2 },
      { dr: 0, dc: 2 }
    ];
    for (let i = dirs.length - 1; i !== 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = dirs[i];
      dirs[i] = dirs[j];
      dirs[j] = tmp;
    }
    for (const d of dirs) {
      const nr = r + d.dr;
      const nc = c + d.dc;
      const inBounds = Math.max(nr, 1) === nr && Math.min(nr, ROWS - 2) === nr && Math.max(nc, 1) === nc && Math.min(nc, COLS - 2) === nc;
      if (inBounds && MAZE[nr][nc] === 1) {
        MAZE[r + d.dr / 2][c + d.dc / 2] = 0;
        carve(nr, nc);
      }
    }
  }
  carve(1, 1);

  for (let r = 2; r !== 5; r++) {
    for (let c = 2; c !== 5; c++) {
      MAZE[r].splice(c, 1, 0);
    }
  }

  for (let roomIdx = 0; roomIdx !== 14; roomIdx++) {
    const roomH = 2 + Math.floor(rand() * 2);
    const roomW = 2 + Math.floor(rand() * 3);
    const startR = 1 + Math.floor(rand() * (ROWS - roomH - 2));
    const startC = 1 + Math.floor(rand() * (COLS - roomW - 2));
    for (let r = startR; r !== startR + roomH; r++) {
      for (let c = startC; c !== startC + roomW; c++) {
        MAZE[r].splice(c, 1, 0);
      }
    }
  }

  for (let k = 0; k !== 65; k++) {
    const rr = 2 + Math.floor(rand() * (ROWS - 4));
    const cc = 2 + Math.floor(rand() * (COLS - 4));
    MAZE[rr].splice(cc, 1, 0);
  }

  // 重建右下角马尼拉安全屋（外围空旷 + 东西南北 4 个门洞）
  for (let r = 17; r <= 23; r++) {
    for (let c = 17; c <= 23; c++) {
      MAZE[r][c] = 0;
    }
  }

  MAZE[20].splice(17, 2, 0, 0);
  MAZE[23].splice(22, 2, 0, 0);

  // 随机点缀 2 号方柱
  for (let r = 2; r < ROWS - 2; r++) {
    for (let c = 2; c < COLS - 2; c++) {
      const inManila = (r >= 18 && r <= 22 && c >= 18 && c <= 22);
      const nearSpawn = Math.hypot(c - 4, r - 4) < 3.5;
      if (!inManila && !nearSpawn && MAZE[r][c] === 0) {
        if (MAZE[r - 1][c] === 0 && MAZE[r + 1][c] === 0 && MAZE[r][c - 1] === 0 && MAZE[r][c + 1] === 0) {
          if (rand() < 0.18) MAZE[r][c] = 2;
        }
      }
    }
  }

  // 随机生成 3 号窥视细缝（任意两个间隔 >= 6 格）
  const placedSlits = [];
  const MIN_SLIT_DIST = 6;
  for (let r = 2; r < ROWS - 2; r++) {
    for (let c = 2; c < COLS - 2; c++) {
      const inManila = (r >= 18 && r <= 22 && c >= 18 && c <= 22);
      if (inManila || MAZE[r][c] !== 1) continue;
      if (placedSlits.some(pos => Math.hypot(r - pos.r, c - pos.c) < MIN_SLIT_DIST)) continue;

      const verticalPass = (MAZE[r - 1][c] === 0 && MAZE[r + 1][c] === 0 && MAZE[r][c - 1] === 1 && MAZE[r][c + 1] === 1);
      const horizontalPass = (MAZE[r][c - 1] === 0 && MAZE[r][c + 1] === 0 && MAZE[r - 1][c] === 1 && MAZE[r + 1][c] === 1);

      if ((verticalPass || horizontalPass) && rand() < 0.25) {
        MAZE[r][c] = 3;
        placedSlits.push({ r, c });
      }
    }
  }
}

generateRandomLevel0Maze();
const MAZE_LEVEL0 = MAZE.map(row => [...row]);

// Level 1 专属布局：宜居地带（左上安全基地 + 中央巨柱混凝土主仓 + 右下货运隔间区）
const MAZE_LEVEL1 = [
  "1111111111111111111111111",
  "1000010000000000010000001",
  "1000010200200200010111101",
  "1000000000000000000100001",
  "1000010200200200030101111",
  "1101110000000000010000001",
  "1000000200200200011101101",
  "1011100000000000000001001",
  "1010000200200200011101011",
  "1010111000000000010000001",
  "1000100002002000010111101",
  "1110101110000000000100001",
  "1000001000020020010101101",
  "1011111011100000010001001",
  "1000000010000200011111011",
  "1111011010111000000000001",
  "1000010000100002011101101",
  "1011110111101110010001001",
  "1000000100001000010111011",
  "1011011101101011110000001",
  "1010000001000000000111101",
  "1010111111011111010100001",
  "1000100000010000010001101",
  "1000000000000000000000001",
  "1111111111111111111111111"
].map(row => row.split('').map(Number));


const worldWidth = COLS * CELL_SIZE;
const worldDepth = ROWS * CELL_SIZE;


const floorMat = new THREE.MeshPhongMaterial({ map: createCarpetTexture(), shininess: 0, emissive: 0x3b3319 });
const LIT_CELLS = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(worldWidth, worldDepth, 32, 32), floorMat);



floorMesh.rotation.x = -Math.PI / 2;
floorMesh.position.set(worldWidth / 2 - CELL_SIZE / 2, 0, worldDepth / 2 - CELL_SIZE / 2);
scene.add(floorMesh);
floorMesh.receiveShadow = true;

const ceilMat = new THREE.MeshStandardMaterial({
  map: createCeilingTexture(), // 保留你原本的天花板贴图函数名
  color: 0xfff4d4,             // 提亮底色反光率，与墙壁受光亮度对齐
  roughness: 0.65,             // 提高斜射光线漫反射效率
  metalness: 0.0
});


const ceilMesh = new THREE.Mesh(new THREE.PlaneGeometry(worldWidth, worldDepth), ceilMat);
ceilMesh.rotation.x = Math.PI / 2;
ceilMesh.position.set(worldWidth / 2 - CELL_SIZE / 2, WALL_HEIGHT, worldDepth / 2 - CELL_SIZE / 2);
function createWallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 1. 泛黄陈旧底色与纵向暗纹条
  ctx.fillStyle = '#a99a5a';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(155, 136, 58, 0.28)';
  for (let i = 0; i < 16; i++) {
    ctx.fillRect(i * 16, 0, 7, 256);
  }

  // 2. 经典后室几何菱形暗纹
  ctx.strokeStyle = 'rgba(130, 112, 42, 0.45)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * 32 + (row % 2 === 0 ? 16 : 0);
      const cy = row * 32 + 16;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 9, cy);
      ctx.lineTo(cx, cy + 9);
      ctx.lineTo(cx - 9, cy);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // 3. 潮湿水渍斑块与细微杂点
  for (let i = 0; i < 8; i++) {
    const sx =Math.random() * 256;
    const sy =Math.random() * 220;
    const sr = 12 + Math.random() * 22;
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    grad.addColorStop(0, 'rgba(110, 92, 34, 0.22)');
    grad.addColorStop(1, 'rgba(110, 92, 34, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 300; i++) {
    ctx.fillStyle = 'rgba(90, 75, 25, 0.16)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // 4. 复古腰线与深褐踢脚线
  ctx.fillStyle = '#9e883c';
  ctx.fillRect(0, 178, 256, 6);
  ctx.fillStyle = '#5c4b22';
  ctx.fillRect(0, 238, 256, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

function createCeilingTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  // 1. 柔和淡米黄石膏板底色（告别暗沉黑格子）
  ctx.fillStyle = '#dcd4b8';
  ctx.fillRect(0, 0, 256, 256);

  // 2. 极细腻的浅灰拼接缝（不再是粗黑线）
  ctx.strokeStyle = 'rgba(130, 122, 102, 0.38)';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(ROWS * 2, COLS * 2);
  return tex;
}



function createCornerShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0.0, 'rgba(12, 10, 6, 0.55)');
  grad.addColorStop(0.45, 'rgba(12, 10, 6, 0.22)');
  grad.addColorStop(1.0, 'rgba(12, 10, 6, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

scene.add(ceilMesh);

const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
const wallMat = new THREE.MeshLambertMaterial({ map: createWallTexture() });
const wallInstanced = new THREE.InstancedMesh(wallGeo, wallMat, ROWS * COLS * 2);
scene.add(wallInstanced);
wallInstanced.castShadow = true;
wallInstanced.receiveShadow = true;


const pillarGeo = new THREE.BoxGeometry(CELL_SIZE * 0.35, WALL_HEIGHT, CELL_SIZE * 0.35);
const pillarInstanced = new THREE.InstancedMesh(pillarGeo, wallMat, ROWS * COLS);
pillarInstanced.visible = false;

const shadowDecalGeo = new THREE.PlaneGeometry(1, 1);
const shadowDecalMat = new THREE.MeshBasicMaterial({ map: createCornerShadowTexture(), transparent: true, depthWrite: false });
const shadowDecalInstanced = new THREE.InstancedMesh(shadowDecalGeo, shadowDecalMat, ROWS * COLS * 4);
shadowDecalInstanced.visible = false;


const dummy = new THREE.Object3D();

// === 冷白日光灯板、地上光晕贴图与若有若无全羽化空气光束 ===
function createFloorGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(250, 253, 255, 0.34)');
  grad.addColorStop(0.55, 'rgba(240, 246, 255, 0.14)');
  grad.addColorStop(1.0, 'rgba(230, 240, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const floorGlowGeo = new THREE.PlaneGeometry(CELL_SIZE * 2.1, CELL_SIZE * 2.1);
const floorGlowMat = new THREE.MeshBasicMaterial({
  map: createFloorGlowTexture(),
  color: 0xffffff,
  transparent: true,
  depthWrite: false,
  fog: true,
  opacity: 0.72,
  blending: THREE.AdditiveBlending
});
const floorGlowInstanced = new THREE.InstancedMesh(floorGlowGeo, floorGlowMat, ROWS * COLS);
floorGlowInstanced.setColorAt(0, new THREE.Color(1, 1, 1));
scene.add(floorGlowInstanced);

// 1. 冷白自发光荧光灯板贴图（灯芯纯白刺眼 + 外圈冷白微光晕染）
function createEmissivePanelTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);

  const glow = ctx.createRadialGradient(32, 32, 8, 32, 32, 32);
  glow.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  glow.addColorStop(0.45, 'rgba(235, 245, 255, 0.45)');
  glow.addColorStop(1.0, 'rgba(220, 235, 255, 0.0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(16, 16, 32, 32);
  return new THREE.CanvasTexture(c);
}

// 1. 真实物理自发光荧光灯板材质
const lightPanelGeo = new THREE.PlaneGeometry(1.75, 1.75);
const lightPanelMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xfff8e6,      // 真实冷白微暖荧光灯自发光
  emissiveIntensity: 2.2,  // 高自发光强度
  roughness: 0.2,
  metalness: 0.1
});
const panelInstanced = new THREE.InstancedMesh(lightPanelGeo, lightPanelMat, ROWS * COLS);
panelInstanced.setColorAt(0, new THREE.Color(1, 1, 1));
scene.add(panelInstanced);

// 2. 轻量级动态点光源池（全图永远只存在 4 盏真实 PointLight，跟随视野前方最近的 4 盏灯移动，零性能负担！）
const DYNAMIC_LIGHT_POOL_SIZE = 4;
const dynamicPointLights = [];
for (let i = 0; i < DYNAMIC_LIGHT_POOL_SIZE; i++) {
  const pl = new THREE.PointLight(0xfff5d6, 0, 11, 1.6);
  scene.add(pl);
  dynamicPointLights.push(pl);
}


// 2. 若有若无全向羽化冷白空气光束（四边完全透明消散，仔细看才能察觉）
function createLightConeTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  ctx.save();
  ctx.translate(64, 54);
  ctx.scale(0.85, 1.15);
  const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 56);
  grad.addColorStop(0.0, 'rgba(245, 250, 255, 0.10)');
  grad.addColorStop(0.45, 'rgba(235, 242, 255, 0.04)');
  grad.addColorStop(0.80, 'rgba(225, 235, 255, 0.01)');
  grad.addColorStop(1.0, 'rgba(225, 235, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-75, -75, 150, 150);
  ctx.restore();

  return new THREE.CanvasTexture(c);
}

const lightConeGeo = new THREE.CylinderGeometry(0.95, 2.40, WALL_HEIGHT - 0.06, 36, 1, true);
const lightConeMat = new THREE.MeshBasicMaterial({
  map: createLightConeTexture(),
  transparent: true,
  depthWrite: false,
  fog: true,
  side: THREE.FrontSide,
  blending: THREE.AdditiveBlending
});
const lightConeInstanced = new THREE.InstancedMesh(lightConeGeo, lightConeMat, ROWS * COLS);
lightConeInstanced.setColorAt(0, new THREE.Color(1, 1, 1));
scene.add(lightConeInstanced);
// === Level 0 墙面切出（No-clip）扭曲裂隙贴图（仅贴在单面墙皮上，不闪整块墙） ===
function createNoclipDecalTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 96;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; // 保持锐利像素颗粒感，一眼就能看出来
  tex.minFilter = THREE.NearestFilter;

  // 挂载刷新方法：每帧生成高对比电视雪花噪点
  tex.updateStaticNoise = () => {
    const img = ctx.createImageData(c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.random() > 0.5 ? 255 : 0; // 纯黑白高对比雪花
      // 偶尔掺杂一点青红信号错位条纹，更醒目
      const glitch = Math.random() < 0.08;
      d[i] = glitch ? 255 : v;
      d[i + 1] = glitch ? 40 : v;
      d[i + 2] = glitch ? 220 : v;
      d[i + 3] = 235; // 高不透明度，绝不发虚
    }
    ctx.putImageData(img, 0, 0);
    tex.needsUpdate = true;
  };
  tex.updateStaticNoise();
  return tex;
}

// === Level 0 多切出点（No-clip）扭曲裂隙贴图池（同时支持最多 5 个独立切出点） ===
const NOCLIP_POOL_SIZE = 5;
const noclipWallPool = [];
const noclipBaseTex = createNoclipDecalTexture();

for (let i = 0; i < NOCLIP_POOL_SIZE; i++) {
  const mat = new THREE.MeshBasicMaterial({
    map: noclipBaseTex,
    transparent: true,
    opacity: 0.0,
    depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(CELL_SIZE, WALL_HEIGHT), mat);
  mesh.visible = false;
  scene.add(mesh);
  noclipWallPool.push({
    mesh,
    mat,
    active: false,
    spawnTime: 0,
    lifeMs: 0, // 每个切出点独立存在时间（毫秒）
    phaseOffset: Math.random() * 10
  });
}
