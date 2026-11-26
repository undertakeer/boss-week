import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { StoreProvider, useStore } from "./lib/store";
import Auth from "./screens/Auth";
import Onboarding from "./screens/Onboarding";
import Battle from "./screens/Battle";
import Summary from "./screens/Summary";
import History from "./screens/History";
import Me from "./screens/Me";
import { ShopSheet, DayLogSheet } from "./screens/Sheets";
import { ActionsSheet, ActionEditSheet, CategoriesSheet } from "./screens/Editors";
import { CritSheet, ReminderSheet, PasswordSheet } from "./screens/Settings";
import TabBar from "./components/TabBar";
import Toast from "./components/Toast";

function Shell() {
  const S = useStore();
  const [tab, setTab] = useState("battle");
  const [sheet, setSheet] = useState(null); // shop | day | actions | categories | crit | reminder | password
  const [edit, setEdit] = useState(null);   // { action } | null — редактор действия поверх списка

  useEffect(() => { document.documentElement.style.background = "#06060A"; }, []);

  if (S.session === undefined) {
    return <div className="fixed inset-0 grid place-items-center"><div className="text-[34px] animate-pulse">⚔️</div></div>;
  }
  if (!S.session) return <Auth />;
  if (!S.profile) {
    return (
      <div className="fixed inset-0 grid place-items-center px-8 text-center">
        <div>
          <div className="text-[34px] animate-pulse mb-3">⚔️</div>
          <div className="text-white/45 text-[14px] max-w-[280px]">
            {S.schemaError || (S.online ? "Загружаем твой прогресс…" : "Нет интернета. Первый вход на этом устройстве требует связи.")}
          </div>
          {S.schemaError && <button onClick={S.signOut} className="mt-5 text-[14px] text-white/50 underline">Выйти</button>}
        </div>
      </div>
    );
  }
  if (!S.profile.onboarded) return <Onboarding />;

  const close = () => setSheet(null);
  const openEdit = (action) => setEdit({ action: action || null });

  // Оболочка прибита fixed inset-0, а не 100dvh: иначе на iPhone нижнее меню уезжает
  return (
    <div className="fixed inset-0 flex flex-col max-w-[560px] mx-auto overflow-hidden">
      {(!S.online || S.pendingCount > 0 || S.schemaError) && (
        <div className={`relative z-30 shrink-0 text-center text-[12px] font-semibold py-1.5 px-3 ${S.schemaError ? "bg-rose-500/15 text-rose-200" : "bg-amber-400/12 text-amber-200/85"}`}
          style={{ paddingTop: "max(env(safe-area-inset-top), 6px)" }}>
          {S.schemaError
            ? S.schemaError
            : S.online ? `Досинхронизируем ${S.pendingCount}…` : "Офлайн — удары сохранятся и уедут позже"}
        </div>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.main key={tab} className="relative flex-1 min-h-0 overflow-hidden"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {tab === "battle" && <Battle onOpenShop={() => setSheet("shop")} onOpenDay={() => setSheet("day")} onAddAction={() => openEdit(null)} />}
          {tab === "summary" && <Summary />}
          {tab === "history" && <History />}
          {tab === "me" && <Me onOpen={setSheet} />}
        </motion.main>
      </AnimatePresence>

      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 h-40 translate-y-full" style={{ background: "var(--color-ink)" }} />
      <TabBar tab={tab} onChange={setTab} gap={S.device.tabGap || 0} />

      {/* шторки — соседи, а не вложенные: родитель с overflow: hidden обрезал бы дочернюю */}
      <ShopSheet open={sheet === "shop"} onClose={close} />
      <DayLogSheet open={sheet === "day"} onClose={close} />
      <ActionsSheet open={sheet === "actions"} onClose={close} onEdit={openEdit} />
      <CategoriesSheet open={sheet === "categories"} onClose={close} />
      <CritSheet open={sheet === "crit"} onClose={close} />
      <ReminderSheet open={sheet === "reminder"} onClose={close} />
      <PasswordSheet open={sheet === "password"} onClose={close} />
      <ActionEditSheet open={Boolean(edit)} action={edit?.action} onClose={() => setEdit(null)} />
      <Toast />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
      <ToastOutside />
    </StoreProvider>
  );
}

/** Ошибки на экранах входа и первого запуска тоже должны быть видны */
function ToastOutside() {
  const S = useStore();
  if (S.session && S.profile?.onboarded) return null;
  return <Toast />;
}
