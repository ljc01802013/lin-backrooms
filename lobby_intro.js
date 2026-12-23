(function () {
  if (window.__backroomsLobbyIntroLoaded) return;
  window.__backroomsLobbyIntroLoaded = true;

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    #start-screen h1,
    #start-screen > p,
    #lobby-entry-box,
    #mp-lobby-friend-btn,
    #start-btn {
      display: none !important;
    }
    #lobby-saves-panel,
    #lobby-mode-panel {
      position: relative;
      z-index: 50 !important;
    }
    #intro-boot-screen {
      position: fixed; inset: 0; background: #000000; z-index: 99999;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      font-family: "Courier New", Courier, monospace; transition: opacity 0.85s ease;
    }

    #intro-main-title {
      color: #d8ce88; font-size: clamp(28px, 5vw, 48px); font-weight: bold; letter-spacing: 6px;
      margin-bottom: 10px; opacity: 0; transform: translateY(8px);
      transition: opacity 1.3s ease, transform 1.3s ease;
      text-shadow: 0 0 18px rgba(216, 206, 136, 0.35);
    }
    #intro-author-text {
      color: #aaa278; font-size: clamp(16px, 2.5vw, 22px); letter-spacing: 4px;
      opacity: 0; transform: translateY(6px);
      transition: opacity 1.3s ease, transform 1.3s ease;
    }
    #intro-progress-wrap {
      margin-top: 30px; width: min(320px, 76vw); opacity: 0;
      transition: opacity 0.8s ease; display: flex; flex-direction: column; align-items: center; gap: 8px;
    }
    #intro-progress-track {
      width: 100%; height: 6px; background: #141412; border: 1px solid #4d4834; border-radius: 3px; overflow: hidden;
    }
    #intro-progress-fill {
      width: 0%; height: 100%; background: linear-gradient(90deg, #8c8254, #ffe885);
      box-shadow: 0 0 8px rgba(255, 232, 133, 0.6); transition: width 0.08s linear;
    }
    #intro-progress-label { font-size: 11px; color: #8c8468; letter-spacing: 2px; }
      #lobby-char-canvas {
      position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 31; display: none;
    }
    body.lobby-modal-open #lobby-char-canvas {
      z-index: 29 !important;
    }
    #mp-auth-modal {
      z-index: 99998 !important;
    }
    #mp-friend-drawer {
      z-index: 9995 !important;
    }
       #lobby-top-left-account {
      position: fixed; top: 14px; left: 14px; background: rgba(22, 24, 16, 0.94); color: #ffd954;
      border: 1.5px solid #8ca868; padding: 7px 14px; font-family: "Courier New", Courier, monospace;
      font-size: 12.5px; font-weight: bold; border-radius: 4px; cursor: pointer; z-index: 92;
      white-space: nowrap; min-width: 145px; text-align: left;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.75); transition: all 0.15s;
    }
    #lobby-top-left-account:hover { border-color: #ffe885; background: rgba(38, 44, 28, 0.96); }
    #lobby-top-left-friend {
      position: fixed; top: 54px; left: 14px; background: rgba(18, 22, 16, 0.92); color: #99ebff;
      border: 1.5px solid #4d7c8a; padding: 7px 14px; font-family: "Courier New", Courier, monospace;
      font-size: 12.5px; font-weight: bold; border-radius: 4px; cursor: pointer; z-index: 92;
      white-space: nowrap; min-width: 145px; text-align: left;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.75); transition: all 0.15s;
    }
    #lobby-top-left-friend:hover { border-color: #ffe885; background: rgba(32, 42, 30, 0.96); }
    #lobby-bottom-left-enter {
      position: fixed; bottom: 34px; left: 34px; background: #c8be78; color: #11110d;
      border: 2px solid #fff2b2; padding: 15px 38px; font-family: "Courier New", Courier, monospace;
      font-size: 19px; font-weight: bold; letter-spacing: 2px; border-radius: 5px; cursor: pointer; z-index: 92;
      box-shadow: 0 6px 22px rgba(0, 0, 0, 0.85), 0 0 15px rgba(200, 190, 120, 0.35);
      transition: transform 0.14s, background 0.14s;
    }
    #lobby-bottom-left-enter:hover { background: #ebe098; transform: translateY(-2px) scale(1.02); }
  `;
  document.head.appendChild(styleEl);

  // 全屏 CRT 电视雪花屏转场（登录后触发）
  const staticOverlay = document.createElement('canvas');
  staticOverlay.id = 'login-static-snow';
  staticOverlay.width = 320;
  staticOverlay.height = 180;
  staticOverlay.style.cssText = 'position:fixed; inset:0; width:100vw; height:100vh; pointer-events:none; z-index:99995; display:none; image-rendering:pixelated;';
  const stCtx = staticOverlay.getContext('2d');

  window.playLobbyStaticSnow = function (durationMs = 800) {
    staticOverlay.style.display = 'block';
    if (typeof playBeep === 'function') playBeep(180, durationMs / 1000, 0.12);

    const start = performance.now();
    function tickSnow(now) {
      const p = Math.min(1, (now - start) / durationMs);
      const alpha = p > 0.7 ? (1 - (p - 0.7) / 0.3) : 1.0;
      const img = stCtx.createImageData(320, 180);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.random() > 0.5 ? 245 : 15;
        d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = Math.floor(245 * alpha);
      }
      stCtx.putImageData(img, 0, 0);
      if (p < 1) requestAnimationFrame(tickSnow);
      else staticOverlay.style.display = 'none';
    }
    requestAnimationFrame(tickSnow);
  };

  function hookAccountLoginSnow() {
    if (typeof window.loginOrRegisterAccount === 'function' && !window.loginOrRegisterAccount.__snowHooked) {
      const origLogin = window.loginOrRegisterAccount;
      window.loginOrRegisterAccount = function (...args) {
        const res = origLogin.apply(this, args);
        if (res && res.ok) window.playLobbyStaticSnow(800);
        return res;
      };
      window.loginOrRegisterAccount.__snowHooked = true;
    }
  }
  // 还原你在 multiplayer.js 中编写的原版探索者建模，并整体下移调整站位
  let charRenderer = null, charScene = null, charCamera = null, explorerModel = null;

  function initLobby3DCharacter() {
    if (typeof THREE === 'undefined' || charRenderer) return;
    const cvs = document.createElement('canvas');
    cvs.id = 'lobby-char-canvas';
    document.body.appendChild(cvs);

    charRenderer = new THREE.WebGLRenderer({ canvas: cvs, alpha: true, antialias: true });
    charRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    charRenderer.setSize(window.innerWidth, window.innerHeight);

    charScene = new THREE.Scene();
    charCamera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 30);
    // 摄像机略微抬高并看向较高处，使人物整体自然下沉到画面偏下方
    charCamera.position.set(0, 1.35, 3.6);
    charCamera.lookAt(0, 1.18, 0);

    charScene.add(new THREE.HemisphereLight(0xfff5d6, 0x262318, 1.2));
    const dirLight = new THREE.DirectionalLight(0xffe89e, 1.25);
    dirLight.position.set(2, 4, 3);
    charScene.add(dirLight);

    // 1:1 复刻 multiplayer.js 中的 humanGroup 原版材质与比例
    explorerModel = new THREE.Group();
    const suitMat  = new THREE.MeshLambertMaterial({ color: 0xc2b265 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const limbMat  = new THREE.MeshLambertMaterial({ color: 0x3b382e });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.26), suitMat);
    torso.position.y = 1.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), suitMat);
    head.position.y = 1.66;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.04), visorMat);
    // 原版模型面部朝向 -Z，这里放到 +Z 使其正对大厅屏幕前方
    visor.position.set(0, 1.68, 0.15);

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.18), limbMat);
    legL.position.set(-0.13, 0.37, 0);
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.74, 0.18), limbMat);
    legR.position.set(0.13, 0.37, 0);

    // 脚下暗影圆盘（贴合双脚，增强落地感）
    const shadowDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.60, 0.02, 24),
      new THREE.MeshBasicMaterial({ color: 0x0b0a07, transparent: true, opacity: 0.7 })
    );
    shadowDisc.position.y = 0.01;

    explorerModel.add(shadowDisc, torso, head, visor, legL, legR);
    // 整体向下调低 Y 坐标
    const BASE_Y = -0.22;
    explorerModel.position.y = BASE_Y;
    charScene.add(explorerModel);

    window.addEventListener('resize', () => {
      charCamera.aspect = window.innerWidth / window.innerHeight;
      charCamera.updateProjectionMatrix();
      charRenderer.setSize(window.innerWidth, window.innerHeight);
    });

    function animateChar(now) {
      requestAnimationFrame(animateChar);
      const startScreen = document.getElementById('start-screen');
      const lobbyVisible = startScreen && window.getComputedStyle(startScreen).display !== 'none' && !(typeof isPlaying !== 'undefined' && isPlaying);
      cvs.style.display = lobbyVisible ? 'block' : 'none';
      if (lobbyVisible && explorerModel) {
        explorerModel.rotation.y = 0; // 保持正对前方不旋转
        explorerModel.position.y = BASE_Y + Math.sin(now * 0.002) * 0.01;
        charRenderer.render(charScene, charCamera);
      }
    }
    requestAnimationFrame(animateChar);
  }

  function buildLobbyCornerButtons() {
        let topAccBtn = document.getElementById('lobby-top-left-account');
    if (!topAccBtn) {
      topAccBtn = document.createElement('button');
      topAccBtn.id = 'lobby-top-left-account';
      topAccBtn.innerText = '🪪 账号';
      topAccBtn.onclick = () => {
        if (typeof window.showAccountCenterModal === 'function') {
          window.showAccountCenterModal();
        } else if (typeof showAuthModal === 'function') {
          showAuthModal();
        }
      };
      document.body.appendChild(topAccBtn);
    }

    let topFriendBtn = document.getElementById('lobby-top-left-friend');
    if (!topFriendBtn) {
      topFriendBtn = document.createElement('button');
      topFriendBtn.id = 'lobby-top-left-friend';
      topFriendBtn.innerText = '👥 好友';
      topFriendBtn.onclick = () => {
        if (window.accountState && !window.accountState.loggedIn) {
          if (typeof showToast === 'function') showToast('请先登录账号后再使用好友功能！');
          if (typeof showAuthModal === 'function') showAuthModal();
          return;
        }
        const drawer = document.getElementById('mp-friend-drawer');
        if (drawer) {
          drawer.style.display = drawer.style.display === 'block' ? 'none' : 'block';
          if (drawer.style.display === 'block' && typeof window.refreshAllFriendsStatus === 'function') {
            window.refreshAllFriendsStatus();
          }
        } else {
          document.getElementById('mp-lobby-friend-btn')?.click();
        }
      };
      document.body.appendChild(topFriendBtn);
    }

    let enterBtn = document.getElementById('lobby-bottom-left-enter');
    if (!enterBtn) {
      enterBtn = document.createElement('button');
      enterBtn.id = 'lobby-bottom-left-enter';
      enterBtn.innerText = '▶ 进入后室';
        enterBtn.onclick = () => {
        showEntryModeSelectModal();
      };
      document.body.appendChild(enterBtn);
    }
  }

  const WORKER_ROOMS_API = 'https://br3d-lin.' + 'rinkishin.workers.dev/rooms';
  let isHosting3v3Public = false;

  // 房主开启 3v3 公开房间后，每 5 秒上报一次人数心跳（未满 6 人时持续展示在列表）
  setInterval(() => {
    if (!isHosting3v3Public || !window.mpState || window.mpState.mode === 'solo' || !window.mpState.roomCode) return;
    const count = (window.mpState.remotePlayers ? window.mpState.remotePlayers.size : 0) + 1;
    fetch(WORKER_ROOMS_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: window.mpState.roomCode,
        host: window.accountState?.username || '探索者',
        count
      })
    }).catch(() => {});
  }, 5000);

  // 点击【▶ 进入后室】弹出的二选一模式窗口（正常探索 vs 3v3 对决）
  function showEntryModeSelectModal() {
    let modal = document.getElementById('lobby-mode-choice-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'lobby-mode-choice-modal';
      modal.style.cssText = 'position:fixed; inset:0; background:rgba(6,8,6,0.88); z-index:9996; display:flex; align-items:center; justify-content:center; padding:16px; font-family:"Courier New",monospace;';
      modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
      document.body.appendChild(modal);
    }

    modal.innerHTML = `
      <div style="background:#181b14; border:2px solid #d4be6a; border-radius:6px; padding:22px; width:100%; max-width:440px; color:#f0e6c8; box-shadow:0 12px 36px rgba(0,0,0,0.92);">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #3f4634; padding-bottom:8px; margin-bottom:16px;">
          <strong style="color:#ffd954; font-size:15px; letter-spacing:1px;">🚪 选择切入模式</strong>
          <button id="close-mode-choice" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✖</button>
        </div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
          <button id="choice-explore-btn" style="background:#22281c; border:1.5px solid #8ca868; border-radius:5px; padding:16px 12px; color:#e8f5d8; cursor:pointer; text-align:center; font-family:inherit;">
            <div style="font-size:28px; margin-bottom:6px;">🧭</div>
            <div style="font-size:14px; font-weight:bold; color:#ffe885;">正常探索</div>
            <div style="font-size:11px; color:#9aa38c; margin-top:6px; line-height:1.4;">读取本地生存存档，单人或邀请好友合作求生</div>
          </button>
          <button id="choice-3v3-btn" style="background:#261a1a; border:1.5px solid #c95b5b; border-radius:5px; padding:16px 12px; color:#ffe6e6; cursor:pointer; text-align:center; font-family:inherit;">
            <div style="font-size:28px; margin-bottom:6px;">⚔️</div>
            <div style="font-size:14px; font-weight:bold; color:#ff8080;">3v3 阵营对决</div>
            <div style="font-size:11px; color:#c49a9a; margin-top:6px; line-height:1.4;">浏览所有未满员对局房间或自己创建一局</div>
          </button>
        </div>
      </div>
    `;
    modal.style.display = 'flex';

    modal.querySelector('#close-mode-choice').onclick = () => { modal.style.display = 'none'; };
    modal.querySelector('#choice-explore-btn').onclick = () => {
      modal.style.display = 'none';
      if (typeof window.showLobbyStep === 'function' && document.getElementById('lobby-saves-panel')) {
        window.showLobbyStep('saves');
      } else if (typeof startGame === 'function') {
        startGame(0, false);
      }
    };
    modal.querySelector('#choice-3v3-btn').onclick = () => {
      modal.style.display = 'none';
      open3v3RoomBrowserModal();
    };
  }

  // 3v3 公开房间浏览器弹窗（拉取所有未满员房间 + 一键创建新房间）
  function open3v3RoomBrowserModal() {
    let browser = document.getElementById('lobby-3v3-browser-modal');
    if (!browser) {
      browser = document.createElement('div');
      browser.id = 'lobby-3v3-browser-modal';
      browser.style.cssText = 'position:fixed; inset:0; background:rgba(6,8,6,0.9); z-index:9997; display:flex; align-items:center; justify-content:center; padding:16px; font-family:"Courier New",monospace;';
      browser.onclick = (e) => { if (e.target === browser) browser.style.display = 'none'; };
      document.body.appendChild(browser);
    }

    browser.innerHTML = `
      <div style="background:#161812; border:2px solid #c95b5b; border-radius:6px; padding:20px; width:100%; max-width:480px; color:#f0e6c8; box-shadow:0 12px 36px rgba(0,0,0,0.92);">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #443333; padding-bottom:8px; margin-bottom:12px;">
          <strong style="color:#ff8080; font-size:15px;">⚔️ 3v3 公开房间列表（未满员）</strong>
          <div style="display:flex; gap:8px;">
            <button id="refresh-3v3-rooms" style="background:#282c22; color:#ffd954; border:1px solid #8a7d3b; padding:3px 9px; border-radius:3px; font-size:12px; cursor:pointer;">🔄 刷新</button>
            <button id="close-3v3-browser" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✖</button>
          </div>
        </div>
        <div id="rooms-3v3-list-box" style="min-height:150px; max-height:280px; overflow-y:auto; margin-bottom:14px;">
          <div style="text-align:center; color:#9e967a; padding:40px 0; font-size:13px;">正在搜索在玩且未满员的 3v3 房间...</div>
        </div>
        <div style="display:flex; gap:10px;">
          <button id="host-3v3-room-btn" style="flex:1; background:#592222; color:#ffe6e6; border:1.5px solid #e06666; padding:11px; border-radius:4px; font-weight:bold; font-size:13.5px; cursor:pointer; font-family:inherit;">
            ＋ 自己开一局 (创建 3v3 房间)
          </button>
        </div>
      </div>
    `;
    browser.style.display = 'flex';

    const listBox = browser.querySelector('#rooms-3v3-list-box');
    const loadRooms = async () => {
      listBox.innerHTML = '<div style="text-align:center; color:#9e967a; padding:40px 0; font-size:13px;">正在刷新房间列表...</div>';
      try {
        const res = await fetch(WORKER_ROOMS_API);
        const rooms = await res.json();
        if (!Array.isArray(rooms) || rooms.length === 0) {
          listBox.innerHTML = '<div style="text-align:center; color:#9e967a; padding:40px 12px; font-size:12.5px; border:1px dashed #4a3a3a; border-radius:4px;">当前暂无公开的未满员 3v3 房间，点击下方自己开一局吧！</div>';
          return;
        }
        listBox.innerHTML = rooms.map(r => `
          <div style="display:flex; justify-content:space-between; align-items:center; background:#1f1a1a; border:1px solid #593838; padding:10px 12px; border-radius:4px; margin-bottom:8px;">
            <div>
              <div style="color:#ffe885; font-weight:bold; font-size:13.5px;">房主：${r.host} <span style="color:#aaa; font-size:11px;">[#${r.code}]</span></div>
              <div style="color:#9ce673; font-size:12px; margin-top:3px;">当前人数：${r.count} / ${r.max || 6} 人（等待加入）</div>
            </div>
            <button class="join-3v3-item-btn" data-code="${r.code}" style="background:#2b593c; color:#d8ffe6; border:1px solid #66cc88; padding:6px 14px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:12px;">加入对局</button>
          </div>
        `).join('');

        listBox.querySelectorAll('.join-3v3-item-btn').forEach(btn => {
          btn.onclick = () => {
            browser.style.display = 'none';
            if (typeof window.joinMultiplayerRoom === 'function') window.joinMultiplayerRoom(btn.dataset.code);
          };
        });
      } catch (e) {
        listBox.innerHTML = '<div style="text-align:center; color:#ff8888; padding:36px 12px; font-size:12px;">⚠️ 无法连接房间大厅（若在学校请确认校园网未拦截 workers.dev）</div>';
      }
    };

    browser.querySelector('#close-3v3-browser').onclick = () => { browser.style.display = 'none'; };
    browser.querySelector('#refresh-3v3-rooms').onclick = loadRooms;
    browser.querySelector('#host-3v3-room-btn').onclick = () => {
      browser.style.display = 'none';
      isHosting3v3Public = true;
      window.activeSaveSlotId = null;
      if (typeof startGame === 'function') startGame(1, false);
      if (typeof window.hostMultiplayerRoom === 'function') window.hostMultiplayerRoom();
      if (window.Backrooms3v3 && typeof window.Backrooms3v3.openLobby === 'function') {
        setTimeout(() => window.Backrooms3v3.openLobby(), 400);
      }
    };

    loadRooms();
  }

  setInterval(() => {
    hookAccountLoginSnow();
    const startScreen = document.getElementById('start-screen');
    const inLobby = startScreen && window.getComputedStyle(startScreen).display !== 'none' && !(typeof isPlaying !== 'undefined' && isPlaying);
    const fBtn = document.getElementById('lobby-top-left-friend');
     const aBtn = document.getElementById('lobby-top-left-account');
    const eBtn = document.getElementById('lobby-bottom-left-enter');

    const savesPanel = document.getElementById('lobby-saves-panel');
    const modePanel = document.getElementById('lobby-mode-panel');
    const subOpen = (savesPanel && window.getComputedStyle(savesPanel).display !== 'none') ||
                    (modePanel && window.getComputedStyle(modePanel).display !== 'none');
        const drawer = document.getElementById('mp-friend-drawer');
    const drawerOpen = drawer && window.getComputedStyle(drawer).display !== 'none';
    const authModal = document.getElementById('mp-auth-modal');
    const authOpen = authModal && window.getComputedStyle(authModal).display !== 'none';
    document.body.classList.toggle('lobby-modal-open', !!(subOpen || drawerOpen || authOpen));

    // 删掉/隐藏大厅背景里的 THE BACKROOMS 标题与旧中间按钮
    if (startScreen) {
      startScreen.querySelectorAll('h1, .lobby-title, #lobby-entry-box').forEach(el => {
        el.style.display = 'none';
      });
      startScreen.querySelectorAll('p').forEach(p => {
        if (/LIMINAL SURVIVAL|THE BACKROOMS/i.test(p.innerText || '')) {
          p.style.display = 'none';
        }
      });
    }
    const oldF = document.getElementById('mp-lobby-friend-btn');
    const oldS = document.getElementById('start-btn');
    if (oldF) oldF.style.display = 'none';
    if (oldS) oldS.style.display = 'none';

     if (aBtn) {
   aBtn.style.display = inLobby ? 'block' : 'none';
   aBtn.innerText = (window.accountState && window.accountState.loggedIn)
     ? `🪪 账号 (${window.accountState.username})`
     : '🪪 账号 (未登录)';
 }


    if (fBtn) {
      fBtn.style.display = inLobby ? 'block' : 'none';
      if (window.accountState) {
        const reqs = (window.accountState.pendingRequests || []).length;
        const friends = (window.accountState.friends || []).length;
        const onlines = window.accountState.friendOnlineMap
          ? Array.from(window.accountState.friendOnlineMap.values()).filter(v => v.online).length : 0;
        fBtn.innerText = reqs > 0 ? `👥 好友 [📩${reqs}新申请]` : (window.accountState.loggedIn ? `👥 好友 (${onlines}/${friends})` : '👥 好友');
      }
    }

    if (eBtn) {
      eBtn.style.display = (inLobby && !subOpen) ? 'block' : 'none';
    }
  }, 150);

   // 5. 暗区突围式登录门禁：先盖上登录遮罩再移除黑屏，零闪屏、零按钮泄露
  function enforceDarkZoneLoginGate(onReadyCallback) {
    if (window.accountState && window.accountState.loggedIn) {
      if (onReadyCallback) onReadyCallback();
      return;
    }
    if (typeof window.showAuthModal === 'function') {
      window.showAuthModal();
      const modal = document.getElementById('mp-auth-modal');
      if (modal) {
        modal.onclick = null;
        modal.style.background = 'rgba(4, 5, 4, 0.98)';
        modal.style.zIndex = '99998'; // 紧贴黑屏下方，先盖好登录界面再淡出黑屏
        const cancelBtn = modal.querySelector('#mp-btn-cancel');
        if (cancelBtn) cancelBtn.style.display = 'none';
      }
      if (onReadyCallback) onReadyCallback();
    } else {
      setTimeout(() => enforceDarkZoneLoginGate(onReadyCallback), 50);
    }
  }

  function runBootIntroSequence() {
    const bootScreen = document.createElement('div');
    bootScreen.id = 'intro-boot-screen';
    bootScreen.innerHTML = `
      <div id="intro-main-title">THE BACKROOMS</div>
      <div id="intro-author-text">by ljc01802013</div>
      <div id="intro-progress-wrap">
        <div id="intro-progress-track"><div id="intro-progress-fill"></div></div>
        <div id="intro-progress-label">LOADING LIMINAL ARCHIVE... 0%</div>
      </div>
    `;
    document.body.appendChild(bootScreen);

    const titleEl   = document.getElementById('intro-main-title');
    const authorEl  = document.getElementById('intro-author-text');
    const progWrap  = document.getElementById('intro-progress-wrap');
    const progFill  = document.getElementById('intro-progress-fill');
    const progLabel = document.getElementById('intro-progress-label');

    setTimeout(() => {
      titleEl.style.opacity = '1';
      titleEl.style.transform = 'translateY(0)';
    }, 300);

    setTimeout(() => {
      authorEl.style.opacity = '1';
      authorEl.style.transform = 'translateY(0)';
    }, 950);

    setTimeout(() => {
      progWrap.style.opacity = '1';
      let pct = 0;
      const timer = setInterval(() => {
        pct += Math.floor(4 + Math.random() * 9);
        if (pct >= 100) {
          pct = 100;
          clearInterval(timer);
          progFill.style.width = '100%';
          progLabel.innerText = 'ARCHIVE READY · 100%';

          // 关键修复：先在黑屏背后把登录门禁遮罩铺好，确认盖严实后再淡出黑屏，绝不闪出大厅按钮！
          setTimeout(() => {
            enforceDarkZoneLoginGate(() => {
              bootScreen.style.opacity = '0';
              setTimeout(() => bootScreen.remove(), 850);
            });
          }, 300);
        } else {
          progFill.style.width = pct + '%';
          progLabel.innerText = `LOADING LIMINAL ARCHIVE... ${pct}%`;
        }
      }, 75);
    }, 2000);
  }

  // 持续看守：未登录严禁显示大厅按钮 + 退出登录后立刻拉起门禁 + 等待 THREE 加载完立刻初始化 3D 人物
  setInterval(() => {
    // 核心修复：一旦 THREE 库加载完成且尚未创建人物，立刻初始化 3D 探索者建模
    if (!charRenderer && typeof THREE !== 'undefined' && document.body) {
      initLobby3DCharacter();
    }

    const loggedIn = !!(window.accountState && window.accountState.loggedIn);
    const modal = document.getElementById('mp-auth-modal');
    const modalOpen = modal && window.getComputedStyle(modal).display !== 'none';
    const bootOpen = !!document.getElementById('intro-boot-screen');

    if (!loggedIn && !bootOpen && !modalOpen) {
      enforceDarkZoneLoginGate();
    }

    const fBtn = document.getElementById('lobby-top-left-friend');
    const eBtn = document.getElementById('lobby-bottom-left-enter');
    if (!loggedIn) {
      if (fBtn) fBtn.style.display = 'none';
      if (eBtn) eBtn.style.display = 'none';
    }
  }, 100);

  function bootImmediately() {
    if (!document.body) {
      requestAnimationFrame(bootImmediately);
      return;
    }
    document.body.appendChild(staticOverlay);
    runBootIntroSequence();
    buildLobbyCornerButtons();
    // 刚创建完按钮立刻设为隐藏，直到登录成功后才放行显示
    const fBtn = document.getElementById('lobby-top-left-friend');
    const eBtn = document.getElementById('lobby-bottom-left-enter');
    if (fBtn) fBtn.style.display = 'none';
    if (eBtn) eBtn.style.display = 'none';

    hookAccountLoginSnow();
  }

  bootImmediately();
})();
