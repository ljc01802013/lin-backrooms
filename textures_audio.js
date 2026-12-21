/* =====================================================================
   【模块四：程序化纹理生成（无需外部图片文件）】
   ===================================================================== */
function createWallpaperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // 1. 泛黄陈旧底色与纵向暗纹条
  ctx.fillStyle = '#c9b86b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(155, 136, 58, 0.28)';
  for (let i = 0; i !== 16; i++) {
    ctx.fillRect(i * 16, 0, 7, 256);
  }

  // 2. 经典后室几何菱形暗纹
  ctx.strokeStyle = 'rgba(130, 112, 42, 0.45)';
  ctx.lineWidth = 1.5;
  for (let row = 0; row !== 6; row++) {
    for (let col = 0; col !== 8; col++) {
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
  for (let i = 0; i !== 8; i++) {
    const sx = Math.random() * 256;
    const sy = Math.random() * 220;
    const sr = 12 + Math.random() * 22;
    const grad = ctx.createRadialGradient(sx, sy, 2, sx, sy, sr);
    grad.addColorStop(0, 'rgba(110, 92, 34, 0.22)');
    grad.addColorStop(1, 'rgba(110, 92, 34, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i !== 300; i++) {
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

// 潮湿短绒地毯贴图
function createCarpetTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9e8f48';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i !== 3000; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(70,62,25,0.22)' : 'rgba(180,165,90,0.18)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(38, 38);
  return tex;
}

// 办公格栅天花板贴图
function createCeilingTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#524e38';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#29271b';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

// Level 1 宜居地带材质生成器
function createLevel1WallTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#585c60';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i !== 1800; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  ctx.fillStyle = 'rgba(18, 22, 26, 0.38)';
  ctx.fillRect(0, 200, 256, 56);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createLevel1FloorTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#474b4f';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i !== 3200; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(15,18,22,0.07)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  ctx.strokeStyle = 'rgba(20, 23, 26, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, 254, 254);

  const grad = ctx.createRadialGradient(130, 120, 8, 130, 120, 75);
  grad.addColorStop(0, 'rgba(22, 28, 35, 0.28)');
  grad.addColorStop(0.6, 'rgba(28, 34, 42, 0.14)');
  grad.addColorStop(1, 'rgba(28, 34, 42, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(18, 20, 24, 0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(40, 20);
  ctx.lineTo(75, 55);
  ctx.lineTo(68, 95);
  ctx.lineTo(105, 130);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 24);
  return tex;
}

/* =====================================================================
   【模块五：Web Audio 实时环境音效合成（电流嗡嗡声与心跳声）】
   ===================================================================== */
let audioCtx = null;
let humGain = null;

function initAudio() {
  try {
    if (audioCtx) {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    audioCtx = new AudioContext();
    const osc = audioCtx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(60, audioCtx.currentTime);
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140, audioCtx.currentTime);
    humGain = audioCtx.createGain();
    humGain.gain.setValueAtTime(0.035, audioCtx.currentTime);
    osc.connect(filter);
    filter.connect(humGain);
    humGain.connect(audioCtx.destination);
    osc.start();
  } catch (e) {
    console.warn('音频初始化已跳过:', e);
  }
}

function playBeep(freq, duration, vol = 0.12) {
  if (!audioCtx && typeof initAudio === 'function') initAudio();
  if (!audioCtx) return;
  if (audioCtx.state === 'suspended') audioCtx.resume();
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {}
}