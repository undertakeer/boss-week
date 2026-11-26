/* Главный экран — бой. Сверху босс и полоса здоровья, снизу крупные
   кнопки. Одно касание = один удар, без меню и подтверждений. */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import { useStore } from "../lib/store";
import BossArt from "../components/BossArt";
import HpBar from "../components/HpBar";
import { Burst, Flash, FloatNum } from "../components/Fx";
import { Empty } from "../components/ui";
import { VictoryOverlay, DefeatOverlay, IntroOverlay } from "./Overlays";
import { computeHit, comboMult, weekFight, winReward, QUEST_SIZE } from "../lib/game";
import { colorOf } from "../lib/presets";
import { bossForTier, pick } from "../lib/bosses";
import { addDays, daysBetween, leftLabel, localDay, num, plural } from "../lib/time";
import { readCache, writeCache } from "../lib/cache";
import { playHeal, playHit, playShield, setSoundEnabled, warmUpSound } from "../lib/sound";

const UNDO_MS = 5000;

export default function Battle({ onOpenShop, onOpenDay, onAddAction }) {
  const S = useStore();
  const { game, actions, hits, purchases, weeks, uid, now, rules, comboOn, device } = S;
  const { week, boss, fight, plan, streak, coins, level, quest, questDone, shields, doubleToday, counts } = game;

  const bossCtl = useAnimationControls();
  const [mood, setMood] = useState("idle");
  const [fx, setFx] = useState([]);
  const [flash, setFlash] = useState(null);
  const [speech, setSpeech] = useState(null);
  const [undo, setUndo] = useState(null);
  const [victory, setVictory] = useState(null);
  const [overlay, setOverlay] = useState(null); // { type: "won" | "lost" | "intro", data }
  const moodTimer = useRef(null);

  useEffect(() => { setSoundEnabled(device.sound !== false); warmUpSound(); }, [device.sound]);

  const good = useMemo(() => actions.filter((a) => a.kind === "good" && !a.archived).sort(byPos), [actions]);
  const bad = useMemo(() => actions.filter((a) => a.kind === "bad" && !a.archived).sort(byPos), [actions]);

  // сколько ударит каждая кнопка прямо сейчас — с критом, комбо и заданием
  const preview = useMemo(() => {
    const m = new Map();
    for (const a of good) {
      m.set(a.id, computeHit({ action: a, atMs: now, hits, purchases, actions, rules, seed: uid || "", comboOn }));
    }
    return m;
  }, [good, now, hits, purchases, actions, rules, uid, comboOn]);

  /* ---------- итоги прошлой недели и представление нового босса ---------- */
  useEffect(() => {
    if (!week || !uid || overlay || victory) return;
    const seenKey = (k) => `seen:${uid}:${k}`;
    const prevWs = addDays(week.week_start, -7);
    const prev = weeks.find((w) => w.week_start === prevWs);
    if (prev && !readCache(seenKey(`res:${prevWs}`), false)) {
      const f = weekFight(hits, prev);
      const pb = { ...bossForTier(prev.tier), name: prev.boss_name || bossForTier(prev.tier).name };
      writeCache(seenKey(`res:${prevWs}`), true);
      if (f.killedAt) {
        // победу уже праздновали в момент удара — не повторяем
        if (!readCache(seenKey(`won:${prevWs}`), false)) {
          // eslint-disable-next-line react-hooks/set-state-in-effect -- показ итогов один раз
          setOverlay({ type: "won", data: { week: prev, boss: pb, fight: f, reward: winReward(prev.tier), daysUsed: daysUsed(prev, f) } });
          return;
        }
      } else {
        setOverlay({ type: "lost", data: { week: prev, boss: pb, fight: f } });
        return;
      }
    }
    if (!readCache(seenKey(`intro:${week.week_start}`), false)) {
      writeCache(seenKey(`intro:${week.week_start}`), true);
      const revenge = Boolean(prev && prev.tier === week.tier);
      setOverlay({ type: "intro", data: { week, boss, revenge } });
    }
  }, [week, weeks, uid, overlay, victory, hits, boss]);

  const pushFx = useCallback((items) => {
    const withIds = items.map((x) => ({ ...x, id: Math.random() }));
    setFx((list) => [...list.slice(-14), ...withIds]);
    setTimeout(() => setFx((list) => list.filter((x) => !withIds.includes(x))), 1500);
  }, []);

  const setMoodFor = (m, ms) => {
    clearTimeout(moodTimer.current);
    setMood(m);
    moodTimer.current = setTimeout(() => setMood("idle"), ms);
  };

  const say = (text) => {
    if (!text) return;
    setSpeech({ text, id: Math.random() });
  };
  useEffect(() => {
    if (!speech) return;
    const t = setTimeout(() => setSpeech(null), 1900);
    return () => clearTimeout(t);
  }, [speech]);

  /* ---------- удар ---------- */
  const strike = (action) => {
    const res = S.hit(action);
    const { row, before, after } = res;
    const dead = before?.killedAt;
    const color = colorOf(action.color, action.kind);
    const dx = Math.round((Math.random() - 0.5) * 120);

    if (row.kind === "good") {
      const kill = !before?.killedAt && after?.killedAt;
      const labels = [row.crit && "КРИТ!", row.quest && "ЗАДАНИЕ", row.doubled && "×2"].filter(Boolean);
      pushFx([
        { type: "num", kind: "dmg", text: `−${num(row.amount)}`, crit: row.crit || row.mult >= 2, kill, dx, label: labels.join(" · ") },
        { type: "burst", kind: kill ? "kill" : "dmg", colors: [color, "#fff", "#FFD23C"], n: kill ? 40 : row.crit ? 22 : 14, power: kill ? 200 : row.crit ? 130 : 90, seed: Math.random() },
      ]);
      setFlash({ id: Math.random(), color: row.crit || kill ? "#FFD23Caa" : `${color}88`, strong: row.crit || kill });
      playHit(row.crit || kill);
      if (!dead) {
        const k = row.crit ? 1.6 : 1;
        bossCtl.start({
          x: [0, -14 * k, 12 * k, -8 * k, 5, 0],
          rotate: [0, -4 * k, 3 * k, -1, 0],
          scaleY: [1, 0.86, 1.06, 1],
          scaleX: [1, 1.1, 0.96, 1],
          transition: { duration: 0.42 },
        });
        setMoodFor("hurt", 420);
        if (Math.random() < 0.45) say(pick(boss.lines.hit));
      }
      if (kill) {
        setUndo(null);
        bossCtl.start({ scale: [1, 1.25, 0], rotate: [0, -12, 40], opacity: [1, 1, 0], transition: { duration: 0.9, delay: 0.15 } });
        writeCache(`seen:${uid}:won:${res.week.week_start}`, true);
        setTimeout(() => {
          setVictory({ week: res.week, boss, fight: after, reward: winReward(res.week.tier), daysUsed: daysUsed(res.week, after) });
        }, 1050);
        return;
      }
    } else if (row.shielded) {
      pushFx([{ type: "num", kind: "shield", text: "🛡 0", label: "ЩИТ ПОГЛОТИЛ", dx }]);
      setFlash({ id: Math.random(), color: "#9BE7FF66" });
      playShield();
    } else {
      pushFx([
        { type: "num", kind: "heal", text: `+${num(row.amount)}`, label: dead ? "ему уже всё равно" : "ОТХИЛ", dx },
        { type: "burst", kind: "heal", colors: ["#7CFF6B", "#C9FFB8", "#3CFFB4"], n: 12 },
      ]);
      setFlash({ id: Math.random(), color: "#FF3B5C55" });
      playHeal();
      if (!dead) {
        bossCtl.start({ scale: [1, 1.12, 1.04, 1], y: [0, -10, 0], transition: { duration: 0.7 } });
        setMoodFor("heal", 1000);
        say(pick(boss.lines.heal));
      }
    }
    setUndo({ row, at: Date.now() });
  };

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [undo]);

  const doUndo = () => {
    if (!undo) return;
    S.removeHit(undo.row.id);
    setUndo(null);
    bossCtl.start({ x: 0, rotate: 0, scale: 1, scaleX: 1, scaleY: 1, opacity: 1, transition: { duration: 0.2 } });
  };

  /* ---------- пустые состояния ---------- */
  if (!week || !boss) {
    return (
      <div className="h-full grid place-items-center px-8 text-center">
        <div>
          <div className="text-[44px] mb-3 animate-pulse">⚔️</div>
          <div className="text-white/50 text-[15px]">
            {S.online ? "Призываем босса…" : "Для первого боя нужен интернет — подключись, и босс появится"}
          </div>
        </div>
      </div>
    );
  }

  const dead = Boolean(fight.killedAt);
  const combo = comboOn ? comboMult(streak.before) : 1;
  const qCount = Math.min(questDone.count, QUEST_SIZE);

  return (
    <div className="relative h-full flex flex-col">
      {/* ---------- верх: статус игрока ---------- */}
      <div className="safe-top px-4 shrink-0">
        <div className="flex items-center gap-2 pt-1">
          <Pill>
            <span className="text-[var(--color-good)] font-display font-bold">{level.level}</span>
            <span className="text-white/50 text-[12px]">ур.</span>
          </Pill>
          <Pill title="Серия дней с плюсом">
            <span className={streak.current > 0 ? "" : "grayscale opacity-50"}>🔥</span>
            <span className="font-bold tabular">{streak.current}</span>
            {combo > 1 && <span className="text-[var(--color-gold)] text-[12px] font-bold">×{combo}</span>}
          </Pill>
          {doubleToday && <Pill><span>⚡️</span><span className="text-[12px] font-bold text-[var(--color-gold)]">×2 сегодня</span></Pill>}
          {shields > 0 && <Pill><span>🛡</span><span className="font-bold">{shields}</span></Pill>}
          <div className="flex-1" />
          <button onClick={onOpenShop} className="press flex items-center gap-1.5 h-9 pl-3 pr-3.5 rounded-full bg-[var(--color-gold)]/12 border border-[var(--color-gold)]/30">
            <span>🪙</span>
            <span className="font-display font-bold text-[14px] text-[var(--color-gold)] tabular">{num(coins.balance)}</span>
          </button>
        </div>
      </div>

      {/* ---------- арена ---------- */}
      <div className="relative shrink-0 overflow-hidden" style={{ height: "clamp(168px, 27vh, 260px)" }}>
        <div className="absolute inset-0 pulse-glow" style={{ background: `radial-gradient(ellipse at 50% 55%, ${dead ? "#ffffff10" : boss.color + "30"}, transparent 62%)` }} />
        <div className="absolute inset-x-[-40%] bottom-[-35%] h-[70%] arena-floor" />
        <div className="absolute left-1/2 bottom-[9%] w-[150px] h-[22px] -translate-x-1/2 rounded-[50%] bg-black/70 blur-[6px]" />

        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div animate={dead ? { y: 0 } : { y: [0, -9, 0] }} transition={dead ? {} : { duration: 2.8, repeat: Infinity, ease: "easeInOut" }}>
            <motion.div animate={bossCtl} style={{ opacity: 1 }}>
              <BossArt boss={boss} mood={dead ? "dead" : mood} size={Math.min(172, Math.round(typeof window !== "undefined" ? window.innerHeight * 0.19 : 160))} />
            </motion.div>
          </motion.div>
        </div>

        {dead && (
          <motion.div initial={{ scale: 2, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: -8 }}
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-4 py-1.5 rounded-xl border-[3px] border-[var(--color-gold)] text-[var(--color-gold)] font-display font-black text-[22px] tracking-wider neon-text bg-black/40">
            ПОВЕРЖЕН
          </motion.div>
        )}

        <AnimatePresence>
          {speech && (
            <motion.div key={speech.id}
              initial={{ opacity: 0, scale: 0.7, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8 }}
              className="absolute right-3 top-3 max-w-[46%] px-3 py-2 rounded-2xl rounded-br-sm bg-white text-black text-[13px] font-semibold leading-snug shadow-lg">
              {speech.text}
            </motion.div>
          )}
        </AnimatePresence>

        {fx.map((f) => (f.type === "num" ? <FloatNum key={f.id} fx={f} /> : <Burst key={f.id} fx={f} />))}
      </div>

      {/* ---------- имя и здоровье ---------- */}
      <div className="px-4 shrink-0">
        <div className="flex items-baseline gap-2 mb-1.5 min-w-0">
          <h1 className="font-display text-[19px] font-extrabold whitespace-nowrap shrink-0" style={{ color: dead ? "#ffffff80" : boss.color, textShadow: dead ? "none" : `0 0 14px ${boss.color}77` }}>
            {boss.name}
          </h1>
          <span className="text-[12px] text-white/35 truncate min-w-0">{boss.epithet}</span>
        </div>
        <HpBar left={fight.left} max={fight.hp} dead={dead} />

        <div className="grid grid-cols-2 gap-2 mt-2.5">
          <Tile icon="⏳" title={leftLabel(plan.timeLeft)} sub="до конца недели" />
          {dead ? (
            <Tile icon="🏆" title="Повержен" sub="новый — в понедельник" accent="var(--color-gold)" />
          ) : plan.done ? (
            <Tile icon="✅" title="План дня ✓" sub={plan.todayNet > plan.plan ? `+${num(plan.todayNet - plan.plan)} сверх` : "выполнен"} accent="var(--color-heal)" />
          ) : (
            <Tile icon="🎯" title={`ещё ${num(plan.leftToday)}`} sub={`план на день: ${num(plan.plan)}`} accent="var(--color-good)" onClick={onOpenDay} />
          )}
        </div>
      </div>

      {/* ---------- кнопки ---------- */}
      <div className="relative flex-1 min-h-0 mt-2">
        <div className="absolute inset-x-0 top-0 h-3 bg-gradient-to-b from-[var(--color-ink)] to-transparent z-10 pointer-events-none" />
        <div className="h-full overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar px-4 pt-2 pb-28">
          {!good.length && !bad.length ? (
            <Empty emoji="🗡️" title="Нечем бить" text="Добавь свои полезные дела и слабости — каждое станет кнопкой удара." action="Добавить действие" onAction={onAddAction} />
          ) : (
            <>
              {good.length > 0 && (
                <div className="flex items-center justify-between mb-2 px-1">
                  <span className="text-[12px] font-bold tracking-[.18em] text-white/40">УДАРЫ</span>
                  <button onClick={onOpenDay} className="text-[12.5px] font-semibold text-white/45">
                    ⭐ задание {qCount}/{Math.min(QUEST_SIZE, quest.length)} · сегодня {hitsToday(hits, S.today)} ›
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                {good.map((a) => (
                  <ActionButton key={a.id} action={a} onTap={strike} count={counts.get(a.id) || 0}
                    preview={preview.get(a.id)} quest={quest.includes(a.id) && !questDone.done.has(a.id)} />
                ))}
              </div>
              {bad.length > 0 && (
                <>
                  <div className="mt-5 mb-2 px-1 text-[12px] font-bold tracking-[.18em] text-[var(--color-bad)]/70">СЛАБОСТИ — ЛЕЧАТ БОССА</div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {bad.map((a) => (
                      <ActionButton key={a.id} action={a} onTap={strike} count={counts.get(a.id) || 0} shield={shields > 0} />
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* ---------- отмена последнего касания ---------- */}
      <AnimatePresence>
        {undo && (
          <motion.div key={undo.row.id}
            initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
            className="absolute left-4 right-4 z-30" style={{ bottom: 8 }}>
            <div className="relative overflow-hidden flex items-center gap-3 pl-4 pr-2 h-[52px] rounded-2xl bg-[#1A1A24] border border-white/12 shadow-2xl">
              <span className="text-[18px]">{undo.row.emoji}</span>
              <span className="flex-1 min-w-0 truncate text-[14px] font-semibold">
                {undo.row.title}{" "}
                <span className={undo.row.kind === "good" ? "text-[var(--color-good)]" : undo.row.shielded ? "text-sky-200" : "text-[var(--color-heal)]"}>
                  {undo.row.kind === "good" ? `−${undo.row.amount}` : undo.row.shielded ? "щит" : `+${undo.row.amount} боссу`}
                </span>
              </span>
              <button onClick={doUndo} className="press h-10 px-4 rounded-xl bg-white/10 text-[14px] font-bold">Отменить</button>
              <motion.div className="absolute left-0 bottom-0 h-[3px] bg-white/30" initial={{ width: "100%" }} animate={{ width: "0%" }} transition={{ duration: UNDO_MS / 1000, ease: "linear" }} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Flash flash={flash} />

      <VictoryOverlay data={victory} onClose={() => setVictory(null)} />
      <DefeatOverlay data={overlay?.type === "lost" ? overlay.data : null} onClose={() => setOverlay(null)} />
      <VictoryOverlay data={overlay?.type === "won" ? overlay.data : null} onClose={() => setOverlay(null)} />
      <IntroOverlay data={overlay?.type === "intro" ? overlay.data : null} onClose={() => setOverlay(null)} />
    </div>
  );
}

function daysUsed(week, fight) {
  if (!fight.killedAt) return week.days_total;
  return Math.max(1, daysBetween(week.week_start, localDay(Date.parse(fight.killedAt))) + 1);
}

const byPos = (a, b) => a.position - b.position || (a.created_at < b.created_at ? -1 : 1);
const hitsToday = (hits, today) => {
  const n = hits.filter((h) => h.day === today).length;
  return `${n} ${plural(n, "отметка", "отметки", "отметок")}`;
};

function Pill({ children, title }) {
  return (
    <div title={title} className="flex items-center gap-1 h-9 px-3 rounded-full bg-white/[.05] border border-white/10 text-[14px]">
      {children}
    </div>
  );
}

function Tile({ icon, title, sub, accent, onClick }) {
  return (
    <button onClick={onClick} disabled={!onClick} className="flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/[.04] border border-white/[.08] text-left min-w-0">
      <span className="text-[18px] shrink-0">{icon}</span>
      <span className="min-w-0">
        <span className="block font-display text-[15px] font-bold tabular truncate" style={{ color: accent || "#fff" }}>{title}</span>
        <span className="block text-[11.5px] text-white/40 truncate">{sub}</span>
      </span>
    </button>
  );
}

function ActionButton({ action, onTap, count, preview, quest, shield }) {
  const isGood = action.kind === "good";
  const color = colorOf(action.color, action.kind);
  const [ripple, setRipple] = useState(0);
  const amount = isGood ? preview?.amount ?? action.points : action.points;
  const boosted = isGood && preview && preview.mult > 1;

  return (
    <motion.button
      whileTap={{ scale: 0.93 }}
      transition={{ type: "spring", damping: 15, stiffness: 500 }}
      onClick={() => { setRipple((r) => r + 1); onTap(action); }}
      className="relative overflow-hidden min-h-[86px] rounded-[20px] p-3 text-left flex flex-col justify-between"
      style={{
        background: `linear-gradient(145deg, ${color}26, ${color}0a 60%), #0E0E15`,
        border: `1.5px solid ${color}55`,
        boxShadow: `0 0 0 1px #000 inset, 0 6px 20px -8px ${color}66`,
      }}
    >
      {ripple > 0 && (
        <span key={ripple} className="fx-ripple absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(circle, ${color}88, transparent 70%)` }} />
      )}
      <div className="relative flex items-start justify-between gap-1">
        <span className="text-[26px] leading-none">{action.emoji || (isGood ? "⚔️" : "💀")}</span>
        <span className="flex flex-col items-end">
          <span className="font-display text-[17px] font-black tabular leading-none" style={{ color, textShadow: `0 0 10px ${color}88` }}>
            {isGood ? `−${num(amount)}` : `+${num(amount)}`}
          </span>
          {boosted && <span className="text-[10.5px] font-bold text-[var(--color-gold)] mt-0.5">×{preview.mult}{preview.crit ? " крит" : ""}</span>}
          {!isGood && shield && <span className="text-[10.5px] font-bold text-sky-200 mt-0.5">🛡 под щитом</span>}
        </span>
      </div>
      <div className="relative flex items-end gap-1 mt-2">
        <span className="flex-1 min-w-0 text-[14px] font-semibold leading-tight line-clamp-2">{action.title}</span>
        {quest && <span className="text-[13px] shrink-0" title="Задание дня: ×1.5">⭐</span>}
        {count > 0 && <span className="shrink-0 text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-white/12">×{count}</span>}
      </div>
    </motion.button>
  );
}
