import { type RefObject } from "react";
import { DUEL_KILLS } from "../game/config";
import type { Snapshot } from "../game/game";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function Scoreboard({ s }: { s: Snapshot }) {
  return (
    <div className="w-full max-w-lg rounded-xl bg-slate-950/85 p-3 text-sm text-white">
      {([0, 1] as const).map((t) => (
        <div key={t} className="mb-2">
          <div className={`mb-1 font-black ${t === 0 ? "text-teal-300" : "text-red-400"}`}>
            {t === 0 ? "الدرع (فريقك)" : "الظلال"}
          </div>
          {s.board
            .filter((p) => p.team === t)
            .slice(0, 8)
            .map((p, i) => (
              <div key={i} className={`flex justify-between rounded px-2 ${p.you ? "bg-amber-400/25" : ""} ${p.alive ? "" : "opacity-45"}`}>
                <span>{p.name}</span>
                <span className="font-mono" dir="ltr">
                  {p.kills} / {p.deaths}
                </span>
              </div>
            ))}
        </div>
      ))}
      <div className="text-center text-xs text-slate-400">قتلات / وفيات</div>
    </div>
  );
}

export default function Hud({ s, radar, showBoard, touch }: { s: Snapshot | null; radar: RefObject<HTMLCanvasElement | null>; showBoard: boolean; touch: boolean }) {
  const gap = s ? 5 + s.spread * 480 : 6;
  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white [text-shadow:0_1px_3px_rgb(0_0_0/.8)]">
      <canvas ref={radar} width={220} height={220} className={`absolute top-2 left-2 rounded-full border border-white/20 ${touch ? "h-28 w-28" : "h-28 w-28 sm:h-44 sm:w-44"}`} />
      {s && (
        <>
          {s.hp <= 35 && !s.dead && <div className="absolute inset-0 animate-pulse shadow-[inset_0_0_120px_30px_rgba(220,20,20,.6)]" />}
          {s.damageAlpha > 0 && (
            <div className="absolute top-1/2 left-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2" style={{ opacity: s.damageAlpha }}>
              <div className="h-full w-full" style={{ transform: `rotate(${-s.damageDir}rad)` }}>
                <div className="mx-auto h-3 w-24 rounded-full bg-red-500 shadow-[0_0_18px_6px_rgba(255,0,0,.55)]" />
              </div>
            </div>
          )}
          {s.scoped && (
            <div className="absolute inset-0" style={{ background: "radial-gradient(circle at center, transparent 0 36vmin, #000 36.5vmin)" }}>
              <div className="absolute top-1/2 h-px w-full bg-black" />
              <div className="absolute left-1/2 h-full w-px bg-black" />
            </div>
          )}

          {!s.dead && !s.scoped && (
            <div className="absolute top-1/2 left-1/2">
              {s.aiming ? (
                <div className="absolute -top-0.5 -left-0.5 h-1 w-1 rounded-full bg-red-500 shadow-[0_0_3px_#f00]" />
              ) : s.weapon === "knife" || s.weapon === "grenade" ? (
                <div className="absolute -top-0.5 -left-0.5 h-1 w-1 rounded-full bg-lime-300" />
              ) : (
                [0, 90, 180, 270].map((r) => (
                  <div key={r} className="absolute" style={{ transform: `rotate(${r}deg)` }}>
                    <div className="absolute h-0.5 w-2 -translate-y-1/2 bg-lime-300 shadow-[0_0_2px_#000]" style={{ left: gap }} />
                  </div>
                ))
              )}
            </div>
          )}
          {s.hitMarker > 0 && (
            <div className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-4xl font-light ${s.hitHead ? "text-red-500" : "text-white"}`}>✕</div>
          )}

          <div className="absolute top-2 left-1/2 flex -translate-x-1/2 items-center gap-2 text-center" dir="rtl">
            <div className="rounded-lg bg-teal-700/80 px-3 py-1">
              <div className="text-2xl font-black">{s.mode === "survival" || s.mode === "zombie" ? s.alive[0] : s.score[0]}</div>
              <div className="text-[10px]">{s.mode === "survival" || s.mode === "zombie" ? "أنت" : `أحياء ${s.alive[0]}`}</div>
            </div>
            <div className="min-w-20 rounded-lg bg-black/65 px-3 py-1">
              <div className={`font-mono text-2xl font-bold ${s.bomb === "planted" ? "animate-pulse text-red-500" : ""}`}>
                {s.mode === "survival" || s.mode === "zombie" ? `${s.wave}/10` : clock(s.timer)}
              </div>
              <div className="text-[10px]">
                {s.mode === "bomb" ? (s.bomb === "planted" ? "القنبلة مزروعة" : `الجولة ${s.round}`) : s.mode === "survival" || s.mode === "zombie" ? (s.phase === "live" ? "الموجة" : `تبدأ خلال ${Math.ceil(s.timer)}`) : s.mode === "duel" ? `إلى ${DUEL_KILLS}` : "إلى ٤٠"}
              </div>
            </div>
            <div className="rounded-lg bg-red-800/80 px-3 py-1">
              <div className="text-2xl font-black">{s.mode === "survival" || s.mode === "zombie" ? s.alive[1] : s.score[1]}</div>
              <div className="text-[10px]">{s.mode === "zombie" ? "زومبي" : s.mode === "survival" ? "أعداء" : `أحياء ${s.alive[1]}`}</div>
            </div>
          </div>

          <div className="absolute top-20 right-2 space-y-1 text-xs sm:top-2 sm:text-sm" dir="rtl">
            {s.feed.map((f) => (
              <div key={f.id} className="flex gap-2 rounded bg-black/55 px-2 py-0.5">
                <b className={f.killerTeam === 0 ? "text-teal-300" : "text-red-400"}>{f.killer}</b>
                <span className="text-slate-300">
                  [{f.weapon}
                  {f.head ? " 🎯" : ""}]
                </span>
                <b className={f.killerTeam === 0 ? "text-red-400" : "text-teal-300"}>{f.victim}</b>
              </div>
            ))}
          </div>

          {s.message && (
            <div className="absolute top-[18%] w-full text-center" dir="rtl">
              <div className="text-3xl font-black text-amber-300 sm:text-5xl">{s.message}</div>
              <div className="mt-1 text-sm sm:text-lg">{s.sub}</div>
            </div>
          )}
          {(s.prompt || s.progress > 0) && (
            <div className="absolute top-[64%] w-full text-center" dir="rtl">
              <div className="font-bold">{s.prompt}</div>
              {s.progress > 0 && (
                <div className="mx-auto mt-2 h-2 w-64 overflow-hidden rounded bg-black/60">
                  <div className="h-full bg-amber-400" style={{ width: `${s.progress * 100}%` }} />
                </div>
              )}
            </div>
          )}
          {s.dead && s.phase !== "over" && (
            <div className="absolute bottom-24 w-full text-center" dir="rtl">
              <div className="text-2xl font-black text-red-400">لقد سقطت</div>
              <div className="text-sm">{s.spectating ? `تشاهد: ${s.spectating} — أطلق النار للتبديل` : s.mode === "deathmatch" || s.mode === "duel" ? "ستعود خلال لحظات…" : ""}</div>
            </div>
          )}

          {!s.dead && (
            <>
              <div className={`absolute flex items-end gap-4 ${touch ? "bottom-2 left-[27%] origin-bottom-left scale-75" : "bottom-3 left-3"}`} dir="ltr">
                <div className="rounded-xl bg-black/50 px-4 py-1">
                  <span className="text-xs text-red-300">✚ </span>
                  <span className={`text-3xl font-black sm:text-4xl ${s.hp <= 35 ? "text-red-400" : ""}`}>{s.hp}</span>
                </div>
                <div className="rounded-xl bg-black/50 px-4 py-1">
                  <span className="text-xs text-sky-300">🛡 </span>
                  <span className="text-2xl font-bold">{s.armor}</span>
                </div>
                <div className="rounded-xl bg-black/50 px-3 py-1 text-xl font-bold text-lime-300">${s.money}</div>
              </div>
              <div className={`absolute text-right ${touch ? "right-[29%] bottom-2 origin-bottom-right scale-75" : "right-3 bottom-3"}`} dir="rtl">
                {!touch && (
                  <div className="mb-2 space-y-0.5 text-sm">
                    {s.owned.map((w) => (
                      <div key={w.id} className={`rounded px-2 ${w.id === s.weapon ? "bg-amber-400 font-bold text-slate-900 [text-shadow:none]" : "bg-black/40"}`}>
                        {w.slot} · {w.name}
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-xl bg-black/50 px-4 py-1">
                  <div className="text-xs text-slate-300">{s.weaponName}</div>
                  {s.weapon !== "knife" && (
                    <div dir="ltr">
                      <span className="text-3xl font-black sm:text-4xl">{s.mag}</span>
                      {s.weapon !== "grenade" && <span className="text-lg text-slate-300"> / {s.reserve}</span>}
                    </div>
                  )}
                  {s.reloading > 0 && (
                    <div className="h-1 w-28 bg-white/20">
                      <div className="h-full bg-amber-400" style={{ width: `${s.reloading * 100}%` }} />
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
          {s.canBuy && !touch && (
            <div className="absolute bottom-20 left-3 rounded bg-black/50 px-2 text-xs" dir="rtl">
              {s.usingPad ? "سهم أعلى" : "B"}: متجر السلاح
            </div>
          )}
          {!touch && !s.locked && !s.usingPad && s.phase !== "over" && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-black/60 px-3 py-1 text-xs whitespace-nowrap" dir="rtl">
              انقر لقفل الفأرة — أو اسحب بالزر المضغوط للنظر
            </div>
          )}
          <div className="absolute bottom-0.5 left-1 text-[10px] text-white/50" dir="ltr">{s.fps} FPS</div>
          {showBoard && (
            <div className="absolute inset-0 flex items-center justify-center p-4" dir="rtl">
              <Scoreboard s={s} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
