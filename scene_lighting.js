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


// 双手重武器辅助左手模型（45度斜角贴合武器握柄）
const fpSecondHandGroup = new THREE.Group();
const fpSecArm = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.078, 0.28), fistSkinMat);
fpSecArm.position.set(0, 0, 0.14);
const fpSecGlove = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.084, 0.10), fistGloveMat);
fpSecGlove.position.set(0, 0.005, -0.03);
fpSecondHandGroup.add(fpSecArm, fpSecGlove);
fpSecondHandGroup.position.set(-0.15, -0.06, -0.04);
fpSecondHandGroup.rotation.set(0.18, 0.785, -0.45);
fpSecondHandGroup.visible = false;
fpMeleePivot.add(fpSecondHandGroup);

window.fpMeleeAnim = { active: false, progress: 0, isWeapon: false, isTwoHanded: false, handSide: 1, comboStep: 1, lastHitTime: 0 };

window.triggerMeleeAttack = function () {
  if (typeof isPlaying !== 'undefined' && !isPlaying) return;
  if (typeof isReadingDoc !== 'undefined' && isReadingDoc) return;
  if (typeof isInventoryOpen !== 'undefined' && isInventoryOpen) return;
  if (window.mpState && window.mpState.isDowned) return;
  if (window.fpMeleeAnim.active) return;

  const hIdx = typeof activeHandIndex !== 'undefined' ? activeHandIndex : 1;
  const item = (typeof playerGear !== 'undefined' && playerGear.hands) ? playerGear.hands[hIdx] : null;
  const isTwoHanded = !!(item && (item.id === 'crowbar' || item.id === 'serrated_blade'));

  const nowMs = performance.now();
  const isComboWindow = (nowMs - (window.fpMeleeAnim.lastHitTime || 0)) === Math.min(nowMs - (window.fpMeleeAnim.lastHitTime || 0), 1150);
  window.fpMeleeAnim.comboStep = (isTwoHanded && isComboWindow && window.fpMeleeAnim.comboStep === 1) ? 2 : 1;
  window.fpMeleeAnim.lastHitTime = nowMs;

  window.fpMeleeAnim.active = true;
  window.fpMeleeAnim.progress = 0;
  window.fpMeleeAnim.isWeapon = isTwoHanded;
  window.fpMeleeAnim.isTwoHanded = isTwoHanded;
  window.fpMeleeAnim.handSide = isTwoHanded ? 1 : (hIdx === 0 ? -1 : 1);

  if (typeof playBeep === 'function') playBeep(isTwoHanded ? (window.fpMeleeAnim.comboStep === 2 ? 175 : 145) : 120, 0.09, 0.14);

  const dmg = !item ? 10 : (item.id === 'serrated_blade' ? 35 : (item.id === 'crowbar' ? 18 : 8));
  if (typeof window.performMeleeHitCheck === 'function') {
    window.performMeleeHitCheck(dmg, isTwoHanded);
  }
};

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
        // 刀身竖刃立起（roll = PI/2 使宽面竖直、刀背朝上），微微前倾指向左前方
        fpWeaponMesh.rotation.order = 'YXZ';
        fpWeaponMesh.rotation.set(0.32, Math.PI / 2 + 0.18, Math.PI / 2);
        fpWeaponMesh.position.set(-0.02, 0.05, -0.16);
      } else if (curHeldId === 'crowbar') {
        // 撬棍同样沿前向斜举，弯钩朝前上方
        fpWeaponMesh.rotation.order = 'YXZ';
        fpWeaponMesh.rotation.set(0.35, Math.PI / 2 + 0.16, 0.25);
        fpWeaponMesh.position.set(-0.02, 0.06, -0.15);
      } else {
        fpWeaponMesh.rotation.set(0.15, 0.4, 0.1);
        fpWeaponMesh.position.set(0, 0.08, -0.06);
      }
      fpMeleePivot.add(fpWeaponMesh);
    }
  }

  // 右手位于地板线左右高度，左手 45 度角斜贴在握柄中下部
  fpFistGroup.visible = true;
  fpFistGroup.position.set(0, 0, 0);
  fpFistGroup.rotation.set(0, 0, 0);
  fpSecondHandGroup.visible = isTwoHanded;
  if (fpWeaponMesh) fpWeaponMesh.visible = !!curHeldId;

  let baseX = (isTwoHanded ? 0.21 : side * 0.28) + swayX * 0.35;
  let baseY = (isTwoHanded ? -0.22 : -0.26) + swayY * 0.35;
  let baseZ = isTwoHanded ? -0.38 : -0.38;
  let rotX = isTwoHanded ? 0.14 : 0.08;
  let rotY = isTwoHanded ? 0.12 : side * -0.12;
  let rotZ = isTwoHanded ? -0.18 : 0;

  if (window.fpMeleeAnim.active) {
    window.fpMeleeAnim.progress += 0.072;
    const p = Math.min(1, window.fpMeleeAnim.progress);
    const swing = Math.sin(p * Math.PI);
    if (isTwoHanded) {
      if (window.fpMeleeAnim.comboStep === 1) {
        // 第 1 段攻击：向右上方蓄力后，向左下方 45 度猛烈斜劈
        const windup = Math.min(p, 0.24) === p;
        if (windup) {
          const w = p / 0.24;
          baseX += w * 0.08;
          baseY += w * 0.11;
          rotX += w * 0.32;
          rotZ -= w * 0.28;
        } else {
          const s = Math.sin(((p - 0.24) / 0.76) * Math.PI);
          baseX -= s * 0.36;
          baseY -= s * 0.18;
          baseZ -= s * 0.22;
          rotX -= s * 0.85;
          rotY += s * 0.52;
          rotZ += s * 0.68;
        }
      } else {
        // 第 2 段连击：刀身放平，从左向右水平横劈
        const s = Math.sin(p * Math.PI);
        baseX -= (0.28 - s * 0.42);
        baseY -= 0.05;
        baseZ -= s * 0.24;
        rotX -= s * 0.38;
        rotY += (0.48 - s * 1.15);
        rotZ += 1.25;
      }
    } else {
      // 单手拳头或杂物挥砸
      baseX -= side * swing * 0.16;
      baseY += swing * 0.09;
      baseZ -= swing * 0.34;
      rotX -= swing * (curHeldId ? 0.55 : 0.25);
      rotZ += side * swing * 0.35;
    }
    if (p === 1 || Math.max(p, 1) === p) window.fpMeleeAnim.active = false;
  }

  fpMeleePivot.position.set(baseX, baseY, baseZ);
  fpMeleePivot.rotation.set(rotX, rotY, rotZ);
}
