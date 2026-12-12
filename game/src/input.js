// Keyboard and mouse state. Keys are tracked by physical code so WASD works on any layout; clicks
// and dash presses are queued and consumed exactly once by the loop. No game rules here.

const MOVE_KEYS = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight']);

export function createInput(canvas) {
  const down = new Set();
  const pressed = [];
  const clicks = [];
  const input = {
    keys: down,
    mouseDown: false,
    pointer: { x: 640, y: 360 },
    mouseWorld: { x: 0, y: 0 },
    hasPointer: false,
    dashQueued: false,
    toLogical: null,
  };

  const move = (event) => {
    if (!input.toLogical) return;
    const pos = input.toLogical(event.clientX, event.clientY);
    input.pointer.x = pos.x;
    input.pointer.y = pos.y;
    input.hasPointer = true;
  };

  window.addEventListener('keydown', (event) => {
    if (PREVENT.has(event.code)) event.preventDefault();
    if (!event.repeat) {
      pressed.push(event.code);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') input.dashQueued = true;
    }
    down.add(event.code);
  });
  window.addEventListener('keyup', (event) => {
    down.delete(event.code);
  });
  window.addEventListener('blur', () => {
    down.clear();
  });
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mousedown', (event) => {
    move(event);
    if (event.button === 0) {
      input.mouseDown = true;
      clicks.push({ x: input.pointer.x, y: input.pointer.y });
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  input.axis = () => {
    let x = 0;
    let y = 0;
    if (down.has('KeyA') || down.has('ArrowLeft')) x -= 1;
    if (down.has('KeyD') || down.has('ArrowRight')) x += 1;
    if (down.has('KeyW') || down.has('ArrowUp')) y -= 1;
    if (down.has('KeyS') || down.has('ArrowDown')) y += 1;
    return { x, y };
  };

  input.moveKey = (code) => MOVE_KEYS[code] || null;
  input.anyPressed = (code) => pressed.includes(code);
  input.takePressed = () => pressed.splice(0, pressed.length);
  input.takeClicks = () => clicks.splice(0, clicks.length);
  input.takeDash = () => {
    const d = input.dashQueued;
    input.dashQueued = false;
    return d;
  };
  return input;
}
