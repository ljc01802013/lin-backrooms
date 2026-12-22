/* =====================================================================
   【模块三补充：全局暂停菜单、画质切换与大厅返回控制】
   ===================================================================== */
let isMenuOpen = false;

// 切换菜单显示/隐藏，并在打开时释放鼠标锁定以便点击按钮
function togglePauseMenu() {
  const menu = document.getElementById('pause-menu');
  isMenuOpen = !isMenuOpen;
  menu.style.display = isMenuOpen ? 'flex' : 'none';
  if (isMenuOpen && document.pointerLockElement) {
    document.exitPointerLock();
  }
}

// 动态调整 WebGL 渲染像素比以切换画质
function changeQuality(ratio) {
  if (window.gameRenderer) {
    window.gameRenderer.setPixelRatio(parseFloat(ratio));
    window.gameRenderer.setSize(window.innerWidth, window.innerHeight);
  }
}

// 重载页面以彻底重置关卡并回到大厅界面
function returnToLobby() {
  location.reload();
}

// 监听键盘 Q 键触发菜单开关
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyQ') {
    togglePauseMenu();
  }
});