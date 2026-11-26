import { memo, useId } from "react";
import { motion } from "framer-motion";

const I = {
  battle: (
    <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5 6 3M3 3l3.5 3.5M14 9l7-7v3l-5.5 5.5" />
  ),
  summary: <path d="M3 3v18h18M7 15l4-4 3 3 5-6" />,
  history: <path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4" />,
  me: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0" />,
};

export const TABS = [
  { id: "battle", label: "Бой" },
  { id: "summary", label: "Сводка" },
  { id: "history", label: "Бои" },
  { id: "me", label: "Я" },
];

/** memo: меню не перерисовывается на каждый удар — иначе framer-motion
    перемеряет раскладку и тап становится тяжелее */
export default memo(function TabBar({ tab, onChange, gap = 0 }) {
  const pill = useId();
  return (
    <nav className="relative shrink-0 z-20" style={{ background: "var(--color-ink)", marginBottom: Math.min(0, gap) }}>
      <div aria-hidden className="edge-fade-bottom pointer-events-none absolute inset-x-0 bottom-full h-8" />
      <div className="px-4 pt-1" style={{ paddingBottom: Math.max(0, gap) }}>
        <div className="flex rounded-[22px] bg-[#13131C] border border-white/10 p-1">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button key={t.id} onClick={() => onChange(t.id)} className="relative flex-1 py-2 rounded-[17px] flex flex-col items-center gap-[3px]"
                style={{ color: active ? "#fff" : "rgba(255,255,255,.4)" }}>
                {active && (
                  <motion.span layoutId={`tab-${pill}`} className="absolute inset-0 rounded-[17px] bg-white/10"
                    transition={{ type: "spring", damping: 30, stiffness: 420 }} />
                )}
                <svg className="relative" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={active && t.id === "battle" ? "var(--color-good)" : "currentColor"}
                  strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{I[t.id]}</svg>
                <span className="relative text-[11px] font-semibold">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
});
