// Keyboard + mouse controls. Mouse x steers toward that side; click fires the held item.
export class Input {
  constructor(canvas, hooks) {
    this.keys = new Set();
    this.mouseSteer = 0; this.mouseActive = false;
    this.hooks = hooks;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) hooks.onKey(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseSteer = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.mouseActive = true;
    });
    canvas.addEventListener('pointerdown', () => hooks.onPointer());
    canvas.addEventListener('pointerleave', () => { this.mouseActive = false; this.mouseSteer = 0; });
  }
  get left() { return this.keys.has('ArrowLeft') || this.keys.has('KeyA'); }
  get right() { return this.keys.has('ArrowRight') || this.keys.has('KeyD'); }
  get up() { return this.keys.has('ArrowUp') || this.keys.has('KeyW'); }
  get down() { return this.keys.has('ArrowDown') || this.keys.has('KeyS'); }
  get drift() { return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.keys.has('KeyJ'); }
  steerAxis() {
    if (this.left) return -1;
    if (this.right) return 1;
    if (this.mouseActive && Math.abs(this.mouseSteer) > 0.12) return Math.sign(this.mouseSteer);
    return 0;
  }
}
