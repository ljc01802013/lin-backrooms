(function () {
  if (window.__backroomsCommsMobileLoaded) return;
  window.__backroomsCommsMobileLoaded = true;

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    #mobile-top-menu-btn {
      position: fixed; top: 12px; left: 50%; transform: translateX(-50%);
      background: rgba(18, 16, 10, 0.85); color: #ffe885; border: 1.5px solid #8a7d3b;
      padding: 6px 16px; border-radius: 4px; font-family: "Courier New", monospace;
      font-size: 13px; font-weight: bold; z-index: 60; cursor: pointer; display: none;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.7);
    }
    #mobile-top-menu-btn:active { background: #3b351c; }

    #comms-hud-box {
      position: fixed; top: 76px; left: 14px; width: 270px; max-width: 72vw;
      z-index: 55; font-family: "Courier New", monospace; display: none;
      transition: opacity 0.4s ease;
    }
    #comms-toolbar {
      display: flex; gap: 6px; margin-bottom: 6px;
    }
    .comms-btn {
      background: rgba(18, 22, 16, 0.88); color: #e8f5d8; border: 1px solid #5c7349;
      padding: 4px 10px; border-radius: 3px; font-size: 12px; font-weight: bold; cursor: pointer;
    }
    .comms-btn.mic-on {
      background: #234d32; border-color: #52ff7f; color: #9ce673;
      box-shadow: 0 0 8px rgba(82, 255, 127, 0.4);
    }
    #comms-log {
      max-height: 115px; overflow-y: auto; background: rgba(10, 12, 9, 0.65);
      border-left: 2px solid #8a7d3b; padding: 5px 8px; border-radius: 0 4px 4px 0;
      font-size: 12px; line-height: 1.45; color: #f0edd8; pointer-events: none;
    }
    #comms-input-row {
      display: none; gap: 4px; margin-top: 6px;
    }
    #comms-input {
      flex: 1; background: rgba(12, 14, 10, 0.95); color: #ffe885;
      border: 1.5px solid #d4be6a; padding: 6px 8px; border-radius: 3px;
      font-family: inherit; font-size: 12px; outline: none;
    }
    #comms-send-btn {
      background: #3d522d; color: #fff; border: 1px solid #8ca868;
      padding: 6px 10px; border-radius: 3px; font-size: 12px; font-weight: bold; cursor: pointer;
    }
  `;
  document.head.appendChild(styleEl);

  let localAudioStream = null;
  let micEnabled = false;
  const activeVoiceCalls = new Map();
  let fadeTimer = null;

  function buildCommsAndMenuUI() {
    if (!document.body) { requestAnimationFrame(buildCommsAndMenuUI); return; }

    // 1. 移动端顶部菜单按钮（解决手机/平板没有 Q 键的问题）
    const menuBtn = document.createElement('button');
    menuBtn.id = 'mobile-top-menu-btn';
    menuBtn.innerText = '⚙️ 菜单';
    menuBtn.onclick = (e) => {
      e.stopPropagation();
      if (typeof togglePauseMenu === 'function') togglePauseMenu();
    };
    document.body.appendChild(menuBtn);

    // 2. 局内聊天与语音面板
    const box = document.createElement('div');
    box.id = 'comms-hud-box';
    box.innerHTML = `
      <div id="comms-toolbar">
        <button id="btn-toggle-chat" class="comms-btn">💬 聊天 (T)</button>
        <button id="btn-toggle-mic" class="comms-btn">🎙️ 语音: 关</button>
      </div>
      <div id="comms-log"></div>
      <div id="comms-input-row">
        <input id="comms-input" type="text" maxlength="80" placeholder="输入无线电消息，回车发送...">
        <button id="comms-send-btn">发送</button>
      </div>
    `;
    document.body.appendChild(box);

    const chatBtn = document.getElementById('btn-toggle-chat');
    const micBtn = document.getElementById('btn-toggle-mic');
    const inputEl = document.getElementById('comms-input');
    const sendBtn = document.getElementById('comms-send-btn');

    chatBtn.onclick = (e) => { e.stopPropagation(); toggleChatInput(true); };
    micBtn.onclick = (e) => { e.stopPropagation(); toggleVoiceMic(); };
    sendBtn.onclick = (e) => { e.stopPropagation(); sendChatMessage(); };

    inputEl.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') sendChatMessage();
      if (e.key === 'Escape') toggleChatInput(false);
    });
  }

  function wakeCommsOpacity() {
    const box = document.getElementById('comms-hud-box');
    if (!box) return;
    box.style.opacity = '1';
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => {
      const row = document.getElementById('comms-input-row');
      if (!row || row.style.display === 'none') box.style.opacity = '0.45';
    }, 6000);
  }

  function appendChatLine(sender, text, isSystem = false) {
    const logEl = document.getElementById('comms-log');
    if (!logEl) return;
    const line = document.createElement('div');
    line.style.marginBottom = '3px';
    if (isSystem) {
      line.innerHTML = `<span style="color:#99ebff;">[无线电] ${text}</span>`;
    } else {
      line.innerHTML = `<strong style="color:#ffd954;">${sender}:</strong> <span>${text}</span>`;
    }
    logEl.appendChild(line);
    while (logEl.children.length > 18) logEl.removeChild(logEl.firstChild);
    logEl.scrollTop = logEl.scrollHeight;
    wakeCommsOpacity();
  }

  function toggleChatInput(forceOpen) {
    const row = document.getElementById('comms-input-row');
    const inputEl = document.getElementById('comms-input');
    if (!row || !inputEl) return;
    const willOpen = typeof forceOpen === 'boolean' ? forceOpen : row.style.display === 'none';
    if (willOpen) {
      row.style.display = 'flex';
      wakeCommsOpacity();
      if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
      setTimeout(() => inputEl.focus(), 30);
    } else {
      row.style.display = 'none';
      inputEl.blur();
      wakeCommsOpacity();
    }
  }

  function sendChatMessage() {
    const inputEl = document.getElementById('comms-input');
    if (!inputEl) return;
    const text = inputEl.value.trim();
    inputEl.value = '';
    toggleChatInput(false);
    if (!text) return;

    const myName = (window.accountState && window.accountState.username) || '探索者';
    appendChatLine(myName, text, false);
    if (typeof playBeep === 'function') playBeep(520, 0.05, 0.08);

    if (typeof window.broadcastToMesh === 'function' && window.mpState && window.mpState.mode !== 'solo') {
      window.broadcastToMesh({ type: 'CHAT_MSG', sender: myName, text });
    }
  }

  window.onReceiveChatMessage = function (senderId, msg) {
    const name = msg.sender || '队友';
    appendChatLine(name, msg.text || '', false);
    if (typeof playBeep === 'function') playBeep(620, 0.06, 0.09);
  };
  // 实时语音通话（WebRTC 音频直连）
  async function toggleVoiceMic() {
    const micBtn = document.getElementById('btn-toggle-mic');
    if (!micEnabled) {
      if (window.mpState && window.mpState.mode === 'solo') {
        appendChatLine('', '单人模式下无需开启语音，进入联机房间后可用！', true);
        return;
      }
      try {
        localAudioStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        micEnabled = true;
        if (micBtn) { micBtn.innerText = '🎙️ 语音: 开'; micBtn.classList.add('mic-on'); }
        appendChatLine('', '麦克风已接通全互联频道', true);
        if (typeof playBeep === 'function') playBeep(740, 0.08, 0.1);
        callAllConnectedPeers();
      } catch (err) {
        appendChatLine('', '无法获取麦克风权限，请检查浏览器设置', true);
      }
    } else {
      micEnabled = false;
      if (localAudioStream) {
        localAudioStream.getTracks().forEach(t => t.stop());
        localAudioStream = null;
      }
      for (const call of activeVoiceCalls.values()) {
        try { call.close(); } catch (e) {}
      }
      activeVoiceCalls.clear();
      if (micBtn) { micBtn.innerText = '🎙️ 语音: 关'; micBtn.classList.remove('mic-on'); }
      appendChatLine('', '已关闭麦克风', true);
    }
  }

  function attachRemoteAudioStream(peerId, stream) {
    let audioEl = document.getElementById('voice-audio-' + peerId);
    if (!audioEl) {
      audioEl = document.createElement('audio');
      audioEl.id = 'voice-audio-' + peerId;
      audioEl.autoplay = true;
      document.body.appendChild(audioEl);
    }
    audioEl.srcObject = stream;
    audioEl.play().catch(() => {});
  }

  function callAllConnectedPeers() {
    const peer = window.mpState && window.mpState.peer;
    if (!peer || !localAudioStream || !window.mpState.connections) return;
    for (const remoteId of window.mpState.connections.keys()) {
      if (!activeVoiceCalls.has(remoteId)) {
        const call = peer.call(remoteId, localAudioStream);
        if (call) {
          activeVoiceCalls.set(remoteId, call);
          call.on('stream', remoteStream => attachRemoteAudioStream(remoteId, remoteStream));
          call.on('close', () => activeVoiceCalls.delete(remoteId));
        }
      }
    }
  }

  // 自动接听队友打来的语音流 + 定时同步新加入成员的语音连接与按钮显隐
  setInterval(() => {
    const peer = window.mpState && window.mpState.peer;
    if (peer && !peer.__voiceCallHooked) {
      peer.__voiceCallHooked = true;
      peer.on('call', incomingCall => {
        incomingCall.answer(localAudioStream || undefined);
        activeVoiceCalls.set(incomingCall.peer, incomingCall);
        incomingCall.on('stream', remoteStream => attachRemoteAudioStream(incomingCall.peer, remoteStream));
        incomingCall.on('close', () => activeVoiceCalls.delete(incomingCall.peer));
      });
    }
    if (micEnabled) callAllConnectedPeers();

    const playing = typeof isPlaying !== 'undefined' && !!isPlaying;
    const menuBtn = document.getElementById('mobile-top-menu-btn');
    const commsBox = document.getElementById('comms-hud-box');
    if (menuBtn) menuBtn.style.display = playing ? 'block' : 'none';
    if (commsBox) commsBox.style.display = playing ? 'block' : 'none';
  }, 400);

  // PC 快捷键：按 T 或 Enter 打开聊天框
  window.addEventListener('keydown', (e) => {
    if (typeof isPlaying === 'undefined' || !isPlaying) return;
    if (typeof isReadingDoc !== 'undefined' && isReadingDoc) return;
    const inputEl = document.getElementById('comms-input');
    if (document.activeElement === inputEl) return;

    if (e.code === 'KeyT' || e.code === 'Enter') {
      e.preventDefault();
      toggleChatInput(true);
    }
  });

  buildCommsAndMenuUI();
})();
