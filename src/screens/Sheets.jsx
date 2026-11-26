/* Магазин усилений и журнал дня. */
import { useStore } from "../lib/store";
import Sheet from "../components/Sheet";
import { Button, Empty, SheetHeader } from "../components/ui";
import { PRICES, QUEST_COINS, QUEST_MULT, QUEST_SIZE, canDeleteHit } from "../lib/game";
import { clockLabel, num } from "../lib/time";

const ITEMS = [
  { kind: "shield", emoji: "🛡", title: "Щит", text: "Следующая слабость не вылечит босса и не испортит день. Срабатывает сам." },
  { kind: "double", emoji: "⚡️", title: "Двойной урон на сегодня", text: "Все удары до полуночи бьют ×2. Вместе с остальными бонусами — максимум ×4." },
  { kind: "freeze", emoji: "🧊", title: "Заморозка серии", text: "Один провальный день не сожжёт серию. Спасает даже вчерашний провал." },
];

export function ShopSheet({ open, onClose }) {
  const S = useStore();
  const { coins, shields, doubleToday, streak } = S.game;
  const owned = { shield: shields, freeze: streak.freezesLeft, double: doubleToday ? 1 : 0 };

  const buy = (kind) => {
    const r = S.buy(kind);
    if (!r.ok) S.showToast(r.why);
    else S.showToast(kind === "double" ? "⚡️ Двойной урон включён до полуночи" : "Куплено", "ok");
  };

  return (
    <Sheet open={open} onClose={onClose}>
      <SheetHeader title="Магазин" onClose={onClose} />
      <div className="px-5 pb-6">
        <div className="rounded-3xl p-4 mb-4 border border-[var(--color-gold)]/30 bg-[var(--color-gold)]/[.07] flex items-center gap-3">
          <span className="text-[34px]">🪙</span>
          <div className="flex-1 min-w-0">
            <div className="font-display text-[28px] font-black text-[var(--color-gold)] tabular leading-none">{num(coins.balance)}</div>
            <div className="text-[12.5px] text-white/45 mt-1">
              победы {num(coins.fromWins)} · задания {num(coins.fromQuests)} · потрачено {num(coins.spent)}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          {ITEMS.map((it) => {
            const price = PRICES[it.kind];
            const blocked = it.kind === "double" && doubleToday;
            const can = coins.balance >= price && !blocked;
            return (
              <div key={it.kind} className="rounded-3xl p-4 bg-white/[.04] border border-white/[.08]">
                <div className="flex items-start gap-3 mb-3">
                  <span className="text-[30px] leading-none">{it.emoji}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[16px] font-bold">{it.title}</span>
                      {owned[it.kind] > 0 && (
                        <span className="text-[11.5px] font-bold px-2 py-0.5 rounded-full bg-white/10">
                          {it.kind === "double" ? "активен" : `есть ${owned[it.kind]}`}
                        </span>
                      )}
                    </div>
                    <div className="text-[13px] text-white/50 leading-snug mt-1">{it.text}</div>
                  </div>
                </div>
                <Button kind={can ? "gold" : "ghost"} disabled={!can} onClick={() => buy(it.kind)} className="min-h-[46px] text-[15px]">
                  {blocked ? "Уже включён сегодня" : `Купить за ${price} 🪙`}
                </Button>
              </div>
            );
          })}
        </div>

        <div className="mt-5 text-[13px] text-white/40 leading-relaxed px-1">
          Как заработать: победа над боссом — 50 монет и больше (растёт с каждым боссом).
          Задание дня (все {QUEST_SIZE} ⭐-действия за день) — ещё {QUEST_COINS} монет.
        </div>
      </div>
    </Sheet>
  );
}

export function DayLogSheet({ open, onClose }) {
  const S = useStore();
  const { quest, questDone, plan } = S.game;
  const list = S.hits.filter((h) => h.day === S.today).sort((a, b) => (a.at < b.at ? 1 : -1));
  const questActions = quest.map((id) => S.actions.find((a) => a.id === id)).filter(Boolean);

  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title="Сегодня" onClose={onClose} />
      <div className="px-5 pb-8">
        {plan && (
          <div className="grid grid-cols-3 gap-2 mb-4">
            <Mini label="итог дня" value={(plan.todayNet > 0 ? "+" : "") + num(plan.todayNet)} color={plan.todayNet >= 0 ? "var(--color-good)" : "var(--color-bad)"} />
            <Mini label="план" value={num(plan.plan)} />
            <Mini label="осталось" value={num(plan.leftToday)} />
          </div>
        )}

        <div className="rounded-3xl p-4 mb-5 bg-white/[.04] border border-white/[.08]">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[15px] font-bold">⭐ Задание дня</span>
            <span className="text-[13px] font-semibold text-white/50">{Math.min(questDone.count, QUEST_SIZE)}/{QUEST_SIZE} · +{QUEST_COINS} 🪙</span>
          </div>
          {questActions.length < QUEST_SIZE && (
            <div className="text-[13px] text-white/45 mb-2">Для задания нужно хотя бы {QUEST_SIZE} удара в списке действий.</div>
          )}
          <div className="space-y-1.5">
            {questActions.map((a) => {
              const done = questDone.done.has(a.id);
              return (
                <div key={a.id} className="flex items-center gap-2.5 text-[14.5px]">
                  <span className={done ? "" : "opacity-60"}>{a.emoji}</span>
                  <span className={`flex-1 min-w-0 truncate ${done ? "line-through text-white/40" : ""}`}>{a.title}</span>
                  <span className="text-[12.5px] font-bold text-[var(--color-gold)]">{done ? "✓" : `×${QUEST_MULT}`}</span>
                </div>
              );
            })}
          </div>
          <div className="text-[12px] text-white/35 mt-2.5">Первое выполнение каждого ⭐-действия за день бьёт ×{QUEST_MULT}.</div>
        </div>

        <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-2 px-1">ОТМЕТКИ</div>
        {!list.length ? (
          <Empty emoji="🥱" title="Пока ни одного удара" text="Босс отдыхает. Вернись на экран боя и ударь." />
        ) : (
          <HitList hits={list} onDelete={S.removeHit} now={S.now} />
        )}
      </div>
    </Sheet>
  );
}

function Mini({ label, value, color }) {
  return (
    <div className="rounded-2xl bg-white/[.05] border border-white/8 py-2.5 text-center">
      <div className="font-display text-[17px] font-bold tabular" style={{ color }}>{value}</div>
      <div className="text-[11.5px] text-white/40">{label}</div>
    </div>
  );
}

/** Список отметок с удалением (только текущая неделя — прошлые закрыты) */
export function HitList({ hits, onDelete, now, showDay = false }) {
  return (
    <div className="space-y-1.5">
      {hits.map((h) => {
        const color = h.kind === "good" ? "var(--color-good)" : h.shielded ? "#9BE7FF" : "var(--color-heal)";
        const tags = [h.crit && "крит", h.quest && "задание", h.doubled && "×2", h.combo > 1 && `комбо ×${h.combo}`].filter(Boolean);
        return (
          <div key={h.id} className="flex items-center gap-3 px-3 min-h-[54px] rounded-2xl bg-white/[.035]">
            <span className="text-[20px]">{h.emoji || "•"}</span>
            <div className="flex-1 min-w-0">
              <div className="text-[14.5px] font-semibold truncate">{h.title}</div>
              <div className="text-[11.5px] text-white/40 truncate">
                {showDay ? `${h.day.slice(8)}.${h.day.slice(5, 7)} ` : ""}{clockLabel(Date.parse(h.at))}{tags.length ? " · " + tags.join(" · ") : ""}
              </div>
            </div>
            <span className="font-display text-[15px] font-bold tabular" style={{ color }}>
              {h.kind === "good" ? `−${num(h.amount)}` : h.shielded ? "🛡" : `+${num(h.amount)}`}
            </span>
            {onDelete && canDeleteHit(h, now) && (
              <button onClick={() => onDelete(h.id)} aria-label="Удалить отметку" className="press w-9 h-9 -mr-1 rounded-xl grid place-items-center text-white/35 text-[18px]">×</button>
            )}
          </div>
        );
      })}
    </div>
  );
}

