/* История боёв: все недели, исход, сколько осталось у босса, сколько нанесено. */
import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import Sheet from "../components/Sheet";
import BossArt from "../components/BossArt";
import { Card, Empty, SheetHeader } from "../components/ui";
import { HitList } from "./Sheets";
import { bossForTier } from "../lib/bosses";
import { dayTotals, weekFight, weekResult } from "../lib/game";
import { WEEKDAYS, addDays, num, weekLabel } from "../lib/time";

const RES = {
  won: { label: "Победа", color: "#FFD23C", bg: "rgba(255,210,60,.12)" },
  lost: { label: "Поражение", color: "#FF3B5C", bg: "rgba(255,59,92,.12)" },
  active: { label: "Идёт бой", color: "#3CF0FF", bg: "rgba(60,240,255,.12)" },
};

export default function History() {
  const S = useStore();
  const [open, setOpen] = useState(null);

  const rows = useMemo(() => [...S.weeks]
    .sort((a, b) => (a.week_start < b.week_start ? 1 : -1))
    .map((w) => {
      const fight = weekFight(S.hits, w);
      const boss = { ...bossForTier(w.tier), name: w.boss_name || bossForTier(w.tier).name };
      return { w, fight, boss, result: weekResult(w, fight, S.now) };
    }), [S.weeks, S.hits, S.now]);

  const won = rows.filter((r) => r.result === "won").length;
  const lost = rows.filter((r) => r.result === "lost").length;
  const current = open && rows.find((r) => r.w.week_start === open);

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar">
      <div className="safe-top px-4 pb-28">
        <h1 className="font-display text-[26px] font-black pt-2">Бои</h1>
        <div className="text-[13.5px] text-white/45 mb-4">
          {rows.length ? `${won} побед · ${lost} поражений · ${rows.length} недель` : "Здесь будут все недели"}
        </div>

        {!rows.length && <Empty emoji="🏟️" title="Первый бой ещё идёт" text="Когда неделя закончится, здесь появится её итог." />}

        <div className="space-y-2.5">
          {rows.map(({ w, fight, boss, result }) => {
            const r = RES[result];
            const pct = Math.round((fight.left / w.hp) * 100);
            return (
              <button key={w.week_start} onClick={() => setOpen(w.week_start)} className="press w-full text-left">
                <Card className="p-3.5 flex items-center gap-3">
                  <div className="w-[58px] h-[58px] grid place-items-center shrink-0">
                    <BossArt boss={boss} size={54} mood={result === "won" ? "dead" : result === "lost" ? "win" : "idle"} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-[15px] font-bold truncate">{boss.name}</span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0" style={{ color: r.color, background: r.bg }}>{r.label}</span>
                    </div>
                    <div className="text-[12.5px] text-white/40 mb-1.5">{weekLabel(w.week_start)} · урон {num(fight.dmg)} · хил {num(fight.heal)}</div>
                    <div className="h-[6px] rounded-full bg-white/[.07] overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct)}%`, background: "linear-gradient(90deg,#FF2B4E,#FFB13C)" }} />
                    </div>
                    <div className="text-[11.5px] text-white/35 mt-1 tabular">
                      {result === "won" ? "добит" : `у босса осталось ${num(fight.left)} из ${num(w.hp)}`}
                    </div>
                  </div>
                </Card>
              </button>
            );
          })}
        </div>
      </div>

      <Sheet open={Boolean(current)} onClose={() => setOpen(null)} tall>
        {current && <WeekDetail row={current} onClose={() => setOpen(null)} />}
      </Sheet>
    </div>
  );
}

function WeekDetail({ row, onClose }) {
  const S = useStore();
  const { w, fight, boss, result } = row;
  const list = S.hits.filter((h) => h.week_start === w.week_start).sort((a, b) => (a.at < b.at ? 1 : -1));
  const totals = dayTotals(list);
  const days = Array.from({ length: 7 }, (_, i) => addDays(w.week_start, i));
  const max = Math.max(1, ...days.map((d) => Math.max(totals.get(d)?.dmg || 0, totals.get(d)?.heal || 0)));
  const r = RES[result];

  return (
    <>
      <SheetHeader title={weekLabel(w.week_start)} onClose={onClose} />
      <div className="px-5 pb-8">
        <div className="flex items-center gap-4 mb-4">
          <BossArt boss={boss} size={84} mood={result === "won" ? "dead" : result === "lost" ? "win" : "idle"} />
          <div className="min-w-0">
            <div className="font-display text-[19px] font-black truncate" style={{ color: boss.color }}>{boss.name}</div>
            <div className="text-[13px] font-bold" style={{ color: r.color }}>{r.label}</div>
            <div className="text-[12.5px] text-white/40">здоровье {num(w.hp)}{w.days_total < 7 ? ` · неделя на ${w.days_total} дн.` : ""}</div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mb-5">
          <Mini value={num(fight.dmg)} label="урона" color="var(--color-good)" />
          <Mini value={num(fight.heal)} label="отхила" color="var(--color-heal)" />
          <Mini value={result === "won" ? "0" : num(fight.left)} label="осталось" />
        </div>

        <Card className="p-4 mb-5">
          <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-3">ПО ДНЯМ</div>
          <div className="flex items-end gap-1.5 h-[110px]">
            {days.map((d, i) => {
              const t = totals.get(d) || { dmg: 0, heal: 0 };
              return (
                <div key={d} className="flex-1 flex flex-col items-center justify-end h-full gap-0.5">
                  <div className="w-full flex items-end justify-center gap-[2px] flex-1">
                    <div className="w-[42%] rounded-t-[4px] bg-[var(--color-good)]" style={{ height: `${(t.dmg / max) * 100}%`, minHeight: t.dmg ? 3 : 0 }} />
                    <div className="w-[42%] rounded-t-[4px] bg-[var(--color-heal)]/80" style={{ height: `${(t.heal / max) * 100}%`, minHeight: t.heal ? 3 : 0 }} />
                  </div>
                  <div className="text-[11px] text-white/40 font-semibold">{WEEKDAYS[i]}</div>
                </div>
              );
            })}
          </div>
          <div className="flex gap-4 mt-3 text-[12px] text-white/45">
            <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-[var(--color-good)]" />урон</span>
            <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-[var(--color-heal)]" />отхил боссу</span>
          </div>
        </Card>

        <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-2 px-1">ВСЕ ОТМЕТКИ · {list.length}</div>
        {list.length ? <HitList hits={list} onDelete={S.removeHit} now={S.now} showDay /> : <div className="text-[14px] text-white/40 px-1">За эту неделю отметок нет.</div>}
        {result !== "active" && list.length > 0 && <div className="text-[12px] text-white/30 mt-3 px-1">Неделя закрыта — отметки уже не меняются.</div>}
      </div>
    </>
  );
}

function Mini({ value, label, color }) {
  return (
    <div className="rounded-2xl bg-white/[.05] border border-white/8 py-2.5 text-center">
      <div className="font-display text-[17px] font-bold tabular" style={{ color }}>{value}</div>
      <div className="text-[11.5px] text-white/40">{label}</div>
    </div>
  );
}
