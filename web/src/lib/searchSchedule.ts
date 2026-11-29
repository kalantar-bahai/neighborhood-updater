// When a person search goes out and whether its answer still counts, for useDebouncedSearch.
export function createSearchSchedule(delayMs: number) {
  let latest = 0;
  // Call on every change of the box. `run` gets the trimmed text after the delay; `isLatest` says whether
  // to use the answer. Returns the effect cleanup that drops a search still waiting.
  return function schedule(input: string, run: (query: string, isLatest: () => boolean) => void) {
    // Every change outdates a search already sent, emptying the box included: its late answer must not bring
    // back suggestions that Enter would then add.
    const mine = ++latest;
    const query = input.trim();
    if (!query) return;
    const timer = setTimeout(() => run(query, () => mine === latest), delayMs);
    return () => clearTimeout(timer);
  };
}
