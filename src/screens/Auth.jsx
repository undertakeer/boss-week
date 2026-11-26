import { useState } from "react";
import { motion } from "framer-motion";
import { supabase, NOT_CONFIGURED } from "../lib/supabase";
import { isValidLogin, loginToEmail } from "../lib/auth";
import { Button, Field, Segmented, TextInput } from "../components/ui";
import BossArt from "../components/BossArt";
import { BOSSES } from "../lib/bosses";
import InstallHint from "../components/InstallHint";

function explain(error) {
  const m = error?.message || "";
  if (/Invalid login/i.test(m)) return "Неверный логин или пароль";
  if (/already registered|already exists/i.test(m)) return "Такой логин уже занят — придумай другой или войди";
  if (/Email not confirmed/i.test(m)) return "Аккаунт не подтверждён. В Supabase выключите Confirm email (см. README)";
  if (/Password should be/i.test(m)) return "Пароль слишком короткий — минимум 6 символов";
  if (/signups not allowed|Signups not allowed/i.test(m)) return "Регистрация выключена в Supabase: Authentication → Sign In / Providers → Allow new users to sign up";
  if (/fetch|network|load failed/i.test(m)) return "Нет связи с сервером. Проверь интернет";
  if (/rate limit/i.test(m)) return "Слишком много попыток — подожди минуту";
  return m || "Не получилось";
}

export default function Auth() {
  const [mode, setMode] = useState("in");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (NOT_CONFIGURED) return;
    setBusy(true);
    setError("");
    const email = loginToEmail(login);
    if (mode === "in") {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) setError(explain(err));
    } else {
      const { data, error: err } = await supabase.auth.signUp({
        email, password, options: { data: { display_name: name.trim() || login.trim() } },
      });
      if (err) setError(explain(err));
      else if (!data.session) {
        setError("Аккаунт создан, но Supabase ждёт подтверждения почты. Выключите Confirm email в Authentication → Sign In / Providers → Email и войдите");
      }
    }
    setBusy(false);
  }

  const ok = isValidLogin(login) && password.length >= 6 && (mode === "in" || name.trim().length > 0);

  return (
    <div className="fixed inset-0 overflow-y-auto overflow-x-hidden no-scrollbar">
      <div className="min-h-full flex flex-col justify-center px-6 py-12 max-w-[440px] mx-auto w-full safe-top safe-bottom">
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <motion.div className="mb-4 -ml-2" animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.6 }}>
            <BossArt boss={BOSSES[0]} size={96} />
          </motion.div>
          <h1 className="font-display text-[32px] font-black leading-tight mb-1.5">Босс недели</h1>
          <p className="text-white/45 text-[15px] mb-7">Полезные дела бьют босса. Слабости его лечат.</p>

          {NOT_CONFIGURED && (
            <div className="mb-5 text-[13px] px-4 py-3 rounded-2xl bg-amber-400/12 text-amber-100/80 leading-relaxed">
              Приложение ещё не подключено к базе: в <b>public/config.js</b> нужно вписать адрес и ключ проекта Supabase.
            </div>
          )}

          <div className="mb-5">
            <Segmented value={mode} onChange={(v) => { setMode(v); setError(""); }}
              options={[{ value: "in", label: "Вход" }, { value: "up", label: "Регистрация" }]} />
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "up" && (
              <Field label="Как тебя звать">
                <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя в игре" maxLength={30} />
              </Field>
            )}
            <Field label="Логин" hint={mode === "up" ? "Латиница, цифры, точка или дефис. Почта не нужна." : undefined}>
              <TextInput autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                value={login} onChange={(e) => setLogin(e.target.value)} placeholder="например, brat" />
            </Field>
            <Field label="Пароль" hint={mode === "up" ? "Минимум 6 символов. Запиши его — восстановить без почты нельзя." : undefined}>
              <div className="relative">
                <TextInput type={show ? "text" : "password"} autoComplete={mode === "in" ? "current-password" : "new-password"}
                  value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className="pr-20" />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 h-9 px-3 rounded-xl text-[13px] font-semibold text-white/50">
                  {show ? "скрыть" : "показать"}
                </button>
              </div>
            </Field>

            {error && <div className="text-[13px] px-4 py-3 rounded-2xl bg-rose-500/12 text-rose-300 leading-relaxed">{error}</div>}

            <Button type="submit" disabled={busy || !ok || NOT_CONFIGURED}>
              {busy ? "Секунду…" : mode === "in" ? "Войти" : "Создать аккаунт"}
            </Button>
          </form>
          <InstallHint className="mt-6" />
        </motion.div>
      </div>
    </div>
  );
}
