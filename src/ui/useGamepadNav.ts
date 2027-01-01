import { useEffect, useRef } from "react";

/** lets a gamepad move focus between [data-nav] elements, press with A, go back with B */
export function useGamepadNav(active: boolean, onBack?: () => void) {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    // buttons already held when the screen opens are ignored
    let prev: boolean[] | null = null;
    let repeat = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected);
      if (!pad) return;
      const b = pad.buttons.map((x) => x.pressed);
      const hit = (i: number) => b[i] && prev !== null && !prev[i];
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      let dir = 0;
      if (hit(12) || hit(14)) dir = -1;
      else if (hit(13) || hit(15)) dir = 1;
      else if ((Math.abs(ay) > 0.6 || Math.abs(ax) > 0.6) && now > repeat) {
        dir = (Math.abs(ay) > Math.abs(ax) ? ay : -ax) > 0 ? 1 : -1;
        repeat = now + 220;
      }
      const els = [...document.querySelectorAll<HTMLElement>("[data-nav]")].filter((e) => e.offsetParent !== null && !(e as HTMLButtonElement).disabled);
      const i = els.indexOf(document.activeElement as HTMLElement);
      if (dir && els.length) els[i < 0 ? 0 : (i + dir + els.length) % els.length].focus();
      if (hit(0)) {
        if (i >= 0) els[i].click();
        else els[0]?.focus();
      }
      if (hit(1)) back.current?.();
      prev = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
}
