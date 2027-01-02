/* =====================================================================
   【模块十：关卡主题切换、状态重置与主渲染循环（精简重构版）】
   ===================================================================== */
const _cellTint = new THREE.Color();
const _frustum = new THREE.Frustum();
const _projScreenMatrix = new THREE.Matrix4();
const _lightSphere = new THREE.Sphere(new THREE.Vector3(), 1.5);
let currentLevel = 0;
let levelStartTime = 0;

// === “切出（No-clip）”虚空坠落撕裂转场系统 ===
let isNoclipping = false;
let noclipProgress = 0;

function playNoclipGlitchAudio() {
  if (typeof audioCtx === 'undefined' || !audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;

    const osc1 = audioCtx.createOscillator();
    const g1 = audioCtx.createGain();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(520, t);
    osc1.frequency.exponentialRampToValueAtTime(55, t + 1.4);
    g1.gain.setValueAtTime(0.28, t);
    g1.gain.exponentialRampToValueAtTime(0.001, t + 1.45);
    osc1.connect(g1);
    g1.connect(audioCtx.destination);
    osc1.start(t);
    osc1.stop(t + 1.5);

    const dur = 1.6;
    const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = audioCtx.createBufferSource();
    noise.buffer = buf;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(140, t + dur);
    filter.Q.setValueAtTime(2.5, t);

    const g2 = audioCtx.createGain();
    g2.gain.setValueAtTime(0.01, t);
    g2.gain.linearRampToValueAtTime(0.35, t + 0.4);
    g2.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(g2);
    g2.connect(audioCtx.destination);
    noise.start(t);
  } catch (e) {}
}

function triggerNoclipTransition() {
  if (isNoclipping) return;
  isNoclipping = true;
  noclipProgress = 0;
  if (typeof noclipWallPool !== 'undefined') {
    noclipWallPool.forEach(s => { s.active = false; s.mesh.visible = false; });
  }
  playNoclipGlitchAudio();
}

var PILLAR_SCALE = 0.35;

function applyLevelTheme(level) {
  currentLevel = level;
  const hudTitle = document.querySelector('#hud .hud-box div:first-child');
  if (hudTitle) hudTitle.innerText = `REC ● LEVEL ${level}`;

  if (level === 0) {
    if (!scene.background) scene.background = new THREE.Color(0x0c0b08);
    else scene.background.setHex(0x0c0b08);
    scene.fog = new THREE.Fog(0x0c0b08, 10, 35);
    ambientLight.color.setHex(0xf5eccd);
    ambientLight.intensity = 0.16;
    if (typeof hemiLight !== 'undefined') {
      hemiLight.color.setHex(0xfff8de);
      hemiLight.groundColor.setHex(0xd8cca6);
      hemiLight.intensity = 0.22;
    }
    lightPanelMat.color.setHex(0xfff6d6);
    wallMat.map = createWallpaperTexture();
    wallMat.color.setHex(0xfff2c2);
    floorMat.map = createCarpetTexture();
    floorMat.color.setHex(0xe8d9a8);
    floorMat.emissive.setHex(0x1a160a);
  } else {
    if (!scene.background) scene.background = new THREE.Color(0x06080c);
    else scene.background.setHex(0x06080c);
    scene.fog = new THREE.Fog(0x06080c, 8, 28);
    ambientLight.color.setHex(0x778899);
    ambientLight.intensity = 0.28;
    if (typeof hemiLight !== 'undefined') {
      hemiLight.color.setHex(0xb8d4ff);
      hemiLight.groundColor.setHex(0x2a3340);
      hemiLight.intensity = 0.32;
    }
    lightPanelMat.color.setHex(0x99bbdd);
    wallMat.map = createLevel1WallTexture();
    wallMat.color.setHex(0xffffff);
    floorMat.map = createLevel1FloorTexture();
    floorMat.color.setHex(0xffffff);
    floorMat.emissive.setHex(0x121820);
  }

  wallMat.needsUpdate = true;
  floorMat.needsUpdate = true;
}

window.mazeLightNodes = [];

window.rebuildStreamedChunksAround = function (level, centerCx, centerCz, force = false) {
  const cur = window.currentCenterChunk || { cx: 0, cz: 0, level: -1 };
  if (!force && cur.level === level && cur.cx === centerCx && cur.cz === centerCz) return;
  window.currentCenterChunk = { cx: centerCx, cz: centerCz, level };
  window.mazeLightNodes = [];

  const cs = typeof CHUNK_SIZE !== 'undefined' ? CHUNK_SIZE : 16;
  const rad = typeof ACTIVE_CHUNK_RADIUS !== 'undefined' ? ACTIVE_CHUNK_RADIUS : 1;
  const minGc = (centerCx - rad) * cs;
  const maxGc = (centerCx + rad + 1) * cs;
  const minGr = (centerCz - rad) * cs;
  const maxGr = (centerCz + rad + 1) * cs;

  if (window.chunkMeshCache) {
    for (const m of window.chunkMeshCache.values()) m.visible = false;
  }
  if (typeof window.buildChunkWallMesh === 'function') {
    for (let dz = -rad; Math.min(dz, rad) === dz; dz++) {
      for (let dx = -rad; Math.min(dx, rad) === dx; dx++) {
        const cMesh = window.buildChunkWallMesh(level, centerCx + dx, centerCz + dz);
        if (cMesh) cMesh.visible = true;
      }
    }
  }

  let pIdx = 0, fgIdx = 0, lcIdx = 0;
  const maxP = ROWS * COLS;

  for (let r = minGr; r !== maxGr; r++) {
    for (let c = minGc; c !== maxGc; c++) {
      const cell = window.getWorldCellAt(c, r);
      const wx = c * CELL_SIZE;
      const wz = r * CELL_SIZE;

      if (cell === 0) {

            const inManilaZone = (level === 0) &&
          Math.max(c, 19) === c && Math.min(c, 21) === c &&
          Math.max(r, 19) === r && Math.min(r, 21) === r;
        const isGridLight = ((((c + r) % 2) + 2) % 2 === 0) && ((((c * 3 + r * 5) % 3) + 3) % 3 !== 0);

        if (!inManilaZone && isGridLight && Math.min(pIdx + 1, maxP) === pIdx + 1) {


          dummy.position.set(wx, WALL_HEIGHT - 0.01, wz);
          dummy.rotation.set(Math.PI / 2, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          panelInstanced.setMatrixAt(pIdx, dummy.matrix);
          window.mazeLightNodes.push({ x: wx, z: wz, idx: pIdx });
          panelInstanced.setColorAt(pIdx, _cellTint.setRGB(1, 1, 1));
          pIdx++;

          dummy.position.set(wx, 0.012, wz);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          floorGlowInstanced.setMatrixAt(fgIdx, dummy.matrix);
          floorGlowInstanced.setColorAt(fgIdx, _cellTint.setRGB(1, 1, 1));
          fgIdx++;

          if (typeof lightConeInstanced !== 'undefined') {
            dummy.position.set(wx, WALL_HEIGHT * 0.5, wz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            lightConeInstanced.setMatrixAt(lcIdx, dummy.matrix);
            lightConeInstanced.setColorAt(lcIdx, _cellTint.setRGB(1, 1, 1));
            lcIdx++;
          }
        }
      }
    }
  }

  panelInstanced.count = pIdx;

  panelInstanced.instanceMatrix.needsUpdate = true;
  if (panelInstanced.instanceColor) panelInstanced.instanceColor.needsUpdate = true;
  if (panelInstanced.geometry && panelInstanced.geometry.computeBoundingSphere) {
    panelInstanced.geometry.computeBoundingSphere();
  }

  floorGlowInstanced.count = fgIdx;
  floorGlowInstanced.instanceMatrix.needsUpdate = true;
  if (floorGlowInstanced.instanceColor) floorGlowInstanced.instanceColor.needsUpdate = true;

  if (typeof lightConeInstanced !== 'undefined') {
    lightConeInstanced.count = lcIdx;
    lightConeInstanced.instanceMatrix.needsUpdate = true;
    if (lightConeInstanced.instanceColor) lightConeInstanced.instanceColor.needsUpdate = true;
  }

  const chunkSpanPx = cs * CELL_SIZE;
  const centerWorldX = (centerCx + 0.5) * chunkSpanPx;
  const centerWorldZ = (centerCz + 0.5) * chunkSpanPx;
  if (typeof floorMesh !== 'undefined') floorMesh.position.set(centerWorldX, 0, centerWorldZ);
  if (typeof ceilMesh !== 'undefined') ceilMesh.position.set(centerWorldX, WALL_HEIGHT, centerWorldZ);
  if (typeof window.syncSupplyCratesForChunks === 'function') {
    window.syncSupplyCratesForChunks(level, centerCx, centerCz);
  }
};


function loadMazeLayout(level) {
  if (window.worldChunksCache) window.worldChunksCache.clear();
  if (window.chunkMeshCache) {
    for (const m of window.chunkMeshCache.values()) {
      scene.remove(m);
      if (m.geometry) m.geometry.dispose();
    }
    window.chunkMeshCache.clear();
  }
  window.rebuildStreamedChunksAround(level, 0, 0, true);


    if (level === 0) {
    if (typeof exitDoorGroup !== 'undefined' && exitDoorGroup) exitDoorGroup.visible = false;
    if (typeof exitGlow !== 'undefined' && exitGlow) exitGlow.visible = false;

    const wallCandidates = [];
    for (let r = -12; r !== 28; r++) {
      for (let c = -12; c !== 28; c++) {
        if (window.getWorldCellAt(c, r) === 1) {
          const upC = window.getWorldCellAt(c, r - 1);
          const dnC = window.getWorldCellAt(c, r + 1);
          const ltC = window.getWorldCellAt(c - 1, r);
          const rtC = window.getWorldCellAt(c + 1, r);
          const isWallN = upC === 1 || upC === 3;
          const isWallS = dnC === 1 || dnC === 3;
          const isWallW = ltC === 1 || ltC === 3;
          const isWallE = rtC === 1 || rtC === 3;
          const isStraightLR = (isWallW || isWallE) && !isWallN && !isWallS && (upC === 0 || dnC === 0);
          const isStraightNS = (isWallN || isWallS) && !isWallW && !isWallE && (ltC === 0 || rtC === 0);
          const notManila = !(Math.max(r, 17) === r && Math.min(r, 23) === r && Math.max(c, 17) === c && Math.min(c, 23) === c);
          if ((isStraightLR || isStraightNS) && notManila) wallCandidates.push({ r, c });
        }
      }
    }

    window.allNoclipWallCandidates = wallCandidates;
    if (typeof noclipWallPool !== 'undefined') {
      noclipWallPool.forEach(slot => { slot.active = false; slot.mesh.visible = false; });
    }
  } else {
    if (typeof exitDoorGroup !== 'undefined' && exitDoorGroup) exitDoorGroup.visible = false;
    if (typeof exitGlow !== 'undefined' && exitGlow) exitGlow.visible = false;
    window.allNoclipWallCandidates = [];
    if (typeof noclipWallPool !== 'undefined') {
      noclipWallPool.forEach(slot => { slot.active = false; slot.mesh.visible = false; });
    }
  }


  if (typeof manilaDoors !== 'undefined') {
    manilaDoors.forEach(d => {
      d.open = false;
      d.angle = 0;
      d.hinge.rotation.y = 0;
      d.root.visible = (level === 0);
    });
  }
  if (typeof syncManilaRoomLight === 'function') syncManilaRoomLight(level);
}

const worldPickups = [];

function spawnManilaLoot(centerX, centerZ) {
  worldPickups.forEach(p => scene.remove(p.mesh));
  worldPickups.length = 0;
}


function resetGame() {
  spawnManilaLoot(MANILA_TABLE_X, MANILA_TABLE_Z);

  if (spawnInManilaTest && currentLevel === 0) {
    camera.position.set((MANILA_C - 0.6) * CELL_SIZE, 1.65, (MANILA_R + 0.6) * CELL_SIZE);
    yaw = -Math.PI * 0.75;
  } else if (currentLevel === 1) {
    camera.position.set(1 * CELL_SIZE, 1.65, 1 * CELL_SIZE);
    yaw = Math.PI;
  } else {
    camera.position.set(4 * CELL_SIZE, 1.65, 4 * CELL_SIZE);
    yaw = -Math.PI / 4;
  }

  pitch = 0;
  window.MAX_STAMINA = 100;
  stamina = window.MAX_STAMINA;
  collectedTapes = 0;
  exitDoorOpened = false;
  flashlightOn = false;
  flashlight.intensity = 0;

   if (typeof playerGear !== 'undefined') {
    if (window.__freshNewSave) {
      playerGear.hands = [null, null];
      playerGear.pockets = [null, null, null, null];
      playerGear.bag = [];
      equippedBackpack = null;
      window.__freshNewSave = false;
    }
    if (typeof syncHotbarAndPocketsUI === 'function') syncHotbarAndPocketsUI();
  }

  if (typeof pathDots !== 'undefined') {
    pathDots.forEach(d => d.visible = false);
  }

  doorOpenAngle = 0;
  doorHingeGroup.rotation.y = 0;
  exitSignMat.color.setHex(0xff3333);
  exitGlow.color.setHex(0xff2222);

  const dangerEl = document.getElementById('danger-vignette');
  if (dangerEl) dangerEl.style.boxShadow = 'inset 0 0 95px rgba(220, 0, 0, 0)';

  purpleScreenTimer = 0;
  const purpleResetEl = document.getElementById('purple-vignette');
  if (purpleResetEl) purpleResetEl.style.boxShadow = 'inset 0 0 115px rgba(155, 30, 255, 0)';

  sanity = 100;
  thirst = 100;
  hunger = 100;
  isCollapsing = false;
  isNoclipping = false;
  noclipProgress = 0;
  camera.fov = 72;
  camera.updateProjectionMatrix();
  renderer.domElement.style.filter = 'none';
  renderer.domElement.style.transform = 'none';

  collapseProgress = 0;
  updateSanityUI();

  const topLid = document.getElementById('eyelid-top');
  const botLid = document.getElementById('eyelid-bottom');
  if (topLid) topLid.style.height = '0%';
  if (botLid) botLid.style.height = '0%';

  if (typeof resetEntityForLevel === 'function') resetEntityForLevel(currentLevel);
  if (typeof window.initLevel1EntitiesAndBenches === 'function') window.initLevel1EntitiesAndBenches();
  levelStartTime = performance.now();
}

function startGame(targetLevel = 0, inManila = false) {
  if (!window.accountState || !window.accountState.loggedIn) {
    if (typeof window.showAuthModal === 'function') window.showAuthModal();
    return;
  }
  initAudio();
  spawnInManilaTest = inManila;
  loadMazeLayout(targetLevel);
  applyLevelTheme(targetLevel);
  resetGame();
  if (typeof window.loadPersonalData === 'function') window.loadPersonalData();

  document.getElementById('start-screen').style.display = 'none';
  document.getElementById('end-screen').style.display = 'none';
  const savesPanel = document.getElementById('lobby-saves-panel');
  if (savesPanel) {
    savesPanel.classList.remove('full-drawer-open');
    savesPanel.style.display = 'none';
  }
  const modePanel = document.getElementById('lobby-mode-panel');
  if (modePanel) modePanel.style.display = 'none';

  let loader = document.getElementById('enter-level-loader');
  if (!loader) {
    loader = document.createElement('div');
    loader.id = 'enter-level-loader';
    loader.style.cssText = 'position:fixed; inset:0; background:#050504; z-index:99999; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#ffd954; font-family:"Courier New",monospace; transition:opacity 0.45s ease;';
    document.body.appendChild(loader);
  }
  loader.style.opacity = '1';
  loader.style.display = 'flex';
  loader.innerHTML = `
    <div style="font-size:18px; font-weight:bold; letter-spacing:3px; margin-bottom:14px;">正在切入 LEVEL ${targetLevel} ...</div>
    <div style="width:240px; height:5px; background:#1c1b14; border:1px solid #8a7d3b; border-radius:3px; overflow:hidden;">
      <div id="enter-loader-bar" style="width:0%; height:100%; background:#ffd954; transition:width 0.75s ease-out;"></div>
    </div>
  `;
  requestAnimationFrame(() => {
    const bar = document.getElementById('enter-loader-bar');
    if (bar) bar.style.width = '100%';
  });
  setTimeout(() => {
    loader.style.opacity = '0';
    setTimeout(() => { loader.style.display = 'none'; }, 450);
  }, 800);

  isPlaying = true;
  if (renderer.domElement.requestPointerLock) {
    try { renderer.domElement.requestPointerLock(); } catch (e) {}
  }
  if (inManila) {
    showToast('测试传送：已直接出生在马尼拉安全屋！按 E 查看档案，推门即可出门');
  } else {
    showToast(targetLevel === 0 ? '已进入宽敞后室空间：寻找切出裂隙...' : '已进入 LEVEL 1 宜居地带！');
  }
}

function endGame(win) {
  isPlaying = false;
  if (typeof interactPromptEl !== 'undefined' && interactPromptEl) {
    interactPromptEl.style.display = 'none';
    interactPromptEl.dataset.lastHtml = '';
  }
  if (typeof toggleInventory === 'function' && typeof isInventoryOpen !== 'undefined' && isInventoryOpen) {
    toggleInventory(false);
  }
  if (document.exitPointerLock) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const titleEl = document.getElementById('end-title');
  const descEl = document.getElementById('end-desc');
  const statsEl = document.getElementById('end-stats');
  const nextBtn = document.getElementById('next-level-btn');

  const elapsedSec = ((performance.now() - levelStartTime) / 1000).toFixed(1);
  statsEl.innerText = `存活耗时：${elapsedSec} 秒 | 剩余体力：${Math.round(stamina)}%`;

  if (win) {
    titleEl.innerText = `REC ● 脱离成功：LEVEL ${currentLevel}`;
    titleEl.style.color = '#00ff66';
    if (currentLevel === 0) {
      descEl.innerText = '你穿过了异常边界，前方是阴冷的地下混凝土仓库...';
      nextBtn.style.display = 'inline-block';
    } else {
      descEl.innerText = '太强了！你成功穿越了 LEVEL 1 宜居地带的黑暗追踪！';
      nextBtn.style.display = 'none';
    }
    playBeep(660, 0.4, 0.15);
  } else {
    titleEl.innerText = `在 LEVEL ${currentLevel} 被实体吞噬`;
    titleEl.style.color = '#ff4444';
    descEl.innerText = '黑暗中的实体追上了你，再试一次吧。';
    nextBtn.style.display = 'none';
    playBeep(110, 0.6, 0.2);
  }
  document.getElementById('end-screen').style.display = 'flex';
}
document.getElementById('start-btn')?.addEventListener('click', () => startGame(0, false));
document.getElementById('test-manila-btn')?.addEventListener('click', () => startGame(0, true));
document.getElementById('direct-l1-btn')?.addEventListener('click', () => startGame(1));
document.getElementById('next-level-btn')?.addEventListener('click', () => startGame(1));
document.getElementById('restart-btn')?.addEventListener('click', () => startGame(currentLevel));

const forwardVec = new THREE.Vector3();
const rightVec = new THREE.Vector3();
const moveDir = new THREE.Vector3();

let lastTime = performance.now();

const pathDots = [];
const dotGeo = new THREE.SphereGeometry(0.14, 8, 8);
const dotMat = new THREE.MeshBasicMaterial({ color: 0x00ff66 });
for (let i = 0; i < 300; i++) {
  const dot = new THREE.Mesh(dotGeo, dotMat);
  dot.visible = false;
  scene.add(dot);
  pathDots.push(dot);
}

function playFootstepSound(isRunning) {
  if (typeof audioCtx === 'undefined' || !audioCtx) return;
  try {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const isL0 = (currentLevel === 0);
    const dur = isRunning ? (isL0 ? 0.11 : 0.08) : (isL0 ? 0.14 : 0.10);
    const bufSize = Math.floor(audioCtx.sampleRate * dur);
    const buffer = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * (isL0 ? 0.45 : 0.30)));
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isL0 ? 240 : 780, t);
    filter.Q.setValueAtTime(isL0 ? 1.4 : 0.8, t);

    const gain = audioCtx.createGain();
    const vol = isL0
      ? (isRunning ? 0.46 : 0.30)
      : (isRunning ? 0.24 : 0.14);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(t);

    const osc = audioCtx.createOscillator();
    const oscGain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isL0 ? 62 : 105, t);
    osc.frequency.exponentialRampToValueAtTime(isL0 ? 88 : 42, t + 0.08);
    oscGain.gain.setValueAtTime(
      isL0 ? (isRunning ? 0.36 : 0.24) : (isRunning ? 0.14 : 0.08),
      t
    );
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    osc.connect(oscGain);
    oscGain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.085);
  } catch (e) {}
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  updateFlashlightPhysics(now * 0.001, false);

  if (!isPlaying) {
    renderer.render(scene, camera);
    return;
  }

    if (typeof window.updateMultiplayerTick === 'function') {
    window.updateMultiplayerTick(dt);
  }

  if (typeof window.rebuildStreamedChunksAround === 'function' && typeof CHUNK_SIZE !== 'undefined') {
    const chunkSpan = CHUNK_SIZE * CELL_SIZE;
    const curCx = Math.floor(camera.position.x / chunkSpan);
    const curCz = Math.floor(camera.position.z / chunkSpan);
    window.rebuildStreamedChunksAround(currentLevel, curCx, curCz, false);
  }


  if (isNoclipping) {
    noclipProgress = Math.min(1, noclipProgress + dt / 1.85);
    const p = noclipProgress;

    camera.position.y = 1.65 - (p * p) * 24.0;
    camera.rotation.z = Math.sin(p * Math.PI * 5) * 0.35 * p;
    camera.rotation.x = pitch + p * 0.75;
    camera.fov = 72 + p * 46;
    camera.updateProjectionMatrix();

    const jitterX = (Math.random() - 0.5) * 28 * p;
    const jitterY = (Math.random() - 0.5) * 18 * p;
    const hue = Math.floor(p * 360);
    const contrast = 100 + Math.floor(p * 180);
    renderer.domElement.style.transform = `translate(${jitterX}px, ${jitterY}px) scale(${1 + p * 0.08})`;
    renderer.domElement.style.filter = `contrast(${contrast}%) hue-rotate(${hue}deg) ${Math.random() < 0.25 ? 'invert(0.85)' : ''}`;

    const topLid = document.getElementById('eyelid-top');
    const botLid = document.getElementById('eyelid-bottom');
    const lidVal = p > 0.55 ? ((p - 0.55) / 0.45) * 55 : 0;
    if (topLid) topLid.style.height = lidVal + '%';
    if (botLid) botLid.style.height = lidVal + '%';

    renderer.render(scene, camera);

    if (noclipProgress >= 1) {
      isNoclipping = false;
      renderer.domElement.style.filter = 'none';
      renderer.domElement.style.transform = 'none';
      camera.fov = 72;
      camera.updateProjectionMatrix();

      startGame(1, false);
      showToast('现实重构完成：你已切出至 LEVEL 1（宜居地带）');

      if (topLid) topLid.style.height = '55%';
      if (botLid) botLid.style.height = '55%';
      let wakeTimer = 0;
      const wakeInterval = setInterval(() => {
        wakeTimer += 0.05;
        const openPct = Math.max(0, 55 * (1 - wakeTimer / 1.2));
        if (topLid) topLid.style.height = openPct + '%';
        if (botLid) botLid.style.height = openPct + '%';
        if (wakeTimer >= 1.2) clearInterval(wakeInterval);
      }, 30);
    }
    return;
  }
  // === 100% 原版走路/冲刺手感 + 空格跳跃 + 按C下蹲 + 疾跑滑铲铲晕小型实体 ===
  if (!window.playerMovePhys) {
    window.playerMovePhys = {
      isCrouching: false,
      isSliding: false,
      slideTimer: 0,
      slideVx: 0,
      slideVz: 0,
      slideHitSet: new Set(),
      verticalOffset: 0,
      verticalVel: 0,
      currentEyeH: 1.65,
      lastMoveSpeed: 0
    };
  }
  const phys = window.playerMovePhys;

  window.triggerPlayerJump = function () {
    if (window.mpState && window.mpState.isDowned) return;
    if (phys.verticalOffset <= 0.05 && stamina >= 8) {
      phys.isCrouching = false;
      phys.isSliding = false;
      phys.slideTimer = 0;
      phys.verticalOffset = 0.001;
      phys.verticalVel = 5.4;
      stamina = Math.max(0, stamina - 5);
      if (typeof playBeep === 'function') playBeep(220, 0.06, 0.08);
    }
  };

  window.triggerPlayerCrouchOrSlide = function () {
    if (window.mpState && window.mpState.isDowned) return;
    if (phys.isSliding) return;
    if (phys.lastMoveSpeed > 4.6 && phys.verticalOffset <= 0.06 && stamina >= 12) {
      phys.isSliding = true;
      phys.isCrouching = true;
      phys.slideTimer = 0.68;
      const slideSpd = phys.lastMoveSpeed * 1.38; // 速度取决于当前移动速度
      phys.slideVx = -Math.sin(yaw) * slideSpd;
      phys.slideVz = -Math.cos(yaw) * slideSpd;
      phys.slideHitSet.clear();
      stamina = Math.max(0, stamina - 9);
      if (typeof playFootstepSound === 'function') playFootstepSound(true);
      if (typeof showToast === 'function') showToast('⚡ 战术滑铲！');
    } else {
      phys.isCrouching = !phys.isCrouching;
    }
  };

  camera.rotation.order = 'YXZ';
  camera.rotation.y = yaw;
  camera.rotation.x = pitch;

  let forwardInput = joyMoveY, strafeInput = joyMoveX;
  if (window.mpState && window.mpState.isDowned) {
    forwardInput *= 0.12;
    strafeInput *= 0.12;
  }
  if (keys['KeyW'] || keys['ArrowUp']) forwardInput += 1;
  if (keys['KeyS'] || keys['ArrowDown']) forwardInput -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) strafeInput += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) strafeInput -= 1;

  if (touchSprint && Math.min(stamina, 5) === stamina) {
    touchSprint = false;
    btnSprint.classList.remove('sprint-on');
    btnSprint.innerText = '冲刺';
  }

  const wantsSprint = (keys['ShiftLeft'] || keys['ShiftRight'] || touchSprint) && forwardInput > 0.05;
  if (wantsSprint && phys.isCrouching && !phys.isSliding) phys.isCrouching = false;

  let speed = phys.isCrouching ? 2.2 : 4.0;
  if (wantsSprint && !phys.isCrouching && stamina > 5) {
    speed = 6.9;
    stamina = Math.max(0, stamina - 9 * dt);
   } else {
    const maxStam = window.MAX_STAMINA || 100;
    stamina = Math.min(maxStam, stamina + 6.5 * dt);
  }

  const staminaBarEl = document.getElementById('stamina-bar');
  if (staminaBarEl) staminaBarEl.style.width = ((stamina / (window.MAX_STAMINA || 100)) * 100) + '%';

  document.getElementById('stamina-bar').style.width = stamina + '%';
  if (typeof updateEntityAssimilation === 'function') updateEntityAssimilation(dt);
  if (typeof entityAssimilation !== 'undefined') {
    if (entityAssimilation.weaknessTimer > 0) speed *= 0.55;
    else if (entityAssimilation.isTransformed) speed *= 1.45;
    else if (entityAssimilation.isHalfEntity) speed *= 1.15;
  }
  if (window.fusionTraits && window.fusionTraits.feralDash) speed *= 1.25;

  // 跳跃重力积分
  if (phys.verticalOffset > 0 || phys.verticalVel !== 0) {
    phys.verticalOffset += phys.verticalVel * dt;
    phys.verticalVel -= 15.5 * dt;
    if (phys.verticalOffset <= 0) {
      phys.verticalOffset = 0;
      phys.verticalVel = 0;
    }
  }

  // 滑铲推进与撞晕小型实体（猎犬）判定
  if (phys.isSliding) {
    phys.slideTimer -= dt;
    const decay = Math.max(0.35, phys.slideTimer / 0.68);
    const sx = camera.position.x + phys.slideVx * decay * dt;
    const sz = camera.position.z + phys.slideVz * decay * dt;
    if (!checkWallCollision(sx, camera.position.z)) camera.position.x = sx;
    if (!checkWallCollision(camera.position.x, sz)) camera.position.z = sz;

    // 检测滑铲路线上是否有小型实体（猎犬）-> 铲晕 0.5 秒 + 扣微量血量（10 HP）
    if (typeof window.getLevel1SmallEntities === 'function') {
      for (const ent of window.getLevel1SmallEntities()) {
        if (!phys.slideHitSet.has(ent) && Math.hypot(camera.position.x - ent.mesh.position.x, camera.position.z - ent.mesh.position.z) < 1.35) {
          phys.slideHitSet.add(ent);
          ent.stunTimer = Math.max(ent.stunTimer || 0, 0.5);
          ent.pounceTimer = 0;
          if (typeof window.damageLevel1Entity === 'function') window.damageLevel1Entity(ent, 10);
          if (typeof playBeep === 'function') playBeep(140, 0.14, 0.22);
          if (typeof showToast === 'function') showToast('💥 滑铲撞击！猎犬被铲晕 0.5 秒 (-10 HP)');
        }
      }
    }

    if (phys.slideTimer <= 0) {
      phys.isSliding = false;
      phys.isCrouching = true; // 滑铲结束保持蹲姿，再按 C 或 Shift 起身
    }
  } else {
    forwardVec.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    rightVec.set(Math.cos(yaw), 0, -Math.sin(yaw));
    moveDir.set(0, 0, 0).addScaledVector(forwardVec, forwardInput).addScaledVector(rightVec, strafeInput);

    if (moveDir.lengthSq() > 0) {
      moveDir.normalize();
      phys.lastMoveSpeed = speed;
      const nextX = camera.position.x + moveDir.x * speed * dt;
      const nextZ = camera.position.z + moveDir.z * speed * dt;
      if (!checkWallCollision(nextX, camera.position.z)) camera.position.x = nextX;
      if (!checkWallCollision(camera.position.x, nextZ)) camera.position.z = nextZ;

      if (!inManilaRoom) {
        const drainRate = wantsSprint ? 1.4 : 0.65;
        thirst = Math.max(0, thirst - dt * 0.42 * drainRate);
        hunger = Math.max(0, hunger - dt * 0.28 * drainRate);
        if (thirst === 0 || hunger === 0) { sanity = Math.max(0, sanity - dt * 1.2); }
        updateSanityUI();
      }

      const isGrounded = phys.verticalOffset <= 0.05;
      if (isGrounded) {
        const isRunning = speed > 4.0 && stamina > 3;
        const targetFreq = isRunning ? 16 : 8;
        const targetAmp = isRunning ? 0.15 : 0.045;
        const targetRoll = isRunning ? 0.032 : 0;

        const prevPhase = camera.userData.bobPhase || 0;
        camera.userData.bobPhase = prevPhase + dt * targetFreq;
        if (Math.floor(camera.userData.bobPhase / Math.PI) > Math.floor(prevPhase / Math.PI)) {
          playFootstepSound(isRunning);
        }
        camera.userData.bobAmp = (camera.userData.bobAmp ?? 0.045) + (targetAmp - (camera.userData.bobAmp ?? 0.045)) * 0.15;
        camera.userData.bobRoll = (camera.userData.bobRoll ?? 0) + (targetRoll - (camera.userData.bobRoll ?? 0)) * 0.15;
      } else {
        camera.userData.bobRoll = (camera.userData.bobRoll ?? 0) * 0.8;
      }
 } else {
      phys.lastMoveSpeed = 0;
      camera.userData.bobAmp = 0.045;
      camera.userData.bobRoll = 0;
    }
  }

  // 平滑计算最终视角高度与滑铲倾斜角（站立 1.65m / 下蹲 0.98m / 滑铲 0.72m + 跳跃高度）
  const targetBaseH = phys.isSliding ? 0.72 : (phys.isCrouching ? 0.98 : 1.65);
  phys.currentEyeH += (targetBaseH - phys.currentEyeH) * Math.min(1, dt * 14);
  const bobY = (moveDir.lengthSq() > 0 && !phys.isSliding && phys.verticalOffset <= 0.01)
    ? Math.sin(camera.userData.bobPhase || 0) * (camera.userData.bobAmp || 0)
    : 0;
  camera.position.y = phys.currentEyeH + phys.verticalOffset + bobY;

  if (window.mpState && window.mpState.isDowned) {
    // 倒地倾斜由联机状态控制
  } else if (phys.isSliding) {
    camera.rotation.z += (-0.095 - camera.rotation.z) * Math.min(1, dt * 15);
  } else if (moveDir.lengthSq() > 0.0001) {
    camera.rotation.z = Math.cos((camera.userData.bobPhase || 0) * 0.5) * (camera.userData.bobRoll || 0);
  } else {
    camera.rotation.z *= 0.7;
    if (Math.abs(camera.rotation.z) < 0.002) camera.rotation.z = 0;
  }


  // === 1. 马尼拉安全屋与档案交互检测（Level 0 正常生效） ===
  manilaGroup.visible = (currentLevel === 0);
  const nowInManila = isInsideManilaRoom(camera.position.x, camera.position.z);
  if (nowInManila && !inManilaRoom) {
    showToast('已进入“马尼拉房间”安全屋（按 E 阅读桌上的 M.E.G. 档案）');
  }
  inManilaRoom = nowInManila;

  if (inManilaRoom) {
    sanity = Math.min(100, sanity + 1 * dt);
    updateSanityUI();
    hallucinationTimer = Math.max(hallucinationTimer, 15);
  }

  canReadMegDoc = false;
  if (inManilaRoom && !isReadingDoc && typeof megDocMesh !== 'undefined' && megDocMesh) {
    const docWorldPos = new THREE.Vector3();
    megDocMesh.getWorldPosition(docWorldPos);
    if (camera.position.distanceTo(docWorldPos) <= 2.8) {
      interactRaycaster.setFromCamera(screenCenter, camera);
      const hits = interactRaycaster.intersectObject(megDocMesh, true);
      if (hits.length > 0) canReadMegDoc = true;
    }
  }
  if (typeof docMat !== 'undefined') {
    docMat.color.setHex(canReadMegDoc ? 0xffffff : 0xfff2cc);
  }

  // === 2. 调用独立实体管理器驱动追踪 AI（Level 0 自动跳过无实体） ===
  if (typeof updateEntityAI === 'function' && updateEntityAI(dt)) return;
  if (typeof window.updateLevel1EntitiesTick === 'function') window.updateLevel1EntitiesTick(dt, now * 0.001);
  pathDots.forEach(d => d.visible = false);

  // 驱动马尼拉安全屋 4 扇独立木门旋转、推挤与准星检测
  window.activeManilaDoor = null;
  if (currentLevel === 0 && typeof manilaDoors !== 'undefined') {
    const doorRoots = manilaDoors.map(d => d.root);
    for (const d of manilaDoors) {
      d.root.visible = true;
      const targetAngle = d.open ? 1.55 : 0;
      d.angle += (targetAngle - d.angle) * Math.min(1, dt * 8);
      d.hinge.rotation.y = d.angle;
      if (typeof pushPlayerFromDoor === 'function') {
        pushPlayerFromDoor(d.root, d.hinge, 1.10, 0.08);
      }
    }
    interactRaycaster.setFromCamera(screenCenter, camera);
    const hits = interactRaycaster.intersectObjects([...doorRoots, wallInstanced, manilaGroup], true);
    if (hits.length > 0 && hits[0].distance < 2.6) {
      let obj = hits[0].object;
      while (obj) {
        const found = manilaDoors.find(d => d.root === obj);
        if (found) { window.activeManilaDoor = found; break; }
        obj = obj.parent;
      }
    }
  }
  // === Level 0 多切出点池：开局 1 分钟后刷出 5 个覆盖整面墙且全图均匀分散的雪花屏切出点 ===
  if (currentLevel === 0 && window.allNoclipWallCandidates && window.allNoclipWallCandidates.length > 0 && typeof noclipWallPool !== 'undefined') {
    const survivedMs = now - levelStartTime;
    if (survivedMs >= 60000) {
      if (typeof noclipBaseTex !== 'undefined' && noclipBaseTex.updateStaticNoise) {
        noclipBaseTex.updateStaticNoise();
      }

      for (const slot of noclipWallPool) {
        if (!slot.active || (now - slot.spawnTime > slot.lifeMs)) {
          const farCandidates = window.allNoclipWallCandidates.filter(w => {
            const wx = w.c * CELL_SIZE;
            const wz = w.r * CELL_SIZE;
            return Math.hypot(wx - camera.position.x, wz - camera.position.z) > 18;
          });
          const poolList = farCandidates.length > 0 ? farCandidates : window.allNoclipWallCandidates;

          let bestPicked = poolList[Math.floor(Math.random() * poolList.length)];
          let bestMinDist = -1;
          for (let attempt = 0; attempt < 15; attempt++) {
            const cand = poolList[Math.floor(Math.random() * poolList.length)];
            const cx = cand.c * CELL_SIZE;
            const cz = cand.r * CELL_SIZE;
            let minDistToOthers = Infinity;
            for (const other of noclipWallPool) {
              if (other !== slot && other.active) {
                const d = Math.hypot(cx - other.mesh.position.x, cz - other.mesh.position.z);
                if (d < minDistToOthers) minDistToOthers = d;
              }
            }
            if (minDistToOthers > bestMinDist) {
              bestMinDist = minDistToOthers;
              bestPicked = cand;
            }
          }

          const wallSurfaceOffset = 0.22;
          let ox = 0, oz = 0, rotY = 0;
          if (bestPicked.r + 1 < ROWS && MAZE[bestPicked.r + 1][bestPicked.c] === 0) { oz = wallSurfaceOffset; rotY = 0; }
          else if (bestPicked.r - 1 >= 0 && MAZE[bestPicked.r - 1][bestPicked.c] === 0) { oz = -wallSurfaceOffset; rotY = Math.PI; }
          else if (bestPicked.c + 1 < COLS && MAZE[bestPicked.r][bestPicked.c + 1] === 0) { ox = wallSurfaceOffset; rotY = Math.PI / 2; }
          else if (bestPicked.c - 1 >= 0 && MAZE[bestPicked.r][bestPicked.c - 1] === 0) { ox = -wallSurfaceOffset; rotY = -Math.PI / 2; }

          slot.mesh.position.set(bestPicked.c * CELL_SIZE + ox, WALL_HEIGHT * 0.5, bestPicked.r * CELL_SIZE + oz);
          slot.mesh.rotation.y = rotY;
          slot.mesh.visible = true;
          slot.active = true;
          slot.spawnTime = now;
          slot.lifeMs = 25000 + Math.random() * 20000;
        }

        const remainMs = slot.lifeMs - (now - slot.spawnTime);
        slot.mat.opacity = remainMs < 4000 ? (Math.sin(now * 0.025) > 0 ? 0.95 : 0.15) : 0.92;

        const horizDist = Math.hypot(camera.position.x - slot.mesh.position.x, camera.position.z - slot.mesh.position.z);
        if (horizDist < 0.95) {
          triggerNoclipTransition(1);
          return;
        }
      }
    } else {
      for (const slot of noclipWallPool) {
        slot.active = false;
        slot.mesh.visible = false;
      }
    }
  }

  showDoorPrompt = false;
  window.activeFakeDoor = false;

  if (currentLevel === 0) {
    hallucinationTimer -= dt;
    if (Math.max(hallucinationTimer, 0) === 0) {
      triggerRandomHallucination();
      hallucinationTimer = 22 + Math.random() * 15;
    }

    if (fakeDoorGroup && fakeDoorGroup.visible) {
      if (now - fakeDoorSpawnTime > 12000) {
        fakeDoorGroup.visible = false;
      } else if (camera.position.distanceTo(fakeDoorGroup.position) < 3.2) {
        interactRaycaster.setFromCamera(screenCenter, camera);
        const fHits = interactRaycaster.intersectObjects([fakeDoorGroup, wallInstanced, manilaGroup], true);
        if (fHits.length > 0 && fHits[0].distance < 2.8) {
          let hitObj = fHits[0].object;
          while (hitObj) {
            if (hitObj === fakeDoorGroup) {
              showDoorPrompt = true;
              window.activeFakeDoor = true;
              break;
            }
            hitObj = hitObj.parent;
          }
        }
      }
    }
  }

  if (typeof exitDoorGroup !== 'undefined' && exitDoorGroup) exitDoorGroup.visible = false;
  if (typeof exitGlow !== 'undefined' && exitGlow) exitGlow.visible = false;

  // === 全层级通用：宽松准星射线 + 锥角拾取列表检测（支持箱内多件物资同屏列出） ===
  window.hoveredPickup = null;
  window.nearbyInteractPickups = [];
  const activePickups = worldPickups.filter(p => !p.picked && Math.min(camera.position.distanceTo(p.mesh.position), 3.4) === camera.position.distanceTo(p.mesh.position));
  if (activePickups.length !== 0) {
    interactRaycaster.setFromCamera(screenCenter, camera);
    interactRaycaster.far = 3.4;
    const rayOrigin = interactRaycaster.ray.origin;
    const rayDir = interactRaycaster.ray.direction;

    for (const p of activePickups) {
      const toX = p.mesh.position.x - rayOrigin.x;
      const toY = p.mesh.position.y - rayOrigin.y;
      const toZ = p.mesh.position.z - rayOrigin.z;
      const dist = Math.hypot(toX, toY, toZ) || 0.001;
      const dot = (toX * rayDir.x + toY * rayDir.y + toZ * rayDir.z) / dist;
      const wasInList = Array.isArray(window._prevNearbyPickups) && window._prevNearbyPickups.includes(p);
      const baseTol = p.isCrateLoot ? 0.85 : 0.90;
      const angleTol = wasInList ? (baseTol - 0.03) : baseTol;
      if (Math.max(dot, angleTol) === dot) {
        const canFit = typeof window.canFitPickupItem === 'function' ? window.canFitPickupItem(p.itemId) : true;
        window.nearbyInteractPickups.push({ pickup: p, canFit, score: dot, stableId: worldPickups.indexOf(p) });
      }
    }
    window._prevNearbyPickups = window.nearbyInteractPickups.map(e => e.pickup);
    // 优先显示能放下的物品，其次按固定世界索引稳定排序（防止闪烁跳动）
    window.nearbyInteractPickups.sort((a, b) => {
      if (a.canFit !== b.canFit) return a.canFit ? -1 : 1;
      return a.stableId - b.stableId;
    });

  }


   window.hoveredSupplyCrate = null;
  if (window.supplyCratesMap && window.supplyCratesMap.size !== 0) {
    const nearCrates = [];
    for (const c of window.supplyCratesMap.values()) {
      if (c.opened && c.lidPivot && Math.max(c.lidPivot.rotation.x, -1.82) === c.lidPivot.rotation.x && c.lidPivot.rotation.x !== -1.82) {
        c.lidPivot.rotation.x = Math.max(-1.82, c.lidPivot.rotation.x - dt * 6.5);
      }
      if (c.mesh.visible && !c.opened && Math.min(Math.hypot(camera.position.x - c.x, camera.position.z - c.z), 3.0) === Math.hypot(camera.position.x - c.x, camera.position.z - c.z)) {
        nearCrates.push(c);
      }
    }
    if (nearCrates.length !== 0) {
      interactRaycaster.setFromCamera(screenCenter, camera);
      interactRaycaster.far = 3.0;
      const cHits = interactRaycaster.intersectObjects(nearCrates.map(c => c.mesh), true);
      if (cHits.length !== 0) {
        let obj = cHits[0].object;
        while (obj) {
          const found = nearCrates.find(c => c.mesh === obj);
          if (found) { window.hoveredSupplyCrate = found; break; }
          obj = obj.parent;
        }
      }
    }
  }

   const l1Prompt = (typeof window.getLevel1InteractPrompt === 'function') ? window.getLevel1InteractPrompt() : '';
  const pickupList = Array.isArray(window.nearbyInteractPickups) ? window.nearbyInteractPickups : [];
  if (pickupList.length === 0) window._pickupListDismissed = false;
  window.canClaimStarterKit = false;
  if (currentLevel === 0 && window.manilaStarterRack && !window.manilaStarterRack.claimed && window.manilaStarterRack.mesh) {
    const rackDist = Math.hypot(camera.position.x - window.manilaStarterRack.x, camera.position.z - window.manilaStarterRack.z);
    if (Math.min(rackDist, 3.1) === rackDist) {
      interactRaycaster.setFromCamera(screenCenter, camera);
      interactRaycaster.far = 3.1;
      const rHits = interactRaycaster.intersectObject(window.manilaStarterRack.mesh, true);
      if (rHits.length !== 0) window.canClaimStarterKit = true;
    }
  }

  let actionLabel = '';
  if (window.canClaimStarterKit) actionLabel = '领取新手物资';
  else if (window.hoveredSupplyCrate) actionLabel = '打开 M.E.G. 补给箱';
  else if (l1Prompt) actionLabel = l1Prompt;
  else if (canReadMegDoc) actionLabel = '阅读档案';
  else if (window.activeManilaDoor) actionLabel = window.activeManilaDoor.open ? '关' : '开';
  else if (showDoorPrompt) actionLabel = '开';


   const showPickupPanel = pickupList.length !== 0 && !window._pickupListDismissed;
  window._interactListIdx = Math.max(0, Math.min(Math.max(0, pickupList.length - 1), window._interactListIdx || 0));
  const activePickupEntry = showPickupPanel ? (pickupList[window._interactListIdx] || null) : null;
  window.hoveredPickup = activePickupEntry ? activePickupEntry.pickup : null;

  let pickupPanelEl = document.getElementById('ar-pickup-panel');
  if (!pickupPanelEl && document.body) {
    pickupPanelEl = document.createElement('div');
    pickupPanelEl.id = 'ar-pickup-panel';
    pickupPanelEl.style.cssText = 'position:fixed; top:38%; left:54%; width:212px; background:rgba(42,45,50,0.92); border:1px solid #6b7280; border-radius:0; z-index:55; display:none; flex-direction:column; font-family:"Courier New",monospace; box-shadow:0 8px 24px rgba(0,0,0,0.85); pointer-events:auto;';
    ['touchstart', 'touchmove', 'touchend', 'mousedown'].forEach(evName => {
      pickupPanelEl.addEventListener(evName, ev => ev.stopPropagation(), { passive: true });
    });
    document.body.appendChild(pickupPanelEl);
  }

  window.moveInteractListCursor = function (delta) {
    if (!showPickupPanel || pickupList.length === 0) return false;
    window._interactListIdx = (window._interactListIdx + delta + pickupList.length) % pickupList.length;
    if (pickupPanelEl) pickupPanelEl.dataset.lastHtml = '';
    return true;
  };

  if (interactPromptEl) {
    if (actionLabel) {
      const kbdStyle = 'display:inline-block;padding:1px 6px;margin-right:6px;background:#e5e7eb;color:#111;border-radius:0;font-weight:bold;';
      const actHtml = `<kbd style="${kbdStyle}">E</kbd><span>${actionLabel}</span>`;
      interactPromptEl.style.cssText = `position:fixed; top:${showPickupPanel ? '31%' : '43%'}; left:54%; display:flex; align-items:center; padding:5px 10px; background:rgba(32,35,40,0.92); border:1.5px solid #9ca3af; border-radius:0; color:#f3f4f6; font-size:12.5px; font-weight:bold; z-index:56; cursor:pointer; pointer-events:auto;`;
      if (interactPromptEl.dataset.lastHtml !== actHtml) {
        interactPromptEl.innerHTML = actHtml;
        interactPromptEl.dataset.lastHtml = actHtml;
        interactPromptEl.onclick = (ev) => {
          ev.stopPropagation();
          const savedHover = window.hoveredPickup;
          window.hoveredPickup = null;
          if (typeof triggerInteraction === 'function') triggerInteraction();
          window.hoveredPickup = savedHover;
        };
      }
    } else {
      interactPromptEl.style.display = 'none';
      interactPromptEl.dataset.lastHtml = '';
    }
  }

  if (pickupPanelEl) {
    if (showPickupPanel) {
      pickupPanelEl.style.display = 'flex';
      const rowsHtml = pickupList.map((entry, idx) => {
        const isSel = idx === window._interactListIdx;
        const iconHtml = typeof window.renderItemIconHtml === 'function'
          ? window.renderItemIconHtml({ id: entry.pickup.itemId }, 34)
          : '';
        const rightBg = !entry.canFit
          ? (isSel ? 'rgba(185,28,28,0.82)' : 'rgba(127,29,29,0.68)')
          : (isSel ? 'rgba(92,98,108,0.94)' : 'rgba(56,60,67,0.86)');
        const borderCss = isSel ? '1px solid #e5e7eb' : '1px solid #4b5058';
        return `<div class="ar-pick-row" data-ridx="${idx}" style="display:flex;align-items:stretch;height:44px;border-bottom:${borderCss};cursor:pointer;box-sizing:border-box;">
          <div style="width:44px;flex-shrink:0;background:rgba(28,30,34,0.95);border-right:1px solid #4b5058;display:flex;align-items:center;justify-content:center;">${iconHtml}</div>
                  <div style="flex:1;min-width:0;padding:4px 8px;background:${rightBg};display:flex;flex-direction:column;justify-content:center;color:${entry.canFit ? '#f3f4f6' : '#fecaca'};">
            <div style="font-size:12px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${String(entry.pickup.label || '').replace(/\s*[（(][^）)]*格[）)]/g, '')}</div>
            ${!entry.canFit ? '<div style="font-size:10px;color:#fca5a5;">空间不足</div>' : ''}
          </div>
        </div>`;
      }).join('');

      const panelHtml = `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;background:rgba(32,35,40,0.96);border-bottom:1px solid #6b7280;color:#d1d5db;font-size:12px;font-weight:bold;">
          <span>拾取</span>
          <span id="ar-pick-close" style="cursor:pointer;padding:0 4px;color:#9ca3af;">✕</span>
        </div>
        <div id="ar-pick-scroll" style="max-height:132px;overflow-y:auto;touch-action:pan-y;">${rowsHtml}</div>
        <div id="ar-pick-viewall" style="text-align:center;padding:5px 0;background:rgba(36,39,45,0.96);border-top:1px solid #6b7280;color:#e5e7eb;font-size:12px;font-weight:bold;cursor:pointer;">查看全部</div>
      `;

        if (pickupPanelEl.dataset.lastHtml !== panelHtml) {
        pickupPanelEl.style.width = '212px';
        pickupPanelEl.innerHTML = panelHtml;
        pickupPanelEl.dataset.lastHtml = panelHtml;
        pickupPanelEl.querySelector('#ar-pick-close').onclick = (ev) => {
          ev.stopPropagation();
          window._pickupListDismissed = true;
          pickupPanelEl.dataset.lastHtml = '';
        };

        pickupPanelEl.querySelector('#ar-pick-viewall').onclick = (ev) => {
          ev.stopPropagation();
          if (typeof window.openLootGroundModal === 'function') window.openLootGroundModal();
          else if (typeof toggleInventory === 'function') toggleInventory(true);
        };
        pickupPanelEl.querySelectorAll('.ar-pick-row').forEach(row => {
          row.onclick = (ev) => {
            ev.stopPropagation();
            const rIdx = Number(row.dataset.ridx);
            window._interactListIdx = rIdx;
            window.hoveredPickup = pickupList[rIdx] ? pickupList[rIdx].pickup : null;
            if (typeof triggerInteraction === 'function') triggerInteraction();
          };
        });
            const selEl = pickupPanelEl.querySelector(`.ar-pick-row[data-ridx="${window._interactListIdx}"]`);
        if (selEl) selEl.scrollIntoView({ block: 'nearest' });
      }
    } else if (pickupList.length !== 0 && window._pickupListDismissed) {
      pickupPanelEl.style.display = 'flex';
      pickupPanelEl.style.width = 'auto';
      const miniHtml = `<div id="ar-pick-expand" style="padding:5px 10px;background:rgba(36,39,45,0.92);color:#e5e7eb;font-size:12px;font-weight:bold;cursor:pointer;display:flex;align-items:center;gap:6px;"><span>▸ 展开拾取 (${pickupList.length})</span></div>`;
      if (pickupPanelEl.dataset.lastHtml !== miniHtml) {
        pickupPanelEl.innerHTML = miniHtml;
        pickupPanelEl.dataset.lastHtml = miniHtml;
        pickupPanelEl.querySelector('#ar-pick-expand').onclick = (ev) => {
          ev.stopPropagation();
          window._pickupListDismissed = false;
          pickupPanelEl.dataset.lastHtml = '';
        };
      }
    } else {
      pickupPanelEl.style.display = 'none';
      pickupPanelEl.dataset.lastHtml = '';
    }
  }

  // === 邻近区块保护 + 锥形视野裁剪双重判定（防止低头灭灯） ===
  if (window.mazeLightNodes && window.mazeLightNodes.length > 0 && panelInstanced.instanceColor) {
    camera.updateMatrixWorld();
    _projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_projScreenMatrix);

    if (!window.faultyLightIndices || window.faultyLightIndices.length === 0) {
      window.faultyLightIndices = Array.from({ length: 4 }, () => Math.floor(Math.random() * window.mazeLightNodes.length));
      window.faultyTimer = 0;
    }
    window.faultyTimer += dt;
    if (window.faultyTimer > 8.0) {
      window.faultyTimer = 0;
      window.faultyLightIndices = Array.from({ length: 4 }, () => Math.floor(Math.random() * window.mazeLightNodes.length));
    }

    const visibleCandidates = [];
    const LOCAL_SAFE_RADIUS = 9.5;
    const MAX_VIEW_DIST = 24.0;

    for (let i = 0; i < window.mazeLightNodes.length; i++) {
      const node = window.mazeLightNodes[i];
      const dist = Math.hypot(node.x - camera.position.x, node.z - camera.position.z);

      if (dist > MAX_VIEW_DIST) {
        panelInstanced.setColorAt(node.idx, _cellTint.setRGB(0.05, 0.05, 0.05));
        continue;
      }

      const inLocalZone = dist <= LOCAL_SAFE_RADIUS;
      _lightSphere.center.set(node.x, WALL_HEIGHT - 0.1, node.z);
      const inViewFrustum = inLocalZone || _frustum.intersectsSphere(_lightSphere);

      if (!inViewFrustum) {
        panelInstanced.setColorAt(node.idx, _cellTint.setRGB(0.05, 0.05, 0.05));
        continue;
      }

      const isFaulty = window.faultyLightIndices.includes(i);
      const brightness = isFaulty ? (Math.random() > 0.35 ? 1.0 : 0.08) : 1.0;
      panelInstanced.setColorAt(node.idx, _cellTint.setRGB(brightness, brightness, brightness));
      visibleCandidates.push({ node, dist, brightness });
    }
    panelInstanced.instanceColor.needsUpdate = true;

    const isLightBlockedByWall = (lx, lz) => {
      const steps = 6;
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const cx = camera.position.x + (lx - camera.position.x) * t;
        const cz = camera.position.z + (lz - camera.position.z) * t;
        const gc = Math.round(cx / CELL_SIZE);
        const gr = Math.round(cz / CELL_SIZE);
        if (gr >= 0 && gr < ROWS && gc >= 0 && gc < COLS && MAZE[gr][gc] === 1) {
          return true;
        }
      }
      return false;
    };

    const unblockedLights = visibleCandidates.filter(item => !isLightBlockedByWall(item.node.x, item.node.z));
    unblockedLights.sort((a, b) => a.dist - b.dist);

    if (typeof dynamicPointLights !== 'undefined') {
      for (let k = 0; k < dynamicPointLights.length; k++) {
        const pl = dynamicPointLights[k];
        const target = unblockedLights[k];
        if (target) {
          pl.position.set(target.node.x, WALL_HEIGHT * 0.52, target.node.z);
          pl.distance = 14.0;
          pl.decay = 1.35;
          pl.intensity = target.brightness * 2.05;
          pl.color.setHex(currentLevel === 0 ? 0xfff0b8 : 0xb8d4ff);
        } else {
          pl.intensity = 0;
        }
      }
    }
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 联机后台标签页保活时钟：当页面切到后台导致 requestAnimationFrame 暂停时，维持联机同步与实体AI持续运行
setInterval(() => {
  if (!document.hidden || !isPlaying) return;
  if (!window.mpState || window.mpState.mode === 'solo') return;
  const bgDt = 0.1;
  if (typeof window.updateMultiplayerTick === 'function') {
    window.updateMultiplayerTick(bgDt);
  }
  if (typeof updateEntityAI === 'function') {
    updateEntityAI(bgDt);
  }
  if (typeof window.updateLevel1EntitiesTick === 'function') {
    window.updateLevel1EntitiesTick(bgDt, performance.now() * 0.001);
  }
}, 100);

requestAnimationFrame(animate);

/* ================= 浓雾大厅与多槽位存档列表逻辑 ================= */
const LOBBY_SAVES_KEY = 'br3d_lobby_save_slots_v1';
window.activeSaveSlotId = null;

function getLobbySaves() {
  try {
    const raw = localStorage.getItem(LOBBY_SAVES_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function setLobbySaves(list) {
  try {
    localStorage.setItem(LOBBY_SAVES_KEY, JSON.stringify(list));
  } catch (e) {}
}

window.showLobbyStep = function (step) {
  const entryBox = document.getElementById('lobby-entry-box');
  const savesPanel = document.getElementById('lobby-saves-panel');
  if (!entryBox || !savesPanel) return;

  entryBox.style.display = (step === 'entry') ? 'block' : 'none';
  savesPanel.style.display = (step === 'saves') ? 'block' : 'none';

  if (step === 'saves') {
    renderLobbySaveList();
  }
};

window.renderLobbySaveList = function () {
  const container = document.getElementById('save-list-container');
  if (!container) return;
  const saves = getLobbySaves();

  if (saves.length === 0) {
    container.innerHTML = `<div style="padding: 24px 18px; color: #9e967a; font-size: 13px; border: 1px dashed rgba(200,190,120,0.3); border-radius: 4px; text-align: center;">暂无本地生存存档，点击下方【＋ 开始新游戏】创建探索档案</div>`;
    return;
  }

  container.innerHTML = saves.map(s => {
    const dateStr = new Date(s.updatedAt).toLocaleString();
    return `
      <div class="save-slot-card">
        <div>
          <div style="color: #ffe885; font-weight: bold; font-size: 14px;">${s.name}</div>
          <div style="color: #9e967a; font-size: 12px; margin-top: 4px;">层级：LEVEL ${s.level} | 种子：#${s.seed} | ${dateStr}</div>
        </div>
        <div style="display: flex; gap: 6px;">
          <button class="action-btn" style="margin-top:0; padding:6px 14px; font-size:12px;" onclick="loadLobbySaveSlot('${s.id}')">继续</button>
          <button class="action-btn" style="margin-top:0; padding:6px 10px; font-size:12px; background:#4a2020; color:#ffaaaa;" onclick="deleteLobbySaveSlot('${s.id}')">删除</button>
        </div>
      </div>
    `;
  }).join('');
};

window.startNewSaveGame = function () {
  window.__freshNewSave = true;
  const saves = getLobbySaves();
  const newSeed = Math.floor(100000 + Math.random() * 900000);
  const slotId = 'save_' + Date.now();
  const slot = {
    id: slotId,
    name: `探索档案 #${saves.length + 1}`,
    level: 0,
    seed: newSeed,
    updatedAt: Date.now()
  };
  saves.unshift(slot);
  setLobbySaves(saves);
  window.activeSaveSlotId = slotId;

  localStorage.removeItem('br3d_personal_save_' + slotId);
  localStorage.removeItem('br3d_world_backup_' + slotId);

  if (typeof window.setMazeSeed === 'function') window.setMazeSeed(newSeed);
  startGame(0, false);

  if (typeof window.hostMultiplayerRoom === 'function') {
    window.hostMultiplayerRoom();
  }
};

window.loadLobbySaveSlot = function (slotId) {
  const saves = getLobbySaves();
  const slot = saves.find(s => s.id === slotId);
  if (!slot) return;
  window.activeSaveSlotId = slot.id;
  slot.updatedAt = Date.now();
  setLobbySaves(saves);

  if (typeof window.setMazeSeed === 'function') window.setMazeSeed(slot.seed);
  startGame(slot.level || 0, false);

  if (typeof window.hostMultiplayerRoom === 'function') {
    window.hostMultiplayerRoom();
  }
};

window.deleteLobbySaveSlot = function (slotId) {
  localStorage.removeItem('br3d_personal_save_' + slotId);
  localStorage.removeItem('br3d_world_backup_' + slotId);
  const next = getLobbySaves().filter(s => s.id !== slotId);
  setLobbySaves(next);
  renderLobbySaveList();
};

window.returnToLobby = function () {
  if (typeof window.savePersonalData === 'function') window.savePersonalData();
  if (document.pointerLockElement) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const pauseMenu = document.getElementById('pause-menu');
  if (pauseMenu) pauseMenu.style.display = 'none';

  isPlaying = false;
  if (typeof isPaused !== 'undefined') isPaused = false;

  if (window.mpState) {
    window.mpState.isDowned = false;
    window.mpState.isDeadSpectating = false;
    window.mpState.wipeModalShown = false;
    window.mpState.downedTimer = 60.0;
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
    if (window._hostRelayPeer && !window._hostRelayPeer.destroyed) {
      try { window._hostRelayPeer.destroy(); } catch (e) {}
    }
    window._hostRelayPeer = null;
    window.mpState.peer = null;
    window.mpState.mode = 'solo';
    window.mpState.roomCode = '';

  }

  if (typeof window.playLobbyStaticSnow === 'function') {
    window.playLobbyStaticSnow(450);
  }
  const startScreen = document.getElementById('start-screen');
  if (startScreen) startScreen.style.display = 'flex';
  if (typeof window.showLobbyStep === 'function') {
    window.showLobbyStep('entry');
  }
};
