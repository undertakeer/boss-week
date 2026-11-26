import { isIOS, isStandalone } from "../lib/push";

/** Подсказка «поставь на экран Домой». Не всплывает поверх игры — живёт карточкой в профиле и на входе. */
export default function InstallHint({ className = "" }) {
  if (isStandalone()) return null;
  return (
    <div className={`rounded-2xl bg-white/[.05] border border-white/10 px-4 py-3.5 flex gap-3 items-start ${className}`}>
      <span className="text-[20px]">📲</span>
      <div className="flex-1 text-[13px] leading-relaxed text-white/65">
        {isIOS()
          ? <>Поставь на экран «Домой»: в Safari <b className="text-white">«Поделиться»</b> → <b className="text-white">«На экран Домой»</b>. Откроется на весь экран, и заработают вечерние напоминания.</>
          : <>Открой эту страницу в Safari на iPhone и добавь на экран «Домой» — так приложение откроется на весь экран.</>}
      </div>
    </div>
  );
}
