// input.js — keyboard and mouse, translated into game intentions.
// The rest of the game never touches DOM events: it asks this object
// "which way is the player pushing?", "was pass just pressed?", and
// "where is the mouse aiming?" in canvas coordinates.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set(); // edge-triggered, cleared each frame
    this.mouseX = 900;
    this.mouseY = 420;
    this.mouseDown = false;
    this.mousePressed = false;
    this.mouseReleased = false;

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'tab'].includes(key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(key);
      this.keys.add(key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mouseDown = false;
    });

    const toCanvas = (e) => {
      const rect = canvas.getBoundingClientRect();
      this.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
      this.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
    };
    canvas.addEventListener('mousemove', toCanvas);
    canvas.addEventListener('mousedown', (e) => {
      toCanvas(e);
      this.mouseDown = true;
      this.mousePressed = true;
    });
    window.addEventListener('mouseup', () => {
      if (this.mouseDown) this.mouseReleased = true;
      this.mouseDown = false;
    });
    // Touch: drag to aim, release to shoot — a bonus, keyboard is primary.
    canvas.addEventListener('touchstart', (e) => {
      toCanvas(e.touches[0]);
      this.mouseDown = true;
      this.mousePressed = true;
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchmove', (e) => {
      toCanvas(e.touches[0]);
      e.preventDefault();
    }, { passive: false });
    canvas.addEventListener('touchend', (e) => {
      this.mouseReleased = true;
      this.mouseDown = false;
      e.preventDefault();
    }, { passive: false });
  }

  down(...names) {
    return names.some((n) => this.keys.has(n));
  }

  justPressed(...names) {
    return names.some((n) => this.pressed.has(n));
  }

  // Movement intention, normalised by the caller. Diagonals included.
  axis() {
    let x = 0;
    let y = 0;
    if (this.down('a', 'arrowleft')) x -= 1;
    if (this.down('d', 'arrowright')) x += 1;
    if (this.down('w', 'arrowup')) y -= 1;
    if (this.down('s', 'arrowdown')) y += 1;
    return { x, y };
  }

  get sprint() {
    return this.down('shift');
  }

  get passPressed() {
    return this.justPressed(' ', 'j');
  }

  get shootHeld() {
    return this.down('k', 'l') || this.mouseDown;
  }

  get shootReleased() {
    return this.mouseReleased || this.justPressed('__never__');
  }

  // Call once at the end of every frame so edge triggers fire exactly once.
  endFrame() {
    this.pressed.clear();
    this.mousePressed = false;
    this.mouseReleased = false;
  }
}
