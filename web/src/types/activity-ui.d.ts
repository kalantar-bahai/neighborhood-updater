import type { PersonDetails as AppPersonDetails } from '@/lib/clusterNotebook';

// activity-ui's person editor reads PersonDetails through its own PersonDetailsCore; this app's full type is added to
// it, so what the editor hands back is the type this app's screens already use (no casts).
declare module '@kalantar-bahai/activity-ui' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface PersonDetailsExtra extends AppPersonDetails {}
}
