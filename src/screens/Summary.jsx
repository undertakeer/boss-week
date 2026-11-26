/* Сводка с гибкой настройкой: период, тип, категории, действия, разрез.
   График — расходящиеся столбцы на одной оси: урон вверх, штрафы вниз.
   Цвета проверены валидатором палитры на тёмном фоне (CVD ΔE 14). */
import { useMemo, useState } from "react";
import { useStore } from "../lib/store";
import Sheet from "../components/Sheet";
import { Button, Card, Chip, Empty, Segmented, SheetHeader } from "../components/ui";
import { PERIODS, autoGroup, firstDayOf, periodRange, summarize } from "../lib/stats";
import { colorOf } from "../lib/presets";
import { dayLabel, monthLabel, num, weekLabel, WEEKDAYS, isoWeekday } from "../lib/time";

const DMG = "#14A9C8";
const PEN = "#F0466B";

export default function Summary() {
  const S = useStore();
  const [period, setPeriod] = useState("week");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [kind, setKind] = useState("all");
  const [groupPick, setGroupPick] = useState("auto");
  const [cats, setCats] = useState(() => new Set());
  const [acts, setActs] = useState(() => new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [picked, setPicked] = useState(null);
  const [asTable, setAsTable] = useState(false);

  const range = useMemo(
    () => periodRange(period, S.today, { firstDay: firstDayOf(S.hits), ...custom }),
    [period, S.today, S.hits, custom],
  );
  const group = groupPick === "auto" ? autoGroup(range) : groupPick;
  const sum = useMemo(
    () => summarize(S.hits, range, { kind, categories: cats, actions: acts }, group),
    [S.hits, range, kind, cats, acts, group],
  );

  const catOf = (id) => (id === "none" ? { title: "Без категории", emoji: "▫️", color: "cyan" } : S.categories.find((c) => c.id === id) || { title: "Удалённая", emoji: "🗑", color: "cyan" });
  const filterCount = cats.size + acts.size;
  const t = sum.totals;
  const bucketName = (k) => (group === "day" ? `${WEEKDAYS[isoWeekday(k) - 1]}, ${dayLabel(k)}` : group === "week" ? weekLabel(k) : monthLabel(k));

  return (
    <div className="h-full overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar">
      <div className="safe-top pb-28">
        <div className="px-4">
          <h1 className="font-display text-[26px] font-black pt-2">Сводка</h1>
          <div className="text-[13.5px] text-white/45 mb-3">
            {range.from === range.to ? dayLabel(range.from) : `${dayLabel(range.from)} — ${dayLabel(range.to)}`}
          </div>
        </div>

        {/* ---------- фильтры: одной полосой над графиками ---------- */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar px-4 pb-2">
          {PERIODS.map((p) => <Chip key={p.id} active={period === p.id} onClick={() => { setPeriod(p.id); setPicked(null); }}>{p.label}</Chip>)}
        </div>
        {period === "custom" && (
          <div className="grid grid-cols-2 gap-2 px-4 pb-2">
            <DateBox label="с" value={custom.from || range.from} onChange={(v) => setCustom((c) => ({ ...c, from: v }))} />
            <DateBox label="по" value={custom.to || range.to} onChange={(v) => setCustom((c) => ({ ...c, to: v }))} />
          </div>
        )}
        <div className="px-4 space-y-2 mb-4">
          <Segmented size="sm" value={kind} onChange={setKind} options={[
            { value: "all", label: "Всё" }, { value: "good", label: "Удары" }, { value: "bad", label: "Слабости" },
          ]} />
          <div className="flex gap-2">
            <div className="flex-1 min-w-0">
              <Segmented size="sm" value={groupPick} onChange={(g) => { setGroupPick(g); setPicked(null); }} options={[
                { value: "auto", label: "Авто" }, { value: "day", label: "Дни" }, { value: "week", label: "Недели" }, { value: "month", label: "Месяцы" },
              ]} />
            </div>
            <button onClick={() => setFiltersOpen(true)} className="press shrink-0 px-3.5 rounded-2xl text-[13px] font-semibold border"
              style={{ background: filterCount ? "rgba(60,240,255,.12)" : "rgba(255,255,255,.05)", borderColor: filterCount ? "rgba(60,240,255,.5)" : "rgba(255,255,255,.08)" }}>
              Фильтр{filterCount ? ` · ${filterCount}` : ""}
            </button>
          </div>
        </div>

        <div className="px-4">
          {!t.count ? (
            <Card><Empty emoji="📭" title="Пусто" text={filterCount || kind !== "all" ? "С такими фильтрами отметок нет. Ослабь фильтр или возьми период шире." : "За этот период отметок нет."} /></Card>
          ) : (
            <>
              {/* ---------- итоги ---------- */}
              <div className="grid grid-cols-2 gap-2 mb-3">
                <Big label="урона нанесено" value={num(t.dmg)} sub={`${t.good} ударов · ${t.crits} критов`} swatch={DMG} />
                <Big label="штрафов (хил боссу)" value={num(t.heal)} sub={`${t.bad} слабостей${t.shielded ? ` · ${t.shielded} под щитом` : ""}`} swatch={PEN} />
                <Big label="итог" value={(t.net > 0 ? "+" : "") + num(t.net)} sub={`в среднем ${t.perDay >= 0 ? "+" : ""}${num(t.perDay)} в день`} />
                <Big label={group === "day" ? "лучший день" : group === "week" ? "лучшая неделя" : "лучший месяц"} value={sum.best ? `+${num(sum.best.net)}` : "—"} sub={sum.best ? bucketName(sum.best.key) : ""} />
              </div>

              {/* ---------- график ---------- */}
              <Card className="p-4 mb-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[12px] font-bold tracking-[.18em] text-white/40">ПО {group === "day" ? "ДНЯМ" : group === "week" ? "НЕДЕЛЯМ" : "МЕСЯЦАМ"}</span>
                  <button onClick={() => setAsTable((v) => !v)} className="text-[12.5px] font-semibold text-white/45">{asTable ? "график" : "таблицей"}</button>
                </div>
                <div className="flex gap-4 mb-2 text-[12px] text-white/55">
                  {kind !== "bad" && <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: DMG }} />урон</span>}
                  {kind !== "good" && <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm" style={{ background: PEN }} />штрафы</span>}
                </div>
                {asTable ? (
                  <div className="text-[13px]">
                    {sum.series.filter((s) => s.count).map((s) => (
                      <div key={s.key} className="flex gap-2 py-1.5 border-b border-white/[.05] tabular">
                        <span className="flex-1 min-w-0 truncate text-white/60">{bucketName(s.key)}</span>
                        <span className="w-14 text-right">{num(s.dmg)}</span>
                        <span className="w-14 text-right text-white/60">−{num(s.heal)}</span>
                        <span className="w-14 text-right font-bold">{s.net > 0 ? "+" : ""}{num(s.net)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <BarChart series={sum.series} picked={picked} onPick={setPicked} bucketName={bucketName} group={group} />
                )}
              </Card>

              {/* ---------- топы ---------- */}
              {kind !== "bad" && sum.topGood.length > 0 && (
                <TopList title="ТОП ДЕЙСТВИЙ ПО УРОНУ" items={sum.topGood} color={DMG} prefix="" actions={S.actions} />
              )}
              {kind !== "good" && sum.topBad.length > 0 && (
                <TopList title="ХУДШИЕ ПРИВЫЧКИ ПО ШТРАФАМ" items={sum.topBad} color={PEN} prefix="−" actions={S.actions} />
              )}

              {/* ---------- категории ---------- */}
              {sum.byCategory.length > 0 && (
                <Card className="p-4 mb-3">
                  <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-3">ПО КАТЕГОРИЯМ</div>
                  <div className="space-y-3">
                    {sum.byCategory.map((c) => {
                      const info = catOf(c.id);
                      const max = Math.max(1, ...sum.byCategory.map((x) => x.dmg + x.heal));
                      return (
                        <div key={c.id}>
                          <div className="flex items-center gap-2 text-[14px] mb-1">
                            <span>{info.emoji}</span>
                            <span className="flex-1 min-w-0 truncate font-semibold">{info.title}</span>
                            <span className="tabular text-white/70">{c.dmg ? num(c.dmg) : ""}{c.dmg && c.heal ? " · " : ""}{c.heal ? `−${num(c.heal)}` : ""}</span>
                          </div>
                          <div className="flex h-[8px] gap-[2px]">
                            {c.dmg > 0 && <div className="rounded-l-[4px] last:rounded-r-[4px]" style={{ width: `${(c.dmg / max) * 100}%`, background: DMG }} />}
                            {c.heal > 0 && <div className="rounded-r-[4px] first:rounded-l-[4px]" style={{ width: `${(c.heal / max) * 100}%`, background: PEN }} />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      <FiltersSheet open={filtersOpen} onClose={() => setFiltersOpen(false)} cats={cats} setCats={setCats} acts={acts} setActs={setActs} />
    </div>
  );
}

function DateBox({ label, value, onChange }) {
  return (
    <label className="flex items-center gap-2 h-11 px-3 rounded-2xl bg-white/[.05] border border-white/10 min-w-0">
      <span className="text-[12.5px] text-white/45">{label}</span>
      <input type="date" value={value} onChange={(e) => e.target.value && onChange(e.target.value)}
        className="flex-1 min-w-0 bg-transparent text-[15px] text-white outline-none [color-scheme:dark]" />
    </label>
  );
}

function Big({ label, value, sub, swatch }) {
  return (
    <div className="rounded-[20px] bg-white/[.04] border border-white/[.08] p-3.5 min-w-0">
      <div className="flex items-center gap-1.5 text-[11.5px] text-white/45 font-semibold mb-1 truncate">
        {swatch && <i className="w-2 h-2 rounded-sm shrink-0" style={{ background: swatch }} />}{label}
      </div>
      <div className="font-display text-[22px] font-black tabular leading-tight truncate">{value}</div>
      <div className="text-[11.5px] text-white/35 truncate">{sub}</div>
    </div>
  );
}

/** Столбцы урона вверх и штрафов вниз от общей нулевой линии. Тап — подсказка. */
function BarChart({ series, picked, onPick, bucketName, group }) {
  const H = 150;
  const maxUp = Math.max(1, ...series.map((s) => s.dmg));
  const maxDown = Math.max(0, ...series.map((s) => s.heal));
  const total = maxUp + maxDown || 1;
  const zero = (maxUp / total) * H;
  const minW = series.length > 40 ? 9 : 0;
  const sel = series.find((s) => s.key === picked);
  const labelEvery = Math.ceil(series.length / 7);

  return (
    <>
      <div className="h-[44px] mb-1">
        {sel ? (
          <div className="text-[13px] leading-snug">
            <div className="font-semibold">{bucketName(sel.key)}</div>
            <div className="text-white/60 tabular">урон {num(sel.dmg)} · штрафы {num(sel.heal)} · итог <b className="text-white">{sel.net > 0 ? "+" : ""}{num(sel.net)}</b></div>
          </div>
        ) : (
          <div className="text-[12.5px] text-white/35 pt-2">Нажми на столбец, чтобы увидеть цифры</div>
        )}
      </div>
      <div className="overflow-x-auto no-scrollbar -mx-1">
        <div className="flex items-stretch px-1" style={{ minWidth: minW ? series.length * minW : undefined }}>
          {series.map((s, i) => {
            const active = s.key === picked;
            return (
              <button key={s.key} onClick={() => onPick(active ? null : s.key)} className="relative flex-1 min-w-0 flex flex-col items-center" style={{ height: H + 18 }}
                aria-label={`${bucketName(s.key)}: урон ${s.dmg}, штрафы ${s.heal}`}>
                {active && <div className="absolute inset-x-[1px] top-0 rounded-md bg-white/[.07]" style={{ height: H }} />}
                <div className="relative w-full" style={{ height: zero }}>
                  {s.dmg > 0 && (
                    <div className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-[4px]"
                      style={{ width: "calc(100% - 2px)", maxWidth: 22, height: Math.max(2, (s.dmg / total) * H), background: DMG, opacity: picked && !active ? 0.45 : 1 }} />
                  )}
                </div>
                <div className="w-full h-px bg-white/25 shrink-0" />
                <div className="relative w-full" style={{ height: H - zero }}>
                  {s.heal > 0 && (
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 rounded-b-[4px]"
                      style={{ width: "calc(100% - 2px)", maxWidth: 22, height: Math.max(2, (s.heal / total) * H), background: PEN, opacity: picked && !active ? 0.45 : 1 }} />
                  )}
                </div>
                <div className="absolute bottom-0 text-[10px] text-white/40 whitespace-nowrap">
                  {i % labelEvery === 0 ? shortLabel(s.key, group) : ""}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

function shortLabel(key, group) {
  if (group === "month") return ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"][Number(key.slice(5, 7)) - 1];
  if (group === "week") return `${Number(key.slice(8))}.${key.slice(5, 7)}`;
  return String(Number(key.slice(8)));
}

function TopList({ title, items, color, prefix, actions }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, 5);
  const max = Math.max(1, ...items.map((x) => x.total));
  return (
    <Card className="p-4 mb-3">
      <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-3">{title}</div>
      <div className="space-y-3">
        {shown.map((a, i) => {
          const live = actions.find((x) => x.id === a.id);
          return (
            <div key={a.id || a.title}>
              <div className="flex items-center gap-2 text-[14px] mb-1">
                <span className="w-4 text-white/35 text-[12px] font-bold tabular">{i + 1}</span>
                <span>{live?.emoji || a.emoji}</span>
                <span className="flex-1 min-w-0 truncate font-semibold">{live?.title || a.title}</span>
                <span className="text-[12px] text-white/40 tabular">×{a.count}</span>
                <span className="tabular font-bold w-16 text-right">{prefix}{num(a.total)}</span>
              </div>
              <div className="h-[6px] ml-6 rounded-full bg-white/[.05] overflow-hidden">
                <div className="h-full rounded-[4px]" style={{ width: `${(a.total / max) * 100}%`, background: color }} />
              </div>
            </div>
          );
        })}
      </div>
      {items.length > 5 && (
        <button onClick={() => setAll((v) => !v)} className="mt-3 text-[13px] font-semibold text-white/45">{all ? "Свернуть" : `Показать все · ${items.length}`}</button>
      )}
    </Card>
  );
}

function FiltersSheet({ open, onClose, cats, setCats, acts, setActs }) {
  const S = useStore();
  const toggle = (set, setter, id) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); setter(n); };
  const all = [...S.actions].sort((a, b) => (a.kind === b.kind ? a.position - b.position : a.kind === "good" ? -1 : 1));
  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title="Фильтр" onClose={onClose} />
      <div className="px-5 pb-8">
        <div className="text-[13px] text-white/45 mb-4">Ничего не выбрано — значит, всё. Можно сочетать категории и действия.</div>
        <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-2">КАТЕГОРИИ</div>
        <div className="flex flex-wrap gap-2 mb-5">
          {S.categories.map((c) => <Chip key={c.id} active={cats.has(c.id)} color={colorOf(c.color)} onClick={() => toggle(cats, setCats, c.id)}>{c.emoji} {c.title}</Chip>)}
          <Chip active={cats.has("none")} onClick={() => toggle(cats, setCats, "none")}>без категории</Chip>
        </div>
        <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-2">ДЕЙСТВИЯ</div>
        <div className="flex flex-wrap gap-2 mb-6">
          {all.map((a) => (
            <Chip key={a.id} active={acts.has(a.id)} color={colorOf(a.color, a.kind)} onClick={() => toggle(acts, setActs, a.id)}>
              {a.emoji} {a.title}{a.archived ? " (архив)" : ""}
            </Chip>
          ))}
        </div>
        <div className="flex gap-2.5">
          <Button kind="ghost" onClick={() => { setCats(new Set()); setActs(new Set()); }}>Сбросить</Button>
          <Button onClick={onClose}>Готово</Button>
        </div>
      </div>
    </Sheet>
  );
}
