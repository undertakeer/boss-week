import { useId } from "react";
import { motion } from "framer-motion";

export function Button({ children, kind = "primary", className = "", ...rest }) {
  const styles = {
    primary: "bg-[var(--color-good)] text-black shadow-[0_0_24px_rgba(60,240,255,.35)]",
    danger: "bg-rose-500/15 text-rose-300 border border-rose-400/25",
    ghost: "bg-white/[.06] text-white border border-white/10",
    gold: "bg-[var(--color-gold)] text-black shadow-[0_0_24px_rgba(255,210,60,.35)]",
  };
  return (
    <button
      className={`press w-full min-h-[52px] rounded-2xl px-5 font-bold text-[16px] disabled:opacity-35 disabled:shadow-none ${styles[kind]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="block text-[13px] font-semibold text-white/50 mb-1.5 px-1">{label}</span>
      {children}
      {hint && <span className="block text-[12px] text-white/35 mt-1.5 px-1 leading-snug">{hint}</span>}
    </label>
  );
}

export function TextInput({ className = "", ...rest }) {
  return (
    <input
      className={`w-full min-w-0 h-[52px] rounded-2xl bg-white/[.06] border border-white/10 px-4 text-[16px] text-white placeholder:text-white/25 outline-none focus:border-[var(--color-good)]/60 ${className}`}
      {...rest}
    />
  );
}

/** Переключатель-сегменты. У каждой пилюли свой layoutId через useId —
    два одинаковых на экране намертво ломают переключение. */
export function Segmented({ value, onChange, options, size = "md" }) {
  const id = useId();
  return (
    <div className="flex p-1 rounded-2xl bg-white/[.05] border border-white/8">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`relative flex-1 min-w-0 rounded-xl font-semibold ${size === "sm" ? "py-1.5 text-[13px]" : "py-2.5 text-[14px]"}`}
            style={{ color: active ? "#fff" : "rgba(255,255,255,.45)" }}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-xl"
                style={{ background: o.color ? `${o.color}26` : "rgba(255,255,255,.1)", boxShadow: o.color ? `inset 0 0 0 1px ${o.color}55` : "none" }}
                transition={{ type: "spring", damping: 30, stiffness: 420 }}
              />
            )}
            <span className="relative truncate block px-1">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ active, onClick, children, color = "#3CF0FF" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="press shrink-0 min-h-[36px] px-3.5 rounded-full text-[13.5px] font-semibold border whitespace-nowrap"
      style={{
        background: active ? `${color}22` : "rgba(255,255,255,.04)",
        borderColor: active ? `${color}88` : "rgba(255,255,255,.1)",
        color: active ? "#fff" : "rgba(255,255,255,.6)",
      }}
    >
      {children}
    </button>
  );
}

export function Toggle({ on, onChange, label, hint }) {
  return (
    <button type="button" onClick={() => onChange(!on)} className="w-full flex items-center gap-3 text-left min-h-[52px]">
      <span className="flex-1 min-w-0">
        <span className="block text-[15.5px] font-semibold">{label}</span>
        {hint && <span className="block text-[12.5px] text-white/40 leading-snug mt-0.5">{hint}</span>}
      </span>
      <span className="relative w-[50px] h-[30px] rounded-full shrink-0 transition-colors" style={{ background: on ? "var(--color-good)" : "rgba(255,255,255,.14)" }}>
        <span className="absolute top-[3px] w-6 h-6 rounded-full bg-white transition-all shadow" style={{ left: on ? 23 : 3 }} />
      </span>
    </button>
  );
}

/** Пункт меню второго слоя */
export function Row({ icon, title, hint, right, onClick, danger }) {
  return (
    <button onClick={onClick} className="press w-full flex items-center gap-3 px-4 min-h-[60px] text-left">
      <span className="w-9 h-9 rounded-xl bg-white/[.06] grid place-items-center text-[18px] shrink-0">{icon}</span>
      <span className="flex-1 min-w-0">
        <span className={`block text-[15.5px] font-semibold truncate ${danger ? "text-rose-300" : ""}`}>{title}</span>
        {hint && <span className="block text-[12.5px] text-white/40 truncate">{hint}</span>}
      </span>
      {right ?? <span className="text-white/25 text-[20px]">›</span>}
    </button>
  );
}

export function Card({ children, className = "", style }) {
  return (
    <div className={`rounded-[22px] bg-white/[.04] border border-white/[.08] ${className}`} style={style}>
      {children}
    </div>
  );
}

export function SheetHeader({ title, onClose, right }) {
  return (
    <div className="flex items-center gap-3 px-5 pb-3">
      <h2 className="flex-1 min-w-0 font-display text-[20px] font-bold truncate">{title}</h2>
      {right}
      {onClose && (
        <button onClick={onClose} className="press h-9 px-3.5 rounded-full bg-white/[.07] text-[14px] font-semibold text-white/70">
          Закрыть
        </button>
      )}
    </div>
  );
}

/** Пустое место — не пустое: эмодзи, фраза, кнопка */
export function Empty({ emoji, title, text, action, onAction }) {
  return (
    <div className="text-center px-8 py-10">
      <div className="text-[44px] mb-3">{emoji}</div>
      <div className="font-display text-[17px] font-bold mb-1.5">{title}</div>
      {text && <div className="text-[14px] text-white/45 leading-relaxed mb-5">{text}</div>}
      {action && <div className="max-w-[260px] mx-auto"><Button onClick={onAction}>{action}</Button></div>}
    </div>
  );
}
