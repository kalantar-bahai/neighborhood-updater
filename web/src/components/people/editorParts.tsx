import type { PersonDetails } from '@/lib/clusterNotebook';
import { archiveOpen } from '@/lib/archiveInSrp';
import { ArchivedBanner } from './ArchiveField';
import { CautionField } from './CautionField';
import { CommentSegments } from './CommentSegments';
import { HowKnown } from './HowKnown';
import { RecordLocation } from './RecordLocation';
import { individualDisplayName } from '@kalantar-bahai/activity-ui';

// This app's own parts of the person editor, which activity-ui's PersonDetailsEditor and AddPerson take as props until
// its slots replace them (activity-ui #4). Spread into every use of them.
export const editorParts = {
  archivedBanner: (p: { details: PersonDetails; disabled: boolean; onChanged: (next: PersonDetails) => void }) =>
    <ArchivedBanner details={p.details} disabled={p.disabled} onChanged={p.onChanged} />,
  caution: (p: { nucleus: string | null; details: PersonDetails; disabled: boolean; readOnly: boolean; onChanged: (next: PersonDetails) => void }) =>
    <CautionField nucleus={p.nucleus} individualId={p.details.individual.id} caution={p.details.caution ?? null} canAdd={p.details.canEditCaution === true}
      disabled={p.disabled} readOnly={p.readOnly} onChanged={caution => p.onChanged({ ...p.details, caution })} />,
  comment: (p: { segments: { text: string; definitionId: string | null }[] }) => <CommentSegments segments={p.segments} />,
  recordLocation: (p: { nucleus: string | null; details: PersonDetails; canLocate: boolean; disabled: boolean; onRecorded: (next: PersonDetails) => void }) =>
    <RecordLocation nucleus={p.nucleus} details={p.details} canLocate={p.canLocate} disabled={p.disabled} onRecorded={p.onRecorded} />,
  // An archive request for someone in SRP is under way (#362): the editor keeps re-reading so its steps follow it.
  alsoWaiting: (d: PersonDetails) => archiveOpen(d.archive),
};

// After Add person's Save: "How do you know Ben?" (Q197).
export const addPersonParts = {
  ...editorParts,
  afterCreate: (p: { person: PersonDetails; onDone: () => void }) =>
    <HowKnown firstName={p.person.individual.firstName || individualDisplayName(p.person.individual)} individualId={p.person.individual.id} onDone={p.onDone} />,
};
