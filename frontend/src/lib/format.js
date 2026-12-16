/** Formatting helpers shared by every screen, so numbers and dates always look the same. */

export const fmtBDT = (n) =>
  `৳${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export const fmtCompact = (n) => {
  const v = Number(n || 0);
  if (Math.abs(v) >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (Math.abs(v) >= 1e3) return `${+(v / 1e3).toFixed(1)}K`;
  return String(v);
};

/** "2026-12-20" -> 20 Dec 2026 (no timezone shift); full timestamps are formatted in local time. */
export const fmtDate = (value) => {
  if (!value) return "—";
  const d =
    String(value).length === 10
      ? new Date(...String(value).split("-").map((p, i) => (i === 1 ? p - 1 : +p)))
      : new Date(value);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export const fmtMonth = (value) => {
  if (!value) return "—";
  const [y, m] = String(value).split("-");
  return new Date(+y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};

export const fmtTime = (value) => {
  if (!value) return "—";
  const [h, m] = String(value).split(":");
  const hour = +h % 12 || 12;
  return `${hour}:${m} ${+h >= 12 ? "PM" : "AM"}`;
};

export const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("") || "?";

export const todayISO = () => new Date().toISOString().slice(0, 10);
