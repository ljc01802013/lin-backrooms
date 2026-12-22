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

  // 2. 彻底关闭云服务器请求，去掉公共世界、模式选择与模式标签，默认全员可联机
  window.pushCloudPlayerSave = async function () {};
  window.pushCloudLevelObjects = async function () {};
  window.fetchCloudPlayerSave = async function () { return null; };
  window.fetchCloudLevelObjects = async function () { return null; };
  window.enterPublicWorld = function () {};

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
      if (typeof Peer === 'undefined') return alert('PeerJS 联机库尚未加载完成！');

      if (typeof showToast === 'function') showToast(`⏳ 已向房间 [${cleanCode}] 发送加入申请，等待房主同意...`);

     const reqPeer = new Peer(window.PEER_CONFIG || { debug: 0 });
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

      setTimeout(() => done({ ok: false, msg: '本地无此账号（若在其他设备，请保持旧设备网页打开后再登录）' }), 3800);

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

    // 1. 房主游戏节点监听【ROOM_JOIN_REQUEST】进房申请
    const gamePeer = window.mpState && window.mpState.peer;
    if (gamePeer && !gamePeer.__joinApprovalHooked) {
      gamePeer.__joinApprovalHooked = true;
      gamePeer.on('connection', (conn) => {
        conn.on('data', (msg) => {
          if (msg && msg.type === 'ROOM_JOIN_REQUEST') {
            showRoomJoinApproval(
              msg.fromUser || '未知探索者',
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
})();
