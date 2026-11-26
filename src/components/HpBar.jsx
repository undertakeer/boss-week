/* Полоса здоровья как в файтингах: основная часть падает сразу, а «призрак»
   (белый при уроне, зелёный при отхиле) догоняет с задержкой — так удар
   читается даже краем глаза. */
import { useEffect, useRef, useState } from "react";
import { motion, useAnimationControls } from "framer-motion";
import { num } from "../lib/time";

export default function HpBar({ left, max, dead }) {
  const pct = max > 0 ? Math.min(150, (left / max) * 100) : 0;
  const shown = Math.min(100, pct);
  const over = Math.max(0, pct - 100);
  const prev = useRef(shown);
  const [ghost, setGhost] = useState({ pct: shown, kind: null });
  const shake = useAnimationControls();

  useEffect(() => {
    const was = prev.current;
    prev.current = shown;
    if (Math.abs(was - shown) < 0.01) return;
    const kind = shown < was ? "dmg" : "heal";
    setGhost({ pct: kind === "dmg" ? was : shown, kind });
    shake.start(kind === "dmg"
      ? { y: [0, -3, 2, 0], transition: { duration: 0.25 } }
      : { scale: [1, 1.03, 1], transition: { duration: 0.35 } });
    const t = setTimeout(() => setGhost({ pct: shown, kind: null }), kind === "dmg" ? 380 : 900);
    return () => clearTimeout(t);
  }, [shown, shake]);

  // при отхиле зелёный призрак уже стоит на новом уровне, а основная полоса догоняет
  const mainDelay = ghost.kind === "heal" ? 0.35 : 0;

  return (
    <motion.div animate={shake}>
      <div className="relative h-[20px] rounded-full bg-black/60 border border-white/12 overflow-hidden"
        style={{ boxShadow: dead ? "none" : "0 0 18px rgba(255,61,110,.35)" }}>
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ background: ghost.kind === "heal" ? "#7CFF6B" : "rgba(255,255,255,.85)" }}
          animate={{ width: `${ghost.pct}%` }}
          transition={{ duration: ghost.kind === "dmg" ? 0.55 : 0.2, ease: "easeOut" }}
        />
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full overflow-hidden"
          style={{ background: "linear-gradient(90deg, #FF2B4E, #FF6B3C 60%, #FFB13C)" }}
          animate={{ width: `${shown}%` }}
          transition={{ duration: 0.18, delay: mainDelay, ease: "easeOut" }}
        >
          <div className="absolute inset-0 hp-stripes" />
          <div className="absolute inset-x-0 top-0 h-[40%] bg-white/30 rounded-full" />
        </motion.div>
        {over > 0 && (
          <div className="absolute inset-y-0 right-0 pulse-glow" style={{ width: `${Math.min(100, over * 2)}%`, background: "linear-gradient(90deg, transparent, rgba(124,255,107,.55))" }} />
        )}
      </div>
      <div className="flex justify-between mt-1.5 px-1 text-[12.5px] font-semibold tabular">
        <span className="text-white/45">{dead ? "повержен" : over > 0 ? "перелечен!" : "здоровье"}</span>
        <span className={over > 0 ? "text-[var(--color-heal)]" : "text-white/80"}>
          {num(left)} <span className="text-white/35">/ {num(max)}</span>
        </span>
      </div>
    </motion.div>
  );
}
