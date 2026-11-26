/* Список действий, редактор действия, категории. */
import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import Sheet from "../components/Sheet";
import { Button, Chip, Empty, Field, Segmented, SheetHeader, TextInput } from "../components/ui";
import { BAD_COLORS, EMOJIS, GOOD_COLORS, PALETTE, colorOf } from "../lib/presets";
import { parsePoints } from "../lib/input";

const byPos = (a, b) => a.position - b.position || (a.created_at < b.created_at ? -1 : 1);

export function ActionsSheet({ open, onClose, onEdit }) {
  const S = useStore();
  const [showArchived, setShowArchived] = useState(false);
  const good = S.actions.filter((a) => a.kind === "good" && !a.archived).sort(byPos);
  const bad = S.actions.filter((a) => a.kind === "bad" && !a.archived).sort(byPos);
  const archived = S.actions.filter((a) => a.archived);
  const catName = (id) => S.categories.find((c) => c.id === id);

  const renderItem = (a, list, i) => {
    const color = colorOf(a.color, a.kind);
    const c = catName(a.category_id);
    return (
      <div key={a.id} className="flex items-center gap-1 pl-3 pr-1 min-h-[58px] rounded-2xl bg-white/[.035] border-l-[3px]" style={{ borderColor: color }}>
        <button onClick={() => onEdit(a)} className="flex-1 min-w-0 flex items-center gap-3 text-left py-2">
          <span className="text-[22px]">{a.emoji || "•"}</span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold truncate">{a.title}</span>
            <span className="block text-[12px] text-white/40 truncate">{c ? `${c.emoji} ${c.title}` : "без категории"}</span>
          </span>
        </button>
        <span className="font-display text-[14px] font-bold tabular px-1.5" style={{ color }}>{a.kind === "good" ? `−${a.points}` : `+${a.points}`}</span>
        {list && (
          <span className="flex flex-col">
            <button aria-label="Выше" disabled={i === 0} onClick={() => S.moveAction(a.id, -1)} className="w-9 h-6 text-white/40 disabled:opacity-20 text-[12px]">▲</button>
            <button aria-label="Ниже" disabled={i === list.length - 1} onClick={() => S.moveAction(a.id, 1)} className="w-9 h-6 text-white/40 disabled:opacity-20 text-[12px]">▼</button>
          </span>
        )}
      </div>
    );
  };

  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title="Действия" onClose={onClose} />
      <div className="px-5 pb-8">
        <div className="mb-5"><Button onClick={() => onEdit(null)}>+ Новое действие</Button></div>
        {!good.length && !bad.length && <Empty emoji="🗡️" title="Список пуст" text="Добавь первое полезное дело — оно станет кнопкой удара." />}
        {good.length > 0 && <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-2 px-1">УДАРЫ</div>}
        <div className="space-y-2 mb-5">{good.map((a, i) => renderItem(a, good, i))}</div>
        {bad.length > 0 && <div className="text-[12px] font-bold tracking-[.18em] text-[var(--color-bad)]/70 mb-2 px-1">СЛАБОСТИ</div>}
        <div className="space-y-2 mb-5">{bad.map((a, i) => renderItem(a, bad, i))}</div>
        {archived.length > 0 && (
          <>
            <button onClick={() => setShowArchived((v) => !v)} className="text-[13.5px] font-semibold text-white/45 px-1 mb-2">
              {showArchived ? "▾" : "▸"} В архиве: {archived.length}
            </button>
            {showArchived && <div className="space-y-2 opacity-60">{archived.map((a) => renderItem(a))}</div>}
          </>
        )}
      </div>
    </Sheet>
  );
}

const blank = (kind = "good") => ({ kind, title: "", emoji: kind === "good" ? "⚔️" : "💀", points: "", color: kind === "good" ? "cyan" : "red", category_id: null });

export function ActionEditSheet({ open, action, onClose }) {
  const S = useStore();
  const [f, setF] = useState(blank());
  const [customEmoji, setCustomEmoji] = useState(false);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- заполняем форму при открытии
    setF(action ? { ...action, points: String(action.points) } : blank());
    setCustomEmoji(false);
  }, [open, action]);

  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const points = parsePoints(f.points);
  const ok = f.title.trim().length > 0 && points != null;
  const hitCount = action ? S.hits.filter((h) => h.action_id === action.id).length : 0;
  const colors = f.kind === "good" ? GOOD_COLORS : BAD_COLORS;

  const save = () => {
    S.saveAction({ ...f, points });
    onClose();
  };
  const switchKind = (kind) => set({ kind, color: kind === "good" ? "cyan" : "red", emoji: f.emoji === "⚔️" || f.emoji === "💀" ? blank(kind).emoji : f.emoji });

  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title={action ? "Действие" : "Новое действие"} onClose={onClose} />
      <div className="px-5 pb-8 space-y-5">
        <Segmented value={f.kind} onChange={switchKind} options={[
          { value: "good", label: "⚔️ Удар по боссу", color: PALETTE.cyan },
          { value: "bad", label: "💚 Лечит босса", color: PALETTE.red },
        ]} />

        <Field label="Название">
          <TextInput value={f.title} onChange={(e) => set({ title: e.target.value })} maxLength={80}
            placeholder={f.kind === "good" ? "Например, час английского" : "Например, залип в ютубе"} />
        </Field>

        <Field label={f.kind === "good" ? "Урон по боссу" : "Сколько вылечит"} hint={action ? "Новые очки действуют на будущие удары — прошлые бои не пересчитываются." : undefined}>
          <TextInput inputMode="numeric" value={f.points} onChange={(e) => set({ points: e.target.value })} placeholder="30" />
        </Field>

        <div>
          <div className="text-[13px] font-semibold text-white/50 mb-2 px-1">Значок</div>
          <div className="grid grid-cols-8 gap-1.5">
            {EMOJIS.slice(0, 39).map((e) => (
              <button key={e} type="button" onClick={() => set({ emoji: e })} className="press aspect-square rounded-xl text-[20px] grid place-items-center"
                style={{ background: f.emoji === e ? `${colorOf(f.color, f.kind)}33` : "rgba(255,255,255,.04)", boxShadow: f.emoji === e ? `inset 0 0 0 1.5px ${colorOf(f.color, f.kind)}` : "none" }}>{e}</button>
            ))}
            <button type="button" onClick={() => setCustomEmoji(true)} className="press aspect-square rounded-xl text-[11px] font-bold grid place-items-center bg-white/[.04] text-white/50">своё</button>
          </div>
          {customEmoji && (
            <div className="mt-2"><TextInput value={f.emoji} onChange={(e) => set({ emoji: [...e.target.value].slice(-2).join("") })} placeholder="Вставь любой эмодзи" /></div>
          )}
        </div>

        <div>
          <div className="text-[13px] font-semibold text-white/50 mb-2 px-1">Цвет кнопки</div>
          <div className="flex flex-wrap gap-2.5">
            {colors.map((c) => (
              <button key={c} type="button" aria-label={c} onClick={() => set({ color: c })} className="press w-10 h-10 rounded-full"
                style={{ background: PALETTE[c], boxShadow: f.color === c ? `0 0 0 3px #06060A, 0 0 0 5px ${PALETTE[c]}` : "none" }} />
            ))}
          </div>
        </div>

        <div>
          <div className="text-[13px] font-semibold text-white/50 mb-2 px-1">Категория</div>
          <div className="flex flex-wrap gap-2">
            <Chip active={!f.category_id} onClick={() => set({ category_id: null })}>без категории</Chip>
            {S.categories.map((c) => (
              <Chip key={c.id} active={f.category_id === c.id} color={colorOf(c.color)} onClick={() => set({ category_id: c.id })}>{c.emoji} {c.title}</Chip>
            ))}
          </div>
        </div>

        <Button disabled={!ok} onClick={save}>{action ? "Сохранить" : "Добавить"}</Button>

        {action && (
          <div className="space-y-2.5 pt-1">
            <Button kind="ghost" onClick={() => { S.saveAction({ ...action, archived: !action.archived }); onClose(); }}>
              {action.archived ? "Вернуть из архива" : "Убрать в архив"}
            </Button>
            {hitCount === 0 ? (
              <Button kind="danger" onClick={() => { S.deleteAction(action.id); onClose(); }}>Удалить совсем</Button>
            ) : (
              <div className="text-[12.5px] text-white/35 text-center leading-relaxed px-3">
                Действие уже отмечено {hitCount} раз — его можно только убрать в архив, чтобы не потерять историю боёв.
              </div>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function CategoriesSheet({ open, onClose }) {
  const S = useStore();
  const [f, setF] = useState(null); // редактируемая категория

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- сброс формы при закрытии
    if (!open) setF(null);
  }, [open]);

  const cats = [...S.categories].sort(byPos);
  const count = (id) => S.actions.filter((a) => a.category_id === id && !a.archived).length;
  const save = () => { S.saveCategory(f); setF(null); };

  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title="Категории" onClose={onClose} />
      <div className="px-5 pb-8">
        {f ? (
          <div className="space-y-4">
            <Field label="Название"><TextInput value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={60} placeholder="Например, Спорт" /></Field>
            <div className="grid grid-cols-8 gap-1.5">
              {EMOJIS.slice(0, 40).map((e) => (
                <button key={e} type="button" onClick={() => setF({ ...f, emoji: e })} className="press aspect-square rounded-xl text-[20px] grid place-items-center"
                  style={{ background: f.emoji === e ? "rgba(60,240,255,.2)" : "rgba(255,255,255,.04)" }}>{e}</button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {GOOD_COLORS.map((c) => (
                <button key={c} type="button" aria-label={c} onClick={() => setF({ ...f, color: c })} className="press w-10 h-10 rounded-full"
                  style={{ background: PALETTE[c], boxShadow: f.color === c ? `0 0 0 3px #06060A, 0 0 0 5px ${PALETTE[c]}` : "none" }} />
              ))}
            </div>
            <Button disabled={!f.title.trim()} onClick={save}>{f.id ? "Сохранить" : "Добавить"}</Button>
            <div className="flex gap-2.5">
              <Button kind="ghost" onClick={() => setF(null)}>Отмена</Button>
              {f.id && <Button kind="danger" onClick={() => { S.deleteCategory(f.id); setF(null); }}>Удалить</Button>}
            </div>
            {f.id && <div className="text-[12.5px] text-white/35 text-center">Действия из удалённой категории останутся, просто без категории.</div>}
          </div>
        ) : (
          <>
            <div className="mb-4"><Button onClick={() => setF({ title: "", emoji: "⭐️", color: "cyan" })}>+ Новая категория</Button></div>
            {!cats.length && <Empty emoji="🗂️" title="Категорий нет" text="Категории нужны для сводки: видно, на что уходит урон и откуда штрафы." />}
            <div className="space-y-2">
              {cats.map((c) => (
                <button key={c.id} onClick={() => setF({ ...c })} className="press w-full flex items-center gap-3 px-3.5 min-h-[56px] rounded-2xl bg-white/[.035] border-l-[3px] text-left" style={{ borderColor: colorOf(c.color) }}>
                  <span className="text-[20px]">{c.emoji}</span>
                  <span className="flex-1 min-w-0 text-[15px] font-semibold truncate">{c.title}</span>
                  <span className="text-[12.5px] text-white/40">{count(c.id)} действ.</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}
