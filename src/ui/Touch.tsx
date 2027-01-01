import { useRef, useState, type PointerEvent } from "react";
import type { Action, Input } from "../game/input";

export default function Touch({ input }: { input: Input }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const looks = useRef(new Map<number, [number, number]>());

  const moveStart = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    stick.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    move(e);
  };
  const move = (e: PointerEvent) => {
    const s = stick.current;
    if (!s || s.id !== e.pointerId) return;
    let x = (e.clientX - s.x) / 50;
    let y = (e.clientY - s.y) / 50;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    input.touchMove = { x, y: -y };
    setKnob({ x: x * 40, y: y * 40 });
  };
  const moveEnd = () => {
    stick.current = null;
    input.touchMove = { x: 0, y: 0 };
    setKnob({ x: 0, y: 0 });
  };

  const lookStart = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    looks.current.set(e.pointerId, [e.clientX, e.clientY]);
  };
  const look = (e: PointerEvent) => {
    const p = looks.current.get(e.pointerId);
    if (!p) return;
    input.lookX += (e.clientX - p[0]) * 2.2;
    input.lookY += (e.clientY - p[1]) * 2.2;
    looks.current.set(e.pointerId, [e.clientX, e.clientY]);
  };

  const button = (a: Action, label: string, cls: string, toggle = false) => (
    <button
      className={`absolute flex items-center justify-center rounded-full border border-white/30 bg-black/45 text-sm font-bold text-white active:bg-amber-500/70 ${cls}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        if (toggle && input.touch.has(a)) input.touch.delete(a);
        else {
          input.touch.add(a);
          input.tap(a);
        }
        // the fire button also steers the camera while held
        if (a === "fire") lookStart(e);
      }}
      onPointerMove={a === "fire" ? look : undefined}
      onPointerUp={(e) => {
        if (!toggle) input.touch.delete(a);
        looks.current.delete(e.pointerId);
      }}
      onPointerCancel={() => input.touch.delete(a)}
    >
      {label}
    </button>
  );

  return (
    <div className="absolute inset-0 touch-none select-none" dir="ltr">
      <div className="absolute inset-y-0 right-0 w-3/5 touch-none" onPointerDown={lookStart} onPointerMove={look} onPointerUp={(e) => looks.current.delete(e.pointerId)} />
      <div className="absolute bottom-6 left-6 h-32 w-32 touch-none rounded-full border-2 border-white/30 bg-black/25" onPointerDown={moveStart} onPointerMove={move} onPointerUp={moveEnd} onPointerCancel={moveEnd}>
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-14 w-14 rounded-full bg-white/50" style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }} />
      </div>
      {button("fire", "نار", "right-6 bottom-20 h-20 w-20 touch-none bg-red-600/50")}
      {button("aim", "تصويب", "right-28 bottom-32 h-14 w-14", true)}
      {button("jump", "قفز", "right-28 bottom-6 h-14 w-14")}
      {button("crouch", "انحناء", "right-44 bottom-12 h-12 w-12 text-xs", true)}
      {button("reload", "تلقيم", "right-6 bottom-44 h-12 w-12 text-xs")}
      {button("next", "سلاح", "right-20 bottom-52 h-12 w-12 text-xs")}
      {button("grenade", "قنبلة", "right-44 bottom-32 h-12 w-12 text-xs")}
      {button("use", "استخدم", "left-10 bottom-44 h-14 w-14 text-xs")}
      {button("buy", "متجر", "left-1/2 top-3 h-10 w-16 -translate-x-[calc(100%+112px)] text-xs")}
      {button("pause", "⏸", "left-1/2 top-3 h-10 w-12 translate-x-[112px]")}
    </div>
  );
}
