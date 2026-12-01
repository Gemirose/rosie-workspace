// Emberwild (blog edition): touch controls for phones and tablets. A virtual
// joystick walks, tapping the world aims and swings, and four thumb buttons
// cover gather / use / eat. Everything is layered over the untouched game by
// driving its own input object, so mouse and keyboard play is unchanged.
// Only shown on touch devices. Held upright, the whole stage simply turns
// sideways — the game is always landscape, no nagging, and turning the
// phone to match is the natural thing to do.
(function initTouch() {
  const game = window.__emberwild;
  if (!game) { setTimeout(initTouch, 120); return; }
  if (!('ontouchstart' in window) && !navigator.maxTouchPoints) return;
  const input = game.input;
  const canvas = document.getElementById('game');

  const style = document.createElement('style');
  style.textContent = `
    #tcLayer { position: fixed; left: 0; top: 0; width: 100%; height: 100%;
      z-index: 10; pointer-events: none; }
    .tc { position: absolute; touch-action: none; user-select: none;
      -webkit-user-select: none; pointer-events: auto; }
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
  `;
  document.head.appendChild(style);

  const layer = document.createElement('div');
  layer.id = 'tcLayer';
  document.body.appendChild(layer);

  // Forced landscape: in a portrait viewport the canvas and the control
  // layer are both turned 90 degrees and sized to the swapped viewport, so
  // the game fills the screen sideways. `rotated` tells the coordinate
  // mapping below to translate screen taps into the turned frame.
  let rotated = false;
  function applyOrientation() {
    rotated = window.innerHeight > window.innerWidth;
    const els = [canvas, layer];
    for (const el of els) {
      if (rotated) {
        el.style.width = '100vh';
        el.style.height = '100vw';
        el.style.left = '50%';
        el.style.top = '50%';
        el.style.transform = 'translate(-50%, -50%) rotate(90deg)';
      } else {
        el.style.width = '';
        el.style.height = '';
        el.style.left = '';
        el.style.top = '';
        el.style.transform = '';
      }
    }
    layer.style.position = 'fixed';
  }
  window.addEventListener('resize', applyOrientation);
  window.addEventListener('orientationchange', applyOrientation);

  const joy = document.createElement('div');
  joy.id = 'joy'; joy.className = 'tc';
  joy.innerHTML = '<div id="joyKnob"></div>';
  layer.appendChild(joy);
  const knob = joy.firstChild;

  function makeBtn(id, label, title) {
    const b = document.createElement('div');
    b.id = id; b.className = 'tc tcBtn'; b.textContent = label; b.title = title;
    layer.appendChild(b);
    return b;
  }
  const btnAtk = makeBtn('btnAtk', '🪓', '攻击 / 砍树');
  const btnE = makeBtn('btnE', '✋', '采集');
  const btnF = makeBtn('btnF', '🔥', '使用 / 点火 / 睡觉');
  const btnB = makeBtn('btnB', '🍖', '吃东西');

  // Screen tap -> canvas coordinates. In the turned frame the canvas's x
  // runs down the screen and its y runs against the screen's x.
  function canvasPoint(t) {
    if (rotated) {
      return {
        x: (t.clientY / window.innerHeight) * canvas.width,
        y: ((window.innerWidth - t.clientX) / window.innerWidth) * canvas.height,
      };
    }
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
  // held it also aims the player the way they are walking. Screen deltas
  // are converted into the turned frame the same way taps are.
  let joyId = null;
  function joyVec(t) {
    const r = joy.getBoundingClientRect();
    let dx = t.clientX - (r.left + r.width / 2);
    let dy = t.clientY - (r.top + r.height / 2);
    if (rotated) { const s = dx; dx = dy; dy = -s; }
    const len = Math.hypot(dx, dy);
    const max = 59;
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

  applyOrientation();
})();
