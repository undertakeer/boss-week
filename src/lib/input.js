/** Очки из текстового поля: «30», «1 200», «2,5» → целое > 0, иначе null.
    Поле текстовое, потому что type="number" молча съедает «2,5». */
export function parsePoints(raw) {
  const s = String(raw ?? "").replace(/\s+/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Math.round(Number(s));
  return n >= 1 && n <= 100000 ? n : null;
}

/** Только цифры — для подсказок клавиатуры */
export const digitsOnly = (raw) => String(raw ?? "").replace(/[^\d\s,]/g, "");
