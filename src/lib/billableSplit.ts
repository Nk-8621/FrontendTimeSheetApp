/**
 * BILLABLE SPLIT LABEL (Dec 2026): the text under the billable bar.
 * Shows only the types that have hours, e.g. "100% non-billable" or
 * "60% billable · 40% partial". All three are shown only when all three
 * have hours, or when there are no hours at all.
 */
export function billableSplitLabel(billableHours: number, partialHours: number, nonBillableHours: number): string {
  const hours = [billableHours, partialHours, nonBillableHours];
  const pct = wholePercents(hours);
  const parts = [
    { hours: billableHours, text: `${pct[0]}% billable` },
    { hours: partialHours, text: `${pct[1]}% partial` },
    { hours: nonBillableHours, text: `${pct[2]}% non-billable` },
  ];
  const withHours = parts.filter((p) => p.hours > 0);
  // Non-breaking space / hyphen inside each part, so a narrow column only
  // wraps between parts ("60% billable ·" / "40% partial"), never mid-part.
  return (withHours.length > 0 ? withHours : parts)
    .map((p) => p.text.replace(/ /g, '\u00a0').replace(/-/g, '\u2011'))
    .join(' · ');
}

/** Whole-number percentages that always add up to 100 (largest remainder),
 * so the label never reads e.g. "63% billable · 38% partial". */
function wholePercents(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (!total) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const result = exact.map(Math.floor);
  let left = 100 - result.reduce((a, b) => a + b, 0);
  const order = exact.map((e, i) => ({ i, r: e - Math.floor(e) })).sort((a, b) => b.r - a.r);
  for (const { i } of order) {
    if (left <= 0) break;
    if (values[i] > 0) { result[i] += 1; left -= 1; }
  }
  return result;
}
