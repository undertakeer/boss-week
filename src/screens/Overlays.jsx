/* Полноэкранные моменты: победа, поражение, новый босс. */
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import BossArt from "../components/BossArt";
import { Button } from "../components/ui";
import { num, plural, weekLabel } from "../lib/time";
import { playDefeat, playVictory } from "../lib/sound";

function Confetti({ count = 70 }) {
  const colors = ["#3CF0FF", "#FFD23C", "#FF5CC8", "#7CFF6B", "#A87CFF", "#FF9A3C"];
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {Array.from({ length: count }, (_, i) => {
        const left = (i * 53) % 100;
        const delay = (i % 12) * 0.07;
        const dur = 2.2 + ((i * 7) % 10) / 6;
        return (
          <motion.span
            key={i}
            className="absolute top-0 rounded-[2px]"
            style={{ left: `${left}%`, width: 7 + (i % 3) * 3, height: 11 + (i % 4) * 2, background: colors[i % colors.length] }}
            initial={{ y: -40, rotate: 0, opacity: 1 }}
            animate={{ y: "105vh", rotate: 360 * (i % 2 ? 2 : -2), x: [0, (i % 2 ? 30 : -30), 0], opacity: [1, 1, 0.8] }}
            transition={{ duration: dur, delay, ease: "easeIn", repeat: 1, repeatDelay: 0.3 }}
          />
        );
      })}
    </div>
  );
}

/** Монеты бегут от нуля до награды */
function CountUp({ to, delay = 0.6 }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf;
    const start = performance.now() + delay * 1000;
    const tick = (t) => {
      const k = Math.min(1, Math.max(0, (t - start) / 900));
      setV(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, delay]);
  return <>{v}</>;
}

function Shell({ children, glow }) {
  return (
    <motion.div
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center px-6 text-center safe-top safe-bottom"
      style={{ background: `radial-gradient(circle at 50% 35%, ${glow}33, #06060A 65%)`, backdropFilter: "blur(6px)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="absolute inset-0 bg-[#06060A]/70 -z-10" />
      {children}
    </motion.div>
  );
}

export function VictoryOverlay({ data, onClose }) {
  useEffect(() => { if (data) playVictory(); }, [data]);
  return (
    <AnimatePresence>
      {data && (
        <Shell glow="#FFD23C">
          <Confetti />
          <motion.div initial={{ scale: 0.3, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: "spring", damping: 11, stiffness: 160, delay: 0.1 }}>
            <div className="text-[12px] font-bold tracking-[.3em] text-[var(--color-gold)]/80 mb-1">НЕДЕЛЯ {weekLabel(data.week.week_start).toUpperCase()}</div>
            <div className="font-display text-[56px] leading-none font-black text-[var(--color-gold)] neon-text">ПОБЕДА</div>
          </motion.div>

          <motion.div className="relative my-6" initial={{ scale: 1, opacity: 1 }} animate={{ scale: [1, 1.1, 0.85], opacity: [1, 1, 0.55], rotate: [0, -6, 4] }} transition={{ duration: 1.2 }}>
            <BossArt boss={data.boss} mood="dead" size={150} />
            <motion.div className="absolute inset-x-[-20px] top-1/2 h-[5px] rounded-full bg-[var(--color-bad)]"
              style={{ boxShadow: "0 0 16px #FF3B5C" }}
              initial={{ scaleX: 0, rotate: -14 }} animate={{ scaleX: 1, rotate: -14 }} transition={{ delay: 0.7, duration: 0.3 }} />
          </motion.div>

          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }} className="w-full max-w-[340px]">
            <div className="text-[18px] font-bold mb-0.5">{data.boss.name} повержен</div>
            <div className="text-[14px] text-white/45 italic mb-5">«{data.boss.lines.death}»</div>

            <div className="grid grid-cols-3 gap-2 mb-5">
              <Stat label="урона" value={num(data.fight.dmg)} />
              <Stat label={plural(data.daysUsed, "день", "дня", "дней")} value={data.daysUsed} />
              <Stat label="ударов" value={data.fight.count} />
            </div>

            <motion.div className="rounded-3xl py-4 mb-6 border border-[var(--color-gold)]/40 bg-[var(--color-gold)]/10"
              initial={{ scale: 0.8 }} animate={{ scale: [0.8, 1.08, 1] }} transition={{ delay: 0.6, duration: 0.5 }}>
              <div className="text-[12px] font-bold text-[var(--color-gold)]/70 tracking-widest mb-0.5">НАГРАДА</div>
              <div className="font-display text-[38px] font-black text-[var(--color-gold)] neon-text tabular">
                +<CountUp to={data.reward} /> 🪙
              </div>
            </motion.div>
            <Button kind="gold" onClick={onClose}>Забрать награду</Button>
            <div className="text-[12.5px] text-white/35 mt-3">Следующий босс придёт в понедельник — он сильнее</div>
          </motion.div>
        </Shell>
      )}
    </AnimatePresence>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-2xl bg-white/[.05] border border-white/8 py-2.5">
      <div className="font-display text-[19px] font-bold tabular">{value}</div>
      <div className="text-[11.5px] text-white/40">{label}</div>
    </div>
  );
}

export function DefeatOverlay({ data, onClose }) {
  useEffect(() => { if (data) playDefeat(); }, [data]);
  return (
    <AnimatePresence>
      {data && (
        <Shell glow="#FF3B5C">
          <motion.div initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
            <div className="text-[12px] font-bold tracking-[.3em] text-white/40 mb-1">НЕДЕЛЯ {weekLabel(data.week.week_start).toUpperCase()}</div>
            <div className="font-display text-[40px] leading-none font-black text-[var(--color-bad)] neon-text">БОСС ВЫЖИЛ</div>
          </motion.div>
          <motion.div className="my-6" animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>
            <BossArt boss={data.boss} mood="win" size={150} />
          </motion.div>
          <div className="w-full max-w-[340px]">
            <div className="text-[15px] text-white/55 italic mb-5">«{data.boss.lines.win}»</div>
            <div className="grid grid-cols-2 gap-2 mb-6">
              <Stat label="осталось здоровья" value={num(data.fight.left)} />
              <Stat label="урона нанесено" value={num(data.fight.dmg)} />
            </div>
            <div className="text-[14px] text-white/50 mb-5 leading-relaxed">
              Он вернётся на этой неделе. Здоровье пересчитано по твоему темпу — реванш реален.
            </div>
            <Button onClick={onClose}>В бой</Button>
          </div>
        </Shell>
      )}
    </AnimatePresence>
  );
}

export function IntroOverlay({ data, onClose }) {
  return (
    <AnimatePresence>
      {data && (
        <Shell glow={data.boss.color}>
          <motion.div className="text-[12px] font-bold tracking-[.3em] text-white/45 mb-2"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            {data.revenge ? "РЕВАНШ" : "НОВЫЙ БОСС"} · {weekLabel(data.week.week_start).toUpperCase()}
          </motion.div>
          <motion.div initial={{ scale: 0, y: 60 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 10, stiffness: 120, delay: 0.2 }}>
            <BossArt boss={data.boss} size={190} />
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="w-full max-w-[340px] mt-5">
            <div className="font-display text-[28px] font-black leading-tight" style={{ color: data.boss.color, textShadow: `0 0 18px ${data.boss.color}88` }}>
              {data.boss.name}
            </div>
            <div className="text-[13.5px] text-white/45 mb-3">{data.boss.epithet}</div>
            <div className="text-[16px] italic text-white/75 mb-5">«{data.boss.lines.intro}»</div>
            <div className="grid grid-cols-2 gap-2 mb-6">
              <Stat label="здоровья" value={num(data.week.hp)} />
              <Stat label="в день" value={`~${num(Math.ceil(data.week.hp / data.week.days_total))}`} />
            </div>
            <Button onClick={onClose}>В бой ⚔️</Button>
          </motion.div>
        </Shell>
      )}
    </AnimatePresence>
  );
}
