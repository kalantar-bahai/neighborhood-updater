// Where an imported population figure came from (cluster-notebook #269, confirmed 2026-12-05): shown as a small grey
// note under Total Population, so a reader can see the figure is an estimate and from where (owner, Q94: "document
// that we did this"). cluster-notebook clears the source on any other change, a hand edit or an SRP read.
export type PopulationSourceNote = { text: string; title: string };

export function populationSourceNote(source: string | null | undefined): PopulationSourceNote | null {
  const full = source?.trim();
  if (!full) return null;
  const acs = full.match(/\bACS\b.*?(\d{4})\s*[-–]\s*(\d{4})/);
  return { text: acs ? `Census estimate (ACS ${acs[1]}–${acs[2]})` : full, title: full };
}
