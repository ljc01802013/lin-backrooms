/* =====================================================================
   【模块九：玩家状态、无摇杆触屏与键盘控制、战术背包与碰撞检测 (inventory_controls.js)】
   ===================================================================== */
let isPlaying = false;
let flashlightOn = false;
let stamina = 100;
let collectedTapes = 0;
let exitUnlocked = true;
let yaw = 0;
let pitch = 0;

const keys = {};
let touchSprint = false;
let isMovingForwardTouch = false;
let lastTouchX = 0, lastTouchY = 0;

// 统一交互执行函数（PC 按 E & 移动端点击图标共用：档案 + 木门 + 幻觉假门 + 真出口门）
function triggerInteraction() {
  if (!isPlaying || isReadingDoc) return;

  // -1. 优先救援准星前方的濒死队友（消耗 1瓶杏仁水 + 1卷绷带）
  if (typeof window.tryReviveTargetTeammate === 'function' && window.tryReviveTargetTeammate()) {
    return;
  }

  // 0.5 角落木架一次性【领取新手物资】（领取后永久锁定不可二次交互）
  if (typeof window.canClaimStarterKit !== 'undefined' && window.canClaimStarterKit && window.manilaStarterRack && !window.manilaStarterRack.claimed) {
    if (equippedBackpack) {
      showToast('你已经装备了背包，请先卸下后再领取！');
      return;
    }
    window.manilaStarterRack.claimed = true;
    window.canClaimStarterKit = false;
    if (Array.isArray(window.manilaStarterRack.bagMeshes) && window.manilaStarterRack.bagMeshes.length !== 0) {
      window.manilaStarterRack.bagMeshes[0].visible = false;
    }
    equippedBackpack = { id: 'backpack', name: '新手背包', slots: 16 };
    playerGear.bag = Array(16).fill(null);
    playerGear.bag[0] = { ...ITEM_DEFS.almond_water };
    playerGear.bag[1] = { ...ITEM_DEFS.flashlight };
    playerGear.bag[2] = { ...ITEM_DEFS.dragon_meat_can };
    playerGear.bag[3] = { ...ITEM_DEFS.bandage };
    playerGear.bag[7] = { ...ITEM_DEFS.bandage };
    if (typeof window.triggerPickupHandAnim === 'function') window.triggerPickupHandAnim('backpack');
    if (typeof playBeep === 'function') playBeep(680, 0.14, 0.14);
    showToast('已领取【新手背包】及新手物资（水/龙肉/手电/绷带×2）');
    syncAllGearUI();
    return;
  }

  // 1. 阅读桌上的 M.E.G. 档案
  if (typeof canReadMegDoc !== 'undefined' && canReadMegDoc) {
    openMegDocument();
    return;
  }

  // 0.3 秒伸手拾取动画播放期间不可打断
  if (window.fpPickupAnim && window.fpPickupAnim.active) return;

  // 0. 优先拾取准星正对准的物资（指哪拿哪 + 触发 0.3 秒不可打断伸手动画）
  if (typeof window.hoveredPickup !== 'undefined' && window.hoveredPickup && !window.hoveredPickup.picked) {
    const p = window.hoveredPickup;
    const pIdx = worldPickups.indexOf(p);
    if (p.itemId === 'backpack') {
      if (equippedBackpack) {
        showToast('你已经装备了背包！');
        return;
      }
      if (typeof window.triggerPickupHandAnim === 'function') window.triggerPickupHandAnim('backpack');
      equippedBackpack = { id: 'backpack', name: '新手背包', slots: 16 };
      p.picked = true;
      scene.remove(p.mesh);
      window.hoveredPickup = null;
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('PICKUP_ITEM', { pickupIdx: pIdx, dropUid: p.dropUid || '' });
      }
      if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();

      playBeep(660, 0.12, 0.12);
      showToast('已装备【新手背包】！');
      if (isInventoryOpen) renderInventoryUI();
      return;
    } else if (tryPickupItem(p.itemId)) {
      p.picked = true;
      scene.remove(p.mesh);
      window.hoveredPickup = null;
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('PICKUP_ITEM', { pickupIdx: pIdx, dropUid: p.dropUid || '' });
      }
      if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();
      playBeep(580, 0.1, 0.1);
      if (p.itemId === 'flashlight' && !flashlightOn) {
        toggleFlashlight();
      }
      return;
    }
  }

  // 1.5 打开准星瞄准的 M.E.G. 随机补给箱
  if (typeof window.hoveredSupplyCrate !== 'undefined' && window.hoveredSupplyCrate && !window.hoveredSupplyCrate.opened) {
    if (typeof window.openSupplyCrate === 'function') {
      window.openSupplyCrate(window.hoveredSupplyCrate, false);
      return;
    }
  }

  // 2. 开关马尼拉安全屋 4 扇木门
  if (typeof window.activeManilaDoor !== 'undefined' && window.activeManilaDoor) {

    window.activeManilaDoor.open = !window.activeManilaDoor.open;
    const dIdx = manilaDoors.indexOf(window.activeManilaDoor);
    if (dIdx !== -1 && typeof window.broadcastWorldEvent === 'function') {
      window.broadcastWorldEvent('TOGGLE_DOOR', { doorIdx: dIdx, open: window.activeManilaDoor.open });
    }
    if (typeof playBeep === 'function') playBeep(240, 0.08, 0.12);
    return;
  }

  // 3. 尝试推开【幻觉假门】（仅当准星射线命中假门时生效）
  if (window.activeFakeDoor && typeof fakeDoorGroup !== 'undefined' && fakeDoorGroup && fakeDoorGroup.visible) {
    fakeDoorGroup.visible = false;
    window.activeFakeDoor = false;
    if (typeof reduceSanity === 'function') {
      reduceSanity(18, '幻觉门扉：指尖触碰到的只有冰冷空气...');
    } else {
      sanity = Math.max(0, sanity - 18);
      if (typeof updateSanityUI === 'function') updateSanityUI();
    }
    playBeep(110, 0.35, 0.25);
    return;
  }
}


// 绑定交互提示框点击/触摸事件（全文件唯一绑定 + 180ms防重锁 + 加大触屏热区）
if (typeof interactPromptEl !== 'undefined' && interactPromptEl) {
  interactPromptEl.style.pointerEvents = 'auto';
  interactPromptEl.style.cursor = 'pointer';
  interactPromptEl.style.zIndex = '50';
  interactPromptEl.style.padding = '10px 20px';

  let lastInteractTap = 0;
  const onPromptTap = (e) => {
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    const nowTime = performance.now();
    if (nowTime - lastInteractTap < 180) return;
    lastInteractTap = nowTime;
    triggerInteraction();
  };

  interactPromptEl.addEventListener('touchstart', onPromptTap, { passive: false });
  interactPromptEl.addEventListener('mousedown', onPromptTap);
}

window.addEventListener('keydown', e => {
  if (e.repeat) return;
  if (typeof isInventoryOpen !== 'undefined' && isInventoryOpen) {
    if (e.code === 'KeyB' && isPlaying) toggleInventory();
    return;
  }
  keys[e.code] = true;

  if (e.code === 'KeyR' && typeof isPlaying !== 'undefined' && isPlaying) {

    if (e.cancelable) e.preventDefault();
    window.isHoldingAttack = true;
    if (typeof window.triggerMeleeAttack === 'function') window.triggerMeleeAttack();
    return;
  }
  if (e.code === 'KeyV' && isPlaying) toggleEntityTransform();
  if (e.code === 'KeyF' && isPlaying) useActiveHandItem();
  if (e.code === 'KeyE') {
    triggerInteraction();
    return;
  }
  if (e.code === 'Digit1') selectAllBarSlot('hand', 0);
  if (e.code === 'Digit2') selectAllBarSlot('hand', 1);
  if (e.code === 'Digit3') selectAllBarSlot('pocket', 0);
  if (e.code === 'Digit4') selectAllBarSlot('pocket', 1);
  if (e.code === 'Digit5') selectAllBarSlot('pocket', 2);
  if (e.code === 'Digit6') selectAllBarSlot('pocket', 3);
  if (e.code === 'KeyB' && isPlaying) toggleInventory();
  if (e.code === 'KeyG' && isPlaying && typeof window.dropCurrentOrSelectedItem === 'function') {
    window.dropCurrentOrSelectedItem();
  }
  if (e.code === 'Space' && isPlaying && typeof window.triggerPlayerJump === 'function') {
    window.triggerPlayerJump();
  }
  if (e.code === 'KeyC' && isPlaying && typeof window.triggerPlayerCrouchOrSlide === 'function') {
    window.triggerPlayerCrouchOrSlide();
  }
  if ((e.code === 'ArrowUp' || e.code === 'ArrowDown') && isPlaying && typeof window.moveInteractListCursor === 'function') {
    if (window.moveInteractListCursor(e.code === 'ArrowUp' ? -1 : 1)) {
      keys[e.code] = false;
      if (e.cancelable) e.preventDefault();
    }
  }
});

window.addEventListener('wheel', e => {
  if (!isPlaying || isInventoryOpen || isReadingDoc) return;
  if (typeof window.moveInteractListCursor === 'function' && e.deltaY !== 0) {
    window.moveInteractListCursor(Math.max(e.deltaY, 0) === e.deltaY ? 1 : -1);
  }
}, { passive: true });


window.addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'KeyR') window.isHoldingAttack = false;
});

document.addEventListener('mousemove', e => {
  if (!isPlaying || isInventoryOpen || document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.0022;
  pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0022));
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !isPlaying || isInventoryOpen) return;
  if (document.pointerLockElement !== renderer.domElement) {
    if (renderer.domElement.requestPointerLock) {
      try { renderer.domElement.requestPointerLock(); } catch (err) {}
    }
  } else {
    window.isHoldingAttack = true;
    if (typeof window.triggerMeleeAttack === 'function') window.triggerMeleeAttack();
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) window.isHoldingAttack = false;
});
window.addEventListener('blur', () => { window.isHoldingAttack = false; });




// === 移动端虚拟摇杆 + 右半屏滑屏转视角 + 点击切换冲刺 ===
const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
let joyTouchId = null;
let joyMoveX = 0; // 左右移动分量 (-1 ~ 1)
let joyMoveY = 0; // 前后移动分量 (-1 ~ 1)
let lookTouchId = null;

// 1. 左下角虚拟摇杆独立触摸追踪
joystickZone.addEventListener('touchstart', e => {
  if (e.cancelable) e.preventDefault();
  e.stopPropagation();
  if (joyTouchId === null && e.changedTouches.length > 0) {
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoystick(t.clientX, t.clientY);
  }
}, { passive: false });

joystickZone.addEventListener('touchmove', e => {
  if (e.cancelable) e.preventDefault();
  e.stopPropagation();
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === joyTouchId) {
      updateJoystick(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
      break;
    }
  }
}, { passive: false });

function resetJoystick(e) {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === joyTouchId) {
      joyTouchId = null;
      joyMoveX = 0;
      joyMoveY = 0;
      joystickKnob.style.transform = 'translate(0px, 0px)';
      break;
    }
  }
}
joystickZone.addEventListener('touchend', resetJoystick);
joystickZone.addEventListener('touchcancel', resetJoystick);

function updateJoystick(clientX, clientY) {
  const rect = joystickZone.getBoundingClientRect();
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const maxRadius = rect.width / 2 - 12;

  let dx = clientX - centerX;
  let dy = clientY - centerY;
  const dist = Math.hypot(dx, dy);
  if (dist > maxRadius) {
    dx = (dx / dist) * maxRadius;
    dy = (dy / dist) * maxRadius;
  }
  joystickKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  joyMoveX = dx / maxRadius;
  joyMoveY = -dy / maxRadius; // 向上推为前进(+1)
}

// 2. 屏幕其余区域单指滑动旋转视角（不与左下角摇杆及拾取面板冲突，打开背包时锁死）
window.addEventListener('touchstart', e => {
  if (!isPlaying || isInventoryOpen) return;
  if (e.target && e.target.closest && (e.target.closest('#interact-prompt') || e.target.closest('#ar-pickup-panel'))) return;

  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier !== joyTouchId && lookTouchId === null) {

      lookTouchId = t.identifier;
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
    }
  }
}, { passive: true });

window.addEventListener('touchmove', e => {
  if (!isPlaying || isInventoryOpen) return;
  for (let i = 0; i < e.changedTouches.length; i++) {
    const t = e.changedTouches[i];
    if (t.identifier === lookTouchId) {
      const dx = t.clientX - lastTouchX;
      const dy = t.clientY - lastTouchY;
      yaw -= dx * 0.0055;
      pitch = Math.max(-1.3, Math.min(1.3, pitch - dy * 0.0055));
      lastTouchX = t.clientX;
      lastTouchY = t.clientY;
    }
  }
}, { passive: true });


window.addEventListener('touchend', e => {
  for (let i = 0; i < e.changedTouches.length; i++) {
    if (e.changedTouches[i].identifier === lookTouchId) {
      lookTouchId = null;
    }
  }
});

const btnLight = document.getElementById('btn-light');
const btnSprint = document.getElementById('btn-sprint');
let activeHandIndex = 0; // 当前激活的手：0 = 左手，1 = 右手

function hasFlashlightItem() {
  return playerGear.hands.some(it => it && it.id === 'flashlight');
}

function toggleFlashlight() {
  if (!hasFlashlightItem()) return; // 没拿手电直接静默返回，不弹多余提示
  flashlightOn = !flashlightOn;
  flashlight.intensity = flashlightOn ? FLASHLIGHT_CFG.intensity : 0;
  const lightEl = document.getElementById('light-state');
  if (lightEl) lightEl.innerText = flashlightOn ? '开启' : '关闭';
  playBeep(flashlightOn ? 520 : 320, 0.08, 0.1);
}

// 核心：根据当前激活手里的物品，按 F 或点移动端按钮触发不同功能
function useActiveHandItem() {
 
  const item = playerGear.hands[activeHandIndex];
  if (!item) {
    showToast(`${activeHandIndex === 0 ? '左手' : '右手'}空空如也！`);
    return;
  }



  if (item.id === 'flashlight') {
    toggleFlashlight();
   } else if (item.id === 'almond_water') {
    playerGear.hands[activeHandIndex] = { ...ITEM_DEFS.empty_bottle };
    if (typeof window.triggerDrinkBottleAnim === 'function') window.triggerDrinkBottleAnim(activeHandIndex);
    if (typeof thirst !== 'undefined') thirst = Math.min(100, thirst + 35);
    if (typeof sanity !== 'undefined') sanity = Math.min(100, sanity + 15);
    if (typeof updateSanityUI === 'function') updateSanityUI();
    playBeep(440, 0.12, 0.14);
    setTimeout(() => playBeep(580, 0.15, 0.14), 180);
    showToast('饮用了【杏仁水】：口渴 +35，理智 +15 SAN（获得空玻璃瓶）');
    syncAllGearUI();

   } else if (item.id === 'ration') {
    playerGear.hands[activeHandIndex] = null;
    if (typeof hunger !== 'undefined') hunger = Math.min(100, hunger + 40);
    if (typeof updateSanityUI === 'function') updateSanityUI();
    playBeep(560, 0.15, 0.12);
    showToast('食用了【皇家口粮】：饥饿 +40');
    syncAllGearUI();
  } else if (item.id === 'dragon_meat_can') {
    playerGear.hands[activeHandIndex] = null;
    if (typeof hunger !== 'undefined') hunger = Math.min(100, hunger + 50);
    if (typeof sanity !== 'undefined') sanity = Math.min(100, sanity + 30);
    if (typeof stamina !== 'undefined') stamina = Math.min(window.MAX_STAMINA || 100, stamina + 25);
    if (typeof updateSanityUI === 'function') updateSanityUI();
    playBeep(620, 0.16, 0.14);
    showToast('食用了【龙肉罐头】：生命 +30，饱食 +50');
    syncAllGearUI();
  } else if (item.id === 'battery') {
    playerGear.hands[activeHandIndex] = null;
    playBeep(700, 0.12, 0.12);
    showToast('已使用【碱性电池】，设备电力已补充！');
    syncAllGearUI();
  } else {
    showToast(`挥动了【${item.name}】`);
  }
}

// 刷新移动端功能按钮：空手隐藏，拿不同东西显示对应文字
function updateMobileActionBtn() {
  if (!btnLight) return;
  if (!showVirtualControls) {
    btnLight.style.display = 'none';
    return;
  }
    const item = (typeof playerGear !== 'undefined') ? playerGear.hands[activeHandIndex] : null;
  if (!item || item.id === 'crowbar' || item.id === 'serrated_blade') {
    btnLight.style.display = 'none';
    return;
  }

 
  const labelMap = {
    flashlight: '手电',
    almond_water: '饮用',
    ration: '食用',
    dragon_meat_can: '食用',
    battery: '充电'
  };

  btnLight.innerText = labelMap[item.id] || '使用';
  btnLight.style.display = 'flex';
}

function toggleMobileSprint(e) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  touchSprint = !touchSprint;
  btnSprint.classList.toggle('sprint-on', touchSprint);
  btnSprint.innerText = touchSprint ? '冲刺中' : '冲刺';
}

function handleLightBtn(e) {
  if (e.cancelable) e.preventDefault();
  e.stopPropagation();
  useActiveHandItem();
}
function handleSprintBtn(e) {
  if (e.cancelable) e.preventDefault();
  e.stopPropagation();
  toggleMobileSprint();
}

btnLight.addEventListener('touchstart', handleLightBtn, { passive: false });
btnLight.addEventListener('mousedown', handleLightBtn);
btnSprint.addEventListener('touchstart', handleSprintBtn, { passive: false });
btnSprint.addEventListener('mousedown', handleSprintBtn);
// === 移动端专属战术动作按钮组（自适应 vmin + 右下角圆形扇形弧形排列） ===
(function initMobileTacticalButtons() {
  const mc = document.getElementById('mobile-controls');
  if (!mc || document.getElementById('btn-mobile-attack')) return;

  // 将容器改为右下角自适应扇形锚点区，彻底告别溢屏竖排
  mc.style.cssText = 'position:fixed; right:max(14px, 3vw); bottom:max(16px, 3vh); width:clamp(185px, 34vmin, 250px); height:clamp(185px, 34vmin, 250px); display:block; pointer-events:none; z-index:22;';

  const makeActBtn = (id, label, borderColor, bgColor, onTrigger) => {
    const b = document.createElement('button');
    b.id = id;
    b.className = 'touch-btn';
    b.innerText = label;
    b.style.cssText = `position:absolute; border-radius:50%; border:2px solid ${borderColor}; background:${bgColor}; color:#fff; font-weight:bold; display:flex; align-items:center; justify-content:center; touch-action:none; user-select:none; pointer-events:auto; box-shadow:0 3px 12px rgba(0,0,0,0.65); padding:0;`;
    let lastTap = 0;
    const handler = (e) => {
      if (e.cancelable) e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - lastTap !== now && Math.min(now - lastTap, 160) !== 160) return;
      lastTap = now;
      onTrigger();
    };
    b.addEventListener('touchstart', handler, { passive: false });
    b.addEventListener('mousedown', handler);
    mc.appendChild(b);
    return b;
  };

  const btnAtk = makeActBtn('btn-mobile-attack', '攻击', '#f87171', 'rgba(155, 32, 32, 0.82)', () => {
    window.isHoldingAttack = true;
    if (typeof window.triggerMeleeAttack === 'function') window.triggerMeleeAttack();
  });
  const stopHoldAtk = () => { window.isHoldingAttack = false; };
  btnAtk.addEventListener('touchend', stopHoldAtk);
  btnAtk.addEventListener('touchcancel', stopHoldAtk);
  btnAtk.addEventListener('mouseup', stopHoldAtk);
  btnAtk.addEventListener('mouseleave', stopHoldAtk);

  const btnJump = makeActBtn('btn-mobile-jump', '跳跃', '#60a5fa', 'rgba(30, 64, 120, 0.78)', () => {
    if (typeof window.triggerPlayerJump === 'function') window.triggerPlayerJump();
  });
  const btnSlide = makeActBtn('btn-mobile-slide', '蹲/铲', '#fbbf24', 'rgba(120, 82, 20, 0.78)', () => {
    if (typeof window.triggerPlayerCrouchOrSlide === 'function') window.triggerPlayerCrouchOrSlide();
  });
  const btnDrop = makeActBtn('btn-mobile-drop', '丢弃', '#a3a3a3', 'rgba(55, 55, 55, 0.76)', () => {
    if (typeof window.dropCurrentOrSelectedItem === 'function') window.dropCurrentOrSelectedItem();
  });

  // 圆形扇形布局定位（以右下角攻击大键为圆心，外环卫星按钮按弧度均匀分布）
  const applyArcLayout = () => {
    const mainSize = 'clamp(56px, 11.5vmin, 74px)';
    const subSize  = 'clamp(42px, 8.6vmin, 54px)';
    const fontMain = 'clamp(13px, 2.4vmin, 16px)';
    const fontSub  = 'clamp(10px, 1.9vmin, 12.5px)';

    // 右下角核心主按钮：攻击
    Object.assign(btnAtk.style, {
      right: '2%', bottom: '2%', width: mainSize, height: mainSize, fontSize: fontMain
    });

    // 外圈扇形卫星按钮（按极坐标角度从正上方 90° 逆时针弧形展开到正左方 180°）
    const orbitBtns = [
      { el: btnJump,  deg: 92 },   // 正上方偏左：跳跃
      { el: btnSprint, deg: 122 }, // 左上方：冲刺
      { el: btnSlide, deg: 152 },  // 左偏上：蹲/铲
      { el: btnDrop,  deg: 180 }   // 正左方：丢弃
    ];
    orbitBtns.forEach(({ el, deg }) => {
      if (!el) return;
      const rad = (deg * Math.PI) / 180;
      const rPct = 58; // 扇形半径百分比
      const rightPct = 6 - Math.cos(rad) * rPct;
      const bottomPct = 6 + Math.sin(rad) * rPct;
      Object.assign(el.style, {
        position: 'absolute',
        right: rightPct.toFixed(1) + '%',
        bottom: bottomPct.toFixed(1) + '%',
        width: subSize,
        height: subSize,
        fontSize: fontSub,
        pointerEvents: 'auto'
      });
    });

    // 手电/饮用功能按钮放在攻击键内侧斜上方（不与外圈冲突）
    if (btnLight) {
      Object.assign(btnLight.style, {
        position: 'absolute',
        right: '36%',
        bottom: '34%',
        width: subSize,
        height: subSize,
        fontSize: fontSub,
        pointerEvents: 'auto',
        border: '2px solid #fde047',
        background: 'rgba(65, 58, 22, 0.84)'
      });
    }
  };

  applyArcLayout();
  window.addEventListener('resize', applyArcLayout);
})();


let showVirtualControls = true;
window.toggleVirtualControls = function() {
  showVirtualControls = !showVirtualControls;
  document.getElementById('mobile-controls').style.display = showVirtualControls ? 'flex' : 'none';
  document.getElementById('joystick-zone').style.display = showVirtualControls ? 'block' : 'none';
  const toggleBtn = document.getElementById('toggle-virtual-btn');
  if (toggleBtn) toggleBtn.innerText = showVirtualControls ? '已开启' : '已关闭';
  updateMobileActionBtn();
};

window.toggleVirtualControls = function() {
  showVirtualControls = !showVirtualControls;
  const displayVal = showVirtualControls ? 'flex' : 'none';
  document.getElementById('mobile-controls').style.display = displayVal;
  document.getElementById('joystick-zone').style.display = showVirtualControls ? 'block' : 'none';
  const toggleBtn = document.getElementById('toggle-virtual-btn');
  if (toggleBtn) toggleBtn.innerText = showVirtualControls ? '已开启' : '已关闭';
};

// === 物品数据库（含精确网格宽高 w × h 与 3D 建模图标渲染器） ===
const ITEM_DEFS = {
  backpack:       { id: 'backpack',       name: '新手背包',     w: 2, h: 2, size: 4, icon: '🎒', desc: '2×2格 | 扩展 16 格随身存储空间，丢弃时内部物资一并掉落' },
  flashlight:     { id: 'flashlight',     name: '战术手电',     w: 1, h: 2, size: 2, icon: '🔦', desc: '2格 (1×2) | 按F或点按钮开关照明' },
  battery:        { id: 'battery',        name: '碱性电池',     w: 1, h: 1, size: 1, icon: '🔋', desc: '1格 (1×1) | 恢复手电筒电量' },
  almond_water:   { id: 'almond_water',   name: '杏仁水',       w: 1, h: 2, size: 2, icon: '🧴', desc: '2格 (1×2) | 恢复体力并缓解口渴' },
  empty_bottle:   { id: 'empty_bottle',   name: '空玻璃瓶',     w: 1, h: 2, size: 2, icon: '🫙', desc: '2格 (1×2) | 喝完杏仁水留下的玻璃瓶' },
  bandage:        { id: 'bandage',        name: '无菌绷带',     w: 1, h: 1, size: 1, icon: '🩹', desc: '1格 (1×1) | 配合杏仁水救援濒死队友' },
  ration:         { id: 'ration',         name: '皇家口粮',     w: 1, h: 2, size: 2, icon: '🥫', desc: '2格 (1×2) | 大幅恢复饥饿值' },
  dragon_meat_can:{ id: 'dragon_meat_can',name: '龙肉罐头',     w: 1, h: 1, size: 1, icon: '🥩', desc: '1格 (1×1) | M.E.G.特供高能肉罐头，大幅恢复生命与饱食' },
  crowbar:        { id: 'crowbar',        name: '撬棍',         w: 1, h: 4, size: 4, icon: '🦯', desc: '4格 (1×4) | 双手重型近战工具' },
  serrated_blade: { id: 'serrated_blade', name: '锯齿骨刃',     w: 1, h: 4, size: 4, icon: '🗡️', desc: '4格 (1×4) | 武器派双持异常利刃' },
  beast_core:     { id: 'beast_core',     name: '猎犬兽核',     w: 2, h: 2, size: 4, icon: '🔮', desc: '2×2格 | 2级猎犬融合核心' },
  hound_tooth:    { id: 'hound_tooth',    name: '锯齿犬齿',     w: 1, h: 1, size: 1, icon: '🦷', desc: '1格 (1×1) | 锻造锯齿骨刃关键材料' },
  moth_dust:      { id: 'moth_dust',      name: '微光磷粉',     w: 1, h: 1, size: 1, icon: '✨', desc: '1格 (1×1) | 1级飞蛾掉落微光粉末' },
  flash_bomb:     { id: 'flash_bomb',     name: '磷粉闪光爆弹', w: 1, h: 1, size: 1, icon: '💣', desc: '1格 (1×1) | 按F引爆强光致盲实体' }
};

// 将 PropModels 3D 建模直接渲染为透明底高清全彩图标（自动包围盒居中缩放 + ACES色彩映射，绝不过曝发白）
window._itemModelThumbCache = window._itemModelThumbCache || {};
window.getItemModelThumbUrl = function (itemId) {
  const cacheKey = itemId + '_hd256';
  if (window._itemModelThumbCache[cacheKey]) return window._itemModelThumbCache[cacheKey];
  if (typeof THREE === 'undefined' || !window.PropModels || typeof window.PropModels.createDropItemModel !== 'function') return '';
  try {
    const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    r.setSize(256, 256);

    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.92;
    const s = new THREE.Scene();
    const c = new THREE.PerspectiveCamera(36, 1, 0.05, 10);

    // 柔和三点布光：保留金属、红漆、骨质与紫色晶体的丰富色彩与明暗对比
    s.add(new THREE.AmbientLight(0xffffff, 0.55));
    const keyLight = new THREE.DirectionalLight(0xfff8e7, 1.15);
    keyLight.position.set(1.5, 2.5, 2.0);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rimLight.position.set(-1.5, -1.0, -1.2);
    s.add(keyLight, rimLight);

      const model = window.PropModels.createDropItemModel(itemId);
    if (itemId === 'crowbar' || itemId === 'serrated_blade') {
      model.rotation.set(0.15, 0.22, Math.PI / 2);
    } else {
      model.rotation.set(0.25, 0.45, 0);
    }
    s.add(model);


    // 根据模型真实包围盒自动居中并计算最佳镜头距离，让物品填满格子不显小
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.15);
    const dist = (maxDim / 2) / Math.tan((18 * Math.PI) / 180) * 1.28;
    c.position.set(center.x, center.y + dist * 0.18, center.z + dist);
    c.lookAt(center);

      r.render(s, c);
    const url = r.domElement.toDataURL('image/png');
    r.dispose();
    window._itemModelThumbCache[cacheKey] = url;
    return url;
  } catch (e) {
    return '';
  }
};

window.renderItemIconHtml = function (item, pxSize = 32) {
  if (!item) return '';
  const thumb = window.getItemModelThumbUrl(item.id);
  const rotDeg = item.rotated ? 'rotate(90deg)' : 'none';
  const dims = typeof window.getItemGridDims === 'function' ? window.getItemGridDims(item) : { w: 1, h: 1 };
  const totalCells = dims.w * dims.h;
  let gridOverlay = '';
  if (item._showSubGrid && totalCells !== 1) {
    let subCells = '';
    for (let k = 0; k !== totalCells; k++) {
      const rb = (k % dims.w === dims.w - 1) ? 'border-right:none;' : 'border-right:1px solid rgba(229,231,235,0.34);';
      const bb = (Math.max(k, totalCells - dims.w) === k) ? 'border-bottom:none;' : 'border-bottom:1px solid rgba(229,231,235,0.34);';
      subCells += `<div style="${rb}${bb}box-sizing:border-box;"></div>`;
    }
    gridOverlay = `<div style="position:absolute;inset:0;display:grid;grid-template-columns:repeat(${dims.w},1fr);grid-template-rows:repeat(${dims.h},1fr);pointer-events:none;">${subCells}</div>`;
  }
  const coreHtml = thumb
    ? `<img src="${thumb}" style="width:${pxSize}px; height:${pxSize}px; object-fit:contain; pointer-events:none; transform:${rotDeg};">`
    : `<span style="display:inline-block; transform:${rotDeg}; pointer-events:none;">${item.icon || ''}</span>`;
  return `<div style="position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden;">${coreHtml}${gridOverlay}</div>`;
};




const playerGear = {
  hands: [null, null],               // [0]左手, [1]右手（不限格子大小）
  pockets: [null, null, null, null], // 4个口袋（严格限制 item.size === 1）
  bag: []                            // 背包槽位数组（长度等于装备背包的 slots，按格存储方便自由点选空白格）
};

let isInventoryOpen = false;
let equippedBackpack = null;
let selectedMoveSlot = null; // 当前选中准备移动的格子：{ zone: 'hands'|'pockets'|'bag', index: number }

// 纯只读校验：判断当前口袋、背包（含横竖旋转）或副手是否能放得下指定物品
window.canFitPickupItem = function(itemId) {
  const def = ITEM_DEFS[itemId];
  if (!def) return false;
  if (itemId === 'backpack') return !equippedBackpack;
  if (def.size === 1 && playerGear.pockets.indexOf(null) !== -1) return true;
  if (equippedBackpack && typeof window.canPlaceItemAt === 'function') {
    const orientList = (def.w || 1) === (def.h || 1) ? [false] : [false, true];
    for (const rotFlag of orientList) {
      const cand = { ...def, rotated: rotFlag };
      for (let i = 0; i !== 16; i++) {
        if (window.canPlaceItemAt(cand, 'bag', i)) return true;
      }
    }
  }
   const mainHandIt = playerGear.hands[0];
  if (!mainHandIt) return true;
  const isMainTwoHanded = mainHandIt.id === 'crowbar' || mainHandIt.id === 'serrated_blade';
  const isIncomingTwoHanded = def.id === 'crowbar' || def.id === 'serrated_blade';
  if (!isMainTwoHanded && !isIncomingTwoHanded && !playerGear.hands[1]) return true;
  return false;
};



// 智能拾取分发器：1.口袋 -> 2.背包 -> 3.副手
window.tryPickupItem = function(itemId) {
  const def = ITEM_DEFS[itemId];
  if (!def) return false;

  // 1. 优先放入口袋（仅限 1 格物品）
  if (def.size === 1) {
    const emptyPocket = playerGear.pockets.indexOf(null);
    if (emptyPocket !== -1) {
      if (typeof window.triggerPickupHandAnim === 'function') {
        window.triggerPickupHandAnim(itemId);
      }
      playerGear.pockets[emptyPocket] = { ...def };
      syncAllGearUI();
      showToast(`已将【${def.name}】放入口袋 ${emptyPocket + 1}`);
      return true;
    }
  }

   // 2. 其次收纳进背包（同时判断竖放与横放两种方向，放得下自动适配方向）
  if (equippedBackpack && typeof window.canPlaceItemAt === 'function') {
    const orientList = (def.w || 1) === (def.h || 1) ? [false] : [false, true];
    for (const rotFlag of orientList) {
      const candidateItem = { ...def, rotated: rotFlag };
      for (let i = 0; i !== 16; i++) {
        if (window.canPlaceItemAt(candidateItem, 'bag', i)) {
          if (typeof window.triggerPickupHandAnim === 'function') {
            window.triggerPickupHandAnim(itemId);
          }
          playerGear.bag[i] = candidateItem;
          syncAllGearUI();
          showToast(`已将【${def.name}】收纳进背包`);
          return true;
        }
      }
    }
  }


  // 3. 其次尝试放入正手（hands[0]）
  const mainHandIt = playerGear.hands[0];
  if (!mainHandIt) {
    if (typeof window.triggerPickupHandAnim === 'function') {
      window.triggerPickupHandAnim(itemId, 0);
    }
    playerGear.hands[0] = { ...def };
    activeHandIndex = 0;
    window.activeBarMode = 'hand';
    syncAllGearUI();
    showToast(`已用【正手】拿起 ${def.name}`);
    return true;
  }

  // 4. 最后尝试放入副手（hands[1]）
  const isMainTwoHanded = mainHandIt.id === 'crowbar' || mainHandIt.id === 'serrated_blade';
  const isIncomingTwoHanded = def.id === 'crowbar' || def.id === 'serrated_blade';
  if (!isMainTwoHanded && !isIncomingTwoHanded && !playerGear.hands[1]) {
    if (typeof window.triggerPickupHandAnim === 'function') {
      window.triggerPickupHandAnim(itemId, 1);
    }
    playerGear.hands[1] = { ...def };
    activeHandIndex = 1;
    window.activeBarMode = 'hand';
    syncAllGearUI();
    showToast(`已用【副手】拿起 ${def.name}`);
    return true;
  }

  showToast(`背包与双手均已满，无法拾取【${def.name}】！`);
  return false;
};


window.getItemGridDims = function (it) {
  if (!it) return { w: 1, h: 1 };
  const def = ITEM_DEFS[it.id] || it;
  const bw = def.w || 1;
  const bh = def.h || (def.size === 4 ? 4 : (def.size === 2 ? 2 : 1));
  return it.rotated ? { w: bh, h: bw } : { w: bw, h: bh };
};

// 查找 4×4 背包中某个格子所属的根物品索引（若为空返回 -1）
window.findBagRootOwner = function (cellIdx) {
  if (!Array.isArray(playerGear.bag)) return -1;
  for (let i = 0; i !== 16; i++) {
    const it = playerGear.bag[i];
    if (!it) continue;
    const { w, h } = window.getItemGridDims(it);
    const r0 = Math.floor(i / 4), c0 = i % 4;
    const tr = Math.floor(cellIdx / 4), tc = cellIdx % 4;
    if (Math.max(tr, r0) === tr && Math.min(tr, r0 + h - 1) === tr &&
        Math.max(tc, c0) === tc && Math.min(tc, c0 + w - 1) === tc) {
      return i;
    }
  }
  return -1;
};

// 严格检测物品能否完整放入 4×4 背包的 targetIdx 起点（不越过 4×4 边界、不与其他物品重叠）
window.canPlaceItemAt = function (item, dstZone, dstIdx, ignoreZone = '', ignoreIdx = -1) {
  if (!item) return false;
  if (dstZone === 'hands') return true;
  if (dstZone === 'pockets') {
    const { w, h } = window.getItemGridDims(item);
    return w === 1 && h === 1;
  }
  if (dstZone === 'bag') {
    if (!equippedBackpack) return false;
    const { w, h } = window.getItemGridDims(item);
    const r0 = Math.floor(dstIdx / 4), c0 = dstIdx % 4;
    // 越出 4×4 边界直接禁止（绝不截断变形）
    if (Math.max(r0 + h, 4) !== 4 || Math.max(c0 + w, 4) !== 4) return false;

    for (let dr = 0; dr !== h; dr++) {
      for (let dc = 0; dc !== w; dc++) {
        const checkIdx = (r0 + dr) * 4 + (c0 + dc);
        const owner = window.findBagRootOwner(checkIdx);
        if (owner !== -1 && !(ignoreZone === 'bag' && ignoreIdx === owner)) {
          return false;
        }
      }
    }
    return true;
  }
  return false;
};

window.pendingHandSwap = null;

// 核心：点击任意格子（切换选中 / 空白格移动 / 点击正副手准备替换）
function handleGearSlotClick(zone, index) {
  let realIdx = index;
  let isSelfOffsetMove = false;
  if (zone === 'bag') {
    const owner = window.findBagRootOwner(index);
    const isSelfBody = selectedMoveSlot && selectedMoveSlot.zone === 'bag' && owner === selectedMoveSlot.index;
    if (isSelfBody && index !== selectedMoveSlot.index) {
      realIdx = index;
      isSelfOffsetMove = true;
    } else if (owner !== -1) {
      realIdx = owner;
    }
  }

  const getItem = (z, idx) => playerGear[z][idx];
  const setItem = (z, idx, val) => { playerGear[z][idx] = val; };

  // 1. 尚未选中任何物品：点击有物品的格子将其锁定选中
  if (!selectedMoveSlot) {
    const clickedItem = getItem(zone, realIdx);
    if (!clickedItem) return;
    selectedMoveSlot = { zone, index: realIdx };
    window.pendingHandSwap = null;
    if (typeof playBeep === 'function') playBeep(520, 0.05, 0.08);
    syncAllGearUI();
    return;
  }

  // 2. 再次点击同一个已选中的物品左上角：取消锁定
  if (!isSelfOffsetMove && selectedMoveSlot.zone === zone && selectedMoveSlot.index === realIdx) {
    selectedMoveSlot = null;
    window.pendingHandSwap = null;
    syncAllGearUI();
    return;
  }

  const srcItem = getItem(selectedMoveSlot.zone, selectedMoveSlot.index);
  const dstItem = isSelfOffsetMove ? null : getItem(zone, realIdx);

  if (!srcItem) {
    selectedMoveSlot = null;
    window.pendingHandSwap = null;
    syncAllGearUI();
    return;
  }

  // 3. 若点击的是【正手】或【副手】：若为空手则直接装备放入；仅当手里已有物品时才显示【替换】按钮
  if (zone === 'hands' && selectedMoveSlot.zone !== 'hands') {
    if (!playerGear.hands[realIdx]) {
      if (realIdx === 1 && (srcItem.id === 'crowbar' || srcItem.id === 'serrated_blade')) {
        showToast(`双手重武器【${srcItem.name}】只能放入【正手】！`);
        syncAllGearUI();
        return;
      }
      setItem(selectedMoveSlot.zone, selectedMoveSlot.index, null);
      playerGear.hands[realIdx] = { ...srcItem, rotated: false };
      selectedMoveSlot = null;
      window.pendingHandSwap = null;
      if (typeof playBeep === 'function') playBeep(640, 0.06, 0.09);
      syncAllGearUI();
      return;
    }
    window.pendingHandSwap = {
      srcZone: selectedMoveSlot.zone,
      srcIdx: selectedMoveSlot.index,
      handIdx: realIdx
    };
    if (typeof playBeep === 'function') playBeep(560, 0.05, 0.08);
    syncAllGearUI();
    return;
  }


  // 4. 若点击了另一个有物品的格子：直接切换到锁定新点击的物品（不取消锁定）
  if (dstItem) {
    selectedMoveSlot = { zone, index: realIdx };
    window.pendingHandSwap = null;
    if (typeof playBeep === 'function') playBeep(520, 0.05, 0.08);
    syncAllGearUI();
    return;
  }

  // 5. 点击空白格：支持智能向上/向左贴边吸附（点在上下物体缝隙时自动向下靠拢落位）
  window.pendingHandSwap = null;
  let finalTargetIdx = realIdx;
  if (!window.canPlaceItemAt(srcItem, zone, finalTargetIdx, selectedMoveSlot.zone, selectedMoveSlot.index)) {
    let foundSnap = false;
    if (zone === 'bag') {
      const r0 = Math.floor(realIdx / 4);
      const c0 = realIdx % 4;
      const snapOffsets = [[-1, 0], [0, -1], [-1, -1], [-2, 0], [0, -2]];
      for (const [dr, dc] of snapOffsets) {
        const nr = r0 + dr;
        const nc = c0 + dc;
        if (Math.max(nr, 0) === nr && Math.max(nc, 0) === nc) {
          const candIdx = nr * 4 + nc;
          if (window.canPlaceItemAt(srcItem, 'bag', candIdx, selectedMoveSlot.zone, selectedMoveSlot.index)) {
            finalTargetIdx = candIdx;
            foundSnap = true;
            break;
          }
        }
      }
    }
    if (!foundSnap) {
      selectedMoveSlot = null;
      syncAllGearUI();
      return;
    }
  }

  setItem(selectedMoveSlot.zone, selectedMoveSlot.index, null);
  setItem(zone, finalTargetIdx, srcItem);
  selectedMoveSlot = null;


  if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
    flashlightOn = false;
    flashlight.intensity = 0;
    const lightEl = document.getElementById('light-state');
    if (lightEl) lightEl.innerText = '关闭';
  }

  if (typeof playBeep === 'function') playBeep(640, 0.06, 0.09);
  syncAllGearUI();
}


window.activeBarMode = window.activeBarMode || 'hand'; // 'hand' | 'pocket'
window.activePocketIndex = typeof window.activePocketIndex === 'number' ? window.activePocketIndex : 0;

// 初始化/重构底部快捷栏为【正手 — 口袋1~4 — 副手】草图布局与灰调样式
function ensureCustomBottomBarLayout() {
  const hotbar = document.getElementById('hotbar') || document.querySelector('.hotbar-container') || document.getElementById('slot-1')?.parentElement;
  const sMain = document.getElementById('slot-1'); // hands[0] = 正手
  const sSub  = document.getElementById('slot-2'); // hands[1] = 副手
  const minis = Array.from(document.querySelectorAll('.mini-pocket-slot'));
  if (!hotbar || !sMain || !sSub || minis.length === 0) return;

  if (!hotbar.dataset.customLayoutReady) {
    hotbar.dataset.customLayoutReady = '1';
    hotbar.style.cssText = 'position:fixed; bottom:14px; left:50%; transform:translateX(-50%); display:flex; align-items:flex-end; gap:12px; z-index:25; background:none; border:none; padding:0; pointer-events:auto;';

      // 中间 4 格无缝隙紧挨在一起的灰色口袋条
    const pocketStrip = document.createElement('div');
    pocketStrip.id = 'custom-pocket-strip';
    pocketStrip.style.cssText = 'display:flex; align-items:flex-end; gap:0; background:rgba(38,40,44,0.90); padding:0; border:1px solid #6b7280; border-radius:0; box-shadow:0 4px 12px rgba(0,0,0,0.65);';

    minis.forEach((m, idx) => {
      const rightBorder = idx !== 3 ? 'border-right:1px solid #6b7280;' : '';
      m.style.cssText = `width:36px; height:36px; background:#373a40; border:none; ${rightBorder} border-radius:0; margin:0; display:flex; align-items:center; justify-content:center; position:relative; cursor:pointer; transition:transform 0.14s ease, background 0.14s ease;`;
      const lbl = m.querySelector('.slot-key, .slot-label, span:first-child');
      if (lbl && !lbl.classList.contains('slot-icon')) lbl.innerText = '口' + (idx + 1);
      pocketStrip.appendChild(m);
    });

    const styleHandBox = (el, titleText) => {
      el.style.cssText = 'width:50px; height:50px; background:rgba(44,47,52,0.92); border:1.5px solid #8b919c; border-radius:0; display:flex; align-items:center; justify-content:center; position:relative; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,0.7); transition:transform 0.16s ease, filter 0.16s ease, opacity 0.16s ease, border-color 0.16s ease;';

      const spans = Array.from(el.querySelectorAll('span'));
      const nameSpan = spans.find(sp => !sp.classList.contains('slot-icon'));
      if (nameSpan) {
        nameSpan.innerText = titleText;
        nameSpan.style.color = '#d1d5db';
      }
    };

    styleHandBox(sMain, '正手');
    styleHandBox(sSub, '副手');

    // 严格按草图顺序排列：[正手] — [口袋1~4] — [副手]
    hotbar.innerHTML = '';
    hotbar.appendChild(sMain);
    hotbar.appendChild(pocketStrip);
    hotbar.appendChild(sSub);
  }
}

// 同步刷新底部快捷栏（正手 / 口袋1~4 / 副手）与视觉明暗/下沉联动
function syncAllGearUI() {
  ensureCustomBottomBarLayout();

  // 检查正手是否持有双手重武器（撬棍/锯齿骨刃）：若是则自动丢出副手物品
  const mainIt = playerGear.hands[0];
  const isMainTwoHanded = !!(mainIt && (mainIt.id === 'crowbar' || mainIt.id === 'serrated_blade'));
  if (isMainTwoHanded && playerGear.hands[1]) {
    const droppedSub = playerGear.hands[1];
    playerGear.hands[1] = null;
    if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
      flashlightOn = false;
      flashlight.intensity = 0;
    }
    if (typeof scene !== 'undefined' && typeof camera !== 'undefined' && typeof worldPickups !== 'undefined') {
      const dropX = camera.position.x - Math.sin(yaw) * 0.85 + Math.cos(yaw) * 0.25;
      const dropZ = camera.position.z - Math.cos(yaw) * 0.85 - Math.sin(yaw) * 0.25;
      const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
        ? window.PropModels.createDropItemModel(droppedSub.id)
        : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0x9ca3af }));
      const dropUid = 'drop_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
      mesh.position.set(dropX, 0.16, dropZ);
      scene.add(mesh);
      worldPickups.push({ itemId: droppedSub.id, label: `${droppedSub.name} (${droppedSub.size}格)`, mesh, picked: false, dropUid });
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('SPAWN_DROP', { itemId: droppedSub.id, x: dropX, y: 0.16, z: dropZ, dropUid });
      }
    }
    if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();
    if (typeof showToast === 'function') showToast(`双手持握【${mainIt.name}】，已将副手的【${droppedSub.name}】丢在地上`);
  }

  const isSelected = (z, idx) => selectedMoveSlot && selectedMoveSlot.zone === z && selectedMoveSlot.index === idx;
  const applyHighlight = (el, active) => {
    if (!el) return;
    el.style.outline = active ? '2px dashed #e5e7eb' : 'none';
    el.style.outlineOffset = '-3px';
  };

  const sMain = document.getElementById('slot-1');
  const sSub  = document.getElementById('slot-2');
  const pocketSelected = window.activeBarMode === 'pocket';

   // 1. 刷新正手（hands[0]）与副手（hands[1]）3D建模图标及下沉/变暗状态
  [sMain, sSub].forEach((el, i) => {
    if (!el) return;
    const item = playerGear.hands[i];
    const iconEl = el.querySelector('.slot-icon');
    if (iconEl) iconEl.innerHTML = item ? window.renderItemIconHtml(item, 40) : '';

    applyHighlight(el, isSelected('hands', i));

    if (i === 0) {
      // 选中口袋时，正手向下沉 6px 并变暗
      el.style.transform = pocketSelected ? 'translateY(6px)' : 'translateY(0px)';
      el.style.filter = pocketSelected ? 'brightness(0.55)' : 'brightness(1)';
      el.style.borderColor = (!pocketSelected && activeHandIndex === 0) ? '#e5e7eb' : '#6b7280';
    } else {
      // 正手持握双手武器时，副手变暗
      el.style.filter = isMainTwoHanded ? 'brightness(0.45)' : 'brightness(1)';
      el.style.opacity = isMainTwoHanded ? '0.68' : '1';
      el.style.borderColor = (!pocketSelected && !isMainTwoHanded && activeHandIndex === 1) ? '#e5e7eb' : '#6b7280';
    }
  });

  // 2. 刷新底部 4 个小口袋（选中态略微上浮高亮，还原草图口袋1微突效果）
  const miniSlots = document.querySelectorAll('.mini-pocket-slot');
  const panelPockets = document.querySelectorAll('#pocket-grid .tactical-cell');
   playerGear.pockets.forEach((item, i) => {
    if (miniSlots[i]) {
      const iconEl = miniSlots[i].querySelector('.slot-icon');
      if (iconEl) iconEl.innerHTML = item ? window.renderItemIconHtml(item, 28) : '';

      applyHighlight(miniSlots[i], isSelected('pockets', i));
      const isCurPocket = pocketSelected && window.activePocketIndex === i;
      miniSlots[i].style.transform = isCurPocket ? 'translateY(-4px) scale(1.06)' : 'translateY(0px)';
      miniSlots[i].style.borderColor = isCurPocket ? '#f3f4f6' : '#71767f';
      miniSlots[i].style.backgroundColor = isCurPocket ? '#4b5058' : '#373a40';
    }
    if (panelPockets[i]) {
      panelPockets[i].innerText = item ? item.icon : '';
      applyHighlight(panelPockets[i], isSelected('pockets', i));
    }
  });

  // 3. 刷新背包面板下方的背包网格（如果已装备背包）
  if (isInventoryOpen) {
    renderInventoryUI();
  }

  // 4. 实时同步移动端右下角功能按钮（空手隐藏，拿手电显示“手电”，拿杏仁水显示“饮用”）
  if (typeof updateMobileActionBtn === 'function') {
    updateMobileActionBtn();
  }
    // 4. 实时同步移动端右下角功能按钮
  if (typeof updateMobileActionBtn === 'function') {
    updateMobileActionBtn();
  }

  // 5. 物品变动瞬间立刻保存到账号档案与当前存档槽位
  if (typeof isPlaying !== 'undefined' && isPlaying) {
    if (typeof window.savePersonalData === 'function') window.savePersonalData();
    if (typeof window.saveCurrentSlotPositionAndState === 'function') window.saveCurrentSlotPositionAndState();
  }
}

const syncHotbarAndPocketsUI = syncAllGearUI;

function selectAllBarSlot(type, idx) {
  if (type === 'hand') {
    const mainIt = playerGear.hands[0];
    const isMainTwoHanded = !!(mainIt && (mainIt.id === 'crowbar' || mainIt.id === 'serrated_blade'));
    if (idx === 1 && isMainTwoHanded) {
      if (typeof showToast === 'function') showToast('正手持握双手武器时无法切换至副手');
      return;
    }
    window.activeBarMode = 'hand';
    activeHandIndex = idx;
  } else {
    window.activeBarMode = 'pocket';
    window.activePocketIndex = idx;
  }

  const zone = type === 'hand' ? 'hands' : 'pockets';
  document.querySelectorAll('.hotbar-slot').forEach((el, i) => {
    el.classList.toggle('active', type === 'hand' && i === idx);
  });
  document.querySelectorAll('.mini-pocket-slot').forEach((el, i) => {
    el.classList.toggle('active', type === 'pocket' && i === idx);
  });
  handleGearSlotClick(zone, idx);
}

// 绑定底部正手 / 副手 & 4 个小口袋点击事件
document.getElementById('slot-1')?.addEventListener('click', e => { e.stopPropagation(); selectAllBarSlot('hand', 0); });
document.getElementById('slot-2')?.addEventListener('click', e => { e.stopPropagation(); selectAllBarSlot('hand', 1); });
document.querySelectorAll('.mini-pocket-slot').forEach((el, i) => {
  el.addEventListener('click', e => { e.stopPropagation(); selectAllBarSlot('pocket', i); });
});

// 绑定背包面板里的 4 个口袋点击事件
document.querySelectorAll('#pocket-grid .tactical-cell').forEach((el, i) => {
  el.addEventListener('click', e => { e.stopPropagation(); handleGearSlotClick('pockets', i); });
});

function renderInventoryUI() {
  const overlay = document.getElementById('inventory-overlay');
  if (!overlay) return;

   // 注入占屏幕中心、偏灰配色的 1~6 区战术面板容器（拉大上下高度至 78vh）
  let panel = document.getElementById('custom-gray-inv-panel');
  if (!panel) {
    overlay.innerHTML = '';
    overlay.style.cssText = 'position:fixed; inset:0; background:rgba(10,11,13,0.68); display:flex; align-items:center; justify-content:center; z-index:9980;';
    panel = document.createElement('div');
    panel.id = 'custom-gray-inv-panel';
    panel.style.cssText = 'width:64vw; height:78vh; min-width:540px; min-height:340px; max-height:92vh; display:flex; border:2px solid #6b7280; border-radius:0; overflow:hidden; font-family:"Courier New",monospace; color:#e5e7eb; box-shadow:0 12px 36px rgba(0,0,0,0.85);';
    panel.onclick = e => e.stopPropagation();
    overlay.appendChild(panel);
  }
  panel.style.width = window.isLootGroundMode ? '86vw' : '64vw';
  const prevScrollBox = panel.querySelector('#inv-left-scroll-box');
  const prevScrollTop = prevScrollBox ? prevScrollBox.scrollTop : 0;


   const bagCols = 4;
  const bagSlotsCount = equippedBackpack ? 16 : 0;
  const selItem = selectedMoveSlot
    ? (selectedMoveSlot.zone === 'equip_bag'
      ? (equippedBackpack ? { ...ITEM_DEFS.backpack, name: equippedBackpack.name || '新手背包' } : null)
      : (selectedMoveSlot.zone === 'ground' ? window.groundLootGrid[selectedMoveSlot.index] : (playerGear[selectedMoveSlot.zone] ? playerGear[selectedMoveSlot.zone][selectedMoveSlot.index] : null)))
    : null;
  const innerLine = '#4b5058';
  const outerLine = '#9ca3af';
  const cellCss = `background:#373a40; border-right:1px solid ${innerLine}; border-bottom:1px solid ${innerLine}; border-radius:0; box-sizing:border-box; margin:0; display:flex; align-items:center; justify-content:center; cursor:pointer; position:relative; user-select:none;`;

   const getItemDims = (it) => {
    const def = ITEM_DEFS[it?.id] || it || {};
    const bw = def.w || 1;
    const bh = def.h || (def.size === 4 ? 4 : (def.size === 2 ? 2 : 1));
    return it?.rotated ? { w: bh, h: bw } : { w: bw, h: bh };
  };

  const bagCoveredBy = Array(16).fill(-1);
  if (equippedBackpack) {
    for (let i = 0; i !== 16; i++) {
      const it = playerGear.bag[i];
      if (!it || bagCoveredBy[i] !== -1) continue;
      const { w, h } = getItemDims(it);
      const r0 = Math.floor(i / 4), c0 = i % 4;
      for (let dr = 0; dr !== h; dr++) {
        for (let dc = 0; dc !== w; dc++) {
          const rr = r0 + dr, cc = c0 + dc;
          if (Math.min(rr, 3) === rr && Math.min(cc, 3) === cc) {
            bagCoveredBy[rr * 4 + cc] = i;
          }
        }
      }
    }
  }

  const isGroundLoot = !!window.isLootGroundMode;
  const CELL_PX = isGroundLoot
    ? Math.max(28, Math.min(44, Math.floor(Math.min((window.innerWidth * 0.82) / 16, (window.innerHeight * 0.64) / 11))))
    : Math.max(48, Math.min(74, Math.floor(Math.min(window.innerWidth * 0.072, window.innerHeight * 0.12))));
  window._invCellPx = CELL_PX;
  const GRID_4_W = CELL_PX * 4 + 4;
  const GRID_10_W = CELL_PX * 10 + 4;



  const renderBagGridHtml = () => {
    let html = `<div style="position:relative; display:grid; grid-template-columns:repeat(4, ${CELL_PX}px); gap:0; border:2px solid ${outerLine}; box-sizing:border-box; width:${GRID_4_W}px; height:${GRID_4_W}px;">`;
    for (let i = 0; i !== 16; i++) {
      const ownerIdx = bagCoveredBy[i];
      const isRoot = ownerIdx === i;
      const it = isRoot ? playerGear.bag[i] : null;
      const rBorder = (i % 4 === 3) ? 'border-right:none;' : '';
      const bBorder = (Math.max(i, 12) === i) ? 'border-bottom:none;' : '';
      html += `<div class="inv-cell" data-zone="bag" data-idx="${i}" style="${cellCss} ${rBorder} ${bBorder} width:${CELL_PX}px; height:${CELL_PX}px;"></div>`;
      if (isRoot && it) {
        const { w, h } = getItemDims(it);
        const r0 = Math.floor(i / 4), c0 = i % 4;
        const spanW = Math.min(w, 4 - c0) * CELL_PX;
        const spanH = Math.min(h, 4 - r0) * CELL_PX;
        const iconPx = Math.max(spanW, spanH) - 8;
        const isSelOverlay = selectedMoveSlot && selectedMoveSlot.zone === 'bag' && selectedMoveSlot.index === i;
        const ovBorder = isSelOverlay ? '1.5px solid #cbd5e1' : `1px solid ${innerLine}`;
        const ovBg = isSelOverlay ? 'rgba(75,80,88,0.95)' : 'rgba(55,58,64,0.92)';
        html += `<div class="inv-multi-overlay" data-zone="bag" data-idx="${i}" style="position:absolute; left:${c0 * CELL_PX}px; top:${r0 * CELL_PX}px; width:${spanW}px; height:${spanH}px; background:${ovBg}; border:${ovBorder}; box-sizing:border-box; display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:2; overflow:hidden;">${window.renderItemIconHtml(it, iconPx)}</div>`;
      }
    }
    html += '</div>';
    return html;
  };

  const scrollLockCss = selectedMoveSlot ? 'overflow-y:hidden; touch-action:none;' : 'overflow-y:auto; touch-action:pan-y;';
  panel.style.flexDirection = 'column';
  panel.innerHTML = `
    <div style="flex:1; display:flex; min-height:0;">
      <div id="inv-left-scroll-box" style="flex:1.15; background:rgba(36,39,44,0.80); padding:14px 16px; display:flex; flex-direction:column; gap:12px; border-right:2px solid ${outerLine}; ${scrollLockCss}">
        <div>
          <div style="font-size:12px; color:#9ca3af; font-weight:bold; margin-bottom:6px;">口袋</div>
          <div style="display:grid; grid-template-columns:repeat(4, ${CELL_PX}px); gap:0; border:2px solid ${outerLine}; box-sizing:border-box; width:${GRID_4_W}px;">
            ${[0,1,2,3].map(i => `<div class="inv-cell" data-zone="pockets" data-idx="${i}" style="${cellCss} ${i === 3 ? 'border-right:none;' : ''} border-bottom:none; width:${CELL_PX}px; height:${CELL_PX}px;">${window.renderItemIconHtml(playerGear.pockets[i], Math.floor(CELL_PX * 0.78))}</div>`).join('')}
          </div>
        </div>
          <div style="flex:1; padding-bottom:8px;">
          <div style="font-size:12px; color:#9ca3af; font-weight:bold; margin-bottom:6px;">${equippedBackpack ? '新手背包' : '未装备背包'}</div>
          ${equippedBackpack ? renderBagGridHtml() : `<div style="font-size:12px; color:#6b7280; padding:16px; border:1px dashed #525866; text-align:center;">暂无背包</div>`}
        </div>
      </div>

      ${isGroundLoot ? `
      <div style="flex:1.45; background:rgba(44,47,53,0.92); padding:14px 16px; display:flex; flex-direction:column; gap:8px; overflow:auto; touch-action:pan-y;">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div style="font-size:12px; color:#9ca3af; font-weight:bold;">附近地面空间（10×10 · 拖入即丢地上）</div>
          <button id="inv-close-x" style="background:#374151; color:#e5e7eb; border:1.5px solid ${outerLine}; border-radius:0; width:30px; height:30px; font-size:15px; font-weight:bold; line-height:1; cursor:pointer;">✕</button>
        </div>
        <div id="ground-loot-grid-box" style="position:relative; display:grid; grid-template-columns:repeat(10, ${CELL_PX}px); gap:0; border:2px solid ${outerLine}; box-sizing:border-box; width:${GRID_10_W}px; height:${GRID_10_W}px; flex-shrink:0;">
          ${Array.from({ length: 100 }, (_, gi) => {
            const rb = (gi % 10 === 9) ? 'border-right:none;' : '';
            const bb = (Math.max(gi, 90) === gi) ? 'border-bottom:none;' : '';
            const git = window.groundLootGrid[gi];
            let ov = '';
            if (git) {
              const { w, h } = getItemDims(git);
              const r0 = Math.floor(gi / 10), c0 = gi % 10;
              const sw = Math.min(w, 10 - c0) * CELL_PX, sh = Math.min(h, 10 - r0) * CELL_PX;
              ov = `<div style="position:absolute; left:${c0 * CELL_PX}px; top:${r0 * CELL_PX}px; width:${sw}px; height:${sh}px; background:rgba(55,58,64,0.92); border:1px solid ${innerLine}; box-sizing:border-box; display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:2; overflow:hidden;">${window.renderItemIconHtml(git, Math.max(sw, sh) - 6)}</div>`;
            }
            return `<div class="inv-cell" data-zone="ground" data-idx="${gi}" style="${cellCss} ${rb} ${bb} width:${CELL_PX}px; height:${CELL_PX}px;"></div>${ov}`;
          }).join('')}
        </div>
      </div>` : `
      <div style="flex:0.85; background:rgba(44,47,53,0.92); padding:14px 16px; display:flex; flex-direction:column; justify-content:space-between;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start;">
          <div style="display:flex; gap:12px; flex-wrap:wrap;">
            <div>
              <div style="font-size:13px; color:#9ca3af; font-weight:bold; margin-bottom:6px;">正手</div>
              <div class="inv-cell" data-zone="hands" data-idx="0" style="${cellCss} border:2px solid ${window.pendingHandSwap && window.pendingHandSwap.handIdx === 0 ? '#93c5fd' : outerLine}; width:${Math.floor(CELL_PX * 1.24)}px; height:${Math.floor(CELL_PX * 1.24)}px;">${window.renderItemIconHtml(playerGear.hands[0], Math.floor(CELL_PX * 1.0))}</div>
            </div>
            <div>
              <div style="font-size:13px; color:#9ca3af; font-weight:bold; margin-bottom:6px;">副手</div>
              <div class="inv-cell" data-zone="hands" data-idx="1" style="${cellCss} border:2px solid ${window.pendingHandSwap && window.pendingHandSwap.handIdx === 1 ? '#93c5fd' : outerLine}; width:${Math.floor(CELL_PX * 1.24)}px; height:${Math.floor(CELL_PX * 1.24)}px;">${window.renderItemIconHtml(playerGear.hands[1], Math.floor(CELL_PX * 1.0))}</div>
            </div>
            <div>
              <div style="font-size:13px; color:#9ca3af; font-weight:bold; margin-bottom:6px;">背包</div>
              <div class="inv-cell" data-zone="equip_bag" data-idx="0" style="${cellCss} border:2px solid ${outerLine}; width:${Math.floor(CELL_PX * 1.24)}px; height:${Math.floor(CELL_PX * 1.24)}px;">${equippedBackpack ? window.renderItemIconHtml({ id: 'backpack' }, Math.floor(CELL_PX * 1.0)) : ''}</div>
            </div>
          </div>
          <button id="inv-close-x" style="background:#374151; color:#e5e7eb; border:1.5px solid ${outerLine}; border-radius:0; width:30px; height:30px; font-size:15px; font-weight:bold; line-height:1; cursor:pointer;">✕</button>
        </div>
        <div id="inv-drop-zone" style="height:60px; border:2px dashed ${outerLine}; border-radius:0; background:rgba(30,32,36,0.85); display:flex; align-items:center; justify-content:center; font-size:12px; color:#d1d5db; text-align:center; cursor:pointer;">
          丢弃区（点击或拖入丢弃）
        </div>
      </div>`}
    </div>

    <div style="height:96px; background:rgba(28,31,36,0.96); border-top:2px solid ${outerLine}; padding:10px 14px; display:flex; align-items:center; justify-content:space-between; gap:16px; box-sizing:border-box;">
      <div style="flex:1; min-width:0;">
        <div style="font-size:13px; font-weight:bold; color:#f3f4f6; margin-bottom:4px;">${selItem ? selItem.name : '未选中物品'}</div>
        <div style="font-size:11.5px; color:#9ca3af; line-height:1.4; overflow:hidden; text-overflow:ellipsis;">${window.pendingHandSwap ? `点击【替换】将【${selItem ? selItem.name : ''}】放入${window.pendingHandSwap.handIdx === 0 ? '正手' : '副手'}` : (selItem ? (selItem.desc || '').replace(/^[^|]+\|\s*/, '') : '点击或拖拽任意物品进行查看、使用、翻转或替换。')}</div>
      </div>

      <div style="display:flex; gap:8px; flex-shrink:0;">
        ${window.pendingHandSwap ? `<button id="act-swap-hand" style="width:66px; background:#2563eb; color:#fff; border:1.5px solid #93c5fd; padding:9px 0; border-radius:0; cursor:pointer; font-weight:bold;">替换</button>` : ''}
        <button id="act-inspect" style="width:66px; background:#4b5563; color:#fff; border:1.5px solid ${outerLine}; padding:9px 0; border-radius:0; cursor:pointer; font-weight:bold;">查看</button>
        <button id="act-use" style="width:66px; background:#4b5563; color:#fff; border:1.5px solid ${outerLine}; padding:9px 0; border-radius:0; cursor:pointer; font-weight:bold;">使用</button>
        <button id="act-rotate" style="width:66px; background:#4b5563; color:#fff; border:1.5px solid ${outerLine}; padding:9px 0; border-radius:0; cursor:pointer; font-weight:bold;">翻转</button>
      </div>
    </div>
  `;

('#inv-left-scroll-box');

   const newScrollBox = panel.querySelector('#inv-left-scroll-box');
   if (newScrollBox) newScrollBox.scrollTop = prevScrollTop;
   panel.querySelector('#inv-close-x').onclick = () => toggleInventory(false);


  const allInvCells = Array.from(panel.querySelectorAll('.inv-cell'));
  const clearAllCellHighlights = () => {
    allInvCells.forEach(c => {
      const cz = c.dataset.zone;
      const cidx = Number(c.dataset.idx);
      const isSel = selectedMoveSlot && selectedMoveSlot.zone === cz && selectedMoveSlot.index === cidx;
      c.style.backgroundColor = isSel ? '#4b5058' : '#373a40';
      c.style.boxShadow = isSel ? 'inset 0 0 0 2px #f3f4f6' : 'none';
    });
  };

  const paintDragPreview = (src, dstZone, dstIdx) => {
    clearAllCellHighlights();
    if (!src) return;
    const srcIt = playerGear[src.zone]?.[src.index];
    if (!srcIt) return;

    if (dstZone !== 'bag') {
      const targetCell = allInvCells.find(c => c.dataset.zone === dstZone && Number(c.dataset.idx) === dstIdx);
      if (!targetCell) return;
      const dstIt = playerGear[dstZone]?.[dstIdx];
      let ok = window.canPlaceItemAt(srcIt, dstZone, dstIdx, src.zone, src.index);
      if (ok && dstIt && !window.canPlaceItemAt(dstIt, src.zone, src.index, dstZone, dstIdx)) ok = false;
      targetCell.style.backgroundColor = ok ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.38)';
      targetCell.style.boxShadow = ok ? 'inset 0 0 0 2px #22c55e' : 'inset 0 0 0 2px #ef4444';
      return;
    }

    const { w, h } = window.getItemGridDims(srcIt);
    const r0 = Math.floor(dstIdx / 4);
    const c0 = dstIdx % 4;
    const dstOwner = window.findBagRootOwner(dstIdx);
    let ok = false;
    if (dstOwner !== -1 && !(src.zone === 'bag' && src.index === dstOwner)) {
      const dstIt = playerGear.bag[dstOwner];
      ok = window.canPlaceItemAt(srcIt, 'bag', dstOwner, src.zone, src.index) &&
           window.canPlaceItemAt(dstIt, src.zone, src.index, 'bag', dstOwner);
    } else {
      ok = window.canPlaceItemAt(srcIt, 'bag', dstIdx, src.zone, src.index);
    }

    for (let dr = 0; dr !== h; dr++) {
      for (let dc = 0; dc !== w; dc++) {
        const rr = r0 + dr;
        const cc = c0 + dc;
        if (Math.min(rr, 3) === rr && Math.min(cc, 3) === cc) {
          const cellEl = allInvCells.find(c => c.dataset.zone === 'bag' && Number(c.dataset.idx) === (rr * 4 + cc));
          if (cellEl) {
            cellEl.style.backgroundColor = ok ? 'rgba(34, 197, 94, 0.35)' : 'rgba(239, 68, 68, 0.38)';
            cellEl.style.boxShadow = ok ? 'inset 0 0 0 2px #22c55e' : 'inset 0 0 0 2px #ef4444';
          }
        }
      }
    }
  };

  let dragSrc = null;
  allInvCells.forEach(el => {
    const z = el.dataset.zone, idx = Number(el.dataset.idx);
    const rootIdx = z === 'ground'
      ? (window.findGroundRootOwner(idx) !== -1 ? window.findGroundRootOwner(idx) : idx)
      : ((z === 'bag' && window.findBagRootOwner(idx) !== -1) ? window.findBagRootOwner(idx) : idx);
    const sourceStore = z === 'equip_bag'
      ? [equippedBackpack ? { ...ITEM_DEFS.backpack, name: equippedBackpack.name || '新手背包' } : null]
      : (z === 'ground' ? window.groundLootGrid : playerGear[z]);
    const hasItem = !!sourceStore?.[rootIdx];
    if (selectedMoveSlot && selectedMoveSlot.zone === z && selectedMoveSlot.index === rootIdx) {
      el.style.boxShadow = 'inset 0 0 0 2px #f3f4f6';
      el.style.backgroundColor = '#4b5058';
    }
    el.onclick = () => {
      if (window._justDraggedInv) return;
      const nowTap = performance.now();
      const prevTap = window._invLastTapInfo;
      if (hasItem && prevTap && prevTap.zone === z && prevTap.rootIdx === rootIdx && Math.min(nowTap - prevTap.time, 320) === (nowTap - prevTap.time)) {
        window._invLastTapInfo = null;
        if (z === 'ground' || z === 'hands') {
          window.quickStoreToBagOrPocket(z, rootIdx);
          return;
        }
        if (z === 'pockets' || z === 'bag' || z === 'equip_bag') {
          selectedMoveSlot = { zone: z, index: rootIdx };
          window.dropCurrentOrSelectedItem();
          if (window.isLootGroundMode && typeof window.buildGroundLootGrid === 'function') {
            window.buildGroundLootGrid();
            renderInventoryUI();
          }
          return;
        }
      }

      window._invLastTapInfo = hasItem ? { zone: z, rootIdx, time: nowTap } : null;

      if (z === 'equip_bag') {
        if (hasItem) {
          selectedMoveSlot = (selectedMoveSlot && selectedMoveSlot.zone === 'equip_bag') ? null : { zone: 'equip_bag', index: 0 };
          renderInventoryUI();
        }
        return;
      }

      if (z === 'ground') {
        if (selectedMoveSlot && selectedMoveSlot.zone !== 'ground') {
          window.dropCurrentOrSelectedItem();
          window.buildGroundLootGrid();
          renderInventoryUI();
          return;
        }
        if (hasItem) {
          selectedMoveSlot = (selectedMoveSlot && selectedMoveSlot.zone === 'ground' && selectedMoveSlot.index === rootIdx) ? null : { zone: 'ground', index: rootIdx };
          renderInventoryUI();
        }
        return;
      }
      if (selectedMoveSlot && selectedMoveSlot.zone === 'ground') {
        window.takeGroundGridItemTo(selectedMoveSlot.index, z, idx);
        selectedMoveSlot = null;
        return;
      }
      handleGearSlotClick(z, idx);
    };

        if (hasItem) {
      const bindInstantDrag = (startX, startY, isTouch) => {
        const dragItem = sourceStore?.[rootIdx];
        if (!dragItem) return;
        let started = false;
        let ghostBox = null;
        let lastTarget = null;
        const { w, h } = window.getItemGridDims(dragItem);
        const cellSize = window._invCellPx || 48;
        const gw = (z === 'bag' || z === 'ground' ? w : 1) * cellSize;
        const gh = (z === 'bag' || z === 'ground' ? h : 1) * cellSize;

        const onMoveDrag = (cx, cy) => {
          if (!started) {
            if (Math.hypot(cx - startX, cy - startY) !== Math.max(Math.hypot(cx - startX, cy - startY), 6)) return;
            started = true;
            dragSrc = { zone: z, index: rootIdx };
            selectedMoveSlot = { zone: z, index: rootIdx };
            ghostBox = document.createElement('div');
            ghostBox.style.cssText = `position:fixed; left:${cx}px; top:${cy}px; width:${gw}px; height:${gh}px; transform:translate(-50%,-50%); background:rgba(65,72,84,0.88); border:2px solid #e5e7eb; box-shadow:0 8px 24px rgba(0,0,0,0.85); display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:9999; overflow:hidden;`;
            ghostBox.innerHTML = window.renderItemIconHtml(dragItem, Math.max(gw, gh) - 8);
            document.body.appendChild(ghostBox);
          }
          ghostBox.style.left = cx + 'px';
          ghostBox.style.top = cy + 'px';
          const under = document.elementFromPoint(cx, cy);
          const cellEl = under ? under.closest('.inv-cell') : null;
          const dropEl = under ? under.closest('#inv-drop-zone') : null;
          if (cellEl) {
            const dz = cellEl.dataset.zone;
            const didx = Number(cellEl.dataset.idx);
            const anchorIdx = resolveDropAnchorIdx(dragSrc, dz, didx);
            lastTarget = { type: 'cell', zone: dz, index: anchorIdx };
            if (dz !== 'ground' && z !== 'ground') paintDragPreview(dragSrc, dz, anchorIdx);
            else clearAllCellHighlights();
          } else if (dropEl) {
            lastTarget = { type: 'drop' };
            clearAllCellHighlights();
          } else {
            lastTarget = null;
            clearAllCellHighlights();
          }
        };

        const cleanupDrag = () => {
          if (ghostBox) ghostBox.remove();
          clearAllCellHighlights();
          window.removeEventListener('mousemove', handleMouseMove);
          window.removeEventListener('mouseup', handleMouseUp, true);
          window.removeEventListener('touchmove', handleTouchMove);
          window.removeEventListener('touchend', handleTouchEnd, true);
        };

        const finishDrag = () => {
          cleanupDrag();
          if (!started) return;
          window._justDraggedInv = true;
          setTimeout(() => { window._justDraggedInv = false; }, 60);
          dragSrc = null;
          if (!lastTarget) return;
          if (lastTarget.type === 'drop') {
            selectedMoveSlot = { zone: z, index: rootIdx };
            window.dropCurrentOrSelectedItem();
            return;
          }
          const dz = lastTarget.zone;
          const didx = lastTarget.index;
          if (dz === 'ground' && z !== 'ground') {
            selectedMoveSlot = { zone: z, index: rootIdx };
            window.dropCurrentOrSelectedItem();
            window.buildGroundLootGrid();
            renderInventoryUI();
            return;
          }
          if (z === 'ground' && dz !== 'ground') {
            selectedMoveSlot = null;
            window.takeGroundGridItemTo(rootIdx, dz, didx);
            return;
          }
          if (z !== dz || rootIdx !== didx) {
            selectedMoveSlot = { zone: z, index: rootIdx };
            handleGearSlotClick(dz, didx);
          }
        };

        const handleMouseMove = (ev) => onMoveDrag(ev.clientX, ev.clientY);
        const handleMouseUp = () => finishDrag();
        const handleTouchMove = (ev) => {
          if (ev.touches && ev.touches[0]) {
            if (started && ev.cancelable) ev.preventDefault();
            onMoveDrag(ev.touches[0].clientX, ev.touches[0].clientY);
          }
        };
        const handleTouchEnd = () => finishDrag();

        if (isTouch) {
          window.addEventListener('touchmove', handleTouchMove, { passive: false });
          window.addEventListener('touchend', handleTouchEnd, true);
        } else {
          window.addEventListener('mousemove', handleMouseMove);
          window.addEventListener('mouseup', handleMouseUp, true);
        }
      };

      el.onmousedown = (e) => { if (e.button === 0) bindInstantDrag(e.clientX, e.clientY, false); };
      el.ontouchstart = (e) => { if (e.touches && e.touches[0]) bindInstantDrag(e.touches[0].clientX, e.touches[0].clientY, true); };
    }



      const resolveDropAnchorIdx = (src, dstZone, rawIdx) => {
      if (dstZone !== 'bag' || !src) return rawIdx;
      const srcIt = playerGear[src.zone]?.[src.index];
      if (!srcIt) return rawIdx;
      const { w, h } = window.getItemGridDims(srcIt);
      const r0 = Math.floor(rawIdx / 4);
      const c0 = rawIdx % 4;
      const anchorR = Math.max(0, Math.min(4 - h, r0));
      const anchorC = Math.max(0, Math.min(4 - w, c0));
      return anchorR * 4 + anchorC;
    };


    el.ondragover = (e) => {
      e.preventDefault();
      if (!dragSrc) return;
      const anchorIdx = resolveDropAnchorIdx(dragSrc, z, idx);
      paintDragPreview(dragSrc, z, anchorIdx);
    };

    el.ondragleave = (e) => {
      if (!panel.contains(e.relatedTarget)) clearAllCellHighlights();
    };

    el.ondrop = (e) => {
      e.preventDefault();
      clearAllCellHighlights();
      if (!dragSrc) return;
      if (z === 'ground' && dragSrc.zone !== 'ground') {
        selectedMoveSlot = dragSrc;
        dragSrc = null;
        window.dropCurrentOrSelectedItem();
        window.buildGroundLootGrid();
        renderInventoryUI();
        return;
      }
      if (dragSrc.zone === 'ground' && z !== 'ground') {
        const gIdx = dragSrc.index;
        dragSrc = null;
        selectedMoveSlot = null;
        window.takeGroundGridItemTo(gIdx, z, idx);
        return;
      }
      const anchorIdx = resolveDropAnchorIdx(dragSrc, z, idx);
      if (dragSrc.zone !== z || dragSrc.index !== anchorIdx) {
        selectedMoveSlot = dragSrc;
        handleGearSlotClick(z, anchorIdx);
      }
      dragSrc = null;
    };

  });


  // 丢弃区：支持点击丢弃当前选中物品，或直接拖拽物品进来高亮变红丢弃
  const dropZoneEl = panel.querySelector('#inv-drop-zone');
  if (dropZoneEl) {
    dropZoneEl.onclick = () => { if (selItem) window.dropCurrentOrSelectedItem(); };
    dropZoneEl.ondragover = (e) => {
      e.preventDefault();
      dropZoneEl.style.backgroundColor = 'rgba(239, 68, 68, 0.32)';
      dropZoneEl.style.borderColor = '#ef4444';
    };
    dropZoneEl.ondragleave = () => {
      dropZoneEl.style.backgroundColor = 'rgba(30,32,36,0.85)';
      dropZoneEl.style.borderColor = outerLine;
    };
    dropZoneEl.ondrop = (e) => {
      e.preventDefault();
      dropZoneEl.style.backgroundColor = 'rgba(30,32,36,0.85)';
      dropZoneEl.style.borderColor = outerLine;
      if (dragSrc) {
        selectedMoveSlot = dragSrc;
        dragSrc = null;
        window.dropCurrentOrSelectedItem();
      }
    };
  }

    const swapBtn = panel.querySelector('#act-swap-hand');
  if (swapBtn) {
    swapBtn.onclick = (e) => {
      e.stopPropagation();
      const sw = window.pendingHandSwap;
      if (!sw) return;
      const srcIt = playerGear[sw.srcZone]?.[sw.srcIdx];
      const handIt = playerGear.hands[sw.handIdx];
      if (!srcIt) {
        window.pendingHandSwap = null;
        renderInventoryUI();
        return;
      }
      if (sw.handIdx === 1 && (srcIt.id === 'crowbar' || srcIt.id === 'serrated_blade')) {
        window.pendingHandSwap = null;
        renderInventoryUI();
        return showToast(`双手重武器【${srcIt.name}】只能放入【正手】！`);
      }
          if (handIt) {
        let placedSlot = null;
        const dirs = (handIt.w || 1) === (handIt.h || 1) ? [false] : [false, true];
        for (const rotFlag of dirs) {
          const cand = { ...handIt, rotated: rotFlag };
          if (window.canPlaceItemAt(cand, sw.srcZone, sw.srcIdx, sw.srcZone, sw.srcIdx)) {
            placedSlot = { zone: sw.srcZone, idx: sw.srcIdx, item: cand };
            break;
          }
        }
        if (!placedSlot && equippedBackpack) {
          for (const rotFlag of dirs) {
            const cand = { ...handIt, rotated: rotFlag };
            for (let bi = 0; bi !== 16; bi++) {
              if (window.canPlaceItemAt(cand, 'bag', bi, sw.srcZone, sw.srcIdx)) {
                placedSlot = { zone: 'bag', idx: bi, item: cand };
                break;
              }
            }
            if (placedSlot) break;
          }
        }
        if (!placedSlot) {
          window.pendingHandSwap = null;
          renderInventoryUI();
          return showToast(`背包空间不足，无法容纳【${handIt.name}】！`);
        }
        playerGear[sw.srcZone][sw.srcIdx] = null;
        playerGear[placedSlot.zone][placedSlot.idx] = placedSlot.item;
      } else {
        playerGear[sw.srcZone][sw.srcIdx] = null;
      }
      playerGear.hands[sw.handIdx] = { ...srcIt, rotated: false };
      selectedMoveSlot = null;
      window.pendingHandSwap = null;
      if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
        flashlightOn = false;
        flashlight.intensity = 0;
      }
      if (typeof playBeep === 'function') playBeep(640, 0.06, 0.09);
      syncAllGearUI();
    };
  }


  panel.querySelector('#act-inspect').onclick = (e) => {
    e.stopPropagation();
    if (!selItem) return showToast('请先选中一件物品！');
    if (typeof THREE === 'undefined') {
      return showToast(`🔍 【${selItem.name}】占${selItem.size || 1}格：${selItem.desc || '标准探索物资'}`);
    }

    const oldModal = document.getElementById('inv-3d-inspect-modal');
    if (oldModal) oldModal.remove();

    const { w, h } = window.getItemGridDims(selItem);
    const modal = document.createElement('div');
    modal.id = 'inv-3d-inspect-modal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(8,9,11,0.82); z-index:9995; display:flex; align-items:center; justify-content:center; font-family:"Courier New",monospace; color:#e5e7eb;';
    modal.innerHTML = `
      <div id="inv-3d-inspect-box" style="width:420px; max-width:90vw; background:#24272c; border:2px solid #9ca3af; border-radius:0; box-shadow:0 12px 36px rgba(0,0,0,0.9); display:flex; flex-direction:column;">
        <div style="display:flex; justify-content:space-between; align-items:center; padding:10px 14px; background:#1c1f24; border-bottom:1px solid #4b5058;">
          <strong style="font-size:14px; color:#f3f4f6;">${selItem.name}（${w}×${h} 占${selItem.size || 1}格）</strong>
          <button id="close-3d-inspect" style="background:#374151; color:#e5e7eb; border:1px solid #9ca3af; border-radius:0; padding:2px 8px; cursor:pointer;">关闭</button>
        </div>
        <canvas id="inv-3d-inspect-canvas" width="416" height="260" style="width:100%; height:260px; background:radial-gradient(circle, #32363e 0%, #181a1e 100%); cursor:grab; touch-action:none; display:block;"></canvas>
        <div style="padding:10px 14px; background:#1c1f24; border-top:1px solid #4b5058; font-size:12px; color:#9ca3af; line-height:1.5;">
          <div>${selItem.desc || '标准后室探索物资'}</div>
          <div style="color:#6b7280; margin-top:4px;">按住鼠标左键或手指拖拽可 360° 旋转 · 滚轮可缩放</div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const canvas = modal.querySelector('#inv-3d-inspect-canvas');
    const iRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    iRenderer.setSize(416, 260, false);
    iRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    iRenderer.toneMappingExposure = 0.95;

    const iScene = new THREE.Scene();
    const iCam = new THREE.PerspectiveCamera(38, 416 / 260, 0.05, 20);
    iScene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const keyL = new THREE.DirectionalLight(0xfff8e7, 1.2);
    keyL.position.set(2, 3, 2.5);
    const rimL = new THREE.DirectionalLight(0x93c5fd, 0.5);
    rimL.position.set(-2, -1.5, -2);
    iScene.add(keyL, rimL);

    const pivot = new THREE.Group();
    let model = null;
    if (window.PropModels && typeof window.PropModels.createDropItemModel === 'function') {
      model = window.PropModels.createDropItemModel(selItem.id);
    } else {
      model = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), new THREE.MeshStandardMaterial({ color: 0x9ca3af }));
    }
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    model.position.sub(center);
    pivot.add(model);
    pivot.rotation.set(0.25, 0.45, 0);
    iScene.add(pivot);

    const maxDim = Math.max(size.x, size.y, size.z, 0.18);
    const distScale = (selItem.id === 'crowbar' || selItem.id === 'serrated_blade') ? 1.02 : (selItem.id === 'beast_core' ? 2.05 : 1.45);
    let camDist = (maxDim / 2) / Math.tan((19 * Math.PI) / 180) * distScale;
    const minCamDist = camDist * 0.55;
    const maxCamDist = camDist * 2.2;

    iCam.position.set(0, 0, camDist);
    iCam.lookAt(0, 0, 0);

    let dragging = false, lastX = 0, lastY = 0, animId = 0;
    const onDown = (ev) => {
      dragging = true;
      canvas.style.cursor = 'grabbing';
      const p = ev.touches ? ev.touches[0] : ev;
      lastX = p.clientX;
      lastY = p.clientY;
    };
    const onMove = (ev) => {
      if (!dragging) return;
      const p = ev.touches ? ev.touches[0] : ev;
      pivot.rotation.y += (p.clientX - lastX) * 0.015;
      pivot.rotation.x = Math.max(-1.45, Math.min(1.45, pivot.rotation.x + (p.clientY - lastY) * 0.015));
      lastX = p.clientX;
      lastY = p.clientY;
    };
    const onUp = () => {
      dragging = false;
      canvas.style.cursor = 'grab';
    };
    const onWheel = (ev) => {
      ev.preventDefault();
      camDist = Math.max(minCamDist, Math.min(maxCamDist, camDist + ev.deltaY * 0.0015));
      iCam.position.z = camDist;
    };

    canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('touchstart', onDown, { passive: true });
    canvas.addEventListener('touchmove', onMove, { passive: true });
    canvas.addEventListener('touchend', onUp);

    const renderLoop = () => {
      if (!document.body.contains(modal)) return;
      if (!dragging) pivot.rotation.y += 0.005;
      iRenderer.render(iScene, iCam);
      animId = requestAnimationFrame(renderLoop);
    };
    renderLoop();

    const closeModal = () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      iRenderer.dispose();
      modal.remove();
    };
    modal.querySelector('#close-3d-inspect').onclick = closeModal;
    modal.onclick = (ev) => { if (ev.target === modal) closeModal(); };
  };

  panel.querySelector('#act-use').onclick = () => {
    if (!selItem) return showToast('请先选中一件物品！');
    if (selectedMoveSlot.zone === 'hands') {
      activeHandIndex = selectedMoveSlot.index;
      useActiveHandItem();
      if (isInventoryOpen) renderInventoryUI();
    } else {
      showToast('请先将物品拖入【正手】或【副手】后再使用！');
    }
  };
  const canPlaceGroundAt = (item, dstIdx, ignoreIdx = -1) => {
    if (!item) return false;
    const { w, h } = window.getItemGridDims(item);
    const r0 = Math.floor(dstIdx / 10), c0 = dstIdx % 10;
    if (Math.max(r0 + h, 10) !== 10 || Math.max(c0 + w, 10) !== 10) return false;
    for (let dr = 0; dr !== h; dr++) {
      for (let dc = 0; dc !== w; dc++) {
        const owner = window.findGroundRootOwner((r0 + dr) * 10 + (c0 + dc));
        if (owner !== -1 && owner !== ignoreIdx) return false;
      }
    }
    return true;
  };

  panel.querySelector('#act-rotate').onclick = (e) => {
    e.stopPropagation();
    if (!selItem || !selectedMoveSlot) return showToast('请先选中一件物品！');
    if (selItem.id === 'backpack') return showToast('背包本体无需翻转！');

    const srcZone = selectedMoveSlot.zone;
    const srcIdx = selectedMoveSlot.index;
    const ghostItem = { ...selItem, rotated: !selItem.rotated };
    const { w, h } = window.getItemGridDims(ghostItem);

    const oldGhost = document.getElementById('inv-rotate-ghost');
    if (oldGhost) oldGhost.remove();

    const ghostEl = document.createElement('div');
    ghostEl.id = 'inv-rotate-ghost';
    const cellSize = window._invCellPx || 48;
    const gw = w * cellSize;
    const gh = h * cellSize;
    const iconPx = Math.max(gw, gh) - 8;
    const startX = e.clientX || (window.innerWidth * 0.5);
    const startY = e.clientY || (window.innerHeight * 0.5);

    ghostEl.style.cssText = `position:fixed; left:${startX}px; top:${startY}px; width:${gw}px; height:${gh}px; transform:translate(-50%,-50%); background:rgba(75,85,99,0.78); border:2px solid #93c5fd; box-shadow:0 6px 20px rgba(0,0,0,0.85); display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:9999; opacity:0.88; overflow:hidden;`;
    ghostEl.innerHTML = window.renderItemIconHtml(ghostItem, iconPx);
    document.body.appendChild(ghostEl);

    let hoverTarget = null;
    const resolveFitIdx = (dz, rawIdx) => {
      const cols = dz === 'ground' ? 10 : 4;
      if (dz !== 'bag' && dz !== 'ground') return rawIdx;
      const r0 = Math.floor(rawIdx / cols);
      const c0 = rawIdx % cols;
      const anchorR = Math.max(0, Math.min(cols - h, r0));
      const anchorC = Math.max(0, Math.min(cols - w, c0));
      return anchorR * cols + anchorC;
    };

    const paintGhostCells = (dz, didx) => {
      clearAllCellHighlights();
      const cols = dz === 'ground' ? 10 : (dz === 'bag' ? 4 : 1);
      const ok = dz === 'ground'
        ? canPlaceGroundAt(ghostItem, didx, srcZone === 'ground' ? srcIdx : -1)
        : window.canPlaceItemAt(ghostItem, dz, didx, srcZone, srcIdx);
      if (dz !== 'bag' && dz !== 'ground') {
        const cEl = allInvCells.find(c => c.dataset.zone === dz && Number(c.dataset.idx) === didx);
        if (cEl) {
          cEl.style.backgroundColor = ok ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.38)';
          cEl.style.boxShadow = ok ? 'inset 0 0 0 2px #22c55e' : 'inset 0 0 0 2px #ef4444';
        }
        return;
      }
      const r0 = Math.floor(didx / cols), c0 = didx % cols;
      for (let dr = 0; dr !== h; dr++) {
        for (let dc = 0; dc !== w; dc++) {
          const cEl = allInvCells.find(c => c.dataset.zone === dz && Number(c.dataset.idx) === ((r0 + dr) * cols + c0 + dc));
          if (cEl) {
            cEl.style.backgroundColor = ok ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.38)';
            cEl.style.boxShadow = ok ? 'inset 0 0 0 2px #22c55e' : 'inset 0 0 0 2px #ef4444';
          }
        }
      }
    };

    const updateGhostPos = (cx, cy) => {
      ghostEl.style.left = cx + 'px';
      ghostEl.style.top = cy + 'px';
      const underEl = document.elementFromPoint(cx, cy);
      const cellEl = underEl ? underEl.closest('.inv-cell') : null;
      if (cellEl) {
        const dz = cellEl.dataset.zone;
        const resolvedIdx = resolveFitIdx(dz, Number(cellEl.dataset.idx));
        hoverTarget = { zone: dz, index: resolvedIdx };
        paintGhostCells(dz, resolvedIdx);
      } else {
        hoverTarget = null;
        clearAllCellHighlights();
      }
    };

    const cleanupGhost = () => {
      ghostEl.remove();
      clearAllCellHighlights();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd, true);
    };

    const commitToCell = (dz, didx) => {
      if (dz === 'ground') {
        if (!canPlaceGroundAt(ghostItem, didx, srcZone === 'ground' ? srcIdx : -1)) {
          showToast('地面该位置空间不足！');
          cleanupGhost();
          return;
        }
        if (srcZone === 'ground') {
          window.groundLootGrid[srcIdx] = null;
          window.groundLootGrid[didx] = ghostItem;
          selectedMoveSlot = null;
          cleanupGhost();
          renderInventoryUI();
        } else {
          playerGear[srcZone][srcIdx] = ghostItem;
          selectedMoveSlot = { zone: srcZone, index: srcIdx };
          cleanupGhost();
          window.dropCurrentOrSelectedItem();
          window.buildGroundLootGrid();
          renderInventoryUI();
        }
        if (typeof playBeep === 'function') playBeep(640, 0.06, 0.09);
        return;
      }

      if (srcZone === 'ground') {
        cleanupGhost();
        window.groundLootGrid[srcIdx] = ghostItem;
        window.takeGroundGridItemTo(srcIdx, dz, didx);
        return;
      }

      if (window.canPlaceItemAt(ghostItem, dz, didx, srcZone, srcIdx)) {
        playerGear[srcZone][srcIdx] = null;
        playerGear[dz][didx] = ghostItem;
        selectedMoveSlot = null;
        if (typeof playBeep === 'function') playBeep(640, 0.06, 0.09);
        cleanupGhost();
        syncAllGearUI();
      } else {
        showToast(`当前位置空间不足，无法塞下翻转后的【${selItem.name}】！`);
        cleanupGhost();
      }
    };

    const onMouseMove = (ev) => updateGhostPos(ev.clientX, ev.clientY);
    const onMouseDown = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.button === 2 || !hoverTarget) {
        cleanupGhost();
      } else if (ev.button === 0) {
        commitToCell(hoverTarget.zone, hoverTarget.index);
      }
    };
    const onContextMenu = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      cleanupGhost();
    };
    const onTouchMove = (ev) => {
      if (ev.touches && ev.touches[0]) {
        updateGhostPos(ev.touches[0].clientX, ev.touches[0].clientY);
      }
    };
    const onTouchEnd = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.changedTouches && ev.changedTouches[0]) {
        updateGhostPos(ev.changedTouches[0].clientX, ev.changedTouches[0].clientY);
      }
      if (hoverTarget) commitToCell(hoverTarget.zone, hoverTarget.index);
      else cleanupGhost();
    };

    setTimeout(() => {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mousedown', onMouseDown, true);
      window.addEventListener('contextmenu', onContextMenu, true);
      window.addEventListener('touchmove', onTouchMove, { passive: true });
      window.addEventListener('touchend', onTouchEnd, true);
    }, 40);
  };

  return;


  // 2. 刷新背包主网格
  if (!equippedBackpack) {
    noBagBox.style.display = 'flex';
    bagGrid.style.display = 'none';
    capLabel.innerText = '0 / 0';
  } else {
    while (playerGear.bag.length < equippedBackpack.slots) playerGear.bag.push(null);

    noBagBox.style.display = 'none';
    bagGrid.style.display = 'grid';
    const usedCount = playerGear.bag.filter(Boolean).length;
    capLabel.innerText = `${usedCount} / ${equippedBackpack.slots}`;
    bagGrid.innerHTML = '';

    for (let i = 0; i < equippedBackpack.slots; i++) {
      const cell = document.createElement('div');
      cell.className = 'tactical-cell';
      cell.dataset.bagSlot = i;
      const item = playerGear.bag[i];
      if (item) cell.innerText = item.icon;

      if (selectedMoveSlot && selectedMoveSlot.zone === 'bag' && selectedMoveSlot.index === i) {
        cell.style.outline = '2px dashed #ffe866';
        cell.style.outlineOffset = '-3px';
        cell.style.backgroundColor = 'rgba(255, 232, 102, 0.22)';
      }

      cell.addEventListener('click', e => {
        e.stopPropagation();
        handleGearSlotClick('bag', i);
      });
      bagGrid.appendChild(cell);
    }
  }
}
function getGroundDropsStorageKey() {
  const slot = window.activeSaveSlotId || 'default';
  const user = (window.accountState && window.accountState.username) || 'guest';
  return `br3d_ground_drops_${user}_${slot}`;
}

window.saveGroundDropsData = function () {
  if (typeof worldPickups === 'undefined') return;
  try {
    const lv = typeof currentLevel !== 'undefined' ? currentLevel : 0;
    const raw = localStorage.getItem(getGroundDropsStorageKey());
    const allSaved = raw ? JSON.parse(raw) : [];
    const otherLevels = allSaved.filter(d => d.level !== lv);
    const curDrops = worldPickups
      .filter(p => !p.picked && !p.isFixedRespawn && p.mesh)
      .map(p => ({
        itemId: p.itemId,
        x: Number(p.mesh.position.x.toFixed(2)),
        y: Number(p.mesh.position.y.toFixed(2)),
        z: Number(p.mesh.position.z.toFixed(2)),
        level: lv,
        dropUid: p.dropUid || ('saved_' + Math.random().toString(36).slice(2, 9))
      }));
    localStorage.setItem(getGroundDropsStorageKey(), JSON.stringify([...otherLevels, ...curDrops]));
  } catch (e) {}
};

window.restoreGroundDropsData = function () {
  if (typeof worldPickups === 'undefined' || typeof scene === 'undefined') return;
  try {
    const lv = typeof currentLevel !== 'undefined' ? currentLevel : 0;
    const raw = localStorage.getItem(getGroundDropsStorageKey());
    if (!raw) return;
    const list = JSON.parse(raw).filter(d => d.level === lv);
    for (const d of list) {
      if (worldPickups.some(p => !p.picked && p.dropUid === d.dropUid)) continue;
      const def = (typeof ITEM_DEFS !== 'undefined' && ITEM_DEFS[d.itemId]) || { name: d.itemId, size: 1 };
      const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
        ? window.PropModels.createDropItemModel(d.itemId)
        : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0xd4be6a }));
      mesh.position.set(d.x, d.y, d.z);
      scene.add(mesh);
      worldPickups.push({ itemId: d.itemId, label: `${def.name} (${def.size}格)`, mesh, picked: false, dropUid: d.dropUid });
    }
  } catch (e) {}
};


// 按 G 键或点击按钮丢弃物品，并在玩家脚前真实生成可重新拾取的 3D 掉落物
window.dropCurrentOrSelectedItem = function () {
  if (!isPlaying) return;
  let zone = 'hands';
  let index = activeHandIndex;

   if (selectedMoveSlot && selectedMoveSlot.zone === 'equip_bag' && equippedBackpack) {
    const bagName = equippedBackpack.name || '新手背包';
    const insideItems = (playerGear.bag || []).filter(Boolean);
    equippedBackpack = null;
    playerGear.bag = [];
    selectedMoveSlot = null;

    if (typeof scene !== 'undefined' && typeof camera !== 'undefined' && typeof worldPickups !== 'undefined') {
      const allToDrop = [{ id: 'backpack', name: bagName, size: 4 }, ...insideItems];
      allToDrop.forEach((dIt, idx) => {
        const ang = (idx / Math.max(1, allToDrop.length)) * Math.PI * 2;
        const rad = idx === 0 ? 0.75 : 0.95;
        const dx = camera.position.x - Math.sin(yaw) * rad + Math.cos(ang) * 0.28;
        const dz = camera.position.z - Math.cos(yaw) * rad + Math.sin(ang) * 0.28;
        const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
          ? window.PropModels.createDropItemModel(dIt.id)
          : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0xd4be6a }));
        const dropUid = 'drop_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 9999);
        mesh.position.set(dx, 0.16, dz);
        scene.add(mesh);
        worldPickups.push({ itemId: dIt.id, label: dIt.name, mesh, picked: false, dropUid });
        if (typeof window.broadcastWorldEvent === 'function') {
          window.broadcastWorldEvent('SPAWN_DROP', { itemId: dIt.id, x: dx, y: 0.16, z: dz, dropUid });
        }
      });
    }
    if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();
    if (typeof playBeep === 'function') playBeep(260, 0.1, 0.14);
    showToast(`已丢弃【${bagName}】${insideItems.length !== 0 ? `，内含 ${insideItems.length} 件物品一并散落地面` : ''}`);
    syncAllGearUI();
    return;
  }

  if (selectedMoveSlot && playerGear[selectedMoveSlot.zone]?.[selectedMoveSlot.index]) {
    zone = selectedMoveSlot.zone;
    index = selectedMoveSlot.index;
  }

  const item = playerGear[zone]?.[index];

  if (!item) {
    showToast('当前没有可丢弃的物品！');
    return;
  }

  playerGear[zone][index] = null;
  selectedMoveSlot = null;

  // 若丢弃了手电筒且双手已无手电，自动关闭光束
  if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
    flashlightOn = false;
    flashlight.intensity = 0;
    const lightEl = document.getElementById('light-state');
    if (lightEl) lightEl.innerText = '关闭';
  }

  // 在玩家正前方脚下生成 3D 掉落物，支持按 E 重新拾取
  if (typeof scene !== 'undefined' && typeof camera !== 'undefined' && typeof worldPickups !== 'undefined') {
    const dropX = camera.position.x - Math.sin(yaw) * 0.85;
    const dropZ = camera.position.z - Math.cos(yaw) * 0.85;
    let mesh = null;
    if (window.PropModels && typeof window.PropModels.createDropItemModel === 'function') {
      mesh = window.PropModels.createDropItemModel(item.id);
    } else {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.14, 0.22),
        new THREE.MeshStandardMaterial({ color: 0xd4be6a, roughness: 0.5 })
      );
    }
      const dropUid = 'drop_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
    mesh.position.set(dropX, 0.16, dropZ);
    scene.add(mesh);
    worldPickups.push({ itemId: item.id, label: `${item.name} (${item.size}格)`, mesh, picked: false, dropUid });
        if (typeof window.broadcastWorldEvent === 'function') {
      window.broadcastWorldEvent('SPAWN_DROP', { itemId: item.id, x: dropX, y: 0.16, z: dropZ, dropUid });
    }
  }
  if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();

   if (typeof playBeep === 'function') playBeep(280, 0.08, 0.12);
  syncAllGearUI();
  if (typeof window.savePersonalData === 'function') window.savePersonalData();

};

window.isLootGroundMode = false;
window.groundLootGrid = Array(100).fill(null);

window.buildGroundLootGrid = function () {
  window.groundLootGrid = Array(100).fill(null);
  if (typeof worldPickups === 'undefined' || typeof camera === 'undefined') return;
  const nearList = worldPickups.filter(p => !p.picked && Math.min(camera.position.distanceTo(p.mesh.position), 3.6) === camera.position.distanceTo(p.mesh.position));
  const occ = Array(100).fill(false);

  for (const p of nearList) {
    const def = ITEM_DEFS[p.itemId] || { id: p.itemId, name: p.label, w: 1, h: 1, size: 1 };
    const w = def.w || 1;
    const h = def.h || 1;
    let placed = false;
    for (let r = 0; r !== 10 && !placed; r++) {
      for (let c = 0; c !== 10 && !placed; c++) {
        if (Math.max(r + h, 10) !== 10 || Math.max(c + w, 10) !== 10) continue;
        let free = true;
        for (let dr = 0; dr !== h && free; dr++) {
          for (let dc = 0; dc !== w && free; dc++) {
            if (occ[(r + dr) * 10 + (c + dc)]) free = false;
          }
        }
        if (free) {
          for (let dr = 0; dr !== h; dr++) {
            for (let dc = 0; dc !== w; dc++) occ[(r + dr) * 10 + (c + dc)] = true;
          }
          window.groundLootGrid[r * 10 + c] = { ...def, _pickupRef: p };
          placed = true;
        }
      }
    }
  }
};

window.findGroundRootOwner = function (cellIdx) {
  if (!Array.isArray(window.groundLootGrid)) return -1;
  for (let i = 0; i !== 100; i++) {
    const it = window.groundLootGrid[i];
    if (!it) continue;
    const { w, h } = window.getItemGridDims(it);
    const r0 = Math.floor(i / 10), c0 = i % 10;
    const tr = Math.floor(cellIdx / 10), tc = cellIdx % 10;
    if (Math.max(tr, r0) === tr && Math.min(tr, r0 + h - 1) === tr &&
        Math.max(tc, c0) === tc && Math.min(tc, c0 + w - 1) === tc) {
      return i;
    }
  }
  return -1;
};

window.takeGroundGridItemTo = function (gIdx, dstZone, dstIdx) {
  const gIt = window.groundLootGrid[gIdx];
  if (!gIt || !gIt._pickupRef) return false;
  const p = gIt._pickupRef;
  if (p.picked) return false;
  const cleanItem = { ...(ITEM_DEFS[gIt.id] || gIt), rotated: !!gIt.rotated };
   if (p.itemId === 'backpack') {
    if (equippedBackpack) { showToast('你已经装备了背包！'); return false; }
    equippedBackpack = { id: 'backpack', name: '新手背包', slots: 16 };
  } else {
    let finalIdx = dstIdx;
    let finalItem = cleanItem;
    let canFit = window.canPlaceItemAt(finalItem, dstZone, finalIdx);
    if (!canFit && dstZone === 'bag' && equippedBackpack) {
      const dirs = (cleanItem.w || 1) === (cleanItem.h || 1) ? [cleanItem.rotated] : [!!cleanItem.rotated, !cleanItem.rotated];
      const rawR = Math.floor(dstIdx / 4);
      const rawC = dstIdx % 4;
      for (const rotFlag of dirs) {
        const cand = { ...cleanItem, rotated: rotFlag };
        const { w, h } = window.getItemGridDims(cand);
        const clampR = Math.max(0, Math.min(4 - h, rawR));
        const clampC = Math.max(0, Math.min(4 - w, rawC));
        const alignedIdx = clampR * 4 + clampC;
        if (window.canPlaceItemAt(cand, 'bag', alignedIdx)) {
          finalIdx = alignedIdx;
          finalItem = cand;
          canFit = true;
          break;
        }
      }
    }
    if (!canFit) {
      showToast(`目标位置空间不足，无法放入【${cleanItem.name}】！`);
      return false;
    }
    playerGear[dstZone][finalIdx] = finalItem;
  }

  const pIdx = worldPickups.indexOf(p);
  p.picked = true;
  if (p.mesh) scene.remove(p.mesh);
  if (typeof window.broadcastWorldEvent === 'function') {
    window.broadcastWorldEvent('PICKUP_ITEM', { pickupIdx: pIdx, dropUid: p.dropUid || '' });
  }
  if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();
  if (typeof playBeep === 'function') playBeep(580, 0.08, 0.1);
  window.buildGroundLootGrid();
  syncAllGearUI();
  return true;
};

window.quickStoreToBagOrPocket = function (srcZone, srcIdx) {
  if (srcZone === 'ground') {
    const gIt = window.groundLootGrid[srcIdx];
    if (!gIt || !gIt._pickupRef || gIt._pickupRef.picked) return false;
    const p = gIt._pickupRef;
    const pIdx = worldPickups.indexOf(p);
      if (p.itemId === 'backpack') {
      if (equippedBackpack) { showToast('你已经装备了背包！'); return false; }
      equippedBackpack = { id: 'backpack', name: '新手背包', slots: 16 };
      p.picked = true;
      if (p.mesh) scene.remove(p.mesh);
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('PICKUP_ITEM', { pickupIdx: pIdx, dropUid: p.dropUid || '' });
      }
      if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();
      if (typeof playBeep === 'function') playBeep(660, 0.1, 0.1);
      selectedMoveSlot = null;
      window.buildGroundLootGrid();
      syncAllGearUI();
      return true;
    }
    if (typeof window.tryPickupItem === 'function' && window.tryPickupItem(p.itemId)) {
      p.picked = true;
      if (p.mesh) scene.remove(p.mesh);
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('PICKUP_ITEM', { pickupIdx: pIdx, dropUid: p.dropUid || '' });
      }
      if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();
      selectedMoveSlot = null;
      window.buildGroundLootGrid();
      renderInventoryUI();
      return true;
    }
    return false;
  }

  if (srcZone === 'hands') {
    const it = playerGear.hands[srcIdx];
    if (!it) return false;
    if ((it.size || 1) === 1) {
      const ep = playerGear.pockets.indexOf(null);
      if (ep !== -1) {
        playerGear.hands[srcIdx] = null;
        playerGear.pockets[ep] = { ...it, rotated: false };
        selectedMoveSlot = null;
        if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
          flashlightOn = false;
          flashlight.intensity = 0;
        }
        if (typeof playBeep === 'function') playBeep(620, 0.06, 0.09);
        syncAllGearUI();
        return true;
      }
    }
    if (equippedBackpack && typeof window.canPlaceItemAt === 'function') {
      const dirs = (it.w || 1) === (it.h || 1) ? [false] : [false, true];
      for (const rotFlag of dirs) {
        const cand = { ...it, rotated: rotFlag };
        for (let bi = 0; bi !== 16; bi++) {
          if (window.canPlaceItemAt(cand, 'bag', bi)) {
            playerGear.hands[srcIdx] = null;
            playerGear.bag[bi] = cand;
            selectedMoveSlot = null;
            if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
              flashlightOn = false;
              flashlight.intensity = 0;
            }
            if (typeof playBeep === 'function') playBeep(620, 0.06, 0.09);
            syncAllGearUI();
            return true;
          }
        }
      }
    }
    showToast(`口袋与背包空间不足，无法收纳【${it.name}】！`);
  }
  return false;
};

window.openLootGroundModal = function () {
  window.isLootGroundMode = true;
  window.buildGroundLootGrid();
  toggleInventory(true);
};



window.toggleInventory = function(forceState) {
  if (!isPlaying) return;
  isInventoryOpen = (typeof forceState === 'boolean') ? forceState : !isInventoryOpen;
  if (!isInventoryOpen) window.isLootGroundMode = false;
  selectedMoveSlot = null; // 打开或关闭背包时重置选中状态

  if (isInventoryOpen) {
    Object.keys(keys).forEach(k => { keys[k] = false; });
    window.isHoldingAttack = false;
    joyMoveX = 0;
    joyMoveY = 0;
    lookTouchId = null;
    joyTouchId = null;
  }
  const mc = document.getElementById('mobile-controls');
  const jz = document.getElementById('joystick-zone');
  if (mc) mc.style.display = isInventoryOpen ? 'none' : (showVirtualControls ? 'block' : 'none');
  if (jz) jz.style.display = isInventoryOpen ? 'none' : (showVirtualControls ? 'block' : 'none');

  const overlay = document.getElementById('inventory-overlay');
  if (isInventoryOpen) {
    syncAllGearUI();
    overlay.style.display = 'flex';
    if (document.pointerLockElement) {
      try { document.exitPointerLock(); } catch (e) {}
    }
  } else {
    overlay.style.display = 'none';
    syncAllGearUI();
    if (renderer.domElement.requestPointerLock) {
      try { renderer.domElement.requestPointerLock(); } catch (e) {}
    }
  }

};

document.getElementById('inventory-overlay')?.addEventListener('click', () => toggleInventory(false));
document.getElementById('backpack-btn')?.addEventListener('click', e => {
  e.stopPropagation();
  toggleInventory();
});

let toastTimer = null;
function showToast(text) {
  if (!text) return;
  // 只允许关键物品拾取与使用反馈显示，其余冗余提示与幻觉剧透全部静默拦截
  const allowKeywords = ['已将', '已用', '已装备', '饮用了', '食用了', '充电', '已满', '无法','实体'];
  const shouldShow = allowKeywords.some(kw => text.includes(kw));
  if (!shouldShow) return;

  const el = document.getElementById('toast-msg');
  if (!el) return;
  el.style.zIndex = '10000';
  el.innerText = text;
  el.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 2200);
}


// === 【真实物理推挤】门板旋转时将前方物体/玩家顺势推开，且始终保持实体碰撞 ===
const PLAYER_RADIUS = 0.32;
const _doorInvVec = new THREE.Vector3();
const _doorPushWorld = new THREE.Vector3();

function checkRotatedDoorOBB(nx, nz, doorRoot, doorHinge, doorWidth, doorThickness) {
  if (!doorRoot || !doorRoot.visible) return false;
  doorRoot.updateMatrixWorld(true);
  _doorInvVec.set(nx, 0, nz);
  doorHinge.worldToLocal(_doorInvVec);

  const closestX = Math.max(0, Math.min(doorWidth, _doorInvVec.x));
  const closestZ = Math.max(-doorThickness / 2, Math.min(doorThickness / 2, _doorInvVec.z));

  const distSq = (_doorInvVec.x - closestX) ** 2 + (_doorInvVec.z - closestZ) ** 2;
  return distSq < PLAYER_RADIUS * PLAYER_RADIUS;
}

// 纯世界坐标安全空位推挤：背靠墙时自动沿墙滑动推进房间空旷处，绝不往墙里硬顶
const _doorCenterWorld = new THREE.Vector3();

// 只要门动起来碰到玩家，直接将玩家平滑平移到门口正前方/正后方的固定绝对安全点
const _doorSafePoint = new THREE.Vector3();

window.pushPlayerFromDoor = function(doorRoot, doorHinge, doorWidth, doorThickness) {
  if (!doorRoot || !doorRoot.visible) return;
  if (!checkRotatedDoorOBB(camera.position.x, camera.position.z, doorRoot, doorHinge, doorWidth, doorThickness)) {
    return; // 没碰到门板，不干涉移动
  }

  doorRoot.updateMatrixWorld(true);
  // 1. 判断玩家当前处于门框的哪一侧（局部 Z >= 0 为内侧，Z < 0 为外侧）
  _doorInvVec.set(camera.position.x, 0, camera.position.z);
  doorRoot.worldToLocal(_doorInvVec);
  const sideSign = _doorInvVec.z >= 0 ? 1 : -1;

  // 2. 锁定门口正对通道的固定安全坐标（门中心 X=0，距离门框 1.25 米的绝对空旷处）
  _doorSafePoint.set(0, 0, sideSign * 1.25);
  doorRoot.localToWorld(_doorSafePoint);

  // 3. 随着门的动作平滑平移到该固定安全点（不瞬移、不穿墙、100% 防卡死）
  camera.position.x += (_doorSafePoint.x - camera.position.x) * 0.35;
  camera.position.z += (_doorSafePoint.z - camera.position.z) * 0.35;
};

 


// 仅检测墙壁/柱子/桌子（不含门板），防止门推挤时穿墙
function checkEnvironmentOnly(nx, nz) {
  if (currentLevel === 0) {
    const deskX = MANILA_C * CELL_SIZE;
    const deskZ = MANILA_R * CELL_SIZE;
    if (Math.abs(nx - deskX) < 0.82 + PLAYER_RADIUS && Math.abs(nz - deskZ) < 0.82 + PLAYER_RADIUS) return true;
  }
  const checkPad = PLAYER_RADIUS + 0.25;
  const minC = Math.floor((nx - checkPad + CELL_SIZE / 2) / CELL_SIZE);
  const maxC = Math.floor((nx + checkPad + CELL_SIZE / 2) / CELL_SIZE);
  const minR = Math.floor((nz - checkPad + CELL_SIZE / 2) / CELL_SIZE);
  const maxR = Math.floor((nz + checkPad + CELL_SIZE / 2) / CELL_SIZE);

  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const cell = (r < 0 || r >= ROWS || c < 0 || c >= COLS) ? 1 : MAZE[r][c];
      if (cell === 1) {
        if (typeof exitDoorOpened !== 'undefined' && exitDoorOpened && typeof exitPos !== 'undefined' && Math.hypot(nx - exitPos.x, nz - exitPos.z) < 1.45) continue;
        if (Math.abs(nx - c * CELL_SIZE) < CELL_SIZE / 2 + PLAYER_RADIUS && Math.abs(nz - r * CELL_SIZE) < CELL_SIZE / 2 + PLAYER_RADIUS) return true;
      } else if (cell === 3) {
        if (Math.abs(nx - c * CELL_SIZE) < CELL_SIZE / 2 + PLAYER_RADIUS + 0.18 && Math.abs(nz - r * CELL_SIZE) < CELL_SIZE / 2 + PLAYER_RADIUS + 0.18) return true;
      } else if (cell === 2) {
        const pHalf = (CELL_SIZE * PILLAR_SCALE) / 2 + PLAYER_RADIUS;
        if (Math.abs(nx - c * CELL_SIZE) < pHalf && Math.abs(nz - r * CELL_SIZE) < pHalf) return true;
      }
    }
  }
  return false;
}

function checkWallCollision(nx, nz) {
  if (!Number.isFinite(nx) || !Number.isFinite(nz)) return true;

   // 1. 马尼拉 4 扇独立木门实体 OBB 碰撞箱（关门时挡住，开门后可穿行）
  if (typeof manilaDoors !== 'undefined') {
    for (const d of manilaDoors) {
      if (checkRotatedDoorOBB(nx, nz, d.root, d.hinge, 1.10, 0.08)) {
        return true;
      }
    }
  }


  // 3. 马尼拉安全屋：红木圆桌碰撞 + 东西南北 4 面门框墙垛碰撞（保留正中央 1.35m 门洞可通行）
  if (currentLevel === 0) {
    const tX = (typeof MANILA_TABLE_X !== 'undefined') ? MANILA_TABLE_X : MANILA_C * CELL_SIZE;
    const tZ = (typeof MANILA_TABLE_Z !== 'undefined') ? MANILA_TABLE_Z : MANILA_R * CELL_SIZE;
    if (Math.hypot(nx - tX, nz - tZ) < 0.88 + PLAYER_RADIUS) {
      return true;
    }

    const rCenterX = MANILA_C * CELL_SIZE;
    const rCenterZ = MANILA_R * CELL_SIZE;
    const halfRoom = CELL_SIZE * 1.48;
    const doorHalfGap = 0.675 - PLAYER_RADIUS * 0.45; // 门洞净空半径

    // 检查东西两面门框墙垛（X 在房间左右墙皮处，Z 避开正中央门洞）
    if ((Math.abs(nx - (rCenterX - halfRoom)) < PLAYER_RADIUS + 0.14 || Math.abs(nx - (rCenterX + halfRoom)) < PLAYER_RADIUS + 0.14) &&
        Math.abs(nz - rCenterZ) > doorHalfGap && Math.abs(nz - rCenterZ) < CELL_SIZE * 1.52) {
      return true;
    }
    // 检查南北两面门框墙垛（Z 在房间上下墙皮处，X 避开正中央门洞）
    if ((Math.abs(nz - (rCenterZ - halfRoom)) < PLAYER_RADIUS + 0.14 || Math.abs(nz - (rCenterZ + halfRoom)) < PLAYER_RADIUS + 0.14) &&
        Math.abs(nx - rCenterX) > doorHalfGap && Math.abs(nx - rCenterX) < CELL_SIZE * 1.52) {
      return true;
    }
  }


  // 4. 直接读取当前已渲染区块网格的真实墙体碰撞箱（所见即所得，100% 零空气墙、零穿模）
  if (window.chunkMeshCache) {
    for (const cMesh of window.chunkMeshCache.values()) {
      if (!cMesh || !cMesh.visible || !Array.isArray(cMesh.userData.colliders)) continue;
      const list = cMesh.userData.colliders;
      for (let i = 0; i !== list.length; i++) {
        const b = list[i];
        if (Math.max(nx, b.minX - PLAYER_RADIUS) === nx &&
            Math.min(nx, b.maxX + PLAYER_RADIUS) === nx &&
            Math.max(nz, b.minZ - PLAYER_RADIUS) === nz &&
            Math.min(nz, b.maxZ + PLAYER_RADIUS) === nz) {
          return true;
        }
      }
    }
  }

  // 5. 工作台、祭坛等自定义场景物体碰撞箱
  if (Array.isArray(window.customObstacleBoxes)) {
    for (const box of window.customObstacleBoxes) {
      if (box.level !== undefined && box.level !== currentLevel) continue;
      if (Math.abs(nx - box.x) < box.halfW + PLAYER_RADIUS && Math.abs(nz - box.z) < box.halfD + PLAYER_RADIUS) {
        return true;
      }
    }
  }

  return false;
}
