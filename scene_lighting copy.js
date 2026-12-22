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

scene.fog = new THREE.FogExp2(0x1f1c12, 0.052);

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

function updateFlashlightPhysics(time, isMoving = false) {
  let handSide = 0;
  if (typeof playerGear !== 'undefined') {
    if (playerGear.hands[0] && playerGear.hands[0].id === 'flashlight') handSide = -1;
    else if (playerGear.hands[1] && playerGear.hands[1].id === 'flashlight') handSide = 1;
  }

  fpFlashlightGroup.visible = (handSide !== 0);
  fpFlLensMat.color.setHex((typeof flashlightOn !== 'undefined' && flashlightOn) ? 0xfff8dc : 0x222222);

  if (handSide === 0) return;

  const sideX = handSide * 0.18;
  const bobSpeed = isMoving ? 10.0 : 2.2;
  const bobAmount = isMoving ? 0.032 : 0.007;
  const swayX = Math.cos(time * bobSpeed * 0.5) * bobAmount;
  const swayY = Math.abs(Math.sin(time * bobSpeed)) * bobAmount;

  fpFlashlightGroup.position.set(handSide * 0.36 + swayX * 0.25, -0.26 + swayY * 0.25, -0.35);
  _flPosOffset.set(sideX + swayX * 0.25, -0.24 + swayY * 0.25, -0.15);
  flashlight.position.lerp(_flPosOffset, 0.35);

  _flTargetPos.set(handSide * 0.55 + swayX * 0.8, -0.12 + swayY * 0.8, -8);
  flashlight.target.position.lerp(_flTargetPos, 0.3);
}
