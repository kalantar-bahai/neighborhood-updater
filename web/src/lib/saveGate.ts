// Single-flight lock for list saves. Each save posts the FULL list, so a second
// save started before the first returns would be built from stale state and
// undo it. A plain object (held in state, never replaced) so a second click in the same tick,
// before React re-renders the disabled state, is still rejected.
export function createSaveGate() {
  let busy = false;
  return {
    tryAcquire(): boolean {
      if (busy) return false;
      busy = true;
      return true;
    },
    release(): void {
      busy = false;
    },
  };
}

// True while the name search for the current input has not finished (covers the
// debounce wait). `settledQuery` is the trimmed query whose search completed,
// successfully or not; null when none has since the last keystroke. Enter/Add
// must wait: otherwise an existing person is missed and a duplicate is created.
export function isSearchPending(input: string, settledQuery: string | null): boolean {
  const query = input.trim();
  return query !== '' && settledQuery !== query;
}
