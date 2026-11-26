/**
 * Вход по логину, без почты. Supabase хранит пользователя с адресом
 * login@bossweek.app — адрес служебный, писем туда не уходит.
 */
export const LOGIN_DOMAIN = "bossweek.app";

export function loginToEmail(input) {
  const value = (input || "").trim().toLowerCase();
  if (!value) return "";
  return value.includes("@") ? value : `${value}@${LOGIN_DOMAIN}`;
}

export function emailToLogin(email) {
  const value = (email || "").trim();
  return value.endsWith(`@${LOGIN_DOMAIN}`) ? value.slice(0, -(LOGIN_DOMAIN.length + 1)) : value;
}

/** Латиница, цифры, точка, дефис, подчёркивание; 3–30 символов */
export function isValidLogin(input) {
  const value = (input || "").trim().toLowerCase();
  if (value.includes("@")) return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
  return /^[a-z0-9._-]{3,30}$/.test(value);
}
