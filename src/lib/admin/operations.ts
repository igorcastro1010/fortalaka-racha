import { createClient } from "@/lib/supabase/client";
import { withReadSignal } from "@/lib/live/read-signal";

export async function adminOperation<T>(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const { data, error } = await withReadSignal(createClient().rpc(name, args), signal);
  if (error) throw new Error(error.code === "PGRST202" ? "A ferramenta ainda não foi habilitada no banco." : error.message);
  return data as T;
}

export function fortalezaToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function monthBounds(month: string) {
  const [year, value] = month.split("-").map(Number);
  return { p_inicio: month + "-01", p_fim: new Date(Date.UTC(year, value, 1)).toISOString().slice(0, 10) };
}

export function parseMoney(value: string) {
  const match = /^(-?)(\d{1,8})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return (Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0"))) * (match[1] ? -1 : 1);
}

export function formatMoney(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

export function exportCsv(name: string, rows: readonly (readonly (string | number | null)[])[]) {
  const text = rows.map(row => row.map(value => {
    const cell = String(value ?? "");
    const safe = typeof value === "string" && /^[\s]*[=+\-@\t\r]/.test(cell) ? "'" + cell : cell;
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
