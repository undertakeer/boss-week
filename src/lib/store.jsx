/* Состояние приложения.
   - Данные кэшируются в localStorage: экран рисуется сразу, без сети.
   - Любая запись сначала видна на экране, потом уходит в базу через
     очередь. Нет сети — ждёт. База отказала — изменение откатывается,
     показывается понятная ошибка, данные перечитываются с сервера.
   - Прошлые недели закрыты (их нельзя менять), поэтому из сети каждый раз
     перечитываются только последние две недели отметок. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, NOT_CONFIGURED } from "./supabase";
import { readCache, uuid, writeCache, dropCache } from "./cache";
import { humanError, isNetworkError } from "./errors";
import { addDays, localDay, weekStartOf } from "./time";
import {
  DEFAULT_CRIT_RULES, PRICES, coinsInfo, computeHit, dailyPlan, doubleActive, levelInfo, makeWeek,
  questFor, questProgress, shieldsLeft, streakInfo, todayCounts, totalXp, weekFight, weekResult,
} from "./game";
import { bossForTier } from "./bosses";

const Ctx = createContext(null);
const EMPTY = { profile: null, actions: [], categories: [], hits: [], weeks: [], purchases: [], hitsFull: false };
const TABLE_KEY = { actions: "id", categories: "id", hits: "id", purchases: "id", weeks: "week_start" };
const PAGE = 1000;

/** Применить запись из очереди к локальным данным */
function applyJob(data, job) {
  if (job.table === "profiles") {
    return { ...data, profile: { ...(data.profile || {}), ...job.row } };
  }
  const key = TABLE_KEY[job.table];
  const list = data[job.table] || [];
  if (job.op === "upsert") {
    const rows = Array.isArray(job.row) ? job.row : [job.row];
    let next = list;
    for (const row of rows) {
      const i = next.findIndex((x) => x[key] === row[key]);
      if (i === -1) next = [...next, row];
      else if (!job.opts?.ignoreDuplicates) next = next.map((x, j) => (j === i ? { ...x, ...row } : x));
    }
    return { ...data, [job.table]: next };
  }
  if (job.op === "delete") {
    return { ...data, [job.table]: list.filter((x) => x[key] !== job.match[key]) };
  }
  return data;
}

async function runJob(job) {
  const q = supabase.from(job.table);
  if (job.op === "upsert") return q.upsert(job.row, job.opts || {});
  if (job.op === "delete") {
    let d = q.delete();
    for (const [k, v] of Object.entries(job.match)) d = d.eq(k, v);
    return d;
  }
  return { error: null };
}

async function fetchAll(table, build) {
  const out = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(supabase.from(table).select("*")).range(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < PAGE) return out;
  }
}

/** Настройки, которые живут в самом телефоне (у каждого устройства свои) */
function readDevice() {
  return { sound: true, tabGap: 0, ...readCache("device", {}) };
}

export function StoreProvider({ children }) {
  const [session, setSession] = useState(undefined);
  const uid = session?.user?.id || null;

  const [data, setData] = useState(EMPTY);
  const [queue, setQueue] = useState([]);
  const [synced, setSynced] = useState(false);
  const [hasCache, setHasCache] = useState(false);
  const [schemaError, setSchemaError] = useState("");
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine !== false);
  const [toast, setToast] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [device, setDevice] = useState(readDevice);

  const queueRef = useRef(queue);
  const dataRef = useRef(data);
  const recentRef = useRef([]); // недавно ушедшие в базу — на случай гонки с перечиткой
  const flushing = useRef(false);
  const refreshing = useRef(null);
  useEffect(() => { queueRef.current = queue; }, [queue]);
  useEffect(() => { dataRef.current = data; }, [data]);

  const showToast = useCallback((text, kind = "error") => {
    setToast({ text, kind, id: Math.random() });
  }, []);

  /* ---------- сессия ---------- */
  useEffect(() => {
    let alive = true;
    supabase.auth.getSession().then(({ data: d }) => alive && setSession(d.session ?? null)).catch(() => alive && setSession(null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s ?? null));
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  /* ---------- кэш пользователя ---------- */
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- смена пользователя: подхватываем его кэш
    if (!uid) { setData(EMPTY); setQueue([]); setSynced(false); setHasCache(false); return; }
    const cached = readCache(`data:${uid}`, null);
    setData(cached ? { ...EMPTY, ...cached } : EMPTY);
    setHasCache(Boolean(cached?.profile));
    setQueue(readCache(`queue:${uid}`, []));
    setSynced(false);
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const t = setTimeout(() => {
      if (!writeCache(`data:${uid}`, data)) {
        // не влезло — держим в кэше только последние 120 дней, остальное догрузится из сети
        const cut = addDays(localDay(), -120);
        writeCache(`data:${uid}`, { ...data, hits: data.hits.filter((h) => h.day >= cut), hitsFull: false });
      }
    }, 250);
    return () => clearTimeout(t);
  }, [data, uid]);

  useEffect(() => { if (uid) writeCache(`queue:${uid}`, queue); }, [queue, uid]);
  useEffect(() => { writeCache("device", device); }, [device]);

  /* ---------- перечитка с сервера ---------- */
  const refresh = useCallback(async () => {
    if (!uid || NOT_CONFIGURED) return;
    if (refreshing.current) return refreshing.current;
    const run = (async () => {
      try {
        const cur = dataRef.current;
        const cutoff = addDays(weekStartOf(localDay()), -7);
        const incremental = cur.hitsFull && cur.hits.length > 0;
        const [p, actions, categories, weeks, purchases, hits] = await Promise.all([
          supabase.from("profiles").select("*").eq("id", uid).maybeSingle(),
          fetchAll("actions", (q) => q.order("position").order("created_at")),
          fetchAll("categories", (q) => q.order("position").order("created_at")),
          fetchAll("weeks", (q) => q.order("week_start")),
          fetchAll("purchases", (q) => q.order("created_at")),
          fetchAll("hits", (q) => (incremental ? q.gte("week_start", cutoff) : q).order("at").order("id")),
        ]);
        if (p.error) throw p.error;

        let profile = p.data;
        if (!profile) {
          // триггер не успел или не прогнан — создаём профиль сами
          profile = { id: uid, display_name: "", onboarded: false, estimate: 0, settings: {} };
          await supabase.from("profiles").upsert(profile, { onConflict: "id", ignoreDuplicates: true });
        }

        let nextHits = hits;
        if (incremental) {
          const old = dataRef.current.hits.filter((h) => h.week_start < cutoff);
          nextHits = [...old, ...hits];
        }
        let next = { profile, actions, categories, weeks, purchases, hits: nextHits, hitsFull: true };
        for (const job of [...recentRef.current, ...queueRef.current]) next = applyJob(next, job);
        setData(next);
        setSynced(true);
        setSchemaError("");
      } catch (err) {
        if (!isNetworkError(err)) setSchemaError(humanError(err));
      } finally {
        refreshing.current = null;
      }
    })();
    refreshing.current = run;
    return run;
  }, [uid]);

  /* ---------- очередь записи ---------- */
  const flush = useCallback(async () => {
    if (flushing.current || !uid || NOT_CONFIGURED) return;
    flushing.current = true;
    let needRefresh = false;
    try {
      while (queueRef.current.length) {
        const job = queueRef.current[0];
        let res;
        try {
          res = await runJob(job);
        } catch (e) {
          res = { error: e };
        }
        if (res.error && isNetworkError(res.error)) break; // сети нет — подождём
        queueRef.current = queueRef.current.slice(1);
        setQueue(queueRef.current);
        if (res.error) {
          showToast(humanError(res.error));
          needRefresh = true; // откат: перечитываем то, что реально лежит в базе
        } else {
          recentRef.current = [...recentRef.current, { ...job, doneAt: Date.now() }]
            .filter((j) => Date.now() - j.doneAt < 60000);
          if (job.table === "weeks") needRefresh = true; // узнать, чья неделя победила
        }
      }
    } finally {
      flushing.current = false;
    }
    if (needRefresh) {
      recentRef.current = [];
      await refresh();
    }
  }, [uid, refresh, showToast]);

  const enqueue = useCallback((job) => {
    const j = { jid: uuid(), ...job };
    setData((d) => applyJob(d, j));
    queueRef.current = [...queueRef.current, j];
    setQueue(queueRef.current);
    setTimeout(() => flush(), 0);
    return j;
  }, [flush]);

  useEffect(() => {
    if (!uid) return;
    refresh().then(() => flush());
  }, [uid, refresh, flush]);

  useEffect(() => {
    const on = () => { setOnline(true); flush(); refresh(); };
    const off = () => setOnline(false);
    const vis = () => {
      if (document.visibilityState === "visible") { setNow(Date.now()); refresh(); flush(); }
    };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    document.addEventListener("visibilitychange", vis);
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", vis);
      clearInterval(t);
    };
  }, [flush, refresh]);

  /* ---------- производные: всё считается из отметок ---------- */
  const profile = data.profile;
  const settings = useMemo(() => profile?.settings || {}, [profile]);
  const rules = settings.crit_rules || DEFAULT_CRIT_RULES;
  const comboOn = settings.combo_on !== false;
  const today = localDay(now);
  const currentWeekStart = weekStartOf(today);

  const game = useMemo(() => {
    const { hits, weeks, purchases, actions } = data;
    const week = weeks.find((w) => w.week_start === currentWeekStart) || null;
    const fight = week ? weekFight(hits, week) : null;
    const xp = totalXp(hits);
    return {
      week,
      boss: week ? { ...bossForTier(week.tier), name: week.boss_name || bossForTier(week.tier).name } : null,
      fight,
      result: week ? weekResult(week, fight, now) : null,
      plan: week ? dailyPlan(hits, week, now) : null,
      streak: streakInfo(hits, purchases, today),
      coins: coinsInfo({ weeks, hits, purchases }),
      level: levelInfo(xp),
      quest: questFor(actions, today, uid || ""),
      questDone: questProgress(hits, today),
      shields: shieldsLeft(hits, purchases),
      doubleToday: doubleActive(purchases, today),
      counts: todayCounts(hits, today),
    };
  }, [data, currentWeekStart, now, today, uid]);

  /* ---------- новая неделя: босс появляется сам ---------- */
  useEffect(() => {
    if (!uid || !profile?.onboarded) return;
    if (!synced && !hasCache) return; // без данных не угадать здоровье
    if (data.weeks.some((w) => w.week_start === currentWeekStart)) return;
    const row = makeWeek({ weeks: data.weeks, hits: data.hits, estimate: profile.estimate, nowMs: Date.now() });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- неделя создаётся один раз, когда наступила
    enqueue({ table: "weeks", op: "upsert", row: { ...row, user_id: uid }, opts: { onConflict: "user_id,week_start", ignoreDuplicates: true } });
  }, [uid, profile, synced, hasCache, data.weeks, data.hits, currentWeekStart, enqueue]);

  /* ---------- действия игрока ---------- */

  /** Отметить действие: один тап — один удар. Возвращает отметку и ход боя до/после. */
  const hit = useCallback((action) => {
    const d = dataRef.current;
    const atMs = Date.now();
    const row = {
      id: uuid(),
      user_id: uid,
      ...computeHit({ action, atMs, hits: d.hits, purchases: d.purchases, actions: d.actions, rules, seed: uid || "", comboOn }),
    };
    const week = d.weeks.find((w) => w.week_start === row.week_start);
    const before = week ? weekFight(d.hits, week) : null;
    const after = week ? weekFight([...d.hits, row], week) : null;
    enqueue({ table: "hits", op: "upsert", row, opts: { onConflict: "id", ignoreDuplicates: true } });
    setNow(atMs);
    return { row, before, after, week };
  }, [uid, rules, comboOn, enqueue]);

  /** Убрать отметку. Если она ещё не доехала до базы — просто вычёркиваем из очереди. */
  const removeHit = useCallback((id) => {
    const pending = queueRef.current.find((j) => j.table === "hits" && j.op === "upsert" && j.row.id === id);
    if (pending) {
      queueRef.current = queueRef.current.filter((j) => j !== pending);
      setQueue(queueRef.current);
      setData((d) => ({ ...d, hits: d.hits.filter((h) => h.id !== id) }));
      return;
    }
    recentRef.current = recentRef.current.filter((j) => !(j.table === "hits" && j.row?.id === id));
    enqueue({ table: "hits", op: "delete", match: { id } });
  }, [enqueue]);

  const saveAction = useCallback((a) => {
    const d = dataRef.current;
    const isNew = !a.id;
    const row = {
      id: a.id || uuid(),
      user_id: uid,
      kind: a.kind,
      title: a.title.trim(),
      emoji: a.emoji || "",
      color: a.color || (a.kind === "bad" ? "red" : "cyan"),
      points: a.points,
      category_id: a.category_id || null,
      archived: Boolean(a.archived),
      position: isNew ? Math.max(0, ...d.actions.map((x) => x.position + 1)) : a.position ?? 0,
    };
    enqueue({ table: "actions", op: "upsert", row, opts: { onConflict: "id" } });
    return row;
  }, [uid, enqueue]);

  const moveAction = useCallback((id, dir) => {
    const d = dataRef.current;
    const target = d.actions.find((a) => a.id === id);
    if (!target) return;
    const list = d.actions
      .filter((a) => a.kind === target.kind && !a.archived)
      .sort((a, b) => a.position - b.position || (a.created_at < b.created_at ? -1 : 1));
    const i = list.findIndex((a) => a.id === id);
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    const rows = list.map((a, k) => ({ ...a, position: k }));
    enqueue({ table: "actions", op: "upsert", row: rows, opts: { onConflict: "id" } });
  }, [enqueue]);

  const deleteAction = useCallback((id) => {
    enqueue({ table: "actions", op: "delete", match: { id } });
  }, [enqueue]);

  const saveCategory = useCallback((c) => {
    const d = dataRef.current;
    const row = {
      id: c.id || uuid(),
      user_id: uid,
      title: c.title.trim(),
      emoji: c.emoji || "",
      color: c.color || "cyan",
      position: c.id ? c.position ?? 0 : Math.max(0, ...d.categories.map((x) => x.position + 1)),
    };
    enqueue({ table: "categories", op: "upsert", row, opts: { onConflict: "id" } });
    return row;
  }, [uid, enqueue]);

  const deleteCategory = useCallback((id) => {
    // в базе у действий категория обнулится сама (on delete set null)
    setData((d) => ({ ...d, actions: d.actions.map((a) => (a.category_id === id ? { ...a, category_id: null } : a)) }));
    enqueue({ table: "categories", op: "delete", match: { id } });
  }, [enqueue]);

  const updateProfile = useCallback((patch) => {
    const cur = dataRef.current.profile || {};
    const row = { ...cur, ...patch, id: uid, updated_at: new Date().toISOString() };
    enqueue({ table: "profiles", op: "upsert", row, opts: { onConflict: "id" } });
  }, [uid, enqueue]);

  const updateSettings = useCallback((patch) => {
    const cur = dataRef.current.profile?.settings || {};
    updateProfile({ settings: { ...cur, ...patch } });
  }, [updateProfile]);

  /** Купить усиление. false — не хватает монет или уже активно. */
  const buy = useCallback((kind) => {
    const d = dataRef.current;
    const price = PRICES[kind];
    const { balance } = coinsInfo(d);
    const day = localDay();
    if (balance < price) return { ok: false, why: "Не хватает монет" };
    if (kind === "double" && doubleActive(d.purchases, day)) return { ok: false, why: "Двойной урон уже включён на сегодня" };
    const row = { id: uuid(), user_id: uid, kind, price, day };
    enqueue({ table: "purchases", op: "upsert", row, opts: { onConflict: "id", ignoreDuplicates: true } });
    return { ok: true };
  }, [uid, enqueue]);

  /** Первый запуск: имя, оценка недели, стартовые категории и действия */
  const finishOnboarding = useCallback(({ name, estimate, picks }) => {
    const d = dataRef.current;
    const catIds = {};
    const cats = [];
    for (const p of picks) {
      if (!p.cat || catIds[p.cat.key]) continue;
      const existing = d.categories.find((c) => c.title === p.cat.title);
      catIds[p.cat.key] = existing?.id || uuid();
      if (!existing) cats.push({ id: catIds[p.cat.key], user_id: uid, title: p.cat.title, emoji: p.cat.emoji, color: p.cat.color, position: cats.length });
    }
    if (cats.length) enqueue({ table: "categories", op: "upsert", row: cats, opts: { onConflict: "id" } });
    const acts = picks.map((p, i) => ({
      id: uuid(), user_id: uid, kind: p.kind, title: p.title, emoji: p.emoji, color: p.color,
      points: p.points, category_id: p.cat ? catIds[p.cat.key] : null, position: i, archived: false,
    }));
    if (acts.length) enqueue({ table: "actions", op: "upsert", row: acts, opts: { onConflict: "id" } });
    updateProfile({ display_name: name.trim(), estimate, onboarded: true });
  }, [uid, enqueue, updateProfile]);

  const signOut = useCallback(async () => {
    if (queueRef.current.length && !window.confirm("Не все отметки доехали до базы. Если выйти сейчас, они пропадут. Всё равно выйти?")) return;
    if (uid) { dropCache(`data:${uid}`); dropCache(`queue:${uid}`); }
    await supabase.auth.signOut().catch(() => {});
    setSession(null);
  }, [uid]);

  const value = {
    session, uid, ...data, settings, rules, comboOn, today, now, game,
    synced, hasCache, schemaError, online, pendingCount: queue.length,
    toast, showToast, clearToast: () => setToast(null),
    device, setDevice: (patch) => setDevice((d) => ({ ...d, ...patch })),
    refresh, hit, removeHit, saveAction, moveAction, deleteAction, saveCategory, deleteCategory,
    updateProfile, updateSettings, buy, finishOnboarding, signOut,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  return useContext(Ctx);
}
