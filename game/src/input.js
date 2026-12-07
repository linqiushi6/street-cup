// Keyboard and mouse input, read once a frame. Held keys are a live set;
// pressed keys and clicks are edges: main.js consumes them each frame, so
// one press is one shot, one pass, one pause toggle.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.click = null; // {x, y} in canvas pixels, consumed once
    this.onKeyDown = null; // hook for title-screen keys (1/2/3, Enter, R...)

    window.addEventListener('keydown', (event) => {
      if (event.repeat) return;
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (!this.keys.has(key)) this.pressed.add(key);
      this.keys.add(key);
      if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault();
      }
      if (this.onKeyDown) this.onKeyDown(key, event);
    });
    window.addEventListener('keyup', (event) => {
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      this.keys.delete(key);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
    });
    canvas.addEventListener('pointerdown', (event) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      this.click = {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      };
    });
  }

  held(...keys) {
    return keys.some((key) => this.keys.has(key));
  }

  wasPressed(key) {
    return this.pressed.has(key);
  }

  /** Move direction from WASD or arrows, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held('a', 'ArrowLeft')) x -= 1;
    if (this.held('d', 'ArrowRight')) x += 1;
    if (this.held('w', 'ArrowUp')) y -= 1;
    if (this.held('s', 'ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len === 0) return { x: 0, y: 0 };
    return { x: x / len, y: y / len };
  }

  /** The per-frame control packet world.step consumes. */
  frameInput() {
    const move = this.moveVector();
    const input = {
      moveX: move.x,
      moveY: move.y,
      sprint: this.held('Shift'),
      shoot: this.wasPressed(' '),
      pass: this.wasPressed('x'),
      shootX: null,
      shootY: null,
    };
    if (this.click) {
      input.shootX = this.click.x;
      input.shootY = this.click.y;
      this.click = null;
    }
    this.pressed.clear();
    return input;
  }

  /** Drop the click without using it (title screen, overlays). */
  clearClick() {
    this.click = null;
    this.pressed.clear();
  }
}
