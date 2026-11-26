/* Профиль игрока: уровень и титулы, всё остальное — пункты второго слоя. */
import { useMemo } from "react";
import { motion } from "framer-motion";
import { useStore } from "../lib/store";
import { Card, Row, Toggle } from "../components/ui";
import InstallHint from "../components/InstallHint";
import { TITLES, weekFight, weekResult, xpForLevel } from "../lib/game";
import { emailToLogin } from "../lib/auth";
import { num, plural } from "../lib/time";

export default function Me({ onOpen }) {
  const S = useStore();
  const { level, streak, coins } = S.game;

  const record = useMemo(() => {
    let won = 0, lost = 0;
    for (const w of S.weeks) {
      const r = weekResult(w, weekFight(S.hits, w), S.now);
      if (r === "won") won++;
      if (r === "lost") lost++;
    }
    return { won, lost };
  }, [S.weeks, S.hits, S.now]);

  const R = 46, C = 2 * Math.PI * R;
  const goodCount = S.actions.filter((a) => !a.archived).length;

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar">
      <div className="safe-top px-4 pb-28">
        <div className="flex items-center gap-4 pt-3 pb-5">
          <div className="relative w-[112px] h-[112px] shrink-0">
            <svg viewBox="0 0 112 112" className="absolute inset-0 -rotate-90">
              <circle cx="56" cy="56" r={R} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="9" />
              <motion.circle cx="56" cy="56" r={R} fill="none" stroke="var(--color-good)" strokeWidth="9" strokeLinecap="round"
                strokeDasharray={C} initial={{ strokeDashoffset: C }} animate={{ strokeDashoffset: C * (1 - level.progress) }}
                transition={{ duration: 1, ease: "easeOut" }} style={{ filter: "drop-shadow(0 0 6px #3CF0FF)" }} />
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <div className="font-display text-[34px] font-black leading-none">{level.level}</div>
                <div className="text-[11px] text-white/45 font-semibold mt-0.5">уровень</div>
              </div>
            </div>
          </div>
          <div className="min-w-0">
            <div className="font-display text-[22px] font-black truncate">{S.profile?.display_name || "Герой"}</div>
            <div className="text-[15px] font-bold text-[var(--color-good)]">{level.title}</div>
            <div className="text-[12.5px] text-white/40 mt-1">
              {num(level.into)} / {num(level.need)} опыта до {level.level + 1} ур.
            </div>
            <div className="text-[12px] text-white/30 mt-0.5">@{emailToLogin(S.session?.user?.email)}</div>
          </div>
        </div>

        <InstallHint className="mb-5" />

        <div className="grid grid-cols-4 gap-2 mb-5">
          <Stat value={record.won} label={plural(record.won, "победа", "победы", "побед")} color="var(--color-gold)" />
          <Stat value={record.lost} label={plural(record.lost, "поражение", "поражения", "поражений")} />
          <Stat value={streak.best} label="лучшая серия" color="#FF9A3C" />
          <Stat value={num(coins.balance)} label="монет" color="var(--color-gold)" />
        </div>

        <Card className="p-4 mb-5">
          <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-3">ТИТУЛЫ</div>
          <div className="space-y-2">
            {TITLES.map((t) => {
              const got = level.level >= t.level;
              const current = level.title === t.title;
              return (
                <div key={t.level} className="flex items-center gap-3">
                  <span className="w-11 text-[12.5px] font-bold text-white/40 tabular">ур. {t.level}</span>
                  <span className={`flex-1 text-[14.5px] font-semibold ${got ? "" : "text-white/25"}`} style={current ? { color: "var(--color-good)" } : undefined}>
                    {got ? "🏅" : "🔒"} {t.title}
                  </span>
                  {!got && <span className="text-[11.5px] text-white/30 tabular">{num(xpForLevel(t.level) - level.xp)} оп.</span>}
                </div>
              );
            })}
          </div>
          <div className="text-[12px] text-white/30 mt-3 leading-relaxed">Опыт = весь нанесённый урон. Слабости его не отнимают — уровень только растёт.</div>
        </Card>

        <Card className="mb-5 divide-y divide-white/[.06] overflow-hidden">
          <Row icon="🪙" title="Магазин усилений" hint="щит, двойной урон, заморозка" onClick={() => onOpen("shop")} />
          <Row icon="⚔️" title="Действия" hint={`${goodCount} ${plural(goodCount, "действие", "действия", "действий")}`} onClick={() => onOpen("actions")} />
          <Row icon="🗂️" title="Категории" hint={`${S.categories.length} шт.`} onClick={() => onOpen("categories")} />
          <Row icon="⚡️" title="Криты и комбо" hint={`${S.rules.filter((r) => r.on).length} правил включено`} onClick={() => onOpen("crit")} />
          <Row icon="🔔" title="Вечернее напоминание" hint={S.profile?.reminder_on ? `в ${S.profile.reminder_time}` : "выключено"} onClick={() => onOpen("reminder")} />
        </Card>

        <Card className="px-4 py-2 mb-5">
          <Toggle on={S.device.sound !== false} onChange={(v) => S.setDevice({ sound: v })} label="🔊 Звуки ударов" hint="На этом устройстве" />
        </Card>

        <Card className="p-4 mb-5">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[15px] font-semibold">Отступ под нижним меню</span>
            <span className="text-[13px] font-bold text-white/50 tabular">{S.device.tabGap > 0 ? "+" : ""}{S.device.tabGap} px</span>
          </div>
          <div className="text-[12.5px] text-white/40 mb-3">У разных iPhone край экрана в разном месте. Подвинь, чтобы меню стояло удобно.</div>
          <input type="range" min={-24} max={32} step={2} value={S.device.tabGap} onChange={(e) => S.setDevice({ tabGap: Number(e.target.value) })}
            className="w-full accent-[#3CF0FF]" aria-label="Отступ под нижним меню" />
        </Card>

        <Card className="mb-6 divide-y divide-white/[.06] overflow-hidden">
          <Row icon="🔑" title="Сменить пароль" onClick={() => onOpen("password")} />
          <Row icon="🚪" title="Выйти" danger onClick={S.signOut} right={<span />} />
        </Card>

        <div className="text-center text-[11.5px] text-white/25 leading-relaxed">
          Время игры — ташкентское. Неделя: пн 00:00 — вс 23:59.<br />Прогресс хранится в базе и не пропадёт при смене телефона.
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label, color }) {
  return (
    <div className="rounded-2xl bg-white/[.04] border border-white/[.08] py-3 text-center min-w-0">
      <div className="font-display text-[20px] font-black tabular" style={{ color }}>{value}</div>
      <div className="text-[10.5px] text-white/40 leading-tight px-1">{label}</div>
    </div>
  );
}
