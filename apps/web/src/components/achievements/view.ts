// Lógica pura de las pantallas de logros.
import { type AchievementStaffRow, type AchievementStatus, CATEGORY_LABELS } from "@aeris/shared";

export type StatusTab = "all" | AchievementStatus;

/** Sin mayúsculas ni tildes. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLocaleLowerCase("es");

export function filterReview(
  rows: readonly AchievementStaffRow[],
  tab: StatusTab,
  q: string,
): AchievementStaffRow[] {
  const wanted = plain(q.trim());
  return rows.filter(
    (row) =>
      (tab === "all" || row.status === tab) &&
      [row.alias, row.title, row.description ?? "", CATEGORY_LABELS[row.category]].some((text) =>
        plain(text).includes(wanted),
      ),
  );
}

/** `YYYY-MM-DD` → `dd/mm/aaaa`. */
export function formatDay(day: string): string {
  return day.split("-").reverse().join("/");
}
