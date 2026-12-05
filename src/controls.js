// First-person controls: pointer lock + WASD on desktop, joystick + drag on touch.
export class FPControls {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.yaw = 0; this.pitch = 0;
    this.keys = new Set();
    this.locked = false;
    this.enabled = true;
    this.touch = matchMedia('(pointer: coarse)').matches;
    this.joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
    this.look = { id: null, x: 0, y: 0, moved: 0 };
    this.onTap = null;      // touch tap -> interact
    this.onClick = null;    // locked click -> interact
    this.onLockChange = null;
    this.sensitivity = 0.0022;

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('mousemove', e => {
      if (!this.locked || !this.enabled) return;
      this.rotate(e.movementX * this.sensitivity, e.movementY * this.sensitivity);
    });
    dom.addEventListener('mousedown', e => {
      if (this.touch || e.button !== 0) return;
      if (!this.locked) this.lock(); else this.onClick?.();
    });
    addEventListener('keydown', e => { if (!e.repeat) this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    if (this.touch) this.#bindTouch();
  }

  lock() { if (!this.touch) this.dom.requestPointerLock?.()?.catch?.(() => {}); }
  unlock() { if (this.locked) document.exitPointerLock(); }

  rotate(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  setView(yaw, pitch = 0) { this.yaw = yaw; this.pitch = pitch; }

  /** Returns desired movement in world XZ (unit-ish) and sprint flag. */
  intent() {
    let f = 0, s = 0;
    if (this.enabled) {
      const k = this.keys;
      if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) s += 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) s -= 1;
      f += -this.joy.y; s += this.joy.x;
    }
    const len = Math.hypot(f, s);
    if (len > 1) { f /= len; s /= len; }
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    return {
      x: -sin * f + cos * s,
      z: -cos * f - sin * s,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  apply() {
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
  }

  #bindTouch() {
    const el = this.dom;
    const R = 60;
    el.addEventListener('touchstart', e => {
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.4 && this.joy.id === null) {
          this.joy.id = t.identifier; this.joy.ox = t.clientX; this.joy.oy = t.clientY;
          this.onJoy?.(true, t.clientX, t.clientY, 0, 0);
        } else if (this.look.id === null) {
          this.look = { id: t.identifier, x: t.clientX, y: t.clientY, moved: 0 };
        }
      }
      e.preventDefault();
    }, { passive: false });
    el.addEventListener('touchmove', e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) {
          let dx = (t.clientX - this.joy.ox) / R, dy = (t.clientY - this.joy.oy) / R;
          const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
          this.joy.x = dx; this.joy.y = dy;
          this.onJoy?.(true, this.joy.ox, this.joy.oy, dx * R, dy * R);
        } else if (t.identifier === this.look.id) {
          const dx = t.clientX - this.look.x, dy = t.clientY - this.look.y;
          this.look.moved += Math.abs(dx) + Math.abs(dy);
          this.look.x = t.clientX; this.look.y = t.clientY;
          if (this.enabled) this.rotate(dx * 0.005, dy * 0.005);
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = e => {
      for (const t of e.changedTouches) {
        if (t.identifier === this.joy.id) { this.joy = { x: 0, y: 0, id: null }; this.onJoy?.(false); }
        else if (t.identifier === this.look.id) {
          if (this.look.moved < 12) this.onTap?.();
          this.look.id = null;
        }
      }
    };
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
  }
}
