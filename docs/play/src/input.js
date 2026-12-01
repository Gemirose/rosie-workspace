// Emberwild: keyboard and mouse input. The game reads this one object; the canvas
// translates screen pixels into world coordinates for aiming.
export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    clicked: false, // set for one frame when the left button goes down
    clickedX: 0,
    clickedY: 0,
    rightClicked: false,
    wheel: 0,
  };

  function canvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    const tag = (event.target && event.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(event.key)) {
      event.preventDefault();
    }
    input.keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  });
  window.addEventListener('keyup', (event) => {
    input.keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  });
  window.addEventListener('blur', () => input.keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = canvasPos(event);
    input.mouseX = p.x;
    input.mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button === 0) {
      const p = canvasPos(event);
      input.mouseDown = true;
      input.clicked = true;
      input.clickedX = p.x;
      input.clickedY = p.y;
    }
    if (event.button === 2) input.rightClicked = true;
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    input.wheel += Math.sign(event.deltaY);
  }, { passive: false });

  input.isDown = (...names) => names.some((n) => input.keys.has(n));
  input.consumeClick = () => {
    const was = input.clicked;
    input.clicked = false;
    return was;
  };
  input.consumeRightClick = () => {
    const was = input.rightClicked;
    input.rightClicked = false;
    return was;
  };
  input.consumeWheel = () => {
    const w = input.wheel;
    input.wheel = 0;
    return w;
  };
  return input;
}
