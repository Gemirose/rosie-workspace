// Emberwild (blog edition): touch controls for phones and tablets. A virtual
// joystick walks, tapping the world aims and swings, and four thumb buttons
// cover gather / use / eat / build. Everything is layered over the untouched
// game by driving its own input object, so mouse and keyboard play is
// unchanged. Only shown on touch devices.
(function initTouch() {
  const game = window.__emberwild;
  if (!game) { setTimeout(initTouch, 120); return; }
  if (!('ontouchstart' in window) && !navigator.maxTouchPoints) return;
  const input = game.input;
  const canvas = document.getElementById('game');

  const style = document.createElement('style');
  style.textContent = `
    .tc { position: fixed; z-index: 10; touch-action: none; user-select: none; -webkit-user-select: none; }
    #joy { left: 18px; bottom: 86px; width: 118px; height: 118px; border-radius: 50%;
      background: rgba(10,16,10,0.35); border: 2px solid rgba(255,255,255,0.35); }
    #joyKnob { position: absolute; left: 50%; top: 50%; width: 52px; height: 52px; margin: -26px 0 0 -26px;
      border-radius: 50%; background: rgba(255,255,255,0.45); border: 2px solid rgba(255,255,255,0.6); }
    .tcBtn { width: 58px; height: 58px; border-radius: 50%; border: 2px solid rgba(255,255,255,0.4);
      background: rgba(10,16,10,0.45); color: #fff; font-size: 24px; display: flex;
      align-items: center; justify-content: center; }
    .tcBtn:active { background: rgba(255,170,40,0.55); }
    #btnAtk { right: 20px; bottom: 150px; width: 68px; height: 68px; font-size: 30px; }
    #btnE { right: 100px; bottom: 92px; }
    #btnF { right: 22px; bottom: 76px; }
    #btnB { right: 96px; bottom: 168px; }
    #rotateHint { left: 50%; top: 10px; transform: translateX(-50%); background: rgba(10,14,10,0.72);
      color: #ffe9b0; font: 600 14px system-ui, sans-serif; padding: 8px 16px; border-radius: 999px;
      display: none; white-space: nowrap; }
    @media (orientation: portrait) { #rotateHint { display: block; } }
  `;
  document.head.appendChild(style);

  const joy = document.createElement('div');
  joy.id = 'joy'; joy.className = 'tc';
  joy.innerHTML = '<div id="joyKnob"></div>';
  document.body.appendChild(joy);
  const knob = joy.firstChild;

  const hint = document.createElement('div');
  hint.id = 'rotateHint'; hint.className = 'tc';
  hint.textContent = '📱 把手机横过来玩，全屏更带劲';
  document.body.appendChild(hint);

  function makeBtn(id, label, title) {
    const b = document.createElement('div');
    b.id = id; b.className = 'tc tcBtn'; b.textContent = label; b.title = title;
    document.body.appendChild(b);
    return b;
  }
  const btnAtk = makeBtn('btnAtk', '🪓', '攻击 / 砍树');
  const btnE = makeBtn('btnE', '✋', '采集');
  const btnF = makeBtn('btnF', '🔥', '使用 / 点火 / 睡觉');
  const btnB = makeBtn('btnB', '🍖', '吃东西');

  // Tap on the world: aim there and swing (also taps the craft panel, starts
  // the game from the title, and places buildings — the game's own click).
  function canvasPoint(t) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((t.clientX - rect.left) / rect.width) * canvas.width,
      y: ((t.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener('touchstart', (ev) => {
    ev.preventDefault();
    const p = canvasPoint(ev.changedTouches[0]);
    input.mouseX = p.x; input.mouseY = p.y;
    input.mouseDown = true; input.clicked = true;
    input.clickedX = p.x; input.clickedY = p.y;
  }, { passive: false });
  canvas.addEventListener('touchmove', (ev) => {
    ev.preventDefault();
    const p = canvasPoint(ev.changedTouches[0]);
    input.mouseX = p.x; input.mouseY = p.y;
  }, { passive: false });
  canvas.addEventListener('touchend', (ev) => { ev.preventDefault(); input.mouseDown = false; }, { passive: false });

  // The joystick feeds the same key set the keyboard uses, and while it is
  // held it also aims the player the way they are walking.
  let joyId = null;
  function joyVec(t) {
    const r = joy.getBoundingClientRect();
    let dx = t.clientX - (r.left + r.width / 2);
    let dy = t.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    const max = r.width / 2;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    return { dx: dx / max, dy: dy / max };
  }
  function applyJoy(v) {
    const dead = 0.28;
    const set = (k, on) => { if (on) input.keys.add(k); else input.keys.delete(k); };
    set('a', v.dx < -dead); set('d', v.dx > dead);
    set('w', v.dy < -dead); set('s', v.dy > dead);
    if (Math.hypot(v.dx, v.dy) > dead) {
      const p = game.player;
      const sx = p.x - game.camera.x;
      const sy = p.y - game.camera.y;
      input.mouseX = sx + v.dx * 130;
      input.mouseY = sy + v.dy * 130;
    }
  }
  joy.addEventListener('touchstart', (ev) => {
    ev.preventDefault();
    const t = ev.changedTouches[0];
    joyId = t.identifier;
    applyJoy(joyVec(t));
  }, { passive: false });
  joy.addEventListener('touchmove', (ev) => {
    ev.preventDefault();
    for (const t of ev.changedTouches) if (t.identifier === joyId) applyJoy(joyVec(t));
  }, { passive: false });
  const joyEnd = (ev) => {
    for (const t of ev.changedTouches) {
      if (t.identifier === joyId) {
        joyId = null;
        knob.style.transform = '';
        applyJoy({ dx: 0, dy: 0 });
      }
    }
  };
  joy.addEventListener('touchend', joyEnd);
  joy.addEventListener('touchcancel', joyEnd);

  // Thumb buttons: a touch is a key press for as long as it lasts; the attack
  // button swings toward wherever the player currently faces.
  function bindKey(btn, key) {
    btn.addEventListener('touchstart', (ev) => { ev.preventDefault(); input.keys.add(key); }, { passive: false });
    const off = (ev) => { ev.preventDefault(); input.keys.delete(key); };
    btn.addEventListener('touchend', off);
    btn.addEventListener('touchcancel', off);
  }
  bindKey(btnE, 'e');
  bindKey(btnF, 'f');
  bindKey(btnB, 'b');
  btnAtk.addEventListener('touchstart', (ev) => {
    ev.preventDefault();
    const p = game.player;
    const sx = p.x - game.camera.x;
    const sy = p.y - game.camera.y;
    input.mouseX = sx + Math.cos(p.facing) * 90;
    input.mouseY = sy + Math.sin(p.facing) * 90;
    input.clicked = true;
    input.clickedX = input.mouseX;
    input.clickedY = input.mouseY;
    input.mouseDown = true;
  }, { passive: false });
  btnAtk.addEventListener('touchend', (ev) => { ev.preventDefault(); input.mouseDown = false; }, { passive: false });
})();
