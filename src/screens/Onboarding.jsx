/* Первый запуск: имя → стартовые действия → оценка недели. Три экрана. */
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "../lib/store";
import { Button, Field, TextInput } from "../components/ui";
import BossArt from "../components/BossArt";
import { BOSSES } from "../lib/bosses";
import { PRESET_ACTIONS, PRESET_CATEGORIES, colorOf } from "../lib/presets";
import { parsePoints } from "../lib/input";
import { daysAvailable } from "../lib/game";
import { localDay, num, weekStartOf } from "../lib/time";

export default function Onboarding() {
  const S = useStore();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(S.profile?.display_name || "");
  const [picked, setPicked] = useState(() => new Set(PRESET_ACTIONS.map((p, i) => (p.on ? i : null)).filter((x) => x !== null)));
  const [estimateRaw, setEstimateRaw] = useState("");

  const picks = PRESET_ACTIONS.filter((_, i) => picked.has(i));
  const goodPicked = picks.filter((p) => p.kind === "good");
  const suggestion = useMemo(() => {
    const perWeek = goodPicked.reduce((s, p) => s + p.points, 0) * 4;
    return Math.max(100, Math.round(perWeek / 50) * 50);
  }, [goodPicked]);
  const estimate = parsePoints(estimateRaw) ?? suggestion;
  const today = localDay();
  const days = daysAvailable(weekStartOf(today), today);

  const toggle = (i) => setPicked((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });

  const finish = () => {
    S.finishOnboarding({
      name: name || "Герой",
      estimate,
      picks: picks.map((p) => ({ ...p, cat: PRESET_CATEGORIES.find((c) => c.key === p.cat) })),
    });
  };

  return (
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden no-scrollbar">
      <div className="min-h-full max-w-[480px] mx-auto px-5 safe-top safe-bottom flex flex-col">
        <div className="flex gap-1.5 pt-3 pb-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-1 flex-1 rounded-full" style={{ background: i <= step ? "var(--color-good)" : "rgba(255,255,255,.12)" }} />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={step} className="flex-1 flex flex-col" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
            {step === 0 && (
              <>
                <div className="flex-1">
                  <motion.div className="mb-5" animate={{ y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 2.6 }}>
                    <BossArt boss={BOSSES[0]} size={120} />
                  </motion.div>
                  <h1 className="font-display text-[28px] font-black leading-tight mb-3">Каждую неделю — новый босс</h1>
                  <div className="space-y-2.5 text-[15px] text-white/65 leading-relaxed mb-7">
                    <p>⚔️ Полезное дело — удар. Очки = урон.</p>
                    <p>💚 Слабость лечит босса. Это больно видеть.</p>
                    <p>🏆 Снёс до воскресенья — победа, монеты и босс посильнее.</p>
                  </div>
                  <Field label="Как тебя звать">
                    <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя героя" maxLength={30} />
                  </Field>
                </div>
                <div className="py-5"><Button disabled={!name.trim()} onClick={() => setStep(1)}>Дальше</Button></div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="flex-1">
                  <h1 className="font-display text-[24px] font-black leading-tight mb-2">Чем будешь бить?</h1>
                  <p className="text-[14px] text-white/50 mb-5">Отметь подходящее. Очки, названия и свои действия — потом в настройках.</p>
                  <PresetList title="УДАРЫ" kind="good" picked={picked} onToggle={toggle} />
                  <PresetList title="СЛАБОСТИ" kind="bad" picked={picked} onToggle={toggle} />
                </div>
                <div className="py-5 flex gap-2.5">
                  <div className="w-[38%]"><Button kind="ghost" onClick={() => setStep(0)}>Назад</Button></div>
                  <Button disabled={!goodPicked.length} onClick={() => setStep(2)}>
                    {goodPicked.length ? `Дальше · ${picks.length}` : "Выбери хоть один удар"}
                  </Button>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="flex-1">
                  <h1 className="font-display text-[24px] font-black leading-tight mb-2">Сколько урона за неделю?</h1>
                  <p className="text-[14px] text-white/50 mb-5 leading-relaxed">
                    Это здоровье первого босса. Прикинь честно: сколько очков ты реально наберёшь за обычную неделю.
                    Дальше игра подстроится сама — по твоему темпу, чуть тяжелее.
                  </p>
                  <Field label="Очков за неделю" hint={`Подсказка по выбранным делам: ~${num(suggestion)} (каждое удачное дело 4 раза в неделю)`}>
                    <TextInput inputMode="numeric" value={estimateRaw} onChange={(e) => setEstimateRaw(e.target.value)} placeholder={String(suggestion)} />
                  </Field>
                  {days < 7 && (
                    <div className="mt-4 text-[13.5px] px-4 py-3 rounded-2xl bg-white/[.05] text-white/60 leading-relaxed">
                      До конца этой недели {days} дн., поэтому первый босс будет слабее: ~{num(Math.round((estimate * days) / 7 / 10) * 10)} здоровья.
                    </div>
                  )}
                </div>
                <div className="py-5 flex gap-2.5">
                  <div className="w-[38%]"><Button kind="ghost" onClick={() => setStep(1)}>Назад</Button></div>
                  <Button onClick={finish}>Призвать босса ⚔️</Button>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function PresetList({ title, kind, picked, onToggle }) {
  return (
    <div className="mb-5">
      <div className={`text-[12px] font-bold tracking-[.18em] mb-2 px-1 ${kind === "bad" ? "text-[var(--color-bad)]/70" : "text-white/40"}`}>{title}</div>
      <div className="space-y-2">
        {PRESET_ACTIONS.map((p, i) => {
          if (p.kind !== kind) return null;
          const on = picked.has(i);
          const color = colorOf(p.color, p.kind);
          return (
            <button key={i} onClick={() => onToggle(i)} className="press w-full flex items-center gap-3 px-3.5 min-h-[56px] rounded-2xl border text-left"
              style={{ background: on ? `${color}18` : "rgba(255,255,255,.03)", borderColor: on ? `${color}77` : "rgba(255,255,255,.08)" }}>
              <span className="text-[22px]">{p.emoji}</span>
              <span className="flex-1 min-w-0 text-[15px] font-semibold truncate">{p.title}</span>
              <span className="font-display text-[14px] font-bold tabular" style={{ color }}>{kind === "good" ? `−${p.points}` : `+${p.points}`}</span>
              <span className="w-6 h-6 rounded-lg grid place-items-center text-[14px] font-black shrink-0"
                style={{ background: on ? color : "rgba(255,255,255,.08)", color: "#000" }}>{on ? "✓" : ""}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
