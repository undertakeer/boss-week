// Сводный supabase/apply.sql для установки с нуля = все миграции по порядку.
// Каждая миграция безопасна для повторного прогона, поэтому и apply.sql тоже.
import fs from "node:fs";
const dir = "supabase/migrations";
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
const out = ["-- Босс недели: установка базы с нуля. Сгенерировано: npm run bundle:functions", "-- Прогон: Supabase → SQL Editor → New query → вставить всё → Run. Повторный прогон безопасен.", ""];
for (const f of files) out.push(`-- ─────────── ${f} ───────────`, fs.readFileSync(`${dir}/${f}`, "utf8"), "");
fs.writeFileSync("supabase/apply.sql", out.join("\n"));
console.log("supabase/apply.sql ←", files.join(", "));
