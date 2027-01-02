// =====================================================================
// 【独立测试插件 v3：纯雪花屏切出（No-clip）转场特效 + 调试快捷键】
// 引入方式：在 index.html 的 <script src="game_main.js"></script> 下方添加：
// <script src="debug_tester.js"></script>
// =====================================================================

(function () {
  if (window.__backroomsDebugPluginLoaded) return;
  window.__backroomsDebugPluginLoaded = true;

  // 1. 创建纯雪花屏全屏遮罩 Canvas
  const staticCanvas = document.createElement('canvas');
  staticCanvas.id = 'noclip-static-canvas';
  staticCanvas.style.cssText = [
    'position: fixed',
    'inset: 0',
    'width: 100vw',
    'height: 100vh',
    'pointer-events: none',
    'z-index: 9999',
    'display: none'
  ].join(';');
  document.body.appendChild(staticCanvas);

  const sCtx = staticCanvas.getContext('2d');
  // 使用适中内部分辨率（320x180）放大铺满全屏，既保证流畅 60fps，又有清晰的 CRT 电视雪花颗粒感
  const NOISE_W = 320;
  const NOISE_H = 180;
  staticCanvas.width = NOISE_W;
  staticCanvas.height = NOISE_H;

  function renderSnowFrame(alpha) {
    const img = sCtx.createImageData(NOISE_W, NOISE_H);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.random() > 0.5 ? 255 : 0;
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = Math.floor(255 * alpha);
    }
    sCtx.putImageData(img, 0, 0);
  }

  // 2. 纯电视雪花白噪音音效
  function playStaticNoiseSound(durationSec) {
    if (typeof audioCtx === 'undefined' || !audioCtx) return;
    try {
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const bufSize = Math.floor(audioCtx.sampleRate * durationSec);
      const buffer = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const src = audioCtx.createBufferSource();
      src.buffer = buffer;

      const bandpass = audioCtx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(1800, now);
      bandpass.Q.setValueAtTime(0.6, now);

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.005, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.12);
      gain.gain.setValueAtTime(0.055, now + durationSec * 0.72);
      gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      src.connect(bandpass);
      bandpass.connect(gain);
      gain.connect(audioCtx.destination);
      src.start(now);
    } catch (e) {}
  }

  // 3. 触发纯雪花屏切出转场函数（挂载到全局 window.triggerNoclipTransition）
  let isTransitioning = false;

  window.triggerNoclipTransition = function (targetLevel = 1) {
    if (isTransitioning) return;
    isTransitioning = true;

    const totalDuration = 1.45; // 总时长 1.45 秒：雪花渐满 -> 切换层级 -> 雪花消散
    const startTime = performance.now();
    let switched = false;

    staticCanvas.style.display = 'block';
    playStaticNoiseSound(totalDuration);

    function step(now) {
      const elapsed = (now - startTime) / 1000;
      const p = Math.min(1, elapsed / totalDuration);

      // 计算雪花屏不透明度：前 30% 快速铺满，中间 45% 完全白噪覆盖，后 25% 迅速消退
      let opacity = 1.0;
      if (p < 0.3) {
        opacity = p / 0.3;
      } else if (p > 0.75) {
        opacity = 1.0 - (p - 0.75) / 0.25;
      }

      renderSnowFrame(Math.max(0, Math.min(1, opacity)));

      // 在雪花屏完全铺满（55% 进度）时无痕切换至目标层级
      if (p >= 0.55 && !switched) {
        switched = true;
        if (typeof noclipWallPool !== 'undefined') {
          noclipWallPool.forEach(s => { s.active = false; s.mesh.visible = false; });
        }
        if (typeof startGame === 'function') {
          startGame(targetLevel, false);
        }
      }

      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        staticCanvas.style.display = 'none';
        isTransitioning = false;
      }
    }

    requestAnimationFrame(step);
  };

  // 4. 轻量级左下角调试提示条（按 P 可隐藏）
  const hudBadge = document.createElement('div');
  hudBadge.id = 'debug-tester-badge';
  hudBadge.style.cssText = [
    'position: fixed',
    'left: 12px',
    'bottom: 12px',
    'padding: 6px 10px',
    'background: rgba(10, 10, 10, 0.72)',
    'border: 1px solid rgba(255, 255, 255, 0.25)',
    'color: #e2e8f0',
    'font: 12px/1.5 monospace',
    'border-radius: 4px',
    'z-index: 9998',
    'pointer-events: none'
  ].join(';');
  hudBadge.innerHTML = '[测试插件] <b>N</b>:雪花屏切出 | <b>B</b>:刷切出点 | <b>M</b>:马尼拉 | <b>L</b>:切关 | <b>H</b>:满状态 | <b>P</b>:隐';
  document.body.appendChild(hudBadge);

  // 5. 绑定测试快捷键
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const code = e.code;

    if (code === 'KeyN') {
      const nextLv = (typeof currentLevel !== 'undefined' && currentLevel === 0) ? 1 : 0;
      window.triggerNoclipTransition(nextLv);
    } else if (code === 'KeyB') {
      if (typeof levelStartTime !== 'undefined') {
        levelStartTime = performance.now() - 65000;
        if (typeof showToast === 'function') showToast('测试：已跳过冷却，全图刷出雪花切出点');
      }
    } else if (code === 'KeyM') {
      if (typeof startGame === 'function') startGame(0, true);
    } else if (code === 'KeyL') {
      const nextLv = (typeof currentLevel !== 'undefined' && currentLevel === 0) ? 1 : 0;
      if (typeof startGame === 'function') startGame(nextLv, false);
    } else if (code === 'KeyH') {
      if (typeof sanity !== 'undefined') sanity = 100;
      if (typeof stamina !== 'undefined') stamina = 100;
      if (typeof thirst !== 'undefined') thirst = 100;
      if (typeof hunger !== 'undefined') hunger = 100;
      if (typeof updateSanityUI === 'function') updateSanityUI();
      if (typeof showToast === 'function') showToast('测试：理智 / 体力 / 饥饿 / 口渴 已全部回满');
    } else if (code === 'KeyP') {
      hudBadge.style.display = (hudBadge.style.display === 'none') ? 'block' : 'none';
    }
  });
})();