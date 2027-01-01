export type Action =
  | "fire" | "aim" | "jump" | "crouch" | "walk" | "reload" | "use" | "next" | "prev"
  | "grenade" | "buy" | "pause" | "score" | "slot1" | "slot2" | "slot3" | "slot4" | "lastWeapon";

const KEYS: Record<string, Action> = {
  Space: "jump", ControlLeft: "crouch", KeyC: "crouch", ShiftLeft: "walk", KeyR: "reload", KeyE: "use",
  KeyF: "use", KeyG: "grenade", KeyB: "buy", Escape: "pause", KeyP: "pause", Tab: "score",
  Digit1: "slot1", Digit2: "slot2", Digit3: "slot3", Digit4: "slot4", KeyQ: "lastWeapon",
};

// standard gamepad mapping
const PAD: [number, Action][] = [
  [0, "jump"], [1, "crouch"], [2, "reload"], [2, "use"], [3, "next"], [4, "grenade"], [5, "next"],
  [6, "aim"], [7, "fire"], [8, "score"], [9, "pause"], [10, "walk"], [11, "slot3"], [12, "buy"],
  [14, "prev"], [15, "next"], [13, "lastWeapon"],
];

export class Input {
  private keys = new Set<string>();
  private mouse = new Set<Action>();
  private pad = new Set<Action>();
  touch = new Set<Action>();
  touchMove = { x: 0, y: 0 };
  private prev = new Set<Action>();
  private current = new Set<Action>();
  private queued = new Set<Action>();
  moveX = 0;
  moveY = 0;
  lookX = 0;
  lookY = 0;
  padLookX = 0;
  padLookY = 0;
  usingPad = false;
  locked = false;
  private wasLocked = false;
  onLockLost: () => void = () => {};
  private cleanup: (() => void)[] = [];

  constructor(private el: HTMLElement) {
    const on = <K extends keyof WindowEventMap>(t: EventTarget, type: K, fn: (e: WindowEventMap[K]) => void, opt?: AddEventListenerOptions) => {
      t.addEventListener(type, fn as EventListener, opt);
      this.cleanup.push(() => t.removeEventListener(type, fn as EventListener, opt));
    };
    on(window, "keydown", (e) => {
      if (e.code === "Tab" || e.code === "Space" || e.code.startsWith("Arrow") || e.ctrlKey) e.preventDefault();
      this.keys.add(e.code);
      this.usingPad = false;
      const a = KEYS[e.code];
      if (a && !e.repeat) this.queued.add(a);
    });
    on(window, "keyup", (e) => this.keys.delete(e.code));
    on(window, "blur", () => {
      this.keys.clear();
      this.mouse.clear();
    });
    on(el, "mousedown", (e) => {
      this.usingPad = false;
      if (!this.locked) this.lock();
      const a: Action | null = e.button === 0 ? "fire" : e.button === 2 ? "aim" : null;
      if (a) {
        this.mouse.add(a);
        this.queued.add(a);
      }
    });
    on(window, "mouseup", (e) => {
      if (e.button === 0) this.mouse.delete("fire");
      if (e.button === 2) this.mouse.delete("aim");
    });
    on(window, "mousemove", (e) => {
      // when pointer lock is unavailable (embedded frames), drag to look
      if (this.locked || (e.buttons && e.target === el)) {
        if (Math.abs(e.movementX) < 300 && Math.abs(e.movementY) < 300) {
          this.lookX += e.movementX;
          this.lookY += e.movementY;
        }
      }
    });
    on(el, "wheel", (e) => this.queued.add(e.deltaY > 0 ? "next" : "prev"), { passive: true });
    on(el, "contextmenu", (e) => e.preventDefault());
    const lockChange = () => {
      this.locked = document.pointerLockElement === el;
      if (this.wasLocked && !this.locked) {
        this.mouse.clear();
        this.onLockLost();
      }
      this.wasLocked = this.locked;
    };
    document.addEventListener("pointerlockchange", lockChange);
    this.cleanup.push(() => document.removeEventListener("pointerlockchange", lockChange));
  }

  lock() {
    try {
      const r = this.el.requestPointerLock?.() as unknown as Promise<void> | undefined;
      r?.catch?.(() => undefined);
    } catch {
      /* not allowed */
    }
  }

  unlock() {
    this.wasLocked = false;
    if (document.pointerLockElement) document.exitPointerLock();
  }

  tap(a: Action) {
    this.queued.add(a);
  }

  poll() {
    this.prev = this.current;
    this.pad.clear();
    this.padLookX = this.padLookY = 0;
    let mx = 0;
    let my = 0;
    const pads = navigator.getGamepads?.() ?? [];
    for (const p of pads) {
      if (!p || !p.connected) continue;
      const dz = (v: number) => {
        const a = Math.abs(v);
        return a < 0.14 ? 0 : (Math.sign(v) * (a - 0.14)) / 0.86;
      };
      mx += dz(p.axes[0] ?? 0);
      my += -dz(p.axes[1] ?? 0);
      const lx = dz(p.axes[2] ?? 0);
      const ly = dz(p.axes[3] ?? 0);
      this.padLookX += lx * Math.abs(lx);
      this.padLookY += ly * Math.abs(ly);
      for (const [i, a] of PAD) {
        const b = p.buttons[i];
        if (b && (b.pressed || b.value > 0.4)) this.pad.add(a);
      }
      if (this.pad.size || mx || my || lx || ly) this.usingPad = true;
      break;
    }
    const k = (c: string) => (this.keys.has(c) ? 1 : 0);
    mx += k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft") + this.touchMove.x;
    my += k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") + this.touchMove.y;
    const len = Math.hypot(mx, my);
    this.moveX = len > 1 ? mx / len : mx;
    this.moveY = len > 1 ? my / len : my;
    const cur = new Set<Action>([...this.mouse, ...this.pad, ...this.touch]);
    for (const code of this.keys) if (KEYS[code]) cur.add(KEYS[code]);
    this.current = cur;
  }

  down(a: Action) {
    return this.current.has(a) || this.queued.has(a);
  }
  pressed(a: Action) {
    return this.queued.has(a) || (this.current.has(a) && !this.prev.has(a));
  }
  endFrame() {
    this.queued.clear();
    this.lookX = this.lookY = 0;
  }

  rumble(strong: number, weak: number, ms: number) {
    if (!this.usingPad) return;
    for (const p of navigator.getGamepads?.() ?? []) {
      void p?.vibrationActuator?.playEffect("dual-rumble", { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => undefined);
    }
  }

  dispose() {
    this.unlock();
    this.cleanup.forEach((f) => f());
  }
}
