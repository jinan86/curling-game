// Mouse and keyboard input. Sweeping effort comes from wiggling the mouse
// across the ice (like scrubbing) or simply holding the button / Space down.

export function createInput(canvas, handlers) {
  const input = {
    mouse: { x: 640, y: 360 },
    mouseDown: false,
    spaceDown: false,
    wiggleEnergy: 0, // recent sideways mouse travel, decays fast
    lastMouseY: 360,
    lastMoveTime: 0,
  };

  function toCanvasCoords(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('mousemove', (event) => {
    const point = toCanvasCoords(event);
    const now = performance.now();
    const dy = Math.abs(point.y - input.lastMouseY);
    // Fast sideways scrubbing builds sweep effort; slow aiming does not.
    if (now - input.lastMoveTime < 90) input.wiggleEnergy = Math.min(1, input.wiggleEnergy + dy / 130);
    input.lastMouseY = point.y;
    input.lastMoveTime = now;
    input.mouse = point;
    handlers.onMouseMove(point);
  });

  canvas.addEventListener('mousedown', (event) => {
    const point = toCanvasCoords(event);
    input.mouse = point;
    input.mouseDown = true;
    handlers.onMouseDown(point);
  });

  window.addEventListener('mouseup', () => {
    if (input.mouseDown) handlers.onMouseUp(input.mouse);
    input.mouseDown = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();
    if (key === ' ') {
      input.spaceDown = true;
      event.preventDefault();
    }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
    handlers.onKeyDown(key);
  });

  window.addEventListener('keyup', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ') input.spaceDown = false;
    handlers.onKeyUp(key);
  });

  // Called once per frame: how hard the player is sweeping right now, 0..1.
  input.currentSweepEffort = function currentSweepEffort(dt) {
    input.wiggleEnergy = Math.max(0, input.wiggleEnergy - dt * 1.7);
    const held = input.mouseDown || input.spaceDown ? 0.62 : 0;
    return Math.min(1, Math.max(held, input.wiggleEnergy));
  };

  return input;
}
