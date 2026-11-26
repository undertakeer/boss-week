/* Криты и комбо, вечернее напоминание, пароль. */
import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import { supabase } from "../lib/supabase";
import Sheet from "../components/Sheet";
import { Button, Chip, Field, Segmented, SheetHeader, TextInput, Toggle } from "../components/ui";
import { DEFAULT_CRIT_RULES, ruleLabel } from "../lib/game";
import { WEEKDAYS } from "../lib/time";
import { uuid } from "../lib/cache";
import { disablePush, enablePush, isIOS, isStandalone, pushState, sendTestPush } from "../lib/push";

export function CritSheet({ open, onClose }) {
  const S = useStore();
  const rules = S.rules;
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- сброс формы при закрытии
    if (!open) setDraft(null);
  }, [open]);

  const saveRules = (next) => S.updateSettings({ crit_rules: next });
  const good = S.actions.filter((a) => a.kind === "good" && !a.archived);

  const addRule = () => {
    saveRules([...rules, { ...draft, id: uuid(), on: true }]);
    setDraft(null);
  };
  const draftOk = draft && (draft.type !== "days" || draft.days.length > 0);

  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title="Криты и комбо" onClose={onClose} />
      <div className="px-5 pb-8">
        <div className="rounded-3xl px-4 py-2 mb-5 bg-white/[.04] border border-white/[.08]">
          <Toggle on={S.comboOn} onChange={(v) => S.updateSettings({ combo_on: v })}
            label="🔥 Комбо за серию" hint="Каждый день подряд с плюсом добавляет +10% к урону, максимум ×1.5. Пропустил день — серия сгорает." />
        </div>

        <div className="text-[12px] font-bold tracking-[.18em] text-white/40 mb-2 px-1">ПРАВИЛА КРИТА</div>
        <div className="space-y-2 mb-4">
          {rules.map((r) => (
            <div key={r.id} className="flex items-center gap-2 pl-4 pr-1.5 min-h-[58px] rounded-2xl bg-white/[.035]">
              <div className="flex-1 min-w-0">
                <Toggle on={r.on} onChange={(v) => saveRules(rules.map((x) => (x.id === r.id ? { ...x, on: v } : x)))} label={`⚡️ ${ruleLabel(r, S.actions)}`} />
              </div>
              <button aria-label="Удалить правило" onClick={() => saveRules(rules.filter((x) => x.id !== r.id))} className="press w-9 h-9 rounded-xl text-white/35 text-[18px]">×</button>
            </div>
          ))}
          {!rules.length && (
            <button onClick={() => saveRules(DEFAULT_CRIT_RULES)} className="w-full text-[14px] text-white/50 py-3 rounded-2xl bg-white/[.03]">
              Правил нет. Вернуть «до 9 утра — ×2»
            </button>
          )}
        </div>
        <div className="text-[12.5px] text-white/35 mb-5 px-1 leading-relaxed">
          Если сработало несколько правил — берётся самое сильное. Вместе с комбо, заданием и усилением урон не превышает ×4. Время — ташкентское.
        </div>

        {!draft ? (
          <Button kind="ghost" onClick={() => setDraft({ type: "before", hour: 9, mult: 2, actionId: null, days: [] })}>+ Своё правило</Button>
        ) : (
          <div className="space-y-4 rounded-3xl p-4 bg-white/[.04] border border-white/[.08]">
            <Segmented size="sm" value={draft.type} onChange={(type) => setDraft({ ...draft, type, hour: type === "after" ? 20 : 9 })} options={[
              { value: "before", label: "До часа" }, { value: "after", label: "После" }, { value: "weekend", label: "Выходные" }, { value: "days", label: "Дни" },
            ]} />
            {(draft.type === "before" || draft.type === "after") && (
              <div className="flex flex-wrap gap-2">
                {(draft.type === "before" ? [6, 7, 8, 9, 10, 11, 12] : [17, 18, 19, 20, 21, 22, 23]).map((h) => (
                  <Chip key={h} active={draft.hour === h} onClick={() => setDraft({ ...draft, hour: h })}>{h}:00</Chip>
                ))}
              </div>
            )}
            {draft.type === "days" && (
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((d, i) => {
                  const on = draft.days.includes(i + 1);
                  return <Chip key={d} active={on} onClick={() => setDraft({ ...draft, days: on ? draft.days.filter((x) => x !== i + 1) : [...draft.days, i + 1] })}>{d}</Chip>;
                })}
              </div>
            )}
            <div>
              <div className="text-[13px] font-semibold text-white/50 mb-2">Множитель</div>
              <div className="flex gap-2">{[1.5, 2, 3].map((m) => <Chip key={m} active={draft.mult === m} color="#FFD23C" onClick={() => setDraft({ ...draft, mult: m })}>×{m}</Chip>)}</div>
            </div>
            <div>
              <div className="text-[13px] font-semibold text-white/50 mb-2">Для какого действия</div>
              <div className="flex flex-wrap gap-2">
                <Chip active={!draft.actionId} onClick={() => setDraft({ ...draft, actionId: null })}>любое</Chip>
                {good.map((a) => <Chip key={a.id} active={draft.actionId === a.id} onClick={() => setDraft({ ...draft, actionId: a.id })}>{a.emoji} {a.title}</Chip>)}
              </div>
            </div>
            <div className="text-[13.5px] text-white/60">{ruleLabel(draft, S.actions)}</div>
            <div className="flex gap-2.5">
              <Button kind="ghost" onClick={() => setDraft(null)}>Отмена</Button>
              <Button disabled={!draftOk} onClick={addRule}>Добавить</Button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

const TIMES = ["19:00", "20:00", "20:30", "21:00", "21:30", "22:00", "22:30", "23:00"];

export function ReminderSheet({ open, onClose }) {
  const S = useStore();
  const [state, setState] = useState("…");
  const [busy, setBusy] = useState(false);
  const on = Boolean(S.profile?.reminder_on);
  const time = S.profile?.reminder_time || "21:00";

  useEffect(() => {
    if (open) pushState().then(setState).catch(() => setState("unsupported"));
  }, [open]);

  const enable = async () => {
    setBusy(true);
    try {
      await enablePush(S.uid);
      setState("on");
      S.updateProfile({ reminder_on: true });
      S.showToast("Уведомления включены на этом устройстве", "ok");
    } catch (e) {
      S.showToast(e.message || "Не получилось включить");
    }
    setBusy(false);
  };
  const test = async () => {
    setBusy(true);
    try {
      await sendTestPush();
      S.showToast("Отправили — уведомление придёт через пару секунд", "ok");
    } catch (e) {
      S.showToast(e.message);
    }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={onClose} tall>
      <SheetHeader title="Напоминание" onClose={onClose} />
      <div className="px-5 pb-8 space-y-5">
        <p className="text-[14px] text-white/55 leading-relaxed">
          Вечером придёт пуш, если дневной план по урону ещё не выполнен: сколько осталось и сколько времени до конца недели. Если план выполнен или босс уже повержен — тишина.
        </p>

        {isIOS() && !isStandalone() && (
          <div className="text-[13px] px-4 py-3 rounded-2xl bg-amber-400/12 text-amber-100/80 leading-relaxed">
            На iPhone пуши работают только с iOS 16.4 и только если приложение добавлено на экран «Домой»: Safari → «Поделиться» → «На экран Домой». Потом открой его оттуда и вернись сюда.
          </div>
        )}

        {state === "not-configured" && (
          <div className="text-[13px] px-4 py-3 rounded-2xl bg-white/[.05] text-white/60 leading-relaxed">
            Сервер уведомлений ещё не настроен (нет VAPID-ключа в config.js). Инструкция — в README, раздел «Напоминания».
          </div>
        )}
        {state === "denied" && (
          <div className="text-[13px] px-4 py-3 rounded-2xl bg-rose-500/12 text-rose-200 leading-relaxed">
            Уведомления запрещены. Включи их: Настройки iPhone → Уведомления → Босс недели.
          </div>
        )}

        {state !== "on" ? (
          <Button disabled={busy || state === "unsupported" || state === "not-configured" || state === "denied"} onClick={enable}>
            {state === "unsupported" ? "Это устройство не умеет пуши" : "Включить уведомления"}
          </Button>
        ) : (
          <div className="rounded-3xl px-4 py-2 bg-white/[.04] border border-white/[.08]">
            <Toggle on={on} onChange={(v) => S.updateProfile({ reminder_on: v })} label="Вечернее напоминание" hint="Если план на день не выполнен" />
          </div>
        )}

        <div>
          <div className="text-[13px] font-semibold text-white/50 mb-2 px-1">Во сколько (по Ташкенту)</div>
          <div className="flex flex-wrap gap-2">
            {TIMES.map((t) => <Chip key={t} active={time === t} onClick={() => S.updateProfile({ reminder_time: t })}>{t}</Chip>)}
          </div>
        </div>

        {state === "on" && (
          <div className="flex gap-2.5">
            <Button kind="ghost" disabled={busy} onClick={test}>Проверить</Button>
            <Button kind="ghost" disabled={busy} onClick={async () => { await disablePush().catch(() => {}); setState("off"); }}>Выключить здесь</Button>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function PasswordSheet({ open, onClose }) {
  const S = useStore();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- чистим поля при открытии
    if (open) { setA(""); setB(""); }
  }, [open]);

  const save = async () => {
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: a });
    setBusy(false);
    if (error) S.showToast(/fetch|network|load failed/i.test(error.message) ? "Нет интернета — пароль меняется только онлайн" : error.message);
    else { S.showToast("Пароль изменён", "ok"); onClose(); }
  };

  return (
    <Sheet open={open} onClose={onClose}>
      <SheetHeader title="Сменить пароль" onClose={onClose} />
      <div className="px-5 pb-8 space-y-4">
        <Field label="Новый пароль" hint="Минимум 6 символов"><TextInput type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} /></Field>
        <Field label="Ещё раз"><TextInput type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} /></Field>
        {b && a !== b && <div className="text-[13px] text-rose-300 px-1">Пароли не совпадают</div>}
        <Button disabled={busy || a.length < 6 || a !== b} onClick={save}>{busy ? "Сохраняем…" : "Сохранить"}</Button>
      </div>
    </Sheet>
  );
}
