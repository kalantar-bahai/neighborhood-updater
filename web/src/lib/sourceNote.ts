// Where an imported figure came from (cluster-notebook #269 and #286, confirmed 2026-12-05): population, households,
// makeup of population and area. Shown as a small grey note under the figure, so a reader can see it is an estimate
// and from where (owner, Q94: "document that we did this"). cluster-notebook clears a source on any other change to
// its figure, a hand edit or an SRP read; null means entered by hand or read from SRP, and shows nothing.
export type SourceNote = { text: string; title: string };

export const FROM_SRP: SourceNote = { text: 'From SRP', title: 'From SRP' };

export function sourceNote(source: string | null | undefined): SourceNote | null {
  const full = source?.trim();
  if (!full) return null;
  const acs = full.match(/\bACS\b.*?(\d{4})\s*[-–]\s*(\d{4})/);
  return { text: acs ? `Census estimate (ACS ${acs[1]}–${acs[2]})` : full, title: full };
}

// The imported makeup is census shares, e.g. "W 71% · B 14% · H 8% · A 5% · O 2%"; this legend sits behind a tap
// (owner's wording, via the coordinator 2026-12-05).
export const MAKEUP_LEGEND = 'W White · B Black · A Asian (each not Hispanic) · H Hispanic or Latino (any race) · O everyone else, incl. two or more races';

// The neighbourhood's area (cluster-notebook #286), two decimals. Null (not measured) shows nothing; it is never 0.
export function areaText(sqMi: number | null | undefined): string | null {
  return sqMi == null ? null : `Area: ${sqMi.toFixed(2)} sq mi`;
}
