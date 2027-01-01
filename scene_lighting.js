// === 初始化 Three.js 场景、摄像机与渲染器 ===
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 120);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.68;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
document.body.appendChild(renderer.domElement);
camera.rotation.order = 'YXZ';


// === 光照系统、手电筒与迷雾氛围 ===
const ceilingGlow = new THREE.Object3D();

// 1. 玩家战术手电筒（高穿透聚光灯 + 镜头微光）
const flashlight = new THREE.SpotLight(0xfff5d6, 0, 42, Math.PI / 4.5, 0.5, 0.65);
flashlight.position.set(0.16, -0.20, 0.08);
flashlight.castShadow = true;
flashlight.shadow.mapSize.width = 256;
flashlight.shadow.mapSize.height = 256;
flashlight.shadow.camera.near = 0.2;
flashlight.shadow.camera.far = 35;
flashlight.shadow.bias = -0.002;
flashlight.target.position.set(0.15, -0.10, -8);
camera.add(flashlight);
camera.add(flashlight.target);
scene.add(camera);

const FLASHLIGHT_CFG = {
  intensity: 4.8,     // 提高光强，在有顶灯的走廊里依然能打出明显光斑
  distance: 36,
  angle: Math.PI / 4.8,
  penumbra: 0.58
};


// 1. 极微弱环境底光（确保没有顶灯的角落足够漆黑，突出手电筒与走廊顶灯的明暗对比）
const ambientLight = new THREE.AmbientLight(0xf5eccd, 0.16);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xfff8de, 0xd8cca6, 0.22);
hemiLight.position.set(0, 3.6, 0);
scene.add(hemiLight);
const dirLight = hemiLight;

scene.fog = new THREE.Fog(0x0c0b08, 8, 30);


// 3. 随身轮廓补光（严格保持 0，不开手电时角色周围绝不自带光环）
const bodyFillLight = new THREE.PointLight(0xffefc2, 0, 2.5);
camera.add(bodyFillLight);


// 4. 第一人称视角 3D 战术手电模型（支持左手/右手切换）
const fpFlashlightGroup = new THREE.Group();
const fpFlBody = new THREE.Mesh(
  new THREE.CylinderGeometry(0.024, 0.022, 0.18, 12),
  new THREE.MeshStandardMaterial({ color: 0x1c1f24, metalness: 0.85, roughness: 0.25 })
);
fpFlBody.rotation.x = Math.PI / 2;

const fpFlHead = new THREE.Mesh(
  new THREE.CylinderGeometry(0.036, 0.025, 0.055, 12),
  new THREE.MeshStandardMaterial({ color: 0x4a5568, metalness: 0.9, roughness: 0.2 })
);
fpFlHead.rotation.x = Math.PI / 2;
fpFlHead.position.z = -0.10;

const fpFlLensMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
const fpFlLens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), fpFlLensMat);
fpFlLens.rotation.y = Math.PI;
fpFlLens.position.z = -0.129;

fpFlashlightGroup.add(fpFlBody, fpFlHead, fpFlLens);
fpFlashlightGroup.visible = false;
camera.add(fpFlashlightGroup);

const _flPosOffset = new THREE.Vector3();
const _flTargetPos = new THREE.Vector3();

// === 第一人称手臂拳头与近战武器（撬棍/锯齿骨刃）动画系统 ===
const fpMeleePivot = new THREE.Group();
const fpFistGroup = new THREE.Group();
const fistSkinMat = new THREE.MeshStandardMaterial({ color: 0xc2b265, roughness: 0.7 });
const fistGloveMat = new THREE.MeshStandardMaterial({ color: 0x2b2923, roughness: 0.85 });
const fpForearm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.28), fistSkinMat);
fpForearm.position.set(0, 0, 0.14);
const fpKnuckle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.10), fistGloveMat);
fpKnuckle.position.set(0, 0.005, -0.03);
fpFistGroup.add(fpForearm, fpKnuckle);

let fpWeaponMesh = null;
let fpWeaponItemId = '';
fpMeleePivot.add(fpFistGroup);
camera.add(fpMeleePivot);

const fpDrinkGroup = new THREE.Group();
const drinkBottleBody = new THREE.Mesh(
  new THREE.CylinderGeometry(0.036, 0.04, 0.16, 10),
  new THREE.MeshStandardMaterial({ color: 0x99e2ff, roughness: 0.25, transparent: true, opacity: 0.85 })
);
const drinkBottleNeck = new THREE.Mesh(
  new THREE.CylinderGeometry(0.016, 0.025, 0.05, 8),
  new THREE.MeshStandardMaterial({ color: 0x3b2f1e, roughness: 0.8 })
);
drinkBottleNeck.position.y = 0.105;
fpDrinkGroup.add(drinkBottleBody, drinkBottleNeck);
fpDrinkGroup.visible = false;
camera.add(fpDrinkGroup);

window.fpDrinkAnim = { active: false, progress: 0, side: 1 };
window.triggerDrinkBottleAnim = function (handIdx) {
  window.fpDrinkAnim.active = true;
  window.fpDrinkAnim.progress = 0;
  window.fpDrinkAnim.side = handIdx === 0 ? -1 : 1;
};

// 双手重武器辅助左手模型（已固化自定义黄金坐标）
const fpSecondHandGroup = new THREE.Group();
const fpSecArm = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.30, 0.068), fistSkinMat);
fpSecArm.position.set(0, -0.15, 0);
const fpSecGlove = new THREE.Mesh(new THREE.BoxGeometry(0.080, 0.090, 0.080), fistGloveMat);
fpSecGlove.position.set(0, 0.01, 0);
fpSecondHandGroup.add(fpSecArm, fpSecGlove);
fpSecondHandGroup.position.set(-0.045, -0.04, 0.01);
fpSecondHandGroup.rotation.order = 'XYZ';
fpSecondHandGroup.rotation.set(-0.18, -0.01, -0.24);
fpSecondHandGroup.visible = false;
fpMeleePivot.add(fpSecondHandGroup);

// === 3D 生物命中血雾粒子系统 ===
const bloodMistParticles = [];
const _bloodMistGeo = new THREE.SphereGeometry(0.055, 6, 6);

window.spawnBloodMistEffect = function (worldPos, count = 22) {
  if (typeof scene === 'undefined' || !worldPos) return;
  for (let i = 0; i !== count; i++) {
    const isDarkClot = i % 3 === 0;
    const mat = new THREE.MeshBasicMaterial({
      color: isDarkClot ? 0x4a0404 : 0x990f0f,
      transparent: true,
      opacity: isDarkClot ? 0.92 : 0.72,
      depthWrite: false
    });
    const m = new THREE.Mesh(_bloodMistGeo, mat);
    const scale = isDarkClot ? (0.55 + Math.random() * 0.75) : (1.35 + Math.random() * 1.65);
    m.scale.set(scale, scale, scale);
    m.position.set(
      worldPos.x + (Math.random() - 0.5) * 0.28,
      worldPos.y + (Math.random() - 0.5) * 0.28,
      worldPos.z + (Math.random() - 0.5) * 0.28
    );
    scene.add(m);
    const spd = isDarkClot ? (1.8 + Math.random() * 2.4) : (0.55 + Math.random() * 1.15);
    const ang = Math.random() * Math.PI * 2;
    bloodMistParticles.push({
      mesh: m,
      vx: Math.cos(ang) * spd,
      vy: (Math.random() * 1.8) + (isDarkClot ? 0.8 : 0.25),
      vz: Math.sin(ang) * spd,
      gravity: isDarkClot ? 6.8 : 0.9,
      expandRate: isDarkClot ? 0.98 : 1.035,
      life: 1.0,
      decay: isDarkClot ? 0.032 : 0.022
    });
  }
};

function updateBloodMistParticles() {
  for (let i = bloodMistParticles.length - 1; i !== -1; i--) {
    const p = bloodMistParticles[i];
    p.life -= p.decay;
    if (Math.min(p.life, 0) === p.life) {
      scene.remove(p.mesh);
      p.mesh.material.dispose();
      bloodMistParticles.splice(i, 1);
      continue;
    }
    p.vy -= p.gravity * 0.016;
    p.mesh.position.x += p.vx * 0.016;
    p.mesh.position.y += p.vy * 0.016;
    p.mesh.position.z += p.vz * 0.016;
    p.vx *= 0.94;
    p.vz *= 0.94;
    p.mesh.scale.multiplyScalar(p.expandRate);
    p.mesh.material.opacity = Math.max(0, p.life * 0.78);
  }
}

window.fpMeleeAnim = {
  active: false,
  progress: 0,
  isWeapon: false,
  isTwoHanded: false,
  handSide: 1,
  comboStep: 1,
  hasImpacted: false,
  impactHoldTimer: 0,
  dmgPending: 10,
  camKickPitch: 0,
  curPose: { ox: 0, oy: 0, oz: 0, rx: 0, ry: 0, rz: 0 },
  sheatheStart: { ox: 0, oy: 0, oz: 0, rx: 0, ry: 0, rz: 0 }
};

window.triggerMeleeAttack = function () {
  if (typeof isPlaying !== 'undefined' && !isPlaying) return;
  if (typeof isReadingDoc !== 'undefined' && isReadingDoc) return;
  if (typeof isInventoryOpen !== 'undefined' && isInventoryOpen) return;
  if (window.mpState && window.mpState.isDowned) return;

  const hIdx = typeof activeHandIndex !== 'undefined' ? activeHandIndex : 1;
  const item = (typeof playerGear !== 'undefined' && playerGear.hands) ? playerGear.hands[hIdx] : null;
  const isTwoHanded = !!(item && (item.id === 'crowbar' || item.id === 'serrated_blade'));

  const fromStep1Chain = isTwoHanded && window.fpMeleeAnim.active && window.fpMeleeAnim.comboStep === 1 && Math.max(window.fpMeleeAnim.progress, 0.52) === window.fpMeleeAnim.progress;
  const fromEarlySheathe = isTwoHanded && window.fpMeleeAnim.active && window.fpMeleeAnim.comboStep === 3 && Math.min(window.fpMeleeAnim.progress, 0.45) === window.fpMeleeAnim.progress;
  const canChainSecond = fromStep1Chain || fromEarlySheathe;

  if (window.fpMeleeAnim.active && !canChainSecond && window.fpMeleeAnim.comboStep !== 3) return;

  window.fpMeleeAnim.comboStep = canChainSecond ? 2 : 1;
  window.fpMeleeAnim.active = true;
  window.fpMeleeAnim.progress = 0;
  window.fpMeleeAnim.isWeapon = isTwoHanded;
  window.fpMeleeAnim.isTwoHanded = isTwoHanded;
  window.fpMeleeAnim.handSide = isTwoHanded ? 1 : (hIdx === 0 ? -1 : 1);
  window.fpMeleeAnim.hasImpacted = false;
  window.fpMeleeAnim.impactHoldTimer = 0;
  window.fpMeleeAnim.dmgPending = !item ? 10 : (item.id === 'serrated_blade' ? 35 : (item.id === 'crowbar' ? 18 : 8));

  if (typeof playBeep === 'function') {
    playBeep(isTwoHanded ? (window.fpMeleeAnim.comboStep === 2 ? 125 : 95) : 115, 0.10, 0.16);
  }
};

const _bladeTipLocal = new THREE.Vector3();
const _bladeTipWorld = new THREE.Vector3();

function checkWeaponPhysicalCollision(dmg, isWeapon) {
  if (typeof camera === 'undefined' || typeof fpMeleePivot === 'undefined') return null;
  camera.updateMatrixWorld(true);
  fpMeleePivot.updateMatrixWorld(true);

  const sampleYs = isWeapon ? [0.26, 0.48] : [0.12];
  for (const sy of sampleYs) {
    _bladeTipLocal.set(-0.02, sy, -0.10);
    _bladeTipWorld.copy(_bladeTipLocal);
    fpMeleePivot.localToWorld(_bladeTipWorld);

      if (typeof window.checkBladeHitEntityAtPoint === 'function') {
      const hitCreaturePos = window.checkBladeHitEntityAtPoint(_bladeTipWorld, dmg, isWeapon);
      if (hitCreaturePos) {
        return { type: 'creature', point: new THREE.Vector3(hitCreaturePos.x, hitCreaturePos.y, hitCreaturePos.z) };
      }
    }

    if (typeof checkWallCollision === 'function') {
      const hitWall = checkWallCollision(_bladeTipWorld.x, _bladeTipWorld.z);
      if (hitWall) {
        return { type: 'wall', point: _bladeTipWorld.clone() };
      }
    }
  }
  return null;
}


function updateFlashlightPhysics(time, isMoving = false) {

  let flHandSide = 0;
  const hIdx = typeof activeHandIndex !== 'undefined' ? activeHandIndex : 1;
  const activeItem = (typeof playerGear !== 'undefined' && playerGear.hands) ? playerGear.hands[hIdx] : null;

  if (typeof playerGear !== 'undefined') {
    if (playerGear.hands[0] && playerGear.hands[0].id === 'flashlight') flHandSide = -1;
    else if (playerGear.hands[1] && playerGear.hands[1].id === 'flashlight') flHandSide = 1;
  }

  fpFlashlightGroup.visible = (flHandSide !== 0);
  fpFlLensMat.color.setHex((typeof flashlightOn !== 'undefined' && flashlightOn) ? 0xfff8dc : 0x222222);

  const bobSpeed = isMoving ? 10.0 : 2.2;
  const bobAmount = isMoving ? 0.032 : 0.007;
  const swayX = Math.cos(time * bobSpeed * 0.5) * bobAmount;
  const swayY = Math.abs(Math.sin(time * bobSpeed)) * bobAmount;

  let flAttackOffX = 0, flAttackOffY = 0, flAttackOffZ = 0, flAttackRotX = 0;
  if (window.fpMeleeAnim.active && activeItem && activeItem.id === 'flashlight') {
    const p = Math.min(1, window.fpMeleeAnim.progress);
    const swing = Math.sin(p * Math.PI);
    flAttackOffX = -flHandSide * swing * 0.16;
    flAttackOffY = swing * 0.08;
    flAttackOffZ = -swing * 0.28;
    flAttackRotX = -swing * 0.65;
  }

  if (flHandSide !== 0) {
    const sideX = flHandSide * 0.18;
    fpFlashlightGroup.position.set(flHandSide * 0.36 + swayX * 0.25 + flAttackOffX, -0.26 + swayY * 0.25 + flAttackOffY, -0.35 + flAttackOffZ);
    fpFlashlightGroup.rotation.set(flAttackRotX, 0, 0);
    _flPosOffset.set(sideX + swayX * 0.25, -0.24 + swayY * 0.25, -0.15);
    flashlight.position.lerp(_flPosOffset, 0.35);
    _flTargetPos.set(flHandSide * 0.55 + swayX * 0.8, -0.12 + swayY * 0.8, -8);
    flashlight.target.position.lerp(_flTargetPos, 0.3);
  }

  if (window.fpDrinkAnim && window.fpDrinkAnim.active) {
    window.fpDrinkAnim.progress += 0.024;
    const dp = Math.min(1, window.fpDrinkAnim.progress);
    const lift = Math.sin(dp * Math.PI);
    const s = window.fpDrinkAnim.side;
    fpDrinkGroup.visible = true;
    fpDrinkGroup.position.set(s * (0.28 - lift * 0.18), -0.32 + lift * 0.26, -0.38 + lift * 0.12);
    fpDrinkGroup.rotation.set(lift * 1.15, 0, s * lift * 0.25);
    if (dp === 1 || Math.max(dp, 1) === dp) {
      window.fpDrinkAnim.active = false;
      fpDrinkGroup.visible = false;
    }
  } else {
    fpDrinkGroup.visible = false;
  }

  const playingNow = typeof isPlaying !== 'undefined' && isPlaying;
  const hideForSpecial = activeItem && (activeItem.id === 'flashlight' || (window.fpDrinkAnim && window.fpDrinkAnim.active));
  fpMeleePivot.visible = playingNow && !hideForSpecial;
  if (!fpMeleePivot.visible) return;

  const isTwoHanded = !!(activeItem && (activeItem.id === 'crowbar' || activeItem.id === 'serrated_blade'));
  const side = isTwoHanded ? 1 : (hIdx === 0 ? -1 : 1);
  const curHeldId = activeItem ? activeItem.id : '';

  if (curHeldId !== fpWeaponItemId) {
    fpWeaponItemId = curHeldId;
    if (fpWeaponMesh) { fpMeleePivot.remove(fpWeaponMesh); fpWeaponMesh = null; }
    if (curHeldId && window.PropModels) {
      fpWeaponMesh = window.PropModels.createDropItemModel(curHeldId);
      if (curHeldId === 'serrated_blade') {
        fpWeaponMesh.rotation.order = 'XYZ';
        fpWeaponMesh.rotation.set(-0.20, -0.17, 1.66);
        fpWeaponMesh.position.set(-0.01, 0.23, -0.05);
      } else if (curHeldId === 'crowbar') {
        // 撬棍独立校准：直杆沿双手中心轴线竖举，弯钩朝左前方
        fpWeaponMesh.rotation.order = 'XYZ';
        fpWeaponMesh.rotation.set(-0.22, 1.38, 1.68);
        fpWeaponMesh.position.set(-0.01, 0.21, -0.04);
      } else {
        fpWeaponMesh.rotation.set(0.15, 0.4, 0.1);
        fpWeaponMesh.position.set(0, 0.08, -0.06);
      }
      fpMeleePivot.add(fpWeaponMesh);
    }

  }

  fpFistGroup.visible = true;
  if (isTwoHanded) {
    fpFistGroup.position.set(0.15, -0.04, -0.01);
    fpFistGroup.rotation.order = 'XYZ';
    fpFistGroup.rotation.set(0.68, 0.39, 0);
    fpSecondHandGroup.position.set(-0.045, -0.04, 0.01);
    fpSecondHandGroup.rotation.order = 'XYZ';
    fpSecondHandGroup.rotation.set(-0.18, -0.01, -0.24);
  } else {
    fpFistGroup.position.set(0, 0, 0);
    fpFistGroup.rotation.set(0, 0, 0);
  }
  fpSecondHandGroup.visible = isTwoHanded;
  if (fpWeaponMesh) fpWeaponMesh.visible = !!curHeldId;

  let baseX = (isTwoHanded ? 0.45 : side * 0.28) + swayX * 0.35;
  let baseY = (isTwoHanded ? -0.18 : -0.26) + swayY * 0.35;
  let baseZ = isTwoHanded ? -0.56 : -0.38;
  let rotX = isTwoHanded ? 0.14 : 0.08;
  let rotY = isTwoHanded ? 0.12 : side * -0.12;
  let rotZ = isTwoHanded ? -0.18 : 0;

  updateBloodMistParticles();

  if (window.fpMeleeAnim.active) {
    const step = window.fpMeleeAnim.comboStep;
    const pose = window.fpMeleeAnim.curPose;

    if (window.fpMeleeAnim.hasImpacted) {
      window.fpMeleeAnim.impactHoldTimer += 1;
      window.fpMeleeAnim.camKickPitch *= 0.78;
      if (Math.max(window.fpMeleeAnim.impactHoldTimer, 7) === window.fpMeleeAnim.impactHoldTimer) {
        window.fpMeleeAnim.hasImpacted = false;
        window.fpMeleeAnim.sheatheStart = { ...pose };
        window.fpMeleeAnim.comboStep = 3;
        window.fpMeleeAnim.progress = 0;
      }
    } else {
      let spd = 0.135;
      if (isTwoHanded) {
        if (step === 1) {
          // 挥刀保持 0.185 高速，0.52 之后的 2 段衔接窗口放慢至 0.068
          spd = Math.max(window.fpMeleeAnim.progress, 0.52) === window.fpMeleeAnim.progress ? 0.068 : 0.185;
        } else if (step === 2) {
          // 第 2 段起手调转衔接(0~0.32)放慢至 0.068，上挑发力(0.32~1.0)保持 0.115 迅猛斩出
          spd = Math.min(window.fpMeleeAnim.progress, 0.32) === window.fpMeleeAnim.progress ? 0.068 : 0.115;
        } else {
          // 第 3 段独立收刀放慢至 0.045，沉稳优雅收刀
          spd = 0.045;
        }
      }
      window.fpMeleeAnim.progress += spd;


      const p = Math.min(1, window.fpMeleeAnim.progress);

      if (isTwoHanded) {
        if (step === 1) {
          if (Math.min(p, 0.20) === p) {
            const k = 0.5 - 0.5 * Math.cos((p / 0.20) * Math.PI);
            pose.ox = -0.06 * k;
            pose.oy = 0.10 * k;
            pose.oz = 0.16 * k;
            pose.rx = 0.36 * k;
            pose.ry = 0;
            pose.rz = 0.08 * k;
          } else if (Math.min(p, 0.52) === p) {
            const t = (p - 0.20) / 0.32;
            const k = t * t * (2.5 - 1.5 * t);
            pose.ox = -0.06 - 0.18 * k;
            pose.oy = 0.10 - 0.28 * k;
            pose.oz = 0.16 - 0.44 * k;
            pose.rx = 0.36 - 1.54 * k;
            pose.ry = 0.15 * k;
            pose.rz = 0.08 + 0.14 * k;
          } else {
            pose.ox = -0.24;
            pose.oy = -0.18;
            pose.oz = -0.28;
            pose.rx = -1.18;
            pose.ry = 0.15;
            pose.rz = 0.22;
          }
        } else if (step === 2) {
          if (Math.min(p, 0.32) === p) {
            const k = 0.5 - 0.5 * Math.cos((p / 0.32) * Math.PI);
            pose.ox = -0.24 - 0.26 * k;
            pose.oy = -0.18 - 0.20 * k;
            pose.oz = -0.28 + 0.04 * k;
            pose.rx = -1.18 + 0.83 * k;
            pose.ry = 0.15 * (1 - k);
            pose.rz = 0.22 + 1.06 * k;
          } else {
            const t = (p - 0.32) / 0.68;
            const k = t * t * (2.5 - 1.5 * t);
            pose.ox = -0.50 + 0.62 * k;
            pose.oy = -0.38 + 0.52 * k;
            pose.oz = -0.24 - 0.12 * k;
            pose.rx = -0.35;
            pose.ry = 0;
            pose.rz = 1.28 - 1.70 * k;
          }
        } else {
          const st = window.fpMeleeAnim.sheatheStart;
          const k = 0.5 - 0.5 * Math.cos(p * Math.PI);
          const arcDip = Math.sin(p * Math.PI) * 0.06;
          pose.ox = st.ox * (1 - k);
          pose.oy = st.oy * (1 - k) - arcDip;
          pose.oz = st.oz * (1 - k) + arcDip * 0.4;
          pose.rx = st.rx * (1 - k) - arcDip * 1.3;
          pose.ry = st.ry * (1 - k);
          pose.rz = st.rz * (1 - k);
        }
      } else {
        const swing = Math.sin(p * Math.PI);
        pose.ox = -side * swing * 0.16;
        pose.oy = swing * 0.09;
        pose.oz = -swing * 0.34;
        pose.rx = -swing * (curHeldId ? 0.55 : 0.25);
        pose.ry = 0;
        pose.rz = side * swing * 0.35;
      }

      fpMeleePivot.position.set(baseX + pose.ox, baseY + pose.oy, baseZ + pose.oz);
      fpMeleePivot.rotation.set(rotX + pose.rx, rotY + pose.ry, rotZ + pose.rz);

      const inActiveSwing = (step === 1 && Math.max(p, 0.22) === p && Math.min(p, 0.65) === p) ||
                            (step === 2 && Math.max(p, 0.34) === p && Math.min(p, 0.88) === p);
       if (inActiveSwing) {
        const hitInfo = checkWeaponPhysicalCollision(window.fpMeleeAnim.dmgPending, isTwoHanded);
        if (hitInfo) {
          window.fpMeleeAnim.hasImpacted = true;
          window.fpMeleeAnim.impactHoldTimer = 0;
          window.fpMeleeAnim.camKickPitch = -0.042;
          if (hitInfo.type === 'creature') {
            window.spawnBloodMistEffect(hitInfo.point, isTwoHanded ? 26 : 14);
            if (typeof playBeep === 'function') {
              playBeep(72, 0.11, 0.24);
              setTimeout(() => playBeep(145, 0.08, 0.18), 30);
            }
          } else {
            if (typeof playBeep === 'function') playBeep(420, 0.06, 0.20);
          }
        }
      }



      if (!window.fpMeleeAnim.hasImpacted && (p === 1 || Math.max(p, 1) === p)) {
        if (isTwoHanded && step === 1) {
          if (window.isHoldingAttack && typeof window.triggerMeleeAttack === 'function') {
            window.triggerMeleeAttack();
          } else {
            window.fpMeleeAnim.sheatheStart = { ...pose };
            window.fpMeleeAnim.comboStep = 3;
            window.fpMeleeAnim.progress = 0;
          }
        } else if (isTwoHanded && step === 2) {
          window.fpMeleeAnim.sheatheStart = { ...pose };
          window.fpMeleeAnim.comboStep = 3;
          window.fpMeleeAnim.progress = 0;
        } else {
          window.fpMeleeAnim.active = false;
          window.fpMeleeAnim.comboStep = 1;
          if (window.isHoldingAttack && typeof window.triggerMeleeAttack === 'function') {
            window.triggerMeleeAttack();
          }
        }
      }
    }

    baseX += pose.ox;
    baseY += pose.oy;
    baseZ += pose.oz;
    rotX += pose.rx;
    rotY += pose.ry;
    rotZ += pose.rz;
  }

  // === 防穿墙战术缩臂检测：贴近墙体/障碍物时自动将手中武器与手电平滑向怀里收拢，彻底杜绝武器穿墙 ===
  let wallPullBack = 0;
  if (typeof camera !== 'undefined' && typeof checkWallCollision === 'function' && typeof yaw !== 'undefined') {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const sideX = Math.cos(yaw) * 0.16;
    const sideZ = -Math.sin(yaw) * 0.16;
    const probeDists = [0.42, 0.58, 0.74, 0.88];
    for (let i = 0; i !== probeDists.length; i++) {
      const d = probeDists[i];
      const px = camera.position.x + fwdX * d + sideX;
      const pz = camera.position.z + fwdZ * d + sideZ;
      if (checkWallCollision(px, pz)) {
        wallPullBack = Math.max(wallPullBack, (0.95 - d) * 0.58);
        break;
      }
    }
  }
  window._fpWallRetract = (window._fpWallRetract || 0) + (wallPullBack - (window._fpWallRetract || 0)) * 0.28;
  const retract = window._fpWallRetract;

  if (flHandSide !== 0 && retract !== 0 && Math.max(retract, 0.005) === retract) {
    fpFlashlightGroup.position.z += retract * 0.72;
    fpFlashlightGroup.position.y += retract * 0.18;
    fpFlashlightGroup.rotation.x += retract * 0.65;
  }

  if (typeof camera !== 'undefined' && typeof pitch !== 'undefined') {
    window.fpMeleeAnim.camKickPitch *= 0.80;
    camera.rotation.x = pitch + (window.fpMeleeAnim.camKickPitch || 0);
  }

  fpMeleePivot.position.set(baseX - retract * 0.16, baseY + retract * 0.22, baseZ + retract * 0.82);
  fpMeleePivot.rotation.set(rotX + retract * 0.85, rotY, rotZ - retract * 0.25);
}
