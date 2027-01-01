import { useEffect, useRef, useState, type ReactNode } from "react";
import { MAPS, type MatchOptions, type Settings } from "../game/config";
import menuArt from "../assets/tex/menu-hq.jpg?inline";
import m0 from "../assets/tex/map-0.jpg?inline";
import m1 from "../assets/tex/map-1.jpg?inline";
import m2 from "../assets/tex/map-2.jpg?inline";
import m3 from "../assets/tex/map-3.jpg?inline";
const MAP_ART = [m0, m1, m2, m3, m2, m0];
import { audio } from "../game/audio";
import Online, { type OnlineState } from "./Online";

export function Btn({ children, onClick, active, className = "" }: { children: ReactNode; onClick: () => void; active?: boolean; className?: string }) {
  return (
    <button
      data-nav
      onClick={() => {
        audio.ui();
        onClick();
      }}
      className={`cursor-pointer rounded-lg border px-4 py-2 font-bold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-300 focus:ring-4 focus:ring-amber-300 ${
        active ? "border-amber-300 bg-amber-400 text-slate-950" : "border-white/15 bg-white/10 text-white hover:bg-white/20"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-24 shrink-0 text-sm text-slate-300">{label}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

export function SettingsPanel({ settings, onChange, inGame }: { settings: Settings; onChange: (s: Settings) => void; inGame?: boolean }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  const stepper = (k: "sensitivity" | "padSensitivity" | "volume", label: string, step: number, min: number, max: number) => (
    <Row label={label}>
      <Btn onClick={() => set(k, Math.max(min, +(settings[k] - step).toFixed(2)))}>−</Btn>
      <span className="w-14 self-center text-center font-mono" dir="ltr">
        {Math.round(settings[k] * 100)}%
      </span>
      <Btn onClick={() => set(k, Math.min(max, +(settings[k] + step).toFixed(2)))}>+</Btn>
    </Row>
  );
  return (
    <div className="space-y-3">
      <Row label="الرسومات">
        {(
          [
            ["auto", "تلقائي"],
            ["low", "ضعيف"],
            ["medium", "متوسط"],
            ["high", "خرافي"],
          ] as const
        ).map(([v, l]) => (
          <Btn key={v} active={settings.quality === v} onClick={() => set("quality", v)}>
            {l}
          </Btn>
        ))}
      </Row>
      {inGame && <p className="text-xs text-amber-200">تغيير جودة الرسومات يُطبّق في المباراة التالية.</p>}
      {stepper("sensitivity", "حساسية الفأرة", 0.1, 0.2, 3)}
      {stepper("padSensitivity", "حساسية اليد", 0.1, 0.3, 3)}
      {stepper("volume", "الصوت", 0.1, 0, 1)}
      <Row label="التصويب">
        <Btn active={settings.aimAssist} onClick={() => set("aimAssist", !settings.aimAssist)}>
          مساعدة التصويب (يد/لمس)
        </Btn>
        <Btn active={settings.invertY} onClick={() => set("invertY", !settings.invertY)}>
          عكس المحور العمودي
        </Btn>
      </Row>
    </div>
  );
}

export function Controls() {
  const rows = [
    ["الحركة", "WASD", "العصا اليسرى"],
    ["النظر", "الفأرة", "العصا اليمنى"],
    ["إطلاق النار", "الزر الأيسر", "RT / R2"],
    ["التصويب / المنظار", "الزر الأيمن", "LT / L2"],
    ["القفز", "Space", "A / ✕"],
    ["الانحناء", "C أو Ctrl", "B / ◯"],
    ["مشي هادئ", "Shift", "L3"],
    ["تلقيم", "R", "X / □"],
    ["زرع / تفكيك", "E (استمرار)", "X / □"],
    ["تبديل السلاح", "1-4، العجلة، Q", "Y أو RB"],
    ["رمي قنبلة", "G", "LB / L1"],
    ["متجر السلاح", "B", "سهم أعلى"],
    ["النتائج / إيقاف", "Tab / Esc", "Select / Start"],
  ];
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-amber-300">
          <th className="p-1 text-right">الأمر</th>
          <th className="p-1">لوحة المفاتيح</th>
          <th className="p-1">يد التحكم</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]} className="border-t border-white/10">
            <td className="p-1">{r[0]}</td>
            <td className="p-1 text-center" dir="auto">{r[1]}</td>
            <td className="p-1 text-center" dir="auto">{r[2]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Menu({
  options,
  setOptions,
  settings,
  setSettings,
  onStart,
  progress,
  error,
  padName,
  online,
  onCreate,
  onJoin,
  onCancel,
}: {
  options: MatchOptions;
  setOptions: (o: MatchOptions) => void;
  settings: Settings;
  setSettings: (s: Settings) => void;
  onStart: () => void;
  progress: number;
  error: string;
  padName: string;
  online: OnlineState;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<"play" | "online" | "settings" | "controls">(online.error ? "online" : "play");
  const modes = [
    { id: "bomb", title: "مهمة القنبلة", desc: "٥ ضد ٥ بالجولات، زرع وتفكيك واقتصاد شراء. الفوز بـ٧ جولات." },
    { id: "survival", title: "البقاء", desc: "وحدك ضد ١٠ موجات متصاعدة من الأعداء المدرعين." },
    { id: "deathmatch", title: "اشتباك الفرق", desc: "قتال متواصل مع إعادة إحياء. أول ٤٠ قتلة تفوز." },
    { id: "zombie", title: "ليلة الزومبي 🧟", desc: "دار في الليل: اشترِ البيبان وصلّحها، واصمد ١٠ موجات." },
  ] as const;
  const ready = progress >= 1;
  const startButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready) startButton.current?.focus({ preventScroll: true });
  }, [ready]);
  const mapPicker = (
    <>
      <h2 className="pt-1 text-lg font-extrabold text-amber-300">اختر الخريطة</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {MAPS.map((m, i) => (
          <button
            key={m.id}
            data-nav
            aria-pressed={options.map === m.id}
            onClick={() => {
              audio.ui();
              setOptions({ ...options, map: m.id });
            }}
            className={`relative h-28 cursor-pointer overflow-hidden rounded-xl border-2 text-right transition focus:ring-4 focus:ring-amber-300 focus:outline-none ${options.map === m.id ? "border-amber-400 shadow-[0_0_18px_rgba(251,191,36,.55)]" : "border-white/20 hover:border-white/60"}`}
          >
            <img src={MAP_ART[i]} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/80 to-transparent p-2 pt-5">
              <div className="text-sm font-extrabold">{m.name}</div>
              <div className="text-xs text-slate-300">{m.desc}</div>
            </div>
          </button>
        ))}
      </div>
    </>
  );
  return (
    <div className="absolute inset-0 overflow-y-auto text-white" style={{ background: `linear-gradient(270deg, rgba(10,12,18,.96) 0%, rgba(10,12,18,.8) 42%, rgba(10,12,18,0) 70%), url(${menuArt}) left center / auto 100% no-repeat fixed, #0c0f16` }}>
      <div className="mr-0 ml-auto flex min-h-full w-full max-w-xl flex-col justify-center gap-5 p-5 sm:p-8">
        <header>
          <h1 className="text-5xl font-black tracking-tight sm:text-7xl">
            <span className="bg-gradient-to-b from-amber-200 to-amber-500 bg-clip-text text-transparent drop-shadow-[0_0_20px_rgba(251,191,36,.45)]">خط النار</span>
          </h1>
          <p className="text-slate-300">تصويب تكتيكي ثلاثي الأبعاد — {options.mode === "zombie" ? "دار الزومبي" : `خريطة ${MAPS.find((m) => m.id === options.map)?.name}`}</p>
        </header>
        <nav className="flex flex-wrap gap-2">
          <Btn active={tab === "play"} onClick={() => setTab("play")}>اللعب</Btn>
          <Btn active={tab === "online"} onClick={() => setTab("online")}>أونلاين</Btn>
          <Btn active={tab === "settings"} onClick={() => setTab("settings")}>الإعدادات</Btn>
          <Btn active={tab === "controls"} onClick={() => setTab("controls")}>التحكم</Btn>
        </nav>
        {tab === "play" && (
          <div className="space-y-3">
            {modes.map((m) => (
              <button
                key={m.id}
                data-nav
                onClick={() => {
                  audio.ui();
                  setOptions({ ...options, mode: m.id });
                }}
                className={`block w-full cursor-pointer rounded-xl border-2 p-3 text-right transition focus:ring-4 focus:ring-amber-300 focus:outline-none ${options.mode === m.id ? "border-amber-400 bg-amber-400/15" : "border-white/10 bg-black/30 hover:border-white/40"}`}
              >
                <div className="text-lg font-extrabold">{m.title}</div>
                <div className="text-sm text-slate-300">{m.desc}</div>
              </button>
            ))}
            {options.mode !== "zombie" && mapPicker}
            <Row label="الصعوبة">
              {(["easy", "normal", "hard"] as const).map((d) => (
                <Btn key={d} active={options.difficulty === d} onClick={() => setOptions({ ...options, difficulty: d })}>
                  {d === "easy" ? "سهل" : d === "normal" ? "متوسط" : "محترف"}
                </Btn>
              ))}
            </Row>
            {options.mode === "bomb" && (
              <Row label="فريقك">
                <Btn active={options.side === "attack"} onClick={() => setOptions({ ...options, side: "attack" })}>مهاجم (تزرع)</Btn>
                <Btn active={options.side === "defense"} onClick={() => setOptions({ ...options, side: "defense" })}>مدافع (تفكك)</Btn>
              </Row>
            )}
            <button
              data-nav
              ref={startButton}
              disabled={!ready}
              onClick={onStart}
              className="w-full cursor-pointer rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 py-4 text-2xl font-black text-slate-950 shadow-[0_0_28px_rgba(251,146,60,.6)] transition hover:brightness-110 focus:ring-4 focus:ring-white focus:outline-none border-2 border-amber-200 disabled:cursor-wait disabled:opacity-60"
            >
              {ready ? "ابدأ المعركة ▶" : `جارٍ التحميل ${Math.round(progress * 100)}%`}
            </button>
            {error && <p className="rounded-lg bg-red-900/70 p-2 text-sm">{error}</p>}
          </div>
        )}
        {tab === "online" && (
          <Online online={online} ready={ready} onCreate={onCreate} onJoin={onJoin} onCancel={onCancel}>
            {mapPicker}
          </Online>
        )}
        {tab === "settings" && <SettingsPanel settings={settings} onChange={setSettings} />}
        {tab === "controls" && <Controls />}
        <p className="text-xs text-slate-400">
          {padName ? `🎮 يد التحكم متصلة` : "🎮 وصّل يد التحكم واضغط أي زر"} • المجسمات: Quaternius (CC0) • أصوات الأسلحة: Free Firearm Sound Library (CC0)
        </p>
      </div>
    </div>
  );
}
