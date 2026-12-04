export type RankingPeriod = "all" | "month" | "quarter" | "year";

export const rankingPeriods: { id: RankingPeriod; label: string }[] = [
  { id: "all", label: "Geral" },
  { id: "month", label: "Mensal" },
  { id: "quarter", label: "Trimestral" },
  { id: "year", label: "Anual" },
];

const fortalezaMonth = new Intl.DateTimeFormat("en-CA", {
  year: "numeric", month: "2-digit", timeZone: "America/Fortaleza",
});
const monthLabel = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

export function rankingRange(period: RankingPeriod, offset: number, now = new Date()) {
  if (period === "all") return null;
  const parts = fortalezaMonth.formatToParts(now);
  const year = Number(parts.find(part => part.type === "year")?.value);
  const month = Number(parts.find(part => part.type === "month")?.value) - 1;
  const span = period === "month" ? 1 : period === "quarter" ? 3 : 12;
  const startMonth = Math.floor(month / span) * span - offset * span;
  const start = new Date(Date.UTC(year, startMonth, 1));
  const end = new Date(Date.UTC(year, startMonth + span, 1));
  const startYear = start.getUTCFullYear();
  const label = period === "year" ? String(startYear)
    : period === "quarter" ? `${Math.floor(start.getUTCMonth() / 3) + 1}º trimestre de ${startYear}`
    : monthLabel.format(start);
  return { start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), label };
}
