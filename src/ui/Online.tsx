import { useState, type ReactNode } from "react";
import { DUEL_KILLS } from "../game/config";
import { Btn } from "./Menu";

export interface OnlineState {
  status: "idle" | "opening" | "waiting" | "joining" | "connected";
  code: string;
  error: string;
}

/** keeps up to six digits, accepting Arabic numerals too */
const digits = (s: string) =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/\D/g, "")
    .slice(0, 6);

export default function Online({
  online,
  ready,
  onCreate,
  onJoin,
  onCancel,
  children,
}: {
  online: OnlineState;
  ready: boolean;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  if (online.status !== "idle")
    return (
      <div className="space-y-4 rounded-xl border-2 border-amber-400/60 bg-black/50 p-5 text-center">
        {online.status === "waiting" ? (
          <>
            <p className="text-slate-300">أعط هذا الكود لصديقك</p>
            <div className="font-mono text-6xl font-black tracking-widest text-amber-300 select-all" dir="ltr">{online.code}</div>
            <Btn
              onClick={() =>
                void navigator.clipboard?.writeText(online.code).then(
                  () => setCopied(true),
                  () => undefined,
                )
              }
            >
              {copied ? "تم النسخ ✓" : "نسخ الكود"}
            </Btn>
            <p className="animate-pulse text-sm">في انتظار دخول صديقك… تبدأ المباراة وحدها عندما يدخل.</p>
          </>
        ) : (
          <p className="animate-pulse py-6 text-xl font-bold">
            {online.status === "opening" ? "جارٍ إنشاء الغرفة…" : online.status === "joining" ? "جارٍ الدخول إلى الغرفة…" : "تم الاتصال، تبدأ المباراة…"}
          </p>
        )}
        <Btn onClick={onCancel}>إلغاء</Btn>
      </div>
    );

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-300">مواجهة ١ ضد ١ مع صديقك. أول من يصل إلى {DUEL_KILLS} قتلة يفوز.</p>
      {online.error && <p className="rounded-lg bg-red-900/70 p-2 text-sm">{online.error}</p>}
      <form
        className="space-y-2 rounded-xl border-2 border-white/10 bg-black/40 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && code.length === 6) onJoin(code);
        }}
      >
        <h2 className="text-lg font-extrabold text-amber-300">عندك كود؟ ادخل الغرفة</h2>
        <div className="flex gap-2">
          <input
            data-nav
            value={code}
            onChange={(e) => setCode(digits(e.target.value))}
            inputMode="numeric"
            autoComplete="off"
            placeholder="000000"
            aria-label="كود الغرفة"
            dir="ltr"
            className="w-full min-w-0 rounded-lg border border-white/20 bg-black/50 px-3 py-2 text-center font-mono text-2xl font-bold tracking-widest focus:ring-4 focus:ring-amber-300 focus:outline-none"
          />
          <button
            data-nav
            disabled={!ready || code.length !== 6}
            className="shrink-0 cursor-pointer rounded-lg bg-amber-400 px-6 py-2 font-black text-slate-950 focus:ring-4 focus:ring-white focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          >
            دخول
          </button>
        </div>
      </form>
      <div className="space-y-3 rounded-xl border-2 border-white/10 bg-black/40 p-4">
        <h2 className="text-lg font-extrabold text-amber-300">أو أنشئ غرفة جديدة</h2>
        {children}
        <button
          data-nav
          disabled={!ready}
          onClick={onCreate}
          className="w-full cursor-pointer rounded-xl bg-gradient-to-l from-amber-400 to-orange-500 py-3 text-xl font-black text-slate-950 transition hover:brightness-110 focus:ring-4 focus:ring-white focus:outline-none disabled:cursor-wait disabled:opacity-60"
        >
          {ready ? "إنشاء غرفة" : "جارٍ التحميل…"}
        </button>
      </div>
    </div>
  );
}
