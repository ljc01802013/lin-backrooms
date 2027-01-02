/* =====================================================================
   【独立联机、账号系统与好友申请模块：multiplayer.js (无上限 Mesh 全互联版)】
   功能：
   1. 默认游客模式进入网页（不自动弹窗，自动分配随机游客名），点击左上角【登录账号】才弹出窗口，并带【取消】按钮
   2. 账号注册/登录：输入玩家名称（ID）+ 密码，自动同步保存/加载该账号进度
   3. 好友双向验证机制：搜索 ID 发送好友申请 -> 对方在好友面板中点击【同意】后，双方才正式成为好友
   4. 开始界面下方独立放置【👥 好友】按钮，打开好友面板可处理申请、搜索ID与查看在线状态
   5. 无人数上限 Mesh 全互联（6人连5条线，8人连7条线），无回档机制
   ===================================================================== */
(function () {
  if (typeof window.Peer === 'undefined' && !document.getElementById('peerjs-cdn-loader')) {
    const cdnUrls = [
      'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
      'https://cdnjs.cloudflare.com/ajax/libs/peerjs/1.5.4/peerjs.min.js',
      'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'
    ];
    let idx = 0;
    function tryLoadPeer() {
      if (typeof window.Peer !== 'undefined' || idx >= cdnUrls.length) return;
      const s = document.createElement('script');
      s.id = 'peerjs-cdn-loader';
      s.src = cdnUrls[idx++];
      s.onerror = () => { s.remove(); tryLoadPeer(); };
      document.head.appendChild(s);
    }
    tryLoadPeer();
  }
  if (window.__backroomsMultiplayerLoaded) return;
  window.__backroomsMultiplayerLoaded = true;

  const AUTO_LOGIN_KEY    = 'br3d_auto_login_cred_v1';
  const ACCOUNTS_DB_KEY   = 'br3d_accounts_db_v1';
  const LAST_ACCOUNT_KEY  = 'br3d_last_logged_user_v1';
  const GUEST_SAVE_KEY    = 'br3d_guest_save_v1';
  const MAX_ROOM_PLAYERS  = Infinity;
  const PEER_CONFIG = window.PEER_CONFIG = {
    host: 'br3d-lin.' + 'rinkishin.workers.dev',
    port: 443,
    path: '/',
    secure: true,
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.' + 'qq.com:3478' },
        { urls: 'stun:stun.' + 'miwifi.com:3478' },
        { urls: 'stun:stun.' + 'cloudflare.com:3478' },
        {
          urls: 'turn:openrelay.' + 'metered.ca:80',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.' + 'metered.ca:443',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        },
        {
          urls: 'turn:openrelay.' + 'metered.ca:443?transport=tcp',
          username: 'openrelayproject',
          credential: 'openrelayproject'
        }
      ],
      iceTransportPolicy: 'all'
    }
  };


  const defaultGuestName = '游客_' + String(Math.floor(1000 + Math.random() * 9000));

  // 1. 全局账号与联机核心状态（默认为游客模式）
  window.mpState = {
    mode: 'solo',            // 'solo' | 'mesh'
    roomCode: '',
    peer: null,
    presencePeer: null,
    connections: new Map(),  // peerId -> DataConnection
    remotePlayers: new Map(),// peerId -> { mesh, spotLight, humanGroup, bacteriaGroup, nameSprite, state }
    mazeSeed: Date.now() % 1000000,
    isDowned: false,
    downedTimer: 60.0,
    isDeadSpectating: false,
    wipeModalShown: false
  };

  window.accountState = {
    loggedIn: false,
    isGuest: true,
    username: defaultGuestName,
    friends: [],               // 已同意的正式好友 ID 列表
    pendingRequests: [],       // 收到的待处理好友申请 ['申请人ID1', ...]
    friendOnlineMap: new Map() // friendId -> { online: boolean, roomCode: string }
  };

  function sanitizeUserId(name) {
    return String(name || '').trim().replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '').slice(0, 16);
  }

  function toPresencePeerId(username) {
    const hex = Array.from(String(username || ''))
      .map(ch => ch.codePointAt(0).toString(16))
      .join('x');
    return 'BR3DUSER' + (hex || '0');
  }

  function getAccountsDB() {
    try {
      return JSON.parse(localStorage.getItem(ACCOUNTS_DB_KEY) || '{}');
    } catch (e) {
      return {};
    }
  }

  function saveAccountsDB(db) {
    try {
      localStorage.setItem(ACCOUNTS_DB_KEY, JSON.stringify(db));
    } catch (e) {}
  }

  // 2. 确定性伪随机数生成器
  let _seededState = 123456;
  window.setMazeSeed = function (seed) {
    window.mpState.mazeSeed = Math.floor(Number(seed)) || 123456;
    _seededState = window.mpState.mazeSeed;
  };
  window.seededRandom = function () {
    _seededState = (_seededState * 1664525 + 1013904223) % 4294967296;
    return _seededState / 4294967296;
  };

  // 3. 随身进度读写（区分游客本地进度与已登录账号进度）
  function buildProgressSnapshot() {
    if (typeof playerGear === 'undefined') return null;
    return {
      savedAt: Date.now(),
      level: typeof currentLevel !== 'undefined' ? currentLevel : 0,
      hands: playerGear.hands,
      pockets: playerGear.pockets,
      bag: playerGear.bag,
      equippedBackpack: typeof equippedBackpack !== 'undefined' ? equippedBackpack : null,
      sanity: typeof sanity !== 'undefined' ? sanity : 100,
      thirst: typeof thirst !== 'undefined' ? thirst : 100,
      hunger: typeof hunger !== 'undefined' ? hunger : 100,
      stamina: typeof stamina !== 'undefined' ? stamina : 100,
      assimilation: typeof window.entityAssimilation !== 'undefined' ? {
        digestedEntities: window.entityAssimilation.digestedEntities,
        activeSlotId: window.entityAssimilation.activeSlotId,
        digestProgress: window.entityAssimilation.digestProgress,
        isHalfEntity: window.entityAssimilation.isHalfEntity
      } : null
    };
  }

  function applyProgressSnapshot(data) {
    if (!data) return false;
    if (typeof playerGear !== 'undefined') {
      if (Array.isArray(data.hands)) playerGear.hands = data.hands;
      if (Array.isArray(data.pockets)) playerGear.pockets = data.pockets;
      if (Array.isArray(data.bag)) playerGear.bag = data.bag;
      if (data.equippedBackpack) equippedBackpack = data.equippedBackpack;
    }
    if (typeof sanity !== 'undefined' && data.sanity !== undefined) sanity = data.sanity;
    if (typeof thirst !== 'undefined' && data.thirst !== undefined) thirst = data.thirst;
    if (typeof hunger !== 'undefined' && data.hunger !== undefined) hunger = data.hunger;
    if (typeof stamina !== 'undefined' && data.stamina !== undefined) stamina = data.stamina;

    if (data.assimilation && typeof window.entityAssimilation !== 'undefined') {
      Object.assign(window.entityAssimilation, data.assimilation);
      window.entityAssimilation.isTransformed = false;
    }
    if (typeof syncAllGearUI === 'function') syncAllGearUI();
    if (typeof updateSanityUI === 'function') updateSanityUI();
    return true;
  }

  window.savePersonalData = function () {
    const snap = buildProgressSnapshot();
    if (!window.accountState.loggedIn) {
      if (snap) {
        try { localStorage.setItem(GUEST_SAVE_KEY, JSON.stringify(snap)); } catch (e) {}
      }
      return;
    }
    const db = getAccountsDB();
    const u = window.accountState.username;
    if (!db[u]) return;
    db[u].friends = window.accountState.friends || [];
    db[u].pendingRequests = window.accountState.pendingRequests || [];
    if (snap) db[u].progress = snap;
    saveAccountsDB(db);
  };

  window.loadPersonalData = function () {
    if (!window.accountState.loggedIn) {
      try {
        const raw = localStorage.getItem(GUEST_SAVE_KEY);
        return raw ? applyProgressSnapshot(JSON.parse(raw)) : false;
      } catch (e) {
        return false;
      }
    }
    const db = getAccountsDB();
    const record = db[window.accountState.username];
    if (!record || !record.progress) return false;
    return applyProgressSnapshot(record.progress);
  };

  // 4. 账号注册 / 登录 / 退出切回游客模式
  window.loginOrRegisterAccount = function (rawUsername, rawPassword, isRegister = false) {
    const username = sanitizeUserId(rawUsername);
    const password = String(rawPassword || '').trim();
    if (username.length < 2) {
      return { ok: false, msg: '玩家名称（ID）至少需要 2 个字符！' };
    }
    if (password.length < 3) {
      return { ok: false, msg: '密码至少需要 3 位字符！' };
    }

    const db = getAccountsDB();
    if (isRegister) {
      if (db[username]) {
        return { ok: false, msg: '该玩家名称（ID）已被注册，请直接登录或更换名称！' };
      }
      db[username] = {
        password,
        createdAt: Date.now(),
        friends: [],
        pendingRequests: [],
        progress: null
      };
      saveAccountsDB(db);
    } else {
      if (!db[username]) {
        return { ok: false, msg: '未找到该账号，请先点击【注册新账号】！' };
      }
      if (db[username].password !== password) {
        return { ok: false, msg: '密码错误，请重新输入！' };
      }
    }

    window.accountState.loggedIn = true;
    window.accountState.isGuest = false;
    window.accountState.username = username;
    window.accountState.friends = Array.isArray(db[username].friends) ? [...db[username].friends] : [];
    window.accountState.pendingRequests = Array.isArray(db[username].pendingRequests) ? [...db[username].pendingRequests] : [];
    localStorage.setItem(LAST_ACCOUNT_KEY, username);

    window.loadPersonalData();
    initPresenceBeacon();
    updateAccountHudBadge();
    updateStartMenuFriendBtn();
    renderFriendListUI();

    return { ok: true, msg: `欢迎，${username}！已登录并同步账号进度。` };
  };

  window.logoutAccount = function () {
    window.savePersonalData();
    if (window.mpState.presencePeer && !window.mpState.presencePeer.destroyed) {
      window.mpState.presencePeer.destroy();
    }
    window.accountState.loggedIn = false;
    window.accountState.isGuest = true;
    window.accountState.username = '游客_' + String(Math.floor(1000 + Math.random() * 9000));
    window.accountState.friends = [];
    window.accountState.pendingRequests = [];
    window.accountState.friendOnlineMap.clear();
    localStorage.removeItem(LAST_ACCOUNT_KEY);
    localStorage.removeItem(AUTO_LOGIN_KEY);

    const drawer = document.getElementById('mp-friend-drawer');
    if (drawer) drawer.style.display = 'none';
    updateAccountHudBadge();
    updateStartMenuFriendBtn();
    if (typeof showToast === 'function') showToast('已退出登录，当前为游客模式');
  };

  // 启动当前账号的在线状态与双向好友验证信标
  function initPresenceBeacon() {
    if (typeof Peer === 'undefined' || !window.accountState.loggedIn) return;
    if (window.mpState.presencePeer && !window.mpState.presencePeer.destroyed) {
      window.mpState.presencePeer.destroy();
    }

    const myPresenceId = toPresencePeerId(window.accountState.username);
    const pPeer = new Peer(myPresenceId, PEER_CONFIG);
    window.mpState.presencePeer = pPeer;

    pPeer.on('connection', conn => {
      conn.on('open', () => {
        conn.send({
          type: 'PRESENCE_PONG',
          username: window.accountState.username,
          online: true,
          roomCode: window.mpState.roomCode || ''
        });
      });

      conn.on('data', msg => {
        if (!msg || !msg.type) return;

        // 1. 收到别人发来的好友申请 -> 放入待处理列表，必须本人同意后才成为好友
               // 1. 收到别人发来的好友申请 -> 若本地残留旧好友关系则先清理，再放入待处理列表
        if (msg.type === 'FRIEND_REQUEST' && msg.fromUser) {
          const fromId = sanitizeUserId(msg.fromUser);
          if (!fromId || fromId === window.accountState.username) return;
          if (window.accountState.friends.includes(fromId)) {
            window.accountState.friends = window.accountState.friends.filter(id => id !== fromId);
            window.accountState.friendOnlineMap.delete(fromId);
          }

          if (!window.accountState.pendingRequests.includes(fromId)) {
            window.accountState.pendingRequests.push(fromId);
            window.savePersonalData();
            updateStartMenuFriendBtn();
            renderFriendListUI();
            if (typeof showToast === 'function') {
              showToast(`📩 收到来自 [${fromId}] 的好友申请，请在好友列表中查看！`);
            }
          }
        }

        // 3. 对方单方面删除了我 -> 同步从我的好友列表移除
        if (msg.type === 'FRIEND_REMOVE' && msg.fromUser) {
          const remId = sanitizeUserId(msg.fromUser);
          if (remId && window.accountState.friends.includes(remId)) {
            window.accountState.friends = window.accountState.friends.filter(id => id !== remId);
            window.accountState.friendOnlineMap.delete(remId);
            window.savePersonalData();
            updateStartMenuFriendBtn();
            renderFriendListUI();
          }
        }


        // 2. 对方同意了我的好友申请 -> 正式将对方写入好友列表
        if (msg.type === 'FRIEND_ACCEPT' && msg.fromUser) {
          const acceptorId = sanitizeUserId(msg.fromUser);
          if (acceptorId && !window.accountState.friends.includes(acceptorId)) {
            window.accountState.friends.push(acceptorId);
            window.accountState.friendOnlineMap.set(acceptorId, { online: true, roomCode: msg.roomCode || '' });
            window.savePersonalData();
            updateStartMenuFriendBtn();
            renderFriendListUI();
            if (typeof showToast === 'function') {
              showToast(`🤝 [${acceptorId}] 已同意你的好友申请，你们现在是好友了！`);
            }
          }
        }
      });
    });

    pPeer.on('disconnected', () => {
      if (!pPeer.destroyed) {
        setTimeout(() => { if (!pPeer.destroyed) pPeer.reconnect(); }, 2000);
      }
    });
           pPeer.on('error', err => {
      if (err.type === 'unavailable-id') {
        try { pPeer.destroy(); } catch (e) {}
        setTimeout(() => {
          if (window.accountState.loggedIn && window.accountState.username) initPresenceBeacon();
        }, 3500);
        return;
      }
      // 如果当前处于日本校园网（i-FILTER 屏蔽了 workers.dev），自动剔除自定义 host 切回默认公共信令节点
      if (window.PEER_CONFIG && window.PEER_CONFIG.host) {
        delete window.PEER_CONFIG.host;
        delete window.PEER_CONFIG.port;
        delete window.PEER_CONFIG.path;
        delete window.PEER_CONFIG.secure;
        try { pPeer.destroy(); } catch (e) {}
        setTimeout(() => {
          if (window.accountState.loggedIn && window.accountState.username) initPresenceBeacon();
        }, 400);
      }
    });
  }

  // 5. 好友系统：发送好友申请 & 同意/拒绝申请 & 实时查询好友在线状态
  window.sendFriendRequestById = function (targetRawId, callback) {
    if (!window.accountState.loggedIn) {
      if (callback) callback(false, '游客模式无法添加好友，请先登录账号！');
      return;
    }
    const targetId = sanitizeUserId(targetRawId);
    if (!targetId) {
      if (callback) callback(false, '请输入有效的玩家名称（ID）！');
      return;
    }
    if (targetId === window.accountState.username) {
      if (callback) callback(false, '不能给自己发送好友申请！');
      return;
    }
    if (window.accountState.friends.includes(targetId)) {
      if (callback) callback(false, `[${targetId}] 已经是你的好友了！`);
      return;
    }

    const pPeer = window.mpState.presencePeer;
     if (!pPeer || pPeer.destroyed || pPeer.disconnected || !pPeer.open) {
      if (callback) callback(false, '信令服务器重连中，请稍等2秒再试！');
      return;
    }

    let settled = false;
    const conn = pPeer.connect(toPresencePeerId(targetId), { reliable: true });
    if (!conn) {
      if (callback) callback(false, '信令通道暂未就绪，请稍后再试！');
      return;
    }
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { conn.close(); } catch (e) {}
        if (callback) callback(false, `⚠️ 未能联系到 [${targetId}]（对方可能不在线或 ID 不存在）`);
      }
    }, 8000);

    conn.on('open', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      conn.send({ type: 'FRIEND_REQUEST', fromUser: window.accountState.username });
      setTimeout(() => { try { conn.close(); } catch (e) {} }, 500);
      if (callback) callback(true, `📤 已向 [${targetId}] 发送好友申请，等待对方同意！`);
    });

    conn.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        if (callback) callback(false, `⚠️ 发送失败：未找到在线玩家 [${targetId}]`);
      }
    });
  };

  window.acceptFriendRequest = function (fromId) {
    window.accountState.pendingRequests = window.accountState.pendingRequests.filter(id => id !== fromId);
    if (!window.accountState.friends.includes(fromId)) {
      window.accountState.friends.push(fromId);
    }
    window.accountState.friendOnlineMap.set(fromId, { online: true, roomCode: '' });
    window.savePersonalData();
    updateStartMenuFriendBtn();
    renderFriendListUI();

    // 通知申请人：我已同意你的好友申请
    const pPeer = window.mpState.presencePeer;
    if (pPeer && !pPeer.destroyed) {
      const conn = pPeer.connect(toPresencePeerId(fromId), { reliable: true });
      conn.on('open', () => {
        conn.send({
          type: 'FRIEND_ACCEPT',
          fromUser: window.accountState.username,
          roomCode: window.mpState.roomCode || ''
        });
        setTimeout(() => { try { conn.close(); } catch (e) {} }, 500);
      });
    }
    window.refreshAllFriendsStatus();
    if (typeof showToast === 'function') showToast(`✅ 已同意 [${fromId}] 的好友申请！`);
  };

  window.rejectFriendRequest = function (fromId) {
    window.accountState.pendingRequests = window.accountState.pendingRequests.filter(id => id !== fromId);
    window.savePersonalData();
    updateStartMenuFriendBtn();
    renderFriendListUI();
  };

    window.removeFriendById = function (targetId) {
    window.accountState.friends = window.accountState.friends.filter(id => id !== targetId);
    window.accountState.friendOnlineMap.delete(targetId);
    window.savePersonalData();
    updateStartMenuFriendBtn();
    renderFriendListUI();

    // 同步通知对方解除好友关系
    const pPeer = window.mpState.presencePeer;
    if (pPeer && !pPeer.destroyed && pPeer.open) {
      const conn = pPeer.connect(toPresencePeerId(targetId), { reliable: true });
      conn.on('open', () => {
        conn.send({ type: 'FRIEND_REMOVE', fromUser: window.accountState.username });
        setTimeout(() => { try { conn.close(); } catch (e) {} }, 400);
      });
    }
  };


  function probeUserPresence(targetUsername, done) {
    const pPeer = window.mpState.presencePeer;
      if (!pPeer || pPeer.destroyed || pPeer.disconnected) {
      done(false, '');
      return;
    }
    let settled = false;
    const conn = pPeer.connect(toPresencePeerId(targetUsername), { reliable: true });
    if (!conn) {
      done(false, '');
      return;
    }

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { conn.close(); } catch (e) {}
        done(false, '');
      }
    }, 8000);

    conn.on('data', msg => {
      if (!settled && msg && msg.type === 'PRESENCE_PONG') {
        settled = true;
        clearTimeout(timer);
        try { conn.close(); } catch (e) {}
        done(true, msg.roomCode || '');
      }
    });

    conn.on('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        done(false, '');
      }
    });
  }

  window.refreshAllFriendsStatus = function () {
    if (!window.accountState.loggedIn || window.accountState.friends.length === 0) {
      renderFriendListUI();
      return;
    }
    window.accountState.friends.forEach(fid => {
      let inCurrentRoom = false;
      for (const rec of window.mpState.remotePlayers.values()) {
        if (rec.state && rec.state.username === fid) {
          inCurrentRoom = true;
          break;
        }
      }
      if (inCurrentRoom) {
        window.accountState.friendOnlineMap.set(fid, { online: true, roomCode: window.mpState.roomCode });
        renderFriendListUI();
        return;
      }

      probeUserPresence(fid, (online, roomCode) => {
        window.accountState.friendOnlineMap.set(fid, { online, roomCode });
        renderFriendListUI();
      });
    });
  };

  setInterval(() => {
    if (window.accountState.loggedIn) window.refreshAllFriendsStatus();
  }, 15000);

  // 6. 构建远程队友的 3D 模型（含玩家名称头顶悬浮铭牌）
  function createNameTagSprite(displayName) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(12, 14, 10, 0.72)';
    ctx.fillRect(16, 12, 224, 40);
    ctx.strokeStyle = '#d4be6a';
    ctx.lineWidth = 3;
    ctx.strokeRect(16, 12, 224, 40);

    ctx.font = 'bold 24px "Courier New", monospace';
    ctx.fillStyle = '#ffe885';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName || '游客', 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(1.4, 0.35, 1);
    sprite.position.set(0, 2.15, 0);
    return sprite;
  }

  function createRemotePlayerAvatar(peerId, initialName = '游客') {
    if (window.mpState.remotePlayers.has(peerId)) {
      return window.mpState.remotePlayers.get(peerId);
    }
    const root = new THREE.Group();

    const humanGroup = new THREE.Group();
    const suitMat = new THREE.MeshLambertMaterial({ color: 0xc2b265 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const limbMat = new THREE.MeshLambertMaterial({ color: 0x3b382e });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.72, 0.26), suitMat);
    torso.position.y = 1.12;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), suitMat);
    head.position.y = 1.66;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.10, 0.04), visorMat);
    visor.position.set(0, 1.68, -0.15);

      const upperBody = new THREE.Group();
    torso.position.y = 0.38;
    head.position.y = 0.92;
    visor.position.set(0, 0.94, -0.15);

    const armR = new THREE.Group();
    armR.position.set(0.30, 0.64, 0);
    const armRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.56, 0.14), suitMat);
    armRMesh.position.set(0, -0.22, -0.06);
    armRMesh.rotation.x = 0.45;
    const heldMount = new THREE.Group();
    heldMount.position.set(0, -0.42, -0.24);
    armR.add(armRMesh, heldMount);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.56, 0.14), suitMat);
    armL.position.set(-0.30, 0.42, -0.04);
    armL.rotation.x = 0.25;

    upperBody.position.y = 0.74;
    upperBody.add(torso, head, visor, armR, armL);

    const thighL = new THREE.Group();
    thighL.position.set(-0.13, 0.74, 0);
    const thighLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.18), limbMat);
    thighLMesh.position.y = -0.19;
    const shinL = new THREE.Group();
    shinL.position.set(0, -0.38, 0);
    const shinLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.16), limbMat);
    shinLMesh.position.y = -0.18;
    shinL.add(shinLMesh);
    thighL.add(thighLMesh, shinL);

    const thighR = new THREE.Group();
    thighR.position.set(0.13, 0.74, 0);
    const thighRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.18), limbMat);
    thighRMesh.position.y = -0.19;
    const shinR = new THREE.Group();
    shinR.position.set(0, -0.38, 0);
    const shinRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.36, 0.16), limbMat);
    shinRMesh.position.y = -0.18;
    shinR.add(shinRMesh);
    thighR.add(thighRMesh, shinR);

    humanGroup.add(upperBody, thighL, thighR);

    const bacteriaGroup = new THREE.Group();
    const bMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
    const bSpine = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.8, 6), bMat);
    bSpine.position.y = 1.25;
    const bHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), bMat);
    bHead.position.set(0, 2.25, -0.15);
    const bArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.015, 1.4, 5), bMat);
    bArmL.position.set(-0.26, 1.2, -0.1);
    const bArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.015, 1.4, 5), bMat);
    bArmR.position.set(0.26, 1.2, -0.1);
    bacteriaGroup.add(bSpine, bHead, bArmL, bArmR);
    bacteriaGroup.visible = false;

    const spotLight = new THREE.SpotLight(0xfff5d6, 0, 28, Math.PI / 5, 0.55, 0.8);
    spotLight.position.set(0.2, 1.35, -0.15);
    spotLight.target.position.set(0.2, 1.2, -6);

    const nameSprite = createNameTagSprite(initialName);

    root.add(humanGroup, bacteriaGroup, spotLight, spotLight.target, nameSprite);
    scene.add(root);

     const record = {
      peerId,
      mesh: root,
      humanGroup,
      bacteriaGroup,
      upperBody,
      armR,
      heldMount,
      renderedHeldId: '',
      thighL, shinL,
      thighR, shinR,
      spotLight,
      nameSprite,
      renderedName: initialName,
      state: {
        username: initialName,
        x: 0, y: 0, z: 0, yaw: 0,
        flashlightOn: false,
        isTransformed: false,
        isCrouching: false,
        isSliding: false,
        heldItemId: '',
        isAttacking: false,
        attackStep: 1,
        isDowned: false,
        downedTimer: 60
      }
    };
    window.mpState.remotePlayers.set(peerId, record);
    return record;
  }


  function removeRemotePlayerAvatar(peerId) {
    const rec = window.mpState.remotePlayers.get(peerId);
    if (rec) {
      scene.remove(rec.mesh);
      window.mpState.remotePlayers.delete(peerId);
    }
    updateRoomHudBadge();
  }

   // 7. 死亡直接触发结算（已移除倒地濒死等待救援状态）
  window.enterDownedState = function () {
    window.mpState.isDowned = false;
    window.mpState.isDeadSpectating = false;
    window.mpState.downedTimer = 0;
    if (window.entityAssimilation) window.entityAssimilation.isTransformed = false;
    showWipeOverlay(window.mpState.mode === 'solo');
  };

  window.tryReviveTargetTeammate = function () {
    return false;
  };

  function checkAllTeamWiped() {
    // 已移除倒地状态，死亡直接触发个人结算
  }


  // 8. PeerJS 无上限 Mesh 全互联建房与自动两两互连引擎（支持游客与正式账号）
  function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return code;
  }

  function broadcastToClients(data, excludePeerId = null) {
    for (const [pid, conn] of window.mpState.connections.entries()) {
      if (pid !== excludePeerId && conn && conn.open) {
        conn.send(data);
      }
    }
  }

    function setupMeshConnection(conn, isEntryHost = false) {
    const remoteId = conn.peer;
    if (!remoteId || String(remoteId).startsWith('BR3D_REQ_')) return;
    if (remoteId === window.mpState.peer?.id || remoteId === window._hostRelayPeer?.id || window.mpState.connections.has(remoteId)) return;

    conn.on('open', () => {
      window.mpState.connections.set(remoteId, conn);
      createRemotePlayerAvatar(remoteId, '探索者');
      updateRoomHudBadge();

      conn.send({
        type: 'PEER_LIST',
        peers: Array.from(window.mpState.connections.keys())
      });

           if (isEntryHost) {
        const mapDrops = (typeof worldPickups !== 'undefined' ? worldPickups : [])
          .filter(p => !p.picked && p.mesh)
          .map(p => ({
            itemId: p.itemId,
            x: Number(p.mesh.position.x.toFixed(2)),
            y: Number(p.mesh.position.y.toFixed(2)),
            z: Number(p.mesh.position.z.toFixed(2)),
            dropUid: p.dropUid || '',
            isFixedRespawn: !!p.isFixedRespawn
          }));
        conn.send({
          type: 'WORLD_INIT',
          level: typeof currentLevel !== 'undefined' ? currentLevel : 0,
          mazeSeed: window.mpState.mazeSeed,
          hostPos: { x: camera.position.x, z: camera.position.z },
          doorsOpen: typeof manilaDoors !== 'undefined' ? manilaDoors.map(d => d.open) : [],
          pickedIndices: typeof worldPickups !== 'undefined' ? worldPickups.map(p => !!p.picked) : [],
          mapDrops,
          l1Corpses: typeof window.getL1CorpsesSnapshot === 'function' ? window.getL1CorpsesSnapshot() : []
        });
      }
    });

    conn.on('data', msg => handleNetworkMessage(remoteId, msg));

    conn.on('close', () => {
      window.mpState.connections.delete(remoteId);
      removeRemotePlayerAvatar(remoteId);
      checkAllTeamWiped();
      if (typeof window.electNewRoomHostIfNeeded === 'function') {
        window.electNewRoomHostIfNeeded(remoteId);
      }
    });

    conn.on('error', () => {
      window.mpState.connections.delete(remoteId);
      removeRemotePlayerAvatar(remoteId);
      if (typeof window.electNewRoomHostIfNeeded === 'function') {
        window.electNewRoomHostIfNeeded(remoteId);
      }
    });
  }

   window.electNewRoomHostIfNeeded = function (leftPeerId) {
    const code = window.mpState.roomCode;
    if (window.mpState.mode === 'solo' || !code || !window.mpState.peer) return;
    const hostPeerId = 'BR3D_' + code;
    // 只有原本的房主确实离开了（leftPeerId === hostPeerId），才触发新房主竞选！普通成员断线绝不触发
    if (leftPeerId !== hostPeerId) return;
    if (window.mpState.peer.id === hostPeerId || window._hostRelayPeer) return;
    if (window.mpState.connections.has(hostPeerId)) return;

    const aliveIds = [window.mpState.peer.id, ...Array.from(window.mpState.connections.keys())]
      .filter(id => id && id !== hostPeerId && !id.startsWith('BR3D_REQ_'))
      .sort();

    if (aliveIds[0] !== window.mpState.peer.id) return;

    let attempts = 0;
    const claimHostSignal = () => {
      if (window.mpState.mode === 'solo' || window.mpState.roomCode !== code || window._hostRelayPeer) return;
      try {
        const relayPeer = new Peer(hostPeerId, PEER_CONFIG);
        window._hostRelayPeer = relayPeer;
        relayPeer.on('open', () => {
          updateRoomHudBadge();
          if (typeof showToast === 'function') showToast(`👑 原房主已离开，你已自动接管房间 [${code}]！`);
        });
        relayPeer.on('connection', incomingConn => {
          // 严禁自己连自己
          if (!incomingConn || incomingConn.peer === window.mpState.peer?.id || incomingConn.peer === hostPeerId) {
            try { incomingConn.close(); } catch (e) {}
            return;
          }
          // 如果是进房审批探针（BR3D_REQ_开头），只交给审批框处理，绝不加入正式玩家列表！
          if (String(incomingConn.peer || '').startsWith('BR3D_REQ_')) return;
          setupMeshConnection(incomingConn, true);
        });
        relayPeer.on('error', err => {
          try { relayPeer.destroy(); } catch (e) {}
          window._hostRelayPeer = null;
          if (err.type === 'unavailable-id' && attempts !== 5) {
            attempts++;
            setTimeout(claimHostSignal, 1200);
          }
        });
      } catch (e) {
        window._hostRelayPeer = null;
      }
    };
    setTimeout(claimHostSignal, 600);
  };

  const notifyPeerLeavingNow = () => {
    if (window.mpState && window.mpState.mode !== 'solo' && window.mpState.peer) {
      broadcastToClients({ type: 'PEER_LEAVING', peerId: window.mpState.peer.id });
    }
  };
  window.addEventListener('pagehide', notifyPeerLeavingNow);
  window.addEventListener('beforeunload', notifyPeerLeavingNow);

  // 定时清理强制刷新/断网留下的幽灵残影（超过 3.5 秒未收到同步包立刻移除模型，猎犬绝不攻击残影）
  setInterval(() => {
    if (!window.mpState || window.mpState.mode === 'solo') return;
    const nowMs = performance.now();
    for (const [pid, rec] of window.mpState.remotePlayers.entries()) {
      if (rec.lastSyncAt && Math.max(nowMs - rec.lastSyncAt, 3500) === nowMs - rec.lastSyncAt) {
        const c = window.mpState.connections.get(pid);
        if (c) { try { c.close(); } catch (e) {} }
        window.mpState.connections.delete(pid);
        removeRemotePlayerAvatar(pid);
        if (typeof window.electNewRoomHostIfNeeded === 'function') {
          window.electNewRoomHostIfNeeded(pid);
        }
      }
    }
  }, 1000);



window._meshAttachPeer = function (peerObj, isHost, entryHostId = null) {
  peerObj.on('connection', conn => setupMeshConnection(conn, isHost));
  if (entryHostId) {
    const entryConn = peerObj.connect(entryHostId, { reliable: true });
    setupMeshConnection(entryConn, false);
  }
};


  window.fallbackToPublicSignaling = function () {
    if (window.PEER_CONFIG && window.PEER_CONFIG.host) {
      delete window.PEER_CONFIG.host;
      delete window.PEER_CONFIG.port;
      delete window.PEER_CONFIG.path;
      delete window.PEER_CONFIG.secure;
      return true;
    }
    return false;
  };

  window.hostMultiplayerRoom = function (retryCount = 0) {
    if (typeof Peer === 'undefined') {
      alert('PeerJS 联机库尚未加载完成，请检查网络连接！');
      return;
    }
    if (window.mpState.mode !== 'solo') return;

    const code = generateRoomCode();
    const peerId = 'BR3D_' + code;
    const peer = new Peer(peerId, PEER_CONFIG);

    peer.on('open', () => {
      window.mpState.mode = 'mesh';
      window.mpState.roomCode = code;
      window.mpState.peer = peer;
      updateRoomHudBadge();
      if (typeof showToast === 'function') {
        showToast(`全互联房间已开启！房间码：${code}（无人数上限）`);
      }
    });

    peer.on('connection', conn => setupMeshConnection(conn, true));

    peer.on('disconnected', () => {
      if (window.mpState.mode !== 'solo' && !peer.destroyed) {
        updateRoomHudBadge(`🔄 房间 [${code}] 信号重连中...`);
        setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1200);
      }
    });

    peer.on('error', err => {
      if (err.type === 'disconnected' || err.type === 'network' || err.type === 'server-error') {
        if (window.mpState.mode === 'solo' && retryCount === 0 && window.fallbackToPublicSignaling()) {
          try { peer.destroy(); } catch (e) {}
          setTimeout(() => window.hostMultiplayerRoom(1), 350);
          return;
        }
        if (!peer.destroyed) setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500);
        return;
      }
      window.mpState.mode = 'solo';
      window.mpState.roomCode = '';
      updateRoomHudBadge();
      alert('联机异常（' + err.type + '），请重试！');
    });
  };

  window.joinMultiplayerRoom = function (inputCode, retryCount = 0) {
    if (typeof Peer === 'undefined') {
      alert('PeerJS 联机库尚未加载完成，请检查网络连接！');
      return;
    }
    const cleanCode = String(inputCode || '').trim().toUpperCase();
    if (cleanCode.length < 4) {
      alert('请输入正确的 6 位房间码！');
      return;
    }

       const peer = new Peer(PEER_CONFIG);
    peer.on('open', () => {
      window._isJoinedGuest = true;
      window.mpState.mode = 'mesh';
      window.mpState.roomCode = cleanCode;
      window.mpState.peer = peer;

      peer.on('connection', conn => setupMeshConnection(conn, false));

      const entryConn = peer.connect('BR3D_' + cleanCode, { reliable: true });
      setupMeshConnection(entryConn, false);
    });

    peer.on('disconnected', () => {
      if (window.mpState.mode !== 'solo' && !peer.destroyed) {
        setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1200);
      }
    });

    peer.on('error', err => {
      if ((err.type === 'network' || err.type === 'server-error') && retryCount === 0 && window.fallbackToPublicSignaling()) {
        try { peer.destroy(); } catch (e) {}
        setTimeout(() => window.joinMultiplayerRoom(cleanCode, 1), 350);
        return;
      }
      if (err.type === 'peer-unavailable') {
        window.mpState.mode = 'solo';
        window.mpState.roomCode = '';
        updateRoomHudBadge();
        alert('未找到该房间码，请确认房间已开启！');
      }
    });
  };

    window.broadcastToMesh = broadcastToClients;

  function handleNetworkMessage(senderId, msg) {
    if (!msg || !msg.type) return;

    if (msg.type === 'CHAT_MSG' && typeof window.onReceiveChatMessage === 'function') {
      window.onReceiveChatMessage(senderId, msg);
      return;
    }
    if (window.Backrooms3v3) window.Backrooms3v3.onMessage(msg);

       if (msg.type === 'PEER_LEAVING' && msg.peerId) {
      const oldConn = window.mpState.connections.get(msg.peerId);
      if (oldConn) { try { oldConn.close(); } catch (e) {} }
      window.mpState.connections.delete(msg.peerId);
      removeRemotePlayerAvatar(msg.peerId);
      if (typeof window.electNewRoomHostIfNeeded === 'function') {
        window.electNewRoomHostIfNeeded(msg.peerId);
      }
      return;
    }

    if (msg.type === 'PEER_LIST' && Array.isArray(msg.peers)) {

      msg.peers.forEach(pid => {
        if (pid && pid !== window.mpState.peer?.id && !window.mpState.connections.has(pid)) {
          const newConn = window.mpState.peer.connect(pid, { reliable: true });
          setupMeshConnection(newConn, false);
        }
      });
      return;
    }


    if (msg.type === 'WORLD_INIT') {
      window.setMazeSeed(msg.mazeSeed);
      if (typeof startGame === 'function') startGame(msg.level, false);
      window.loadPersonalData();
      if (msg.hostPos) {
        camera.position.set(msg.hostPos.x, 1.65, msg.hostPos.z);
      }
      if (Array.isArray(msg.doorsOpen) && typeof manilaDoors !== 'undefined') {
        msg.doorsOpen.forEach((o, i) => { if (manilaDoors[i]) manilaDoors[i].open = o; });
      }
      if (Array.isArray(msg.pickedIndices) && typeof worldPickups !== 'undefined') {
        msg.pickedIndices.forEach((p, i) => {
          if (p && worldPickups[i]) {
            worldPickups[i].picked = true;
            scene.remove(worldPickups[i].mesh);
          }
        });
      }
            if (Array.isArray(msg.mapDrops) && typeof worldPickups !== 'undefined' && typeof scene !== 'undefined') {
        msg.mapDrops.forEach(d => {
          if (d.dropUid && worldPickups.some(p => p.dropUid === d.dropUid)) return;
          if (d.isFixedRespawn && worldPickups.some(p => p.isFixedRespawn && p.itemId === d.itemId)) return;
          const def = (typeof ITEM_DEFS !== 'undefined' && ITEM_DEFS[d.itemId]) || { name: d.itemId, size: 1 };
          const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
            ? window.PropModels.createDropItemModel(d.itemId)
            : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0xd4be6a }));
          mesh.position.set(d.x, d.y, d.z);
          scene.add(mesh);
          worldPickups.push({ itemId: d.itemId, label: `${def.name} (${def.size}格)`, mesh, picked: false, dropUid: d.dropUid, isFixedRespawn: !!d.isFixedRespawn });
        });
      }
            if (Array.isArray(msg.l1Corpses) && typeof window.applyL1CorpsesSnapshot === 'function') {
        window.applyL1CorpsesSnapshot(msg.l1Corpses);
      }
      updateRoomHudBadge();
      if (typeof showToast === 'function') showToast(`已接入全互联房间 [${window.mpState.roomCode}]！`);
      return;
    }

    if (msg.type === 'PLAYER_SYNC') {
      const incomingName = msg.state?.username || '探索者';
      // 1. 若同账号玩家强制刷新网页后以新 peerId 重连，立刻销毁旧 peerId 残影，防止出现分身被猎犬攻击
      if (incomingName && !incomingName.startsWith('游客_')) {
        for (const [oldPid, oldRec] of window.mpState.remotePlayers.entries()) {
          if (oldPid !== senderId && oldRec.state && oldRec.state.username === incomingName) {
            const oldConn = window.mpState.connections.get(oldPid);
            if (oldConn) { try { oldConn.close(); } catch (e) {} }
            window.mpState.connections.delete(oldPid);
            removeRemotePlayerAvatar(oldPid);
          }
        }
      }

      let rec = window.mpState.remotePlayers.get(senderId);
      if (!rec) rec = createRemotePlayerAvatar(senderId, incomingName);
      rec.lastSyncAt = performance.now();
      Object.assign(rec.state, msg.state);

      if (incomingName && rec.renderedName !== incomingName) {
        rec.renderedName = incomingName;
        rec.mesh.remove(rec.nameSprite);
        rec.nameSprite = createNameTagSprite(incomingName);
        rec.mesh.add(rec.nameSprite);
      }
      checkAllTeamWiped();
      return;
    }


      if (isRoomAuthority && typeof entityGroup !== 'undefined') {
        broadcastToClients({
          type: 'ENTITY_SYNC',
          hp: typeof window.bacteriaHp === 'number' ? window.bacteriaHp : 140,
          visible: entityGroup.visible && (window.bacteriaHp !== 0),
          pos: { x: entityGroup.position.x, z: entityGroup.position.z },
          rotY: entityGroup.rotation.y
        });
      }



    if (msg.type === 'WORLD_EVENT') {
      if (msg.event === 'TOGGLE_DOOR' && typeof manilaDoors !== 'undefined' && manilaDoors[msg.doorIdx]) {
        manilaDoors[msg.doorIdx].open = msg.open;
      } else if (msg.event === 'PICKUP_ITEM' && typeof worldPickups !== 'undefined') {
        const p = (msg.dropUid && worldPickups.find(it => it.dropUid === msg.dropUid)) || worldPickups[msg.pickupIdx];
        if (p && !p.picked) {
          p.picked = true;
          scene.remove(p.mesh);
        }
      } else if (msg.event === 'OPEN_CRATE' && window.supplyCratesMap && typeof window.openSupplyCrate === 'function') {
        const targetCrate = window.supplyCratesMap.get(msg.crateUid);
        if (targetCrate) window.openSupplyCrate(targetCrate, true);
      } else if (msg.event === 'LOOT_CORPSE' && typeof window.handleRemoteLootCorpse === 'function') {
        window.handleRemoteLootCorpse(msg);

      
      }else if (msg.event === 'SPAWN_DROP' && typeof worldPickups !== 'undefined' && typeof scene !== 'undefined') {
        if (msg.dropUid && worldPickups.some(it => it.dropUid === msg.dropUid)) return;
        const def = (typeof ITEM_DEFS !== 'undefined' && ITEM_DEFS[msg.itemId]) || { name: msg.itemId, size: 1 };
        const mesh = (window.PropModels && typeof window.PropModels.createDropItemModel === 'function')
          ? window.PropModels.createDropItemModel(msg.itemId)
          : new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.22), new THREE.MeshStandardMaterial({ color: 0xd4be6a }));
        mesh.position.set(msg.x, msg.y, msg.z);
        scene.add(mesh);
        worldPickups.push({ itemId: msg.itemId, label: `${def.name} (${def.size}格)`, mesh, picked: false, dropUid: msg.dropUid });
      }
      return;
    }
    
      if (msg.type === 'SPAWN_HOUND' && typeof window.handleNetworkSpawnHound === 'function') {
      window.handleNetworkSpawnHound(msg);
      return;
    }
    if (msg.type === 'L1_ENTITIES_SYNC' && typeof window.applyL1EntitiesSync === 'function') {
      window.applyL1EntitiesSync(msg.list);
      return;
    }

    if (msg.type === 'ENTITY_HIT' && typeof window.handleNetworkEntityHit === 'function') {
      window.handleNetworkEntityHit(msg);
      return;
    }
    if (msg.type === 'ENTITY_DIED' && typeof window.handleNetworkEntityDied === 'function') {
      window.handleNetworkEntityDied(msg);
      return;
    }
    if (msg.type === 'PLAYER_TAKE_DAMAGE' && typeof window.handleLocalTakeDamage === 'function') {
      window.handleLocalTakeDamage(msg);
      return;
    }

    if (msg.type === 'REVIVE_PLAYER') {
      if (msg.targetPeerId === window.mpState.peer?.id) {
        window.mpState.isDowned = false;
        window.mpState.isDeadSpectating = false;
        window.mpState.downedTimer = 60.0;
        camera.position.y = 1.65;
        camera.rotation.z = 0;
        const dangerEl = document.getElementById('danger-vignette');
        if (dangerEl) dangerEl.style.boxShadow = 'inset 0 0 95px rgba(220, 0, 0, 0)';
        if (typeof sanity !== 'undefined') sanity = Math.min(100, sanity + 35);
        if (typeof updateSanityUI === 'function') updateSanityUI();
        if (typeof playBeep === 'function') playBeep(660, 0.3, 0.2);
        if (typeof showToast === 'function') showToast(`队友 [${msg.byUser || '探索者'}] 用杏仁水和绷带救起了你！`);
      } else {
        const rec = window.mpState.remotePlayers.get(msg.targetPeerId);
        if (rec) rec.state.isDowned = false;
      }
    }
  }
  window.isCurrentRoomAuthority = function () {
    if (!window.mpState || window.mpState.mode === 'solo' || !window.mpState.peer) return true;
    const hostPeerId = 'BR3D_' + window.mpState.roomCode;
    if (window.mpState.peer.id === hostPeerId) return true;
    if (window._hostRelayPeer && !window._hostRelayPeer.destroyed) return true;
    if (window._isJoinedGuest && window.mpState.connections.size !== 0) return false;
    if (window.mpState.connections.has(hostPeerId)) return false;
    const aliveIds = [window.mpState.peer.id, ...Array.from(window.mpState.connections.keys())]
      .filter(id => id && !String(id).startsWith('BR3D_REQ_'))
      .sort();
    return aliveIds[0] === window.mpState.peer.id;
  };


  window.broadcastWorldEvent = function (event, payload) {
    if (window.mpState.mode === 'solo') return;
    broadcastToClients({ type: 'WORLD_EVENT', event, ...payload });
  };


  // 9. 每帧同步更新
  let syncAccum = 0;
  let autoSaveAccum = 0;

  window.updateMultiplayerTick = function (dt) {
    autoSaveAccum += dt;
    if (autoSaveAccum >= 5.0) {
      autoSaveAccum = 0;
      window.savePersonalData();
    }

    if (window.mpState.isDowned && !window.mpState.isDeadSpectating) {
      camera.position.y = 0.45;
      camera.rotation.z = 0.28;
      const dangerEl = document.getElementById('danger-vignette');
      if (dangerEl) {
        const pulse = 0.55 + Math.sin(performance.now() * 0.008) * 0.35;
        dangerEl.style.boxShadow = `inset 0 0 110px rgba(220, 0, 0, ${pulse})`;
      }

      if (window.mpState.mode !== 'solo') {
        window.mpState.downedTimer = Math.max(0, window.mpState.downedTimer - dt);
        if (window.mpState.downedTimer <= 0) {
          window.mpState.isDeadSpectating = true;
          if (typeof showToast === 'function') {
            showToast('救援超时，你已进入灵魂观战状态（等待队友存活或结算）');
          }
          checkAllTeamWiped();
        }
      }
    }

    if (window.mpState.mode === 'solo') return;

    syncAccum += dt;
    if (syncAccum >= 0.05) {
      const hIdx = typeof activeHandIndex !== 'undefined' ? activeHandIndex : 1;
      const curHeld = (typeof playerGear !== 'undefined' && playerGear.hands) ? playerGear.hands[hIdx] : null;
      const phys = window.playerMovePhys || {};

      const myState = {
        username: window.accountState.username || defaultGuestName,
        x: camera.position.x,
        y: Math.max(0, phys.verticalOffset || 0),
        z: camera.position.z,
        yaw: typeof yaw !== 'undefined' ? yaw : 0,
        flashlightOn: typeof flashlightOn !== 'undefined' ? flashlightOn : false,
        isTransformed: typeof window.entityAssimilation !== 'undefined' ? window.entityAssimilation.isTransformed : false,
        isCrouching: !!phys.isCrouching,
        isSliding: !!phys.isSliding,
              heldItemId: (window.fpPickupAnim && window.fpPickupAnim.active) ? '' : (curHeld ? curHeld.id : ''),
        isPickingUp: !!(window.fpPickupAnim && window.fpPickupAnim.active),
        isDrawing: !!(window.fpDrawAnim && window.fpDrawAnim.active),
        isAttacking: !!(window.fpMeleeAnim && window.fpMeleeAnim.active && window.fpMeleeAnim.comboStep !== 3),
        attackStep: (window.fpMeleeAnim && window.fpMeleeAnim.comboStep) || 1,
        isDowned: window.mpState.isDowned,
        downedTimer: window.mpState.downedTimer
      };

      broadcastToClients({ type: 'PLAYER_SYNC', state: myState });

         const isRoomAuthority = (typeof window.isCurrentRoomAuthority === 'function')
        ? window.isCurrentRoomAuthority()
        : ([window.mpState.peer?.id || '', ...Array.from(window.mpState.connections.keys())].sort()[0] === (window.mpState.peer?.id || ''));
      if (isRoomAuthority && typeof entityGroup !== 'undefined') {
        broadcastToClients({
          type: 'ENTITY_SYNC',
          visible: entityGroup.visible,
          pos: { x: entityGroup.position.x, z: entityGroup.position.z },
          rotY: entityGroup.rotation.y
        });
      }
    }

    window.hoveredDownedTeammate = null;
    for (const rec of window.mpState.remotePlayers.values()) {
      const s = rec.state;
      const prevX = rec.mesh.position.x;
      const prevZ = rec.mesh.position.z;
      rec.mesh.position.x += (s.x - prevX) * 0.35;
      rec.mesh.position.z += (s.z - prevZ) * 0.35;
      rec.mesh.rotation.y = s.yaw;

      const moveDist = Math.hypot(rec.mesh.position.x - prevX, rec.mesh.position.z - prevZ);
      const isWalk = Math.max(moveDist, 0.006) === moveDist;

      rec.humanGroup.visible = !s.isTransformed;
      rec.bacteriaGroup.visible = !!s.isTransformed;
      rec.spotLight.intensity = s.flashlightOn ? 4.2 : 0;

      const wantItem = s.heldItemId || '';
      if (rec.renderedHeldId !== wantItem && rec.heldMount) {
        rec.renderedHeldId = wantItem;
        while (rec.heldMount.children.length !== 0) rec.heldMount.remove(rec.heldMount.children[0]);
        if (wantItem) {
          let itemMesh = null;
          if (wantItem === 'flashlight') {
            itemMesh = new THREE.Mesh(
              new THREE.CylinderGeometry(0.028, 0.025, 0.22, 10),
              new THREE.MeshStandardMaterial({ color: 0x22262c, metalness: 0.8 })
            );
            itemMesh.rotation.x = Math.PI / 2;
          } else if (window.PropModels && typeof window.PropModels.createDropItemModel === 'function') {
            itemMesh = window.PropModels.createDropItemModel(wantItem);
            if (wantItem === 'serrated_blade' || wantItem === 'crowbar') {
              itemMesh.rotation.set(0, Math.PI / 2, Math.PI / 2 - 0.2);
              itemMesh.position.set(0, 0.24, -0.06);
            }
          }
          if (itemMesh) rec.heldMount.add(itemMesh);
        }
      }
      if (rec.armR) {
        if (s.isAttacking) {
          const swingWave = Math.sin(performance.now() * 0.024);
          rec.armR.rotation.x = s.attackStep === 2 ? (-0.4 + swingWave * 0.9) : (0.5 + swingWave * 1.15);
          rec.armR.rotation.z = s.attackStep === 2 ? (swingWave * 0.85) : 0;
        } else if (s.isPickingUp) {
          rec.armR.rotation.x += (0.85 - rec.armR.rotation.x) * 0.35;
          rec.armR.rotation.z += (-0.18 - rec.armR.rotation.z) * 0.35;
        } else if (s.isDrawing) {
          rec.armR.rotation.x += (-0.45 - rec.armR.rotation.x) * 0.35;
          rec.armR.rotation.z += (0.15 - rec.armR.rotation.z) * 0.35;
        } else {
          rec.armR.rotation.x += (0 - rec.armR.rotation.x) * 0.25;
          rec.armR.rotation.z += (0 - rec.armR.rotation.z) * 0.25;
        }
      }


      if (s.isDowned) {
        rec.mesh.position.y = 0.25;
        rec.mesh.rotation.z = Math.PI / 2;
        const dist = Math.hypot(camera.position.x - rec.mesh.position.x, camera.position.z - rec.mesh.position.z);
        if (!window.mpState.isDowned && Math.min(dist, 2.6) === dist) {
          window.hoveredDownedTeammate = rec;
        }
      } else {
        rec.mesh.position.y += ((s.y || 0) - rec.mesh.position.y) * 0.45;
        rec.mesh.rotation.z = 0;

        if (s.isSliding) {
          rec.upperBody.position.y = 0.48;
          rec.upperBody.rotation.x = -0.35;
          rec.thighL.position.y = 0.48;
          rec.thighL.rotation.x = 1.35;
          rec.shinL.rotation.x = -0.2;
          rec.thighR.position.y = 0.48;
          rec.thighR.rotation.x = -0.85;
          rec.shinR.rotation.x = -1.2;
          rec.nameSprite.position.y = 1.45;
        } else if (s.isCrouching) {
          const stride = isWalk ? Math.sin(performance.now() * 0.014) * 0.42 : 0;
          rec.upperBody.position.y = 0.48;
          rec.upperBody.rotation.x = -0.14;
          // 左腿屈膝 + 左右交替摆腿
          rec.thighL.position.set(-0.13, 0.48, 0);
          rec.thighL.rotation.x = -0.62 + stride;
          rec.shinL.rotation.x = 1.15 - Math.max(0, stride) * 0.45;
          // 右腿屈膝 + 反向左右交替摆腿
          rec.thighR.position.set(0.13, 0.48, 0);
          rec.thighR.rotation.x = -0.62 - stride;
          rec.shinR.rotation.x = 1.15 - Math.max(0, -stride) * 0.45;
          rec.nameSprite.position.y = 1.78;
        } else {

          const legSwing = isWalk ? Math.sin(performance.now() * 0.016) * 0.55 : 0;
          rec.upperBody.position.y = 0.74;
          rec.upperBody.rotation.x = 0;
          rec.thighL.position.set(-0.13, 0.74, 0);
          rec.thighL.rotation.x = legSwing;
          rec.shinL.rotation.x = legSwing !== 0 && Math.max(legSwing, 0) === legSwing ? -legSwing * 0.35 : 0;
          rec.thighR.position.set(0.13, 0.74, 0);
          rec.thighR.rotation.x = -legSwing;
          rec.shinR.rotation.x = legSwing !== 0 && Math.min(legSwing, 0) === legSwing ? legSwing * 0.35 : 0;
          rec.nameSprite.position.y = 2.15;
        }
      }
    }

  };

  function isInStartLobby() {
    const startScreen = document.getElementById('start-screen');
    const isStartOpen = startScreen && window.getComputedStyle(startScreen).display !== 'none';
    const playing = typeof isPlaying !== 'undefined' ? !!isPlaying : false;
    return isStartOpen && !playing;
  }

     function updateRoomHudBadge() {
    const oldBadge = document.getElementById('mp-room-badge');
    if (oldBadge) oldBadge.style.display = 'none';

    const pauseBox = document.getElementById('pause-room-code-box');
    const pauseText = document.getElementById('pause-room-code-text');
    if (!pauseBox || !pauseText) return;

    if (window.activeSaveSlotId === 'PUBLIC_WORLD_01' || window.mpState.mode === 'solo' || !window.mpState.roomCode) {
      pauseBox.style.display = 'none';
    } else {
      const count = window.mpState.remotePlayers.size + 1;
      pauseBox.style.display = 'block';
      pauseText.innerText = `${window.mpState.roomCode} (${count}人)`;
      pauseBox.onclick = () => {
        if (window.mpState.roomCode && navigator.clipboard) {
          navigator.clipboard.writeText(window.mpState.roomCode);
          if (typeof showToast === 'function') showToast(`已复制房间码：${window.mpState.roomCode}`);
        }
      };
    }
  }

  function updateAccountHudBadge() {
    let bar = document.getElementById('mp-account-bar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'mp-account-bar';
      bar.style.cssText = 'position:fixed; top:14px; left:14px; display:flex; align-items:center; gap:8px; background:rgba(18,16,10,0.9); border:1.5px solid #8ca868; color:#e8f5d8; padding:6px 12px; border-radius:4px; font-size:12px; font-weight:bold; z-index:90;';
      document.body.appendChild(bar);
    }
    if (!window.accountState.loggedIn) {
      bar.innerHTML = `
        <span style="color:#b8c2a8;">👤 ${window.accountState.username}</span>
        <button id="btn-open-auth" style="background:#3d522d; color:#fff; border:1px solid #8ca868; padding:3px 9px; border-radius:3px; cursor:pointer;">登录账号</button>
      `;
      bar.querySelector('#btn-open-auth').onclick = showAuthModal;
    } else {
      bar.innerHTML = `
        <span style="color:#ffd954;">🆔 ${window.accountState.username}</span>
        <button id="btn-account-logout" style="background:#4a2323; color:#ffcccc; border:1px solid #a84242; padding:3px 9px; border-radius:3px; cursor:pointer;">退出登录</button>
      `;
      bar.querySelector('#btn-account-logout').onclick = window.logoutAccount;
    }
  }

    function findStartGameButton() {
    const candidates = Array.from(document.querySelectorAll('button'));
    return candidates.find(b =>
      b.id !== 'mp-lobby-friend-btn' &&
      /开始游戏|单人探索|Start Game|Play/i.test((b.innerText || '').trim())
    ) || null;
  }
  function ensureStartMenuFriendButton() {
    let accBtn = document.getElementById('mp-lobby-account-btn');
    let btn = document.getElementById('mp-lobby-friend-btn');
    const startBtn = findStartGameButton();

    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'mp-lobby-friend-btn';
      btn.onclick = () => {
        if (!window.accountState.loggedIn) {
          if (typeof showToast === 'function') showToast('请先登录账号后再使用好友功能！');
          showAuthModal();
          return;
        }
        toggleFriendDrawer();
      };

      if (startBtn && startBtn.parentElement) {
        btn.className = startBtn.className;
        const cs = window.getComputedStyle(startBtn);
        btn.style.width = cs.width !== '0px' ? cs.width : '100%';
        btn.style.minHeight = cs.height !== '0px' ? cs.height : '';
        btn.style.marginTop = cs.marginTop && cs.marginTop !== '0px' ? cs.marginTop : '10px';
        btn.style.boxSizing = 'border-box';
        startBtn.insertAdjacentElement('afterend', btn);
      } else {
        btn.style.cssText = 'display:block; width:220px; margin:10px auto 0; background:#1f241b; color:#f0edd8; border:2px solid #5c7349; padding:12px 20px; font-family:inherit; font-size:16px; font-weight:bold; border-radius:4px; cursor:pointer;';
        document.body.appendChild(btn);
      }
    }

    if (!accBtn) {
      accBtn = document.createElement('button');
      accBtn.id = 'mp-lobby-account-btn';
      accBtn.onclick = () => {
        if (typeof window.showAccountCenterModal === 'function') {
          window.showAccountCenterModal();
        } else {
          showAuthModal();
        }
      };
      accBtn.style.cssText = 'display:block; background:#141812; color:#ffd954; border:2px solid #8ca868; padding:8px 14px; font-family:inherit; font-size:13.5px; font-weight:bold; border-radius:4px; cursor:pointer; box-sizing:border-box; margin-bottom:6px;';
      btn.insertAdjacentElement('beforebegin', accBtn);
    }

    updateStartMenuFriendBtn();
  }

  function updateStartMenuFriendBtn() {
    const btn = document.getElementById('mp-lobby-friend-btn');
    if (!btn) return;
    const reqCount = window.accountState.pendingRequests.length;
    const onlineCount = Array.from(window.accountState.friendOnlineMap.values()).filter(v => v.online).length;
    const badgeTxt = reqCount > 0 ? ` [📩${reqCount}新申请]` : (window.accountState.loggedIn ? ` (${onlineCount}/${window.accountState.friends.length})` : '');
    btn.innerText = `👥 好友${badgeTxt}`;
  }

   window.showAuthModal = function () {
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    let modal = document.getElementById('mp-auth-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'mp-auth-modal';
      modal.style.cssText = 'position:fixed; inset:0; background:rgba(8,10,8,0.88); z-index:9998; display:flex; align-items:center; justify-content:center; padding:20px;';
      modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
      document.body.appendChild(modal);
    }

    const lastUser = localStorage.getItem(LAST_ACCOUNT_KEY) || '';
    let savedCred = null;
    try { savedCred = JSON.parse(localStorage.getItem(AUTO_LOGIN_KEY) || 'null'); } catch (e) {}

    modal.innerHTML = `
      <div style="background:#1c1f18; border:2px solid #d4be6a; border-radius:6px; padding:24px; width:100%; max-width:360px; color:#f0e6c8; box-shadow:0 10px 30px rgba(0,0,0,0.85);">
        <h3 style="margin:0 0 8px 0; color:#ffd954; text-align:center; letter-spacing:2px;">🪪 探索者账号登录</h3>
        <p style="margin:0 0 14px 0; font-size:12px; color:#b8b094; text-align:center;">输入名称（作为游戏内显示 ID）与密码登录或注册</p>
        <div style="display:flex; flex-direction:column; gap:10px;">
          <input id="mp-auth-user" type="text" maxlength="16" placeholder="玩家名称 / 游戏 ID" value="${savedCred?.u || lastUser}"
            style="background:#11140f; color:#ffd954; border:1.5px solid #5c7349; padding:9px 10px; border-radius:4px; font-family:inherit; font-size:14px;">
          <input id="mp-auth-pass" type="password" maxlength="24" placeholder="账号密码" value="${savedCred?.p || ''}"
            style="background:#11140f; color:#fff; border:1.5px solid #5c7349; padding:9px 10px; border-radius:4px; font-family:inherit; font-size:14px;">
          <label style="display:flex; align-items:center; gap:6px; font-size:12px; color:#b8c2a8; cursor:pointer; user-select:none;">
            <input id="mp-auto-login-chk" type="checkbox" ${savedCred ? 'checked' : ''} style="accent-color:#8ca868; cursor:pointer;">
            <span>下次自动登录此账号</span>
          </label>
          <div id="mp-auth-msg" style="font-size:12px; color:#ff7777; min-height:18px; text-align:center;"></div>
          <div style="display:flex; gap:8px;">
            <button id="mp-btn-login" style="flex:1; background:#3d522d; color:#e8f5d8; border:1.5px solid #8ca868; padding:9px; font-weight:bold; border-radius:4px; cursor:pointer;">▶ 登录</button>
            <button id="mp-btn-reg" style="flex:1; background:#3b3318; color:#ffd954; border:1.5px solid #d4be6a; padding:9px; font-weight:bold; border-radius:4px; cursor:pointer;">✨ 注册账号</button>
          </div>
         <button id="mp-btn-cancel" style="width:100%; background:#282b24; color:#ccc; border:1px solid #555; padding:8px; font-weight:bold; border-radius:4px; cursor:pointer; margin-top:2px;">✖ 取消</button>
        </div>
      </div>
    `;
    modal.style.display = 'flex';

    const userIn  = modal.querySelector('#mp-auth-user');
    const passIn  = modal.querySelector('#mp-auth-pass');
    const autoChk = modal.querySelector('#mp-auto-login-chk');
    const msgEl   = modal.querySelector('#mp-auth-msg');

    const handleAuth = (isReg) => {
      const uVal = userIn.value;
      const pVal = passIn.value;
      const res = window.loginOrRegisterAccount(uVal, pVal, isReg);
      if (res.ok) {
        if (autoChk && autoChk.checked) {
          localStorage.setItem(AUTO_LOGIN_KEY, JSON.stringify({ u: uVal.trim(), p: pVal.trim() }));
        } else {
          localStorage.removeItem(AUTO_LOGIN_KEY);
        }
        modal.style.display = 'none';
        if (typeof showToast === 'function') showToast(res.msg);
      } else {
        msgEl.innerText = res.msg;
        // 密码错误或校验失败时清空密码框并自动聚焦
        passIn.value = '';
        passIn.focus();
      }
    };

    modal.querySelector('#mp-btn-login').onclick  = () => handleAuth(false);
    modal.querySelector('#mp-btn-reg').onclick    = () => handleAuth(true);
    modal.querySelector('#mp-btn-cancel').onclick = () => { modal.style.display = 'none'; };

    // 若已保存自动登录凭据且当前未处于刚退出状态，延迟 150ms 自动完成登录
    if (savedCred && savedCred.u && savedCred.p && !window.accountState.loggedIn) {
      msgEl.style.color = '#ffd954';
      msgEl.innerText = `正在自动登录 [${savedCred.u}] ...`;
      setTimeout(() => {
        if (modal.style.display !== 'none') handleAuth(false);
      }, 150);
    }
  };

  
  function toggleFriendDrawer() {
    let drawer = document.getElementById('mp-friend-drawer');
    if (!drawer) {
      drawer = document.createElement('div');
      drawer.id = 'mp-friend-drawer';
      drawer.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); width:340px; max-width:92vw; background:rgba(20,24,18,0.98); border:2px solid #4d7c8a; border-radius:6px; padding:14px; color:#e8f5d8; z-index:9995; box-shadow:0 10px 32px rgba(0,0,0,0.9); display:none;';
      document.body.appendChild(drawer);
    }
    if (drawer.style.display === 'block') {
      drawer.style.display = 'none';
      return;
    }
    drawer.style.display = 'block';
    renderFriendListUI();
    window.refreshAllFriendsStatus();
  }

  function renderFriendListUI() {
    updateAccountHudBadge();
    updateStartMenuFriendBtn();
    const drawer = document.getElementById('mp-friend-drawer');
    if (!drawer) return;

    const reqHtml = window.accountState.pendingRequests.length === 0
      ? ''
      : `<div style="background:#262216; border:1px solid #d4be6a; border-radius:4px; padding:6px 8px; margin-bottom:8px;">
          <div style="font-size:11.5px; color:#ffd954; font-weight:bold; margin-bottom:4px;">📩 待同意的好友申请：</div>
          ${window.accountState.pendingRequests.map(reqId => `
            <div style="display:flex; justify-content:space-between; align-items:center; padding:3px 0; font-size:12px;">
              <span><strong>${reqId}</strong> 请求加你为好友</span>
              <div style="display:flex; gap:4px;">
                <button onclick="window.acceptFriendRequest('${reqId}')" style="background:#2b593c; color:#d8ffe6; border:1px solid #66cc88; padding:2px 7px; border-radius:3px; cursor:pointer;">同意</button>
                <button onclick="window.rejectFriendRequest('${reqId}')" style="background:#4a2323; color:#ffaaaa; border:1px solid #8a3a3a; padding:2px 7px; border-radius:3px; cursor:pointer;">拒绝</button>
              </div>
            </div>
          `).join('')}
        </div>`;

    const friendsHtml = window.accountState.friends.length === 0
      ? '<div style="color:#88927c; font-size:12px; text-align:center; padding:16px 0;">暂无已同意的好友，输入对方 ID 发送申请吧！</div>'
      : window.accountState.friends.map(fid => {
          const st = window.accountState.friendOnlineMap.get(fid) || { online: false, roomCode: '' };
          const dotColor = st.online ? '#52ff7f' : '#777777';
          const statusLabel = st.online ? (st.roomCode ? `在线 · 房间[${st.roomCode}]` : '在线') : '离线';
          const joinBtn = (st.online && st.roomCode && st.roomCode !== window.mpState.roomCode)
            ? `<button onclick="window.joinMultiplayerRoom('${st.roomCode}')" style="background:#3d522d; color:#fff; border:1px solid #8ca868; padding:2px 6px; font-size:11px; border-radius:3px; cursor:pointer;">加入</button>`
            : '';
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; background:#161a14; border:1px solid #333b2e; padding:6px 8px; border-radius:4px; margin-bottom:6px;">
              <div>
                <div style="font-size:13px; font-weight:bold; color:#ffd954;">
                  <span style="display:inline-block; width:8px; height:8px; border-radius:50%; background:${dotColor}; margin-right:5px;"></span>${fid}
                </div>
                <div style="font-size:11px; color:${st.online ? '#9ce673' : '#888'};">${statusLabel}</div>
              </div>
              <div style="display:flex; gap:4px;">
                ${joinBtn}
                <button onclick="window.removeFriendById('${fid}')" style="background:#4a2323; color:#ffaaaa; border:1px solid #8a3a3a; padding:2px 6px; font-size:11px; border-radius:3px; cursor:pointer;">删除</button>
              </div>
            </div>
          `;
        }).join('');

    drawer.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #3a4032; padding-bottom:6px; margin-bottom:8px;">
        <strong style="color:#99ebff; font-size:13px;">👥 好友中心 (我的ID: ${window.accountState.username})</strong>
        <button id="mp-friend-close" style="background:none; border:none; color:#aaa; font-size:15px; cursor:pointer;">✖</button>
      </div>
      <div style="display:flex; gap:5px; margin-bottom:6px;">
        <input id="mp-friend-search" type="text" placeholder="搜索玩家名称(ID)发送申请..."
          style="flex:1; background:#11140f; color:#fff; border:1px solid #4d7c8a; padding:6px 8px; border-radius:3px; font-size:12px;">
        <button id="mp-friend-add-btn" style="background:#2b593c; color:#d8ffe6; border:1px solid #66cc88; padding:6px 10px; border-radius:3px; font-size:12px; font-weight:bold; cursor:pointer;">发送申请</button>
      </div>
      <div id="mp-friend-tip" style="font-size:11px; color:#ffd954; min-height:14px; margin-bottom:6px;"></div>
      ${reqHtml}
      <div style="max-height:210px; overflow-y:auto;">${friendsHtml}</div>
    `;

    drawer.querySelector('#mp-friend-close').onclick = () => { drawer.style.display = 'none'; };
    const searchIn = drawer.querySelector('#mp-friend-search');
    const tipEl = drawer.querySelector('#mp-friend-tip');
    drawer.querySelector('#mp-friend-add-btn').onclick = () => {
      tipEl.style.color = '#ffd954';
      tipEl.innerText = '正在发送好友申请...';
      window.sendFriendRequestById(searchIn.value, (ok, msg) => {
        tipEl.style.color = ok ? '#9ce673' : '#ff7777';
        tipEl.innerText = msg;
        if (ok) searchIn.value = '';
      });
    };
  }

   function showWipeOverlay(isSolo) {
    if (window.mpState.wipeModalShown) return;
    window.mpState.wipeModalShown = true;
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }

    const isHardcore = !!(window.worldRules && window.worldRules.hardcoreMode);
    if (typeof endGame === 'function') {
      endGame(false, isHardcore);
    }
  }

      // 编码/解码跨设备账号码（支持中文昵称与完整进度）
  function encodeAccountCode(payloadObj) {
    const jsonStr = JSON.stringify(payloadObj);
    const bytes = new TextEncoder().encode(jsonStr);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return 'BR3D_ACC_' + btoa(bin);
  }

  function decodeAccountCode(rawCode) {
    const clean = String(rawCode || '').trim();
    if (!clean.startsWith('BR3D_ACC_')) throw new Error('账号码格式不正确，必须以 BR3D_ACC_ 开头');
    const bin = atob(clean.slice(9));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }

  window.showAccountCenterModal = function () {
    if (document.exitPointerLock) { try { document.exitPointerLock(); } catch (e) {} }
    let modal = document.getElementById('mp-account-center-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'mp-account-center-modal';
      modal.style.cssText = 'position:fixed; inset:0; background:rgba(8,10,8,0.88); z-index:9997; display:flex; align-items:center; justify-content:center; padding:16px;';
      modal.onclick = (e) => { if (e.target === modal) modal.style.display = 'none'; };
      document.body.appendChild(modal);
    }

    const isLogged = window.accountState.loggedIn;
    const curUser = window.accountState.username;

    modal.innerHTML = `
      <div style="background:#1c1f18; border:2px solid #d4be6a; border-radius:6px; padding:20px; width:100%; max-width:410px; color:#f0e6c8; box-shadow:0 12px 35px rgba(0,0,0,0.9);">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #444; padding-bottom:8px; margin-bottom:12px;">
          <strong style="color:#ffd954; font-size:15px;">🪪 账号管理与跨设备继承</strong>
          <button id="acc-center-close" style="background:none; border:none; color:#aaa; font-size:16px; cursor:pointer;">✖</button>
        </div>

        <div style="background:#141711; border:1px solid #4c593e; border-radius:4px; padding:10px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center;">
          <div>
            <div style="font-size:11px; color:#9aa38c;">当前身份状态</div>
            <div style="font-size:14px; font-weight:bold; color:${isLogged ? '#ffd954' : '#b8c2a8'};">
              ${isLogged ? `🆔 ${curUser}（正式账号）` : `👤 ${curUser}（游客模式）`}
            </div>
          </div>
          <button id="acc-switch-btn" style="background:#3d522d; color:#e8f5d8; border:1px solid #8ca868; padding:6px 12px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:12px;">
            ${isLogged ? '🔄 切换账号' : '▶ 登录 / 注册'}
          </button>
        </div>

        <div style="background:#242014; border:1px solid #a88f42; border-radius:4px; padding:9px 11px; margin-bottom:12px; font-size:12px; color:#f3e5ab; line-height:1.5;">
          💡 <strong>跨设备找回提示：</strong><br>
          1. 换手机/新电脑前，点击下方【导出账号码】保存代码即可一键恢复；<br>
          2. <strong>若忘记导出</strong>，只要让<strong>旧设备保持本网页在线</strong>，也可通过【连旧设备同步】输入账号 ID 直接点对点找回账号！
          ${typeof window.openCloudSyncModal === 'function' ? `<div style="margin-top:6px;"><button id="acc-p2p-recover-btn" style="background:#3b3318; color:#ffd954; border:1px solid #d4be6a; padding:4px 10px; border-radius:3px; cursor:pointer; font-size:11.5px; font-weight:bold;">📡 连旧设备在线找回账号</button></div>` : ''}
        </div>

        <div style="display:flex; flex-direction:column; gap:8px;">
          <button id="acc-export-btn" style="width:100%; background:#2b4759; color:#d8f3ff; border:1px solid #5da2c7; padding:9px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:13px;">
            📤 导出当前账号码（复制并转移到其他设备）
          </button>
          <textarea id="acc-code-area" rows="3" placeholder="在此粘贴从其他设备导出的 BR3D_ACC_... 账号码，或点击上方导出查看..."
            style="width:100%; box-sizing:border-box; background:#11140f; color:#9ce673; border:1px solid #5c7349; border-radius:4px; padding:8px; font-family:monospace; font-size:11.5px; resize:none;"></textarea>
          <button id="acc-import-btn" style="width:100%; background:#3b3318; color:#ffd954; border:1px solid #d4be6a; padding:9px; border-radius:4px; font-weight:bold; cursor:pointer; font-size:13px;">
            📥 导入账号码（恢复账号与背包进度）
          </button>
        </div>
        <div id="acc-center-msg" style="font-size:12px; min-height:16px; margin-top:8px; text-align:center;"></div>
      </div>
    `;
    modal.style.display = 'flex';

    const codeArea = modal.querySelector('#acc-code-area');
    const msgEl = modal.querySelector('#acc-center-msg');

    modal.querySelector('#acc-center-close').onclick = () => { modal.style.display = 'none'; };
     modal.querySelector('#acc-switch-btn').onclick = () => {
    modal.style.display = 'none';
    const prevUser = window.accountState.loggedIn ? window.accountState.username : null;
    const prevPass = prevUser ? (getAccountsDB()[prevUser]?.password || null) : null;
    if (isLogged) window.logoutAccount();
    showAuthModal();
    const authModal = document.getElementById('mp-auth-modal');
    const cancelBtn = authModal?.querySelector('#mp-btn-cancel');
    if (cancelBtn && prevUser && prevPass) {
      cancelBtn.style.display = 'block';
      cancelBtn.onclick = () => {
        window.loginOrRegisterAccount(prevUser, prevPass, false);
        authModal.style.display = 'none';
      };
    }
  };

    const p2pBtn = modal.querySelector('#acc-p2p-recover-btn');
    if (p2pBtn) {
      p2pBtn.onclick = () => {
        modal.style.display = 'none';
        window.openCloudSyncModal();
      };
    }

    // 导出账号码
       // 导出账号码（同步打包多槽位存档目录与精确坐标快照）
    modal.querySelector('#acc-export-btn').onclick = () => {
      if (!window.accountState.loggedIn) {
        msgEl.style.color = '#ff7777';
        msgEl.innerText = '⚠️ 游客模式无法导出账号码，请先点击上方【登录 / 注册】！';
        return;
      }
      if (typeof window.saveCurrentSlotPositionAndState === 'function') window.saveCurrentSlotPositionAndState();
      window.savePersonalData();
      const db = getAccountsDB();
      const rec = db[window.accountState.username];
      if (!rec) return;

      const slotStates = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('br3d_slot_state_v1_')) {
          slotStates[k] = localStorage.getItem(k);
        }
      }

      const codeStr = encodeAccountCode({
        v: 2,
        username: window.accountState.username,
        record: rec,
        lobbySlots: localStorage.getItem('br3d_lobby_save_slots_v1') || '[]',
        slotStates
      });
      codeArea.value = codeStr;
      codeArea.select();
      if (navigator.clipboard) navigator.clipboard.writeText(codeStr).catch(() => {});
      msgEl.style.color = '#9ce673';
      msgEl.innerText = `✅ 已生成并复制 [${window.accountState.username}] 的完整账号与位置存档码！`;
    };

    // 导入账号码（恢复账号、背包与所有存档精确坐标）
    modal.querySelector('#acc-import-btn').onclick = () => {
      try {
        const parsed = decodeAccountCode(codeArea.value);
        if (!parsed || !parsed.username || !parsed.record || !parsed.record.password) {
          throw new Error('账号码数据残缺，请检查是否完整复制！');
        }
        const db = getAccountsDB();
        db[parsed.username] = parsed.record;
        saveAccountsDB(db);

        if (parsed.lobbySlots) {
          localStorage.setItem('br3d_lobby_save_slots_v1', parsed.lobbySlots);
        }
        if (parsed.slotStates && typeof parsed.slotStates === 'object') {
          for (const [k, v] of Object.entries(parsed.slotStates)) {
            if (k.startsWith('br3d_slot_state_v1_') && typeof v === 'string') {
              localStorage.setItem(k, v);
            }
          }
        }

        const res = window.loginOrRegisterAccount(parsed.username, parsed.record.password, false);
        if (res.ok) {
          msgEl.style.color = '#9ce673';
          msgEl.innerText = `🎉 导入成功！已恢复账号 [${parsed.username}] 与所有位置存档！`;
          if (typeof showToast === 'function') showToast(`🎉 账号 [${parsed.username}] 及所有存档位置已恢复！`);
          setTimeout(() => { modal.style.display = 'none'; }, 1000);
        } else {
          msgEl.style.color = '#ff7777';
          msgEl.innerText = res.msg;
        }
      } catch (err) {
        msgEl.style.color = '#ff7777';
        msgEl.innerText = '❌ 导入失败：' + (err.message || '无效的账号码');
      }
    };
  };
   setInterval(() => {
    const inLobby = isInStartLobby();
    const accBar = document.getElementById('mp-account-bar');
    // 隐藏左上角重复的账号状态条，统一由下方的【🪪 账号】按钮管理
    if (accBar) accBar.style.display = 'none';

    const lobbyBtn = document.getElementById('mp-lobby-friend-btn');
    let accBtn = document.getElementById('mp-lobby-account-btn');
    const drawer = document.getElementById('mp-friend-drawer');

    // 若按钮尚未创建（例如 load 事件已提前结束），立即自动创建
    if (inLobby && (!lobbyBtn || !accBtn)) {
      ensureStartMenuFriendButton();
      accBtn = document.getElementById('mp-lobby-account-btn');
    }

    if (lobbyBtn) {
      lobbyBtn.style.display = inLobby ? '' : 'none';

      if (accBtn) {
        if (accBtn.nextElementSibling !== lobbyBtn && lobbyBtn.parentElement) {
          lobbyBtn.insertAdjacentElement('beforebegin', accBtn);
        }
        const fcs = window.getComputedStyle(lobbyBtn);
        if (fcs.width && fcs.width !== '0px') accBtn.style.width = fcs.width;
        accBtn.style.marginLeft = fcs.marginLeft;
        accBtn.style.marginTop = fcs.marginTop;
        accBtn.innerText = window.accountState.loggedIn
          ? `🪪 账号 (${window.accountState.username})`
          : '🪪 账号 (游客/导入)';
        accBtn.style.display = inLobby ? 'block' : 'none';
      }
    }

    if (!inLobby && drawer) drawer.style.display = 'none';
    updateRoomHudBadge();
  }, 200);

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', () => {
      updateAccountHudBadge();
      ensureStartMenuFriendButton();
    });
  } else {
    updateAccountHudBadge();
    ensureStartMenuFriendButton();
  }
})();
