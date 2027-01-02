/* =====================================================================
   【独立止损与联机精简补丁：local_sync_patch.js】
   功能：
   1. 彻底移除公共世界、选择模式面板以及“单人/多人模式”标签
   2. 点击【＋ 开始新游戏】直接开局并默认开启可联机房间
   3. 新增好友加入房间审批（对方点加入 -> 房主弹出【同意/拒绝】确认框）
   4. 全屏存档幕布从最底端升起遮住人物 + 按玩家 ID 拉取异地存档 + 手机横屏提示
   ===================================================================== */
(function () {
  if (window.__backroomsLocalSyncPatchLoaded) return;
  window.__backroomsLocalSyncPatchLoaded = true;

  // 1. 样式注入：横屏提示 + 全屏平滑滑出存档抽屉 + 隐藏模式选择面板 + 好友进房审批条
  const style = document.createElement('style');
  style.textContent = `
    #rotate-screen-overlay {
      display: none; position: fixed; inset: 0; z-index: 999999;
      background: #0d0f0a; color: #ffd954;
      flex-direction: column; align-items: center; justify-content: center;
      text-align: center; font-family: "Courier New", monospace; padding: 24px;
    }
    @media screen and (max-width: 900px) and (orientation: portrait) {
      #rotate-screen-overlay { display: flex !important; }
    }

    /* 彻底隐藏单人/多人选择模式面板 */
    #lobby-mode-panel { display: none !important; }

    /* 保持 3D 人物画布在背景之上、全屏存档幕布之下 */
    body.lobby-modal-open #lobby-char-canvas { z-index: 31 !important; }

    #lobby-saves-panel {
      display: none;
      position: fixed !important;
      inset: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: none !important;
      max-height: none !important;
      margin: 0 !important;
      border-radius: 0 !important;
      border: none !important;
      background: #0e0f0c !important;
      z-index: 95 !important;
      padding: clamp(24px, 5vh, 48px) clamp(20px, 8vw, 120px) !important;
      box-sizing: border-box !important;
      overflow-y: auto !important;
      flex-direction: column !important;
      justify-content: center !important;
      transform: translateY(100%);
      transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #lobby-saves-panel.full-drawer-open {
      transform: translateY(0) !important;
    }
    #lobby-saves-panel .save-list-container {
      max-height: 58vh !important;
    }

    /* 房主审批好友加入房间提示条 */
    #room-join-approval-box {
      position: fixed; top: 18px; right: 18px; z-index: 99998;
      background: rgba(18, 22, 16, 0.96); border: 2px solid #ffd954;
      color: #f0e6c8; padding: 12px 16px; border-radius: 6px;
      font-family: "Courier New", monospace; font-size: 13px;
      box-shadow: 0 8px 24px rgba(0,0,0,0.85);
      display: flex; flex-direction: column; gap: 8px; max-width: 300px;
    }
      /* === 固定屏幕比例自适应（外层 100% 严丝合缝铺满全屏，内部按视口比例固定缩放） === */
    #lobby-top-left-account {
      top: 2vh !important; left: 1.5vw !important;
      padding: 0.9vh 1.4vw !important; font-size: clamp(11px, 1.05vw, 15px) !important;
      min-width: 12vw !important;
    }
    #lobby-top-left-friend {
      top: 7.2vh !important; left: 1.5vw !important;
      padding: 0.9vh 1.4vw !important; font-size: clamp(11px, 1.05vw, 15px) !important;
      min-width: 12vw !important;
    }
    #lobby-bottom-left-enter {
      bottom: 4.5vh !important; left: 2.5vw !important;
      padding: 1.8vh 3vw !important; font-size: clamp(14px, 1.5vw, 22px) !important;
    }

    /* === 全局所有弹窗统一 100vw × 100vh 严丝合缝全屏铺满，绝不露边 === */
    #mp-auth-modal,
    #mp-account-center-modal,
    #lobby-mode-choice-modal,
    #lobby-3v3-browser-modal,
    #l1-bench-modal,
    #doc-overlay,
    #mp-friend-drawer {
      position: fixed !important;
      inset: 0 !important;
      top: 0 !important;
      left: 0 !important;
      transform: none !important;
      width: 100vw !important;
      height: 100vh !important;
      max-width: none !important;
      max-height: none !important;
      padding: 0 !important;
      margin: 0 !important;
      border: none !important;
      border-radius: 0 !important;
      background: #0e100c !important;
      box-sizing: border-box !important;
      overflow-y: auto !important;
    }

           #mp-auth-modal > div,
    #mp-account-center-modal > div,
    #lobby-mode-choice-modal > div,
    #lobby-3v3-browser-modal > div,
    #l1-bench-modal .bench-box,
    #doc-overlay > div {
      width: 390px !important;
      max-width: 90vw !important;
      margin: auto !important;
      border: 1.5px solid #4c593e !important;
      border-radius: 6px !important;
      background: #141711 !important;
      padding: 22px 20px !important;
      box-sizing: border-box !important;
      font-size: 14px !important;
    }


    #mp-friend-drawer {
      padding: 24px max(16px, calc(50vw - 220px)) !important;
      font-size: 14px !important;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    #mp-friend-drawer > div:last-child {
      max-height: 55vh !important;
    }
  `;
  document.head.appendChild(style);

  function hoistSavesPanelToBody() {
    const panel = document.getElementById('lobby-saves-panel');
    if (panel && panel.parentElement !== document.body) {
      document.body.appendChild(panel);
    }
  }

  function mountRotateOverlay() {
    hoistSavesPanelToBody();
    if (!document.body || document.getElementById('rotate-screen-overlay')) return;
    const overlay = document.createElement('div');
    overlay.id = 'rotate-screen-overlay';
    overlay.innerHTML = `
      <div style="font-size: 46px; margin-bottom: 14px;">📱🔄</div>
      <div style="font-size: 18px; font-weight: bold; letter-spacing: 2px;">请将手机横屏游玩</div>
      <div style="font-size: 12px; color: #b8b094; margin-top: 8px;">横屏后自动适配宽屏 3D 视野与虚拟摇杆</div>
      <button id="btn-lock-landscape" style="margin-top: 18px; background: #3d522d; color: #fff; border: 1.5px solid #8ca868; padding: 10px 20px; border-radius: 4px; font-weight: bold;">
        一键全屏横屏
      </button>
    `;
    document.body.appendChild(overlay);

    document.getElementById('btn-lock-landscape').onclick = async () => {
      try {
        if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
        if (screen.orientation && screen.orientation.lock) {
          await screen.orientation.lock('landscape');
        }
      } catch (e) {}
    };
  }

  window.addEventListener('orientationchange', () => {
    setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
  });

  // 2. 彻底关闭云服务器请求，并将个人物品数据按存档槽位严格隔离（不同存档绝不串物品）
  window.pushCloudPlayerSave = async function () {};
  window.pushCloudLevelObjects = async function () {};
  window.fetchCloudPlayerSave = async function () { return null; };
  window.fetchCloudLevelObjects = async function () { return null; };
  window.enterPublicWorld = function () {};

  window.savePersonalData = function () {
    if (typeof window.saveCurrentSlotPositionAndState === 'function') {
      window.saveCurrentSlotPositionAndState();
    }
  };
  window.loadPersonalData = function () {};


  const LOBBY_SAVES_KEY = 'br3d_lobby_save_slots_v1';

  window.renderLobbySaveList = function () {
    hoistSavesPanelToBody();
    const container = document.getElementById('save-list-container');
    if (!container) return;
    let saves = [];
    try { saves = JSON.parse(localStorage.getItem(LOBBY_SAVES_KEY) || '[]'); } catch (e) {}

    if (saves.length === 0) {
      container.innerHTML = `<div style="padding: 28px 18px; color: #9e967a; font-size: 13px; border: 1px dashed rgba(200,190,120,0.3); border-radius: 4px; text-align: center;">暂无本地生存存档，点击下方【＋ 开始新游戏】创建探索档案</div>`;
      return;
    }

    // 去掉“多人存档/单人存档”标签，界面干净纯粹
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

  // 点击【＋ 开始新游戏】不再弹模式选择，直接新建档案并默认开启联机
  window.startNewSaveGame = function () {
    let saves = [];
    try { saves = JSON.parse(localStorage.getItem(LOBBY_SAVES_KEY) || '[]'); } catch (e) {}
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
    try { localStorage.setItem(LOBBY_SAVES_KEY, JSON.stringify(saves)); } catch (e) {}
    window.activeSaveSlotId = slotId;

    localStorage.removeItem('br3d_personal_save_' + slotId);
    localStorage.removeItem('br3d_world_backup_' + slotId);
    localStorage.removeItem('br3d_slot_state_v1_' + slotId);

    if (typeof playerGear !== 'undefined') {
      playerGear.hands = [null, null];
      playerGear.pockets = [null, null, null, null];
      playerGear.bag = [];
    }
    if (typeof equippedBackpack !== 'undefined') equippedBackpack = null;
    if (window.manilaStarterRack) {
      window.manilaStarterRack.claimed = false;
      if (Array.isArray(window.manilaStarterRack.bagMeshes)) {
        window.manilaStarterRack.bagMeshes.forEach(m => { m.visible = true; });
      }
    }

    const savesPanel = document.getElementById('lobby-saves-panel');
    if (savesPanel) {
      savesPanel.classList.remove('full-drawer-open');
      savesPanel.style.display = 'none';
    }

    if (typeof window.setMazeSeed === 'function') window.setMazeSeed(newSeed);
    if (typeof startGame === 'function') startGame(0, false);

    if (typeof window.hostMultiplayerRoom === 'function') window.hostMultiplayerRoom();
  };

  // 读取旧存档同样直接开启默认联机
  window.loadLobbySaveSlot = function (slotId) {
    let saves = [];
    try { saves = JSON.parse(localStorage.getItem(LOBBY_SAVES_KEY) || '[]'); } catch (e) {}
    const slot = saves.find(s => s.id === slotId);
    if (!slot) return;
    window.activeSaveSlotId = slot.id;
    slot.updatedAt = Date.now();
    try { localStorage.setItem(LOBBY_SAVES_KEY, JSON.stringify(saves)); } catch (e) {}

    const savesPanel = document.getElementById('lobby-saves-panel');
    if (savesPanel) {
      savesPanel.classList.remove('full-drawer-open');
      savesPanel.style.display = 'none';
    }

    if (typeof window.setMazeSeed === 'function') window.setMazeSeed(slot.seed);
    if (typeof startGame === 'function') startGame(slot.level || 0, false);
    if (typeof window.hostMultiplayerRoom === 'function') window.hostMultiplayerRoom();
  };
  function hookLobbySlideUp() {
    if (typeof window.showLobbyStep === 'function' && !window.showLobbyStep.__slideHooked) {
      const origShowStep = window.showLobbyStep;
      window.showLobbyStep = function (step) {
        // 如果点击【＋ 开始新游戏】触发了 step === 'mode'，直接跳过模式选择面板开局！
        if (step === 'mode') {
          window.startNewSaveGame();
          return;
        }
        const savesPanel = document.getElementById('lobby-saves-panel');
        if (step === 'saves') {
          origShowStep.apply(this, arguments);
          if (savesPanel) {
            savesPanel.style.display = 'flex';
            savesPanel.classList.remove('full-drawer-open');
            requestAnimationFrame(() => {
              requestAnimationFrame(() => savesPanel.classList.add('full-drawer-open'));
            });
          }
        } else {
          if (savesPanel && savesPanel.classList.contains('full-drawer-open')) {
            savesPanel.classList.remove('full-drawer-open');
            setTimeout(() => {
              if (!savesPanel.classList.contains('full-drawer-open')) {
                savesPanel.style.display = 'none';
                origShowStep.apply(this, arguments);
              }
            }, 420);
          } else {
            if (savesPanel) savesPanel.style.display = 'none';
            origShowStep.apply(this, arguments);
          }
        }
      };
      window.showLobbyStep.__slideHooked = true;
    }
  }

  // -------------------------------------------------------------------
  // 3. 好友加入房间审批确认框（对方点加入 -> 弹出【同意/拒绝】）
  // -------------------------------------------------------------------
  function showRoomJoinApproval(guestName, onApprove, onReject) {
    const old = document.getElementById('room-join-approval-box');
    if (old) old.remove();

    const box = document.createElement('div');
    box.id = 'room-join-approval-box';
    box.innerHTML = `
      <div style="color:#ffd954; font-weight:bold;">🚪 房间加入申请</div>
      <div>好友 <strong style="color:#9ce673;">${guestName}</strong> 请求加入你的当前房间</div>
      <div style="display:flex; gap:8px; margin-top:4px;">
        <button id="btn-approve-join" style="flex:1; background:#2b593c; color:#d8ffe6; border:1px solid #66cc88; padding:6px; border-radius:4px; font-weight:bold; cursor:pointer;">✔ 同意</button>
        <button id="btn-reject-join" style="flex:1; background:#4a2323; color:#ffaaaa; border:1px solid #8a3a3a; padding:6px; border-radius:4px; font-weight:bold; cursor:pointer;">✖ 拒绝</button>
      </div>
    `;
    document.body.appendChild(box);

    if (typeof playBeep === 'function') playBeep(580, 0.12, 0.14);

    box.querySelector('#btn-approve-join').onclick = () => {
      box.remove();
      onApprove();
    };
    box.querySelector('#btn-reject-join').onclick = () => {
      box.remove();
      onReject();
    };
  }

  // 劫持 joinMultiplayerRoom：通过房间码/好友列表加入前，先向房主发送加入申请
  function patchJoinWithApproval() {
    if (typeof window.joinMultiplayerRoom !== 'function' || window.joinMultiplayerRoom.__approvalPatched) return;
    const origJoin = window.joinMultiplayerRoom;

      window.joinMultiplayerRoom = function (inputCode) {
      const cleanCode = String(inputCode || '').trim().toUpperCase();
      if (cleanCode.length < 4) return alert('请输入正确的 6 位房间码！');
      if (window.mpState && window.mpState.roomCode === cleanCode && window.mpState.mode !== 'solo') {
        if (typeof showToast === 'function') showToast('你已经在当前房间中了！');
        return;
      }
      if (typeof Peer === 'undefined') return alert('PeerJS 联机库尚未加载完成！');

          if (typeof showToast === 'function') showToast(`⏳ 已向房间 [${cleanCode}] 发送加入申请，等待房主同意...`);


      const reqId = 'BR3D_REQ_' + Date.now() + '_' + Math.floor(Math.random() * 9999);
      const reqPeer = new Peer(reqId, window.PEER_CONFIG || { debug: 0 });
      let handled = false;
      const cleanup = () => { try { reqPeer.destroy(); } catch (e) {} };

      const timer = setTimeout(() => {
        if (!handled) {
          handled = true;
          cleanup();
          alert('连接超时或房主未响应加入申请！');
        }
      }, 15000);

      reqPeer.on('open', () => {
        const conn = reqPeer.connect('BR3D_' + cleanCode, { reliable: true });
        conn.on('open', () => {
          conn.send({
            type: 'ROOM_JOIN_REQUEST',
            fromUser: window.accountState?.username || '探索者'
          });
        });
        conn.on('data', (msg) => {
          if (handled || !msg) return;
          if (msg.type === 'ROOM_JOIN_APPROVED') {
            handled = true;
            clearTimeout(timer);
            cleanup();
            if (typeof showToast === 'function') showToast('✅ 房主已同意，正在进入房间...');
            origJoin.call(this, cleanCode);
          } else if (msg.type === 'ROOM_JOIN_REJECTED') {
            handled = true;
            clearTimeout(timer);
            cleanup();
            alert('❌ 房主拒绝了你的加入房间申请。');
          }
        });
        conn.on('error', () => {
          if (!handled) {
            handled = true;
            clearTimeout(timer);
            cleanup();
            alert('未找到该房间或房主已离线！');
          }
        });
      });
    };
    window.joinMultiplayerRoom.__approvalPatched = true;
  }

  // -------------------------------------------------------------------
  // 4. 增强哈希表账号：支持直接通过【玩家 ID】检索并拉取异地存档
  // -------------------------------------------------------------------
  const ACCOUNTS_DB_KEY = 'br3d_accounts_db_v1';

  function getDB() {
    try { return JSON.parse(localStorage.getItem(ACCOUNTS_DB_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveDB(db) {
    try { localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(db)); } catch (e) {}
  }
  function toPresenceId(name) {
    const hex = Array.from(String(name || '')).map(ch => ch.codePointAt(0).toString(16)).join('x');
    return 'BR3DUSER' + (hex || '0');
  }

  function pullSaveByUserId(username, password) {
    return new Promise((resolve) => {
      if (typeof Peer === 'undefined') return resolve({ ok: false, msg: 'P2P组件未就绪，请稍候' });
     const tempPeer = new Peer(window.PEER_CONFIG || { debug: 0 });
      let settled = false;
      const done = (res) => {
        if (settled) return;
        settled = true;
        try { tempPeer.destroy(); } catch (e) {}
        resolve(res);
      };

      setTimeout(() => done({ ok: false, msg: '本地无此账号（若在其他设备，请保持旧设备网页打开后再登录）' }), 8000);

      tempPeer.on('open', () => {
        const conn = tempPeer.connect(toPresenceId(username), { reliable: true });
        conn.on('open', () => conn.send({ type: 'PULL_ID_SAVE', username, password }));
        conn.on('data', (msg) => {
          if (msg && msg.type === 'PUSH_ID_SAVE') done(msg);
        });
        conn.on('error', () => done({ ok: false, msg: '未能连接到旧设备' }));
      });
      tempPeer.on('error', () => done({ ok: false, msg: '信令连接超时' }));
    });
  }

  setInterval(() => {
    hookLobbySlideUp();
    patchJoinWithApproval();
    // 1. 房主或继任房主游戏节点监听【ROOM_JOIN_REQUEST】进房申请（严格过滤自身 PeerID 与重复连接）
    const activeHostPeers = [window.mpState && window.mpState.peer, window._hostRelayPeer].filter(Boolean);
    activeHostPeers.forEach((gamePeer) => {
      if (gamePeer && !gamePeer.__joinApprovalHooked) {
        gamePeer.__joinApprovalHooked = true;
        gamePeer.on('connection', (conn) => {
          if (!conn || conn.peer === window.mpState?.peer?.id || conn.peer === window._hostRelayPeer?.id) return;
          conn.on('data', (msg) => {
            if (msg && msg.type === 'ROOM_JOIN_REQUEST') {
              if (conn.__reqHandled) return;
              conn.__reqHandled = true;
              const requester = msg.fromUser || '未知探索者';
              if (requester === window.accountState?.username) {
                try { conn.close(); } catch (e) {}
                return;
              }
              showRoomJoinApproval(
                requester,


                () => {
                  if (conn.open) conn.send({ type: 'ROOM_JOIN_APPROVED' });
                  setTimeout(() => { try { conn.close(); } catch (e) {} }, 600);
                },
                () => {
                  if (conn.open) conn.send({ type: 'ROOM_JOIN_REJECTED' });
                  setTimeout(() => { try { conn.close(); } catch (e) {} }, 600);
                }
              );
            }
          });
        });
      }
    });


    // 2. 在线信标监听【PULL_ID_SAVE】按玩家 ID 检索拉取异地存档
    const pPeer = window.mpState && window.mpState.presencePeer;
    if (pPeer && !pPeer.__idPullHooked) {
      pPeer.__idPullHooked = true;
      pPeer.on('connection', (conn) => {
        conn.on('data', (msg) => {
          if (msg && msg.type === 'PULL_ID_SAVE' && msg.username === window.accountState?.username) {
            const db = getDB();
            const rec = db[msg.username];
            if (rec && rec.password === msg.password) {
              if (typeof window.savePersonalData === 'function') window.savePersonalData();
              conn.send({ type: 'PUSH_ID_SAVE', ok: true, record: getDB()[msg.username] });
            } else {
              conn.send({ type: 'PUSH_ID_SAVE', ok: false, msg: '密码不匹配，无法同步异地存档！' });
            }
          }
        });
      });
    }
  }, 300);

   const AUTO_LOGIN_KEY = 'br3d_auto_login_cred_v1';

  function patchAuthModal() {
    if (!window.showAuthModal || window.showAuthModal.__patched) return;
    const origShow = window.showAuthModal;
    window.showAuthModal = function () {
      origShow.apply(this, arguments);
      const modal = document.getElementById('mp-auth-modal');
      if (!modal) return;
      const loginBtn = modal.querySelector('#mp-btn-login');
      const userIn = modal.querySelector('#mp-auth-user');
      const passIn = modal.querySelector('#mp-auth-pass');
      const msgEl = modal.querySelector('#mp-auth-msg');
      if (!loginBtn || !userIn || !passIn) return;

      // 1. 注入“下次自动登录”勾选框并回填已保存凭据
      let savedCred = null;
      try { savedCred = JSON.parse(localStorage.getItem(AUTO_LOGIN_KEY) || 'null'); } catch (e) {}
      if (savedCred && savedCred.u && savedCred.p) {
        userIn.value = savedCred.u;
        passIn.value = savedCred.p;
      }

      if (!modal.querySelector('#mp-auto-login-chk')) {
        const label = document.createElement('label');
        label.style.cssText = 'display:flex; align-items:center; gap:6px; font-size:12px; color:#b8c2a8; cursor:pointer; user-select:none;';
        label.innerHTML = `<input id="mp-auto-login-chk" type="checkbox" ${savedCred ? 'checked' : ''} style="accent-color:#8ca868; cursor:pointer;"><span>下次自动登录此账号</span>`;
        msgEl.parentNode.insertBefore(label, msgEl);
      }
      const autoChk = modal.querySelector('#mp-auto-login-chk');

      // 2. 接管登录按钮（支持 ID 异地拉取 + 记住自动登录 + 错密清空）
      loginBtn.onclick = async () => {
        const username = String(userIn.value || '').trim().replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '').slice(0, 16);
        const password = String(passIn.value || '').trim();
        if (username.length < 2 || password.length < 3) {
          msgEl.style.color = '#ff7777';
          msgEl.innerText = '请输入正确的玩家 ID 和至少 3 位密码！';
          passIn.value = '';
          passIn.focus();
          return;
        }

        const db = getDB();
        if (!db[username]) {
          msgEl.style.color = '#ffd954';
          msgEl.innerText = `正在按 ID [${username}] 检索异地存档...`;
          const res = await pullSaveByUserId(username, password);
          if (!res.ok) {
            msgEl.style.color = '#ff7777';
            msgEl.innerText = res.msg;
            passIn.value = '';
            passIn.focus();
            return;
          }
          db[username] = res.record;
          saveDB(db);
        }

        const loginRes = window.loginOrRegisterAccount(username, password, false);
        if (loginRes && loginRes.ok) {
          if (autoChk && autoChk.checked) {
            localStorage.setItem(AUTO_LOGIN_KEY, JSON.stringify({ u: username, p: password }));
          } else {
            localStorage.removeItem(AUTO_LOGIN_KEY);
          }
          modal.style.display = 'none';
          if (typeof showToast === 'function') showToast(`✅ 欢迎回来，${username}！`);
        } else if (loginRes) {
          msgEl.style.color = '#ff7777';
          msgEl.innerText = loginRes.msg;
          passIn.value = ''; // 密码错误自动清空
          passIn.focus();
        }
      };

      // 3. 若已勾选自动登录且当前未登录，延迟 150ms 自动触发登录
      if (savedCred && savedCred.u && savedCred.p && !window.accountState?.loggedIn) {
        msgEl.style.color = '#ffd954';
        msgEl.innerText = `正在自动登录 [${savedCred.u}] ...`;
        setTimeout(() => {
          if (modal.style.display !== 'none') loginBtn.click();
        }, 150);
      }
    };
    window.showAuthModal.__patched = true;
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => {
      mountRotateOverlay();
      patchAuthModal();
      hookLobbySlideUp();
      patchJoinWithApproval();
    });
  } else {
    mountRotateOverlay();
    patchAuthModal();
    hookLobbySlideUp();
    patchJoinWithApproval();
  }
    // -------------------------------------------------------------------
    // -------------------------------------------------------------------
  // 5. 纯本地存档槽位精确位置与状态记录（退出前位置 / 朝向 / 层级 / 背包）
  // -------------------------------------------------------------------
  const SLOT_STATE_PREFIX = 'br3d_slot_state_v1_';

  window.saveCurrentSlotPositionAndState = function () {
    if (typeof isPlaying === 'undefined' || !isPlaying || typeof camera === 'undefined') return;
    const slotId = window.activeSaveSlotId;
    if (!slotId) return;

    const curLvl = typeof currentLevel !== 'undefined' ? currentLevel : 0;
    const snapshot = {
      savedAt: Date.now(),
      level: curLvl,
      x: Number(camera.position.x.toFixed(3)),
      z: Number(camera.position.z.toFixed(3)),
      yaw: typeof yaw !== 'undefined' ? Number(yaw.toFixed(4)) : 0,
      sanity: typeof sanity !== 'undefined' ? sanity : 100,
      thirst: typeof thirst !== 'undefined' ? thirst : 100,
      hunger: typeof hunger !== 'undefined' ? hunger : 100,
      stamina: typeof stamina !== 'undefined' ? stamina : 100,
      starterRackClaimed: !!(window.manilaStarterRack && window.manilaStarterRack.claimed),
      gear: typeof playerGear !== 'undefined' ? {
        hands: playerGear.hands,
        pockets: playerGear.pockets,
        bag: playerGear.bag,
        equippedBackpack: typeof equippedBackpack !== 'undefined' ? equippedBackpack : null
      } : null
    };


    try {
      localStorage.setItem(SLOT_STATE_PREFIX + slotId, JSON.stringify(snapshot));
      const saves = JSON.parse(localStorage.getItem('br3d_lobby_save_slots_v1') || '[]');
      const targetSlot = saves.find(s => s.id === slotId);
      if (targetSlot) {
        targetSlot.level = curLvl;
        targetSlot.updatedAt = Date.now();
        localStorage.setItem('br3d_lobby_save_slots_v1', JSON.stringify(saves));
      }
    } catch (e) {}
  };

  // 接管【继续存档】与【返回大厅】：等所有脚本加载完毕后再挂载，彻底防止被 game_main.js 覆盖！
  function bindSlotPositionHooks() {
    if (typeof window.loadLobbySaveSlot === 'function' && !window.loadLobbySaveSlot.__posHooked) {
      const _origLoadSlot = window.loadLobbySaveSlot;
      window.loadLobbySaveSlot = function (slotId) {
        let savedState = null;
        try {
          const raw = localStorage.getItem(SLOT_STATE_PREFIX + slotId);
          if (raw) savedState = JSON.parse(raw);
        } catch (e) {}

        if (savedState && typeof savedState.level === 'number') {
          try {
            const saves = JSON.parse(localStorage.getItem('br3d_lobby_save_slots_v1') || '[]');
            const slot = saves.find(s => s.id === slotId);
            if (slot) {
              slot.level = savedState.level;
              localStorage.setItem('br3d_lobby_save_slots_v1', JSON.stringify(saves));
            }
          } catch (e) {}
        }

        _origLoadSlot.call(this, slotId);

        if (savedState && typeof camera !== 'undefined') {
          const applySavedPos = () => {
            if (typeof savedState.x === 'number' && typeof savedState.z === 'number') {
              camera.position.set(savedState.x, 1.65, savedState.z);
            }
            if (typeof savedState.yaw === 'number') yaw = savedState.yaw;
          };
                 applySavedPos();
          if (window.manilaStarterRack) {
            const claimed = !!savedState.starterRackClaimed;
            window.manilaStarterRack.claimed = claimed;
            if (Array.isArray(window.manilaStarterRack.bagMeshes)) {
              window.manilaStarterRack.bagMeshes.forEach((m, idx) => {
                m.visible = !(claimed && idx === 0);
              });
            }
          }
          if (savedState.gear && typeof playerGear !== 'undefined') {
            playerGear.hands = Array.isArray(savedState.gear.hands) ? savedState.gear.hands : [null, null];
            playerGear.pockets = Array.isArray(savedState.gear.pockets) ? savedState.gear.pockets : [null, null, null, null];
            playerGear.bag = Array.isArray(savedState.gear.bag) ? savedState.gear.bag : [];
            equippedBackpack = savedState.gear.equippedBackpack || null;
            if (typeof syncAllGearUI === 'function') syncAllGearUI();
          }


          if (typeof sanity !== 'undefined' && typeof savedState.sanity === 'number') sanity = savedState.sanity;
          if (typeof thirst !== 'undefined' && typeof savedState.thirst === 'number') thirst = savedState.thirst;
          if (typeof hunger !== 'undefined' && typeof savedState.hunger === 'number') hunger = savedState.hunger;
          if (typeof stamina !== 'undefined' && typeof savedState.stamina === 'number') stamina = savedState.stamina;
          if (typeof updateSanityUI === 'function') updateSanityUI();
          if (typeof showToast === 'function') showToast(`📍 已恢复上次退出位置（LEVEL ${savedState.level}）`);
        }
      };
      window.loadLobbySaveSlot.__posHooked = true;
    }

    if (typeof window.returnToLobby === 'function' && !window.returnToLobby.__posHooked) {
      const _origRet = window.returnToLobby;
      window.returnToLobby = function () {
        window.saveCurrentSlotPositionAndState();
        _origRet.apply(this, arguments);
      };
      window.returnToLobby.__posHooked = true;
    }
  }

  bindSlotPositionHooks();
  window.addEventListener('load', bindSlotPositionHooks);
  setInterval(() => {
    bindSlotPositionHooks();
    window.saveCurrentSlotPositionAndState();
  }, 1500);
  window.addEventListener('beforeunload', () => window.saveCurrentSlotPositionAndState());

    // -------------------------------------------------------------------
  // 6. 全服公平世界规则（死亡不掉落 / 极限硬核）+ 无刷新原地复活引擎
  // -------------------------------------------------------------------
  window.worldRules = window.worldRules || {
    keepInventory: true,  // 默认开启死亡不掉落（类似《我的世界》keepInventory）
    hardcoreMode: false   // 极限硬核模式（开启后全服死亡必死、不可复活）
  };

  function scatterPlayerItemsOnDeath() {
    if (window.worldRules.keepInventory || typeof playerGear === 'undefined') return;
    const allDrops = [];
    ['hands', 'pockets', 'bag'].forEach(zone => {
      const arr = playerGear[zone] || [];
      for (let i = 0; i < arr.length; i++) {
        if (arr[i]) { allDrops.push(arr[i]); arr[i] = null; }
      }
    });
    if (typeof equippedBackpack !== 'undefined' && equippedBackpack) {
      allDrops.push({ id: 'backpack', name: '流浪者背包', size: 10 });
      equippedBackpack = null;
    }
    if (typeof syncAllGearUI === 'function') syncAllGearUI();

    if (typeof scene !== 'undefined' && typeof camera !== 'undefined' && typeof worldPickups !== 'undefined') {
      allDrops.forEach((it, idx) => {
        const ang = (idx / Math.max(1, allDrops.length)) * Math.PI * 2;
        const dx = camera.position.x + Math.cos(ang) * 0.7;
        const dz = camera.position.z + Math.sin(ang) * 0.7;
        const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
          ? window.PropModels.createDropItemModel(it.id)
          : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0xd4be6a }));
        mesh.position.set(dx, 0.25, dz);
        scene.add(mesh);
        worldPickups.push({ itemId: it.id, label: `${it.name} (${it.size || 1}格)`, mesh, picked: false });
      });
    }
  }

  // 无刷新原地复活（保留当前位置、层级与未掉落物品，绝不刷新网页）
  window.respawnPlayerInPlace = function () {
    if (window.worldRules.hardcoreMode) return;
    document.getElementById('end-screen').style.display = 'none';
    const wipeEl = document.getElementById('mp-wipe-overlay');
    if (wipeEl) wipeEl.style.display = 'none';

    if (window.mpState) {
      window.mpState.isDowned = false;
      window.mpState.isDeadSpectating = false;
      window.mpState.wipeModalShown = false;
      window.mpState.downedTimer = 60.0;
    }

    if (typeof sanity !== 'undefined') sanity = 100;
    if (typeof thirst !== 'undefined') thirst = Math.max(thirst || 0, 80);
    if (typeof hunger !== 'undefined') hunger = Math.max(hunger || 0, 80);
    if (typeof stamina !== 'undefined') stamina = 100;
    if (typeof camera !== 'undefined') { camera.position.y = 1.65; camera.rotation.z = 0; }
    if (typeof updateSanityUI === 'function') updateSanityUI();

    isPlaying = true;
    if (typeof renderer !== 'undefined' && renderer.domElement.requestPointerLock) {
      try { renderer.domElement.requestPointerLock(); } catch (e) {}
    }
    if (typeof showToast === 'function') showToast('✨ 你已重新凝聚意识并复活！');
  };

  // 接管 endGame：接入【原地复活】按钮、硬核模式锁定与死亡掉落判定
  function patchEndGameWithRevive() {
    if (typeof window.endGame !== 'function' || window.endGame.__revivePatched) return;
    const origEnd = window.endGame;
    window.endGame = function (win, forceHardcore) {
      const isHardcore = !!(forceHardcore || window.worldRules.hardcoreMode);
      if (!win) scatterPlayerItemsOnDeath();
      origEnd.call(this, win);

      const titleEl = document.getElementById('end-title');
      const descEl = document.getElementById('end-desc');
      const restartBtn = document.getElementById('restart-btn');
      let reviveBtn = document.getElementById('revive-inplace-btn');
      if (!reviveBtn && restartBtn && restartBtn.parentElement) {
        reviveBtn = document.createElement('button');
        reviveBtn.id = 'revive-inplace-btn';
        reviveBtn.className = restartBtn.className;
        reviveBtn.style.background = '#52ff7f';
        reviveBtn.style.color = '#0b140c';
        reviveBtn.innerText = '✨ 原地复活';
        reviveBtn.onclick = () => window.respawnPlayerInPlace();
        restartBtn.parentElement.insertBefore(reviveBtn, restartBtn);
      }

      if (win) {
        if (reviveBtn) reviveBtn.style.display = 'none';
      } else if (isHardcore) {
        if (titleEl) titleEl.innerText = '💀 极限硬核 · 灵魂彻底湮灭';
        if (descEl) descEl.innerText = '当前世界已开启【极限硬核模式】，死亡不可复活！';
        if (reviveBtn) reviveBtn.style.display = 'none';
        if (restartBtn) {
          restartBtn.innerText = '返回大厅';
          restartBtn.onclick = () => { if (typeof window.returnToLobby === 'function') window.returnToLobby(); };
        }
      } else {
        if (titleEl) titleEl.innerText = `意识溃散于 LEVEL ${typeof currentLevel !== 'undefined' ? currentLevel : 0}`;
        if (descEl) descEl.innerText = window.worldRules.keepInventory
          ? '已开启【死亡不掉落】，随身物品完整保留。'
          : '未开启死亡不掉落，物品已散落在死亡地点。';
        if (reviveBtn) reviveBtn.style.display = 'inline-block';
        if (restartBtn) {
          restartBtn.innerText = '返回大厅';
          restartBtn.onclick = () => { if (typeof window.returnToLobby === 'function') window.returnToLobby(); };
        }
      }
    };
    window.endGame.__revivePatched = true;
  }

  // 在暂停菜单注入全服同步的世界规则面板（无特权，全员同步生效）
  function injectWorldRulesUI() {
    const menuBox = document.querySelector('#pause-menu .menu-box');
    if (!menuBox || document.getElementById('world-rules-box')) return;
    const box = document.createElement('div');
    box.id = 'world-rules-box';
    box.style.cssText = 'margin-top:10px; padding:10px; background:rgba(16,19,14,0.92); border:1px solid #5c7349; border-radius:4px; text-align:left; font-size:12.5px;';
    box.innerHTML = `
      <div style="color:#ffd954; font-weight:bold; margin-bottom:6px;">🌍 世界规则（全服同步·无特权）</div>
      <label style="display:flex; align-items:center; justify-content:space-between; margin-bottom:6px; cursor:pointer;">
        <span>🎒 死亡不掉落 (keepInventory)</span>
        <input id="rule-keep-inv" type="checkbox" ${window.worldRules.keepInventory ? 'checked' : ''}>
      </label>
      <label style="display:flex; align-items:center; justify-content:space-between; cursor:pointer;">
        <span>💀 极限硬核模式 (死亡必死)</span>
        <input id="rule-hardcore" type="checkbox" ${window.worldRules.hardcoreMode ? 'checked' : ''}>
      </label>
    `;
    menuBox.appendChild(box);

    const syncRules = () => {
      window.worldRules.keepInventory = !!box.querySelector('#rule-keep-inv').checked;
      window.worldRules.hardcoreMode = !!box.querySelector('#rule-hardcore').checked;
      if (typeof window.broadcastToMesh === 'function') {
        window.broadcastToMesh({ type: 'WORLD_RULES_SYNC', rules: window.worldRules });
      }
      if (typeof showToast === 'function') {
        showToast(`🌍 全服规则已同步：死亡${window.worldRules.keepInventory ? '不掉落' : '掉落'} | ${window.worldRules.hardcoreMode ? '极限硬核' : '允许复活'}`);
      }
    };
    box.querySelector('#rule-keep-inv').onchange = syncRules;
    box.querySelector('#rule-hardcore').onchange = syncRules;
  }

   const _attr3dIconCache = {};
  function get3DAttrIconUrl(kind) {
    if (_attr3dIconCache[kind]) return _attr3dIconCache[kind];
    if (typeof THREE === 'undefined') return '';
    try {
      const r = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      r.setSize(128, 128);
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      const s = new THREE.Scene();
      const c = new THREE.PerspectiveCamera(36, 1, 0.1, 10);
      c.position.set(0, 0.25, 2.35);
      c.lookAt(0, 0, 0);

      s.add(new THREE.AmbientLight(0xffffff, 0.65));
      const keyL = new THREE.DirectionalLight(0xfff8e7, 1.35);
      keyL.position.set(1.8, 2.6, 2.4);
      const rimL = new THREE.DirectionalLight(0x93c5fd, 0.55);
      rimL.position.set(-1.8, -1.2, -1.5);
      s.add(keyL, rimL);

      const grp = new THREE.Group();
      if (kind === 'san') {
        const hs = new THREE.Shape();
        hs.moveTo(0, -0.38);
        hs.bezierCurveTo(-0.46, -0.05, -0.52, 0.36, -0.22, 0.44);
        hs.bezierCurveTo(-0.06, 0.48, 0, 0.34, 0, 0.26);
        hs.bezierCurveTo(0, 0.34, 0.06, 0.48, 0.22, 0.44);
        hs.bezierCurveTo(0.52, 0.36, 0.46, -0.05, 0, -0.38);
        const geo = new THREE.ExtrudeGeometry(hs, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 4 });
        geo.center();
        const mat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x7f1d1d, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.25 });
        grp.add(new THREE.Mesh(geo, mat));
        grp.rotation.set(0.15, 0.35, 0);
      } else if (kind === 'thirst') {
        const pts = [
          new THREE.Vector2(0.0, -0.46),
          new THREE.Vector2(0.26, -0.38),
          new THREE.Vector2(0.36, -0.14),
          new THREE.Vector2(0.26, 0.16),
          new THREE.Vector2(0.08, 0.40),
          new THREE.Vector2(0.0, 0.52)
        ];
        const geo = new THREE.LatheGeometry(pts, 24);
        const mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0369a1, emissiveIntensity: 0.35, roughness: 0.15, metalness: 0.2 });
        grp.add(new THREE.Mesh(geo, mat));
        grp.rotation.set(0.18, 0.3, 0);
      } else if (kind === 'hunger') {
        const meatMat = new THREE.MeshStandardMaterial({ color: 0xc26d2d, emissive: 0x5c2808, emissiveIntensity: 0.25, roughness: 0.45 });
        const boneMat = new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.4 });
        const meat = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), meatMat);
        meat.scale.set(1.25, 0.92, 0.92);
        meat.position.set(-0.10, 0, 0);
        const bone = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.48, 10), boneMat);
        bone.rotation.z = Math.PI / 2;
        bone.position.set(0.24, 0, 0);
        const knob1 = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), boneMat);
        knob1.position.set(0.47, 0.055, 0);
        const knob2 = knob1.clone();
        knob2.position.set(0.47, -0.055, 0);
        grp.add(meat, bone, knob1, knob2);
        grp.rotation.set(0.25, 0.35, 0.55);
      }

      s.add(grp);
      r.render(s, c);
      const url = r.domElement.toDataURL('image/png');
      r.dispose();
      _attr3dIconCache[kind] = url;
      return url;
    } catch (e) {
      return '';
    }
  }

  function apply3DAttributeGauges() {
    // 1. 彻底移除局内顶部 3v3 对决状态栏
    document.querySelectorAll('div, section, header').forEach(el => {
      if (el.id === 'pvp-3v3-hud' || el.id === 'pvp-3v3-lobby-modal') {
        el.remove();
        return;
      }
      const txt = el.textContent || '';
      if (txt.includes('加入3v3') && txt.includes('融合派') && el.children.length !== 0 && Math.min(el.offsetHeight, 70) === el.offsetHeight) {
        el.remove();
      }
    });

    // 2. 缩小消化度圆环为基准小环（44px），并将三大属性圆环放大一圈（60px）+ 替换为 3D 建模图标
    const digestBox = document.getElementById('digest-gauge-box');
    if (digestBox) {
      digestBox.style.width = '44px';
      digestBox.style.height = '44px';
      digestBox.style.minWidth = '44px';
      digestBox.style.minHeight = '44px';
    }

    const gaugeConfigs = [
      { arcId: 'arc-san', kind: 'san' },
      { arcId: 'arc-thirst', kind: 'thirst' },
      { arcId: 'arc-hunger', kind: 'hunger' }
    ];

    gaugeConfigs.forEach(({ arcId, kind }) => {
      const arcEl = document.getElementById(arcId);
      if (!arcEl) return;
      const svgEl = arcEl.closest('svg');
      const boxEl = svgEl ? svgEl.parentElement : null;
      if (!boxEl) return;

      boxEl.style.width = '60px';
      boxEl.style.height = '60px';
      boxEl.style.minWidth = '60px';
      boxEl.style.minHeight = '60px';
      boxEl.style.position = 'relative';
      if (svgEl) {
        svgEl.style.width = '100%';
        svgEl.style.height = '100%';
      }

      const url = get3DAttrIconUrl(kind);
      if (!url) return;

      let imgEl = boxEl.querySelector('.attr-3d-model-icon');
      if (!imgEl) {
        Array.from(boxEl.children).forEach(ch => {
          if (ch !== svgEl) ch.style.display = 'none';
        });
        imgEl = document.createElement('img');
        imgEl.className = 'attr-3d-model-icon';
        imgEl.style.cssText = 'position:absolute; left:50%; top:50%; width:36px; height:36px; transform:translate(-50%,-50%); object-fit:contain; pointer-events:none;';
        boxEl.appendChild(imgEl);
      }
      if (imgEl.src !== url) imgEl.src = url;
    });
  }

  setInterval(() => {
    patchEndGameWithRevive();
    injectWorldRulesUI();
    apply3DAttributeGauges();
    const keepChk = document.getElementById('rule-keep-inv');
    const hcChk = document.getElementById('rule-hardcore');
    if (keepChk) keepChk.checked = !!window.worldRules.keepInventory;
    if (hcChk) hcChk.checked = !!window.worldRules.hardcoreMode;
  }, 400);


})();
