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

  // 1. 阅读桌上的 M.E.G. 档案
  if (typeof canReadMegDoc !== 'undefined' && canReadMegDoc) {
    openMegDocument();
    return;
  }

  // 0. 优先拾取准星正对准的物资（指哪拿哪）
  if (typeof window.hoveredPickup !== 'undefined' && window.hoveredPickup && !window.hoveredPickup.picked) {
    const p = window.hoveredPickup;
    const pIdx = worldPickups.indexOf(p);
    if (p.itemId === 'backpack') {
      if (equippedBackpack) {
        showToast('你已经装备了背包！');
        return;
      }
      equippedBackpack = { name: '流浪者背包', slots: 10 };
      p.picked = true;
      scene.remove(p.mesh);
      window.hoveredPickup = null;
      if (typeof window.broadcastWorldEvent === 'function') {
        window.broadcastWorldEvent('PICKUP_ITEM', { pickupIdx: pIdx, dropUid: p.dropUid || '' });
      }    
      if (typeof window.saveGroundDropsData === 'function') window.saveGroundDropsData();

      playBeep(660, 0.12, 0.12);
      showToast('已装备【流浪者背包】，解锁 10 格存储空间！');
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

  // 3. 尝试推开【幻觉假门】：消散并扣除 SAN 值
  if (typeof fakeDoorGroup !== 'undefined' && fakeDoorGroup && fakeDoorGroup.visible) {
    const distFake = Math.hypot(camera.position.x - fakeDoorGroup.position.x, camera.position.z - fakeDoorGroup.position.z);
    if (distFake < 3.2) {
      fakeDoorGroup.visible = false;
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

  // 4. 尝试推开【真出口门】
  if (typeof exitPos !== 'undefined' && !exitDoorOpened) {
    const distExit = Math.hypot(camera.position.x - exitPos.x, camera.position.z - exitPos.z);
    if (distExit < 3.2) {
      exitDoorOpened = true;
      playBeep(240, 0.28, 0.2);
      return;
    }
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
});

window.addEventListener('keyup', e => {
  keys[e.code] = false;
  if (e.code === 'KeyR') window.isHoldingAttack = false;
});

document.addEventListener('mousemove', e => {
  if (!isPlaying || document.pointerLockElement !== renderer.domElement) return;
  yaw -= e.movementX * 0.0022;
  pitch = Math.max(-1.3, Math.min(1.3, pitch - e.movementY * 0.0022));
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !isPlaying) return;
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

// 2. 屏幕其余区域单指滑动旋转视角（不与左下角摇杆冲突）
window.addEventListener('touchstart', e => {
  if (!isPlaying) return;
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
  if (!isPlaying) return;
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
    ration: '进食',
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

// === 物品数据库与战术背包系统（支持点击选中 -> 点击空白/目标格自由移动与互换） ===
const ITEM_DEFS = {
  flashlight:   { id: 'flashlight',   name: '战术手电', size: 2, icon: '🔦', desc: '2格 | 按F或点按钮开关照明' },
  battery:      { id: 'battery',      name: '碱性电池', size: 1, icon: '🔋', desc: '1格 | 恢复手电筒电量' },
  almond_water: { id: 'almond_water', name: '杏仁水',   size: 2, icon: '🧴', desc: '2格 | 恢复体力并缓解口渴' },
  empty_bottle: { id: 'empty_bottle', name: '空玻璃瓶', size: 1, icon: '🫙', desc: '1格 | 喝完杏仁水留下的玻璃瓶，可用于收集飞蛾磷粉' },
  bandage:      { id: 'bandage',      name: '无菌绷带', size: 1, icon: '🩹', desc: '1格 | 配合杏仁水救援濒死队友' },
  ration:       { id: 'ration',       name: '皇家口粮', size: 2, icon: '🥫', desc: '2格 | 大幅恢复饥饿值' },
  crowbar:      { id: 'crowbar',      name: '撬棍',     size: 3, icon: '🦯', desc: '3格 | 仅限手持或放入大背包' }
};


const playerGear = {
  hands: [null, null],               // [0]左手, [1]右手（不限格子大小）
  pockets: [null, null, null, null], // 4个口袋（严格限制 item.size === 1）
  bag: []                            // 背包槽位数组（长度等于装备背包的 slots，按格存储方便自由点选空白格）
};

let isInventoryOpen = false;
let equippedBackpack = null;
let selectedMoveSlot = null; // 当前选中准备移动的格子：{ zone: 'hands'|'pockets'|'bag', index: number }

// 智能拾取分发器
window.tryPickupItem = function(itemId) {
  const def = ITEM_DEFS[itemId];
  if (!def) return false;

  if (def.size === 1) {
    const emptyPocket = playerGear.pockets.indexOf(null);
    if (emptyPocket !== -1) {
      playerGear.pockets[emptyPocket] = { ...def };
      syncAllGearUI();
      showToast(`已将【${def.name}】放入口袋 ${emptyPocket + 1}`);
      return true;
    }
  }

  const emptyHand = playerGear.hands.indexOf(null);
  if (emptyHand !== -1) {
    playerGear.hands[emptyHand] = { ...def };
    activeHandIndex = emptyHand;
    syncAllGearUI();
    showToast(`已用【${emptyHand === 0 ? '左手' : '右手'}】拿起 ${def.name}（占${def.size}格）`);
    return true;
  }

  if (equippedBackpack) {
    const emptyBagIdx = playerGear.bag.indexOf(null);
    if (emptyBagIdx !== -1) {
      playerGear.bag[emptyBagIdx] = { ...def };
      syncAllGearUI();
      showToast(`已将【${def.name}】收纳进背包`);
      return true;
    }
  }

  showToast(def.size > 1 ? `双手已满！${def.name}(${def.size}格)无法塞进1格小口袋` : '口袋与双手均已满！');
  return false;
};

// 核心：点击任意格子（选中物品 -> 点击空白处移动 / 点击另一物品互换）
function handleGearSlotClick(zone, index) {
  const getItem = (z, idx) => playerGear[z][idx];
  const setItem = (z, idx, val) => { playerGear[z][idx] = val; };

  // 1. 尚未选中任何物品：如果点击的格子有物品，则将其设为“待移动选中状态”
  if (!selectedMoveSlot) {
    const clickedItem = getItem(zone, index);
    if (!clickedItem) return; // 点空白处无反应
    selectedMoveSlot = { zone, index };
    if (typeof playBeep === 'function') playBeep(520, 0.05, 0.08);
    showToast(`已选中【${clickedItem.name}】，请点击空白格或目标格移动`);
    syncAllGearUI();
    return;
  }

  // 2. 再次点击同一个已选中的格子：取消选中
  if (selectedMoveSlot.zone === zone && selectedMoveSlot.index === index) {
    selectedMoveSlot = null;
    syncAllGearUI();
    return;
  }

  // 3. 已经选中了来源物品，现在点击了目标格子（可能是空白处，也可能是另一个物品）
  const srcItem = getItem(selectedMoveSlot.zone, selectedMoveSlot.index);
  const dstItem = getItem(zone, index);

  if (!srcItem) {
    selectedMoveSlot = null;
    syncAllGearUI();
    return;
  }

  // 规则校验 A：目标在口袋（pockets）时，只能放 1 格物品
  if (zone === 'pockets' && srcItem.size > 1) {
    showToast(`【${srcItem.name}】占 ${srcItem.size} 格，无法放入仅限 1 格的口袋！`);
    selectedMoveSlot = null;
    syncAllGearUI();
    return;
  }

  // 规则校验 B：如果目标格子也有物品（发生互换），且来源是口袋，则被换过来的物品也必须是 1 格
  if (dstItem && selectedMoveSlot.zone === 'pockets' && dstItem.size > 1) {
    showToast(`【${dstItem.name}】占 ${dstItem.size} 格，无法与口袋里的物品互换！`);
    selectedMoveSlot = null;
    syncAllGearUI();
    return;
  }

   // 执行移动或互换
  setItem(zone, index, srcItem);
  setItem(selectedMoveSlot.zone, selectedMoveSlot.index, dstItem || null);
  selectedMoveSlot = null;


  // 如果手电筒被移出左右手，自动关闭手电光束
  if (typeof flashlightOn !== 'undefined' && flashlightOn && !hasFlashlightItem()) {
    flashlightOn = false;
    flashlight.intensity = 0;
    const lightEl = document.getElementById('light-state');
    if (lightEl) lightEl.innerText = '关闭';
  }

  if (typeof playBeep === 'function') playBeep(640, 0.06, 0.09);
  syncAllGearUI();
}

// 同步刷新底部快捷栏（左手/右手 + 4小口袋）以及背包弹窗中的所有格子与选中边框
function syncAllGearUI() {
  const isSelected = (z, idx) => selectedMoveSlot && selectedMoveSlot.zone === z && selectedMoveSlot.index === idx;
  const applyHighlight = (el, active) => {
    if (!el) return;
    el.style.outline = active ? '2px dashed #ffe866' : 'none';
    el.style.outlineOffset = '-3px';
    el.style.backgroundColor = active ? 'rgba(255, 232, 102, 0.22)' : '';
  };

  // 1. 刷新底部左手、右手图标与选中框
  document.querySelectorAll('.hotbar-slot').forEach((el, i) => {
    const item = playerGear.hands[i];
    el.querySelector('.slot-icon').innerText = item ? item.icon : '';
    applyHighlight(el, isSelected('hands', i));
  });

  // 2. 刷新底部 4 个小口袋 & 背包面板里的 4 个口袋
  const miniSlots = document.querySelectorAll('.mini-pocket-slot');
  const panelPockets = document.querySelectorAll('#pocket-grid .tactical-cell');
  playerGear.pockets.forEach((item, i) => {
    if (miniSlots[i]) {
      miniSlots[i].querySelector('.slot-icon').innerText = item ? item.icon : '';
      applyHighlight(miniSlots[i], isSelected('pockets', i));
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

  if (type === 'hand') activeHandIndex = idx;
  const zone = type === 'hand' ? 'hands' : 'pockets';
  document.querySelectorAll('.hotbar-slot').forEach((el, i) => {
    el.classList.toggle('active', type === 'hand' && i === idx);
  });
  document.querySelectorAll('.mini-pocket-slot').forEach((el, i) => {
    el.classList.toggle('active', type === 'pocket' && i === idx);
  });
  handleGearSlotClick(zone, idx);
}

// 绑定底部左手/右手 & 4 个小口袋点击事件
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
  const noBagBox = document.getElementById('no-bag-box');
  const bagGrid = document.getElementById('bag-grid');
  const capLabel = document.getElementById('bag-capacity-label');

  // 1. 在背包左侧栏自动注入【左手 / 右手】装备格子与【丢弃】按钮
  const leftCol = document.querySelector('#inventory-overlay .inv-left-col');
  if (leftCol) {
    let handsBox = document.getElementById('inv-hands-section');
    if (!handsBox) {
      handsBox = document.createElement('div');
      handsBox.id = 'inv-hands-section';
      handsBox.style.cssText = 'margin-top:12px; padding-top:10px; border-top:1px solid rgba(210,190,120,0.28);';
      const closeBtn = leftCol.querySelector('.inv-close-btn');
      if (closeBtn) leftCol.insertBefore(handsBox, closeBtn);
      else leftCol.appendChild(handsBox);
    }

    const isHandSel = (idx) => selectedMoveSlot && selectedMoveSlot.zone === 'hands' && selectedMoveSlot.index === idx;
    handsBox.innerHTML = `
      <div style="font-size:12px; font-weight:bold; color:#f2e5b8; margin-bottom:6px;">🖐️ 双手栏位</div>
      <div style="display:flex; gap:6px; margin-bottom:8px;">
        ${[0, 1].map(idx => {
          const it = playerGear.hands[idx];
          const selStyle = isHandSel(idx) ? 'outline:2px dashed #ffe866; outline-offset:-3px; background:rgba(255,232,102,0.22);' : '';
          return `<div class="tactical-cell inv-hand-cell" data-hand-idx="${idx}" title="${it ? it.name : (idx === 0 ? '左手(空)' : '右手(空)')}" style="${selStyle}">
            <span style="position:absolute; top:2px; left:4px; font-size:9px; color:#d4be6a;">${idx === 0 ? '左' : '右'}</span>
            <span>${it ? it.icon : ''}</span>
          </div>`;
        }).join('')}
      </div>
      <button id="inv-drop-btn" style="width:100%; background:rgba(95,28,28,0.85); color:#ffcccc; border:1px solid #a84242; padding:5px 8px; border-radius:4px; font-family:inherit; font-size:11.5px; font-weight:bold; cursor:pointer;">
        🗑️ 丢弃选中/手持 (G)
      </button>
    `;

    handsBox.querySelectorAll('.inv-hand-cell').forEach(cell => {
      cell.onclick = (e) => {
        e.stopPropagation();
        const idx = Number(cell.dataset.handIdx);
        activeHandIndex = idx;
        handleGearSlotClick('hands', idx);
      };
    });
    const dropBtn = handsBox.querySelector('#inv-drop-btn');
    if (dropBtn) {
      dropBtn.onclick = (e) => {
        e.stopPropagation();
        window.dropCurrentOrSelectedItem();
      };
    }
  }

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

window.toggleInventory = function(forceState) {
  if (!isPlaying) return;
  isInventoryOpen = (typeof forceState === 'boolean') ? forceState : !isInventoryOpen;
  selectedMoveSlot = null; // 打开或关闭背包时重置选中状态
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
  // 2. 真出口铁门实体 OBB 碰撞箱
  if (typeof exitDoorGroup !== 'undefined' && typeof doorHingeGroup !== 'undefined' && checkRotatedDoorOBB(nx, nz, exitDoorGroup, doorHingeGroup, 1.48, 0.12)) {
    return true;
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


  // 4. 十字薄隔断墙（半厚0.21m）、粗/细柱子与3号窥视墙碰撞（与渲染 1:1 严格对齐）
  const wallHalfThick = 0.21;
  const checkPad = PLAYER_RADIUS + 0.5;
  const maxRows = Array.isArray(MAZE) ? MAZE.length : ROWS;
  const maxCols = (Array.isArray(MAZE) && MAZE[0]) ? MAZE[0].length : COLS;
  const minC = Math.max(-1, Math.floor((nx - checkPad + CELL_SIZE / 2) / CELL_SIZE));
  const maxC = Math.min(maxCols, Math.floor((nx + checkPad + CELL_SIZE / 2) / CELL_SIZE));
  const minR = Math.max(-1, Math.floor((nz - checkPad + CELL_SIZE / 2) / CELL_SIZE));
  const maxR = Math.min(maxRows, Math.floor((nz + checkPad + CELL_SIZE / 2) / CELL_SIZE));

  for (let r = minR; r <= maxR; r++) {
    for (let c = minC; c <= maxC; c++) {
      const cell = (r < 0 || r >= maxRows || c < 0 || c >= maxCols || !MAZE[r]) ? 1 : MAZE[r][c];
      const cx = c * CELL_SIZE;
      const cz = r * CELL_SIZE;


            if (cell === 1) {
        if (typeof exitDoorOpened !== 'undefined' && exitDoorOpened && typeof exitPos !== 'undefined' && Math.hypot(nx - exitPos.x, nz - exitPos.z) < 1.45) {
          continue;
        }
        const isWallN = r > 0 && MAZE[r - 1] && (MAZE[r - 1][c] === 1 || MAZE[r - 1][c] === 3);
        const isWallS = r + 1 < maxRows && MAZE[r + 1] && (MAZE[r + 1][c] === 1 || MAZE[r + 1][c] === 3);
        const isWallW = c > 0 && MAZE[r] && (MAZE[r][c - 1] === 1 || MAZE[r][c - 1] === 3);
        const isWallE = c + 1 < maxCols && MAZE[r] && (MAZE[r][c + 1] === 1 || MAZE[r][c + 1] === 3);

        if (isWallW || isWallE || (!isWallN && !isWallS)) {
          if (Math.abs(nx - cx) < CELL_SIZE / 2 + PLAYER_RADIUS && Math.abs(nz - cz) < wallHalfThick + PLAYER_RADIUS) {
            return true;
          }
        }
        if (isWallN || isWallS) {
          if (Math.abs(nx - cx) < wallHalfThick + PLAYER_RADIUS && Math.abs(nz - cz) < CELL_SIZE / 2 + PLAYER_RADIUS) {
            return true;
          }
        }
          } else if (cell === 3) {
        // 3号窥视缝碰撞箱：与渲染完全一致，两片墙有实体碰撞，中间 0.45m 细缝无空气墙
        const isWallLR = MAZE[r] && (MAZE[r][c - 1] === 1 || MAZE[r][c + 1] === 1);
        const gapWidth = 0.45;
        const halfPiece = (CELL_SIZE - gapWidth) / 2;
        const offset = halfPiece / 2 + gapWidth / 2;
        const halfLen = halfPiece / 2;

        const p1x = cx + (isWallLR ? -offset : 0);
        const p1z = cz + (isWallLR ? 0 : -offset);
        const p2x = cx + (isWallLR ? offset : 0);
        const p2z = cz + (isWallLR ? 0 : offset);

        const hw = isWallLR ? halfLen : wallHalfThick;
        const hd = isWallLR ? wallHalfThick : halfLen;

        if ((Math.abs(nx - p1x) < hw + PLAYER_RADIUS && Math.abs(nz - p1z) < hd + PLAYER_RADIUS) ||
            (Math.abs(nx - p2x) < hw + PLAYER_RADIUS && Math.abs(nz - p2z) < hd + PLAYER_RADIUS)) {
          return true;
        }
      } else if (cell === 2) {

        // 与渲染严格一致：Level 1 粗柱 0.62，Level 0 细柱 0.35
        const pScale = currentLevel === 1 ? 0.62 : PILLAR_SCALE;
        const pHalf = (CELL_SIZE * pScale) / 2 + PLAYER_RADIUS;
        if (Math.abs(nx - cx) < pHalf && Math.abs(nz - cz) < pHalf) {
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
