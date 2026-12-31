/** Keyboard (WASD/arrows) + on-screen virtual joystick. */
export class Input {
  /** Desired movement direction in world XZ, normalized, zero when idle. */
  readonly dir = { x: 0, z: 0 };
  onFirstMove: (() => void) | null = null;

  private keys = new Set<string>();
  private joyActive = false;
  private joyOrigin = { x: 0, y: 0 };
  private joyEl: HTMLElement;
  private knobEl: HTMLElement;
  private movedRecently = false;

  constructor(joyEl: HTMLElement, knobEl: HTMLElement) {
    this.joyEl = joyEl;
    this.knobEl = knobEl;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      this.keys.add(e.key.toLowerCase());
      this.notifyMove();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());

    const isTouch = window.matchMedia('(pointer: coarse)').matches;
    const canvas = document.getElementById('scene')!;

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && !isTouch) return;
      this.joyActive = true;
      this.joyOrigin = { x: e.clientX, y: e.clientY };
      this.joyEl.style.left = `${e.clientX}px`;
      this.joyEl.style.top = `${e.clientY}px`;
      this.joyEl.classList.remove('hidden');
      canvas.setPointerCapture(e.pointerId);
      this.notifyMove();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.joyActive) return;
      const dx = e.clientX - this.joyOrigin.x;
      const dy = e.clientY - this.joyOrigin.y;
      const len = Math.hypot(dx, dy);
      const max = 48;
      const cl = Math.min(len, max);
      const nx = len > 0.001 ? dx / len : 0;
      const ny = len > 0.001 ? dy / len : 0;
      this.knobEl.style.transform = `translate(calc(-50% + ${nx * cl}px), calc(-50% + ${ny * cl}px))`;
      // Screen-down maps to +z, screen-right to +x (camera looks down -z... see game camera)
      if (len > 8) {
        this.dir.x = nx;
        this.dir.z = ny;
      } else {
        this.dir.x = 0;
        this.dir.z = 0;
      }
    });
    const end = () => {
      if (!this.joyActive) return;
      this.joyActive = false;
      this.joyEl.classList.add('hidden');
      this.knobEl.style.transform = 'translate(-50%, -50%)';
      this.dir.x = 0;
      this.dir.z = 0;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  private notifyMove() {
    if (this.movedRecently) return;
    this.movedRecently = true;
    this.onFirstMove?.();
  }

  /** Merge keyboard and joystick into the shared dir vector. */
  poll() {
    if (this.joyActive) return; // joystick already wrote into dir
    let x = 0, z = 0;
    if (this.keys.has('w') || this.keys.has('arrowup')) z -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) z += 1;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x += 1;
    const len = Math.hypot(x, z);
    if (len > 0) { this.dir.x = x / len; this.dir.z = z / len; }
    else { this.dir.x = 0; this.dir.z = 0; }
  }
}
