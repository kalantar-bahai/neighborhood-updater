// TEMPORARY (#303, Q98): the owner is comparing two ways to move the map before choosing one. Delete this file, its
// test and the switch in MapCard once they decide; keep only the winning mode.
//   'tap'  (A, default): the card shows a still map; tapping it opens a full-screen map with normal controls.
//   'drag' (B): the small map in the card moves with one finger.
export type MapMode = 'tap' | 'drag';

export const MAP_MODE_KEY = 'nucleusAssistant.mapMode';

type Store = { getItem(k: string): string | null; setItem(k: string, v: string): void };

export function readMapMode(store: Store | null): MapMode {
  try {
    return store?.getItem(MAP_MODE_KEY) === 'drag' ? 'drag' : 'tap';
  } catch {
    return 'tap';
  }
}

export function writeMapMode(store: Store | null, mode: MapMode): void {
  try {
    store?.setItem(MAP_MODE_KEY, mode);
  } catch {
    // Private window or blocked storage: the switch still works until the page reloads.
  }
}
