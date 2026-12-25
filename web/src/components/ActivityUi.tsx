'use client';

import type { ReactNode } from 'react';
import {
  ActivityUiProvider, individualDisplayName, type PersonSrpActivities, type SrpCheckAnswer, ownerParam, type ActivityUi, type AddNewProps, type AfterCreateProps, type CautionProps, type PersonLineProps, type PersonNameProps, type ScreenProps,
} from '@kalantar-bahai/activity-ui';
import { apiFetch, readJsonLenient, readJsonStrict } from '@/lib/apiClient';
import AppHeader from './AppHeader';
import { PersonName } from './PersonName';
import PersonChoice from './PersonChoice';
import { PossibleMatchTag } from './PossibleMatchTag';
import { AddPersonButton } from './people/AddPersonButton';
import { personClient } from './personClient';
import { archiveOpen } from '@/lib/archiveInSrp';
import { ArchivedBanner } from './people/ArchiveField';
import { CautionField } from './people/CautionField';
import { CommentSegments } from './people/CommentSegments';
import { HowKnown } from './people/HowKnown';
import { RecordLocation } from './people/RecordLocation';

// activity-ui's screens in this app's page: its header, then a card (#575).
export function ActivityScreen({ title, onBack, backLabel, stay, meta, children }: ScreenProps) {
  return (
    <>
      <AppHeader title={title} onBack={onBack} backLabel={backLabel} stay={stay}>
        {meta && <div className="meta">{meta}</div>}
      </AppHeader>
      <div className="container">
        <div className="card"><div className="card-body">{children}</div></div>
      </div>
    </>
  );
}

// A name as every list here shows it (#371): the SRP dot, the Archived tag, then "possible match" (#568).
function ActivityPersonName({ name, inSrp, archived, possibleMatch }: PersonNameProps) {
  return <><PersonName name={name} inSrp={inSrp} archived={archived} />{possibleMatch && <PossibleMatchTag />}</>;
}

// A search result as every picker here shows it (#201).
function ActivityPersonLine({ person: p, note }: PersonLineProps) {
  return <PersonChoice name={p.name} ageCategory={p.ageCategory ?? null} address={p.address ?? null} place={p.place} inSrp={p.inSrp} note={note} />;
}

// "Add “name”…": this app's Add person form (Q195), at the page's nucleus or in its cluster.
function ActivityAddNew({ name, owner, require, onPicked }: AddNewProps) {
  return (
    <AddPersonButton name={name} {...('nucleus' in owner ? { nucleus: owner.nucleus } : { cluster: owner.cluster })} require={require}
      onPicked={p => onPicked({ id: p.id, name: p.name, place: p.nucleus ?? '', homeNucleus: p.nucleus, inSrp: p.inSrp, made: p.made })} />
  );
}

// The caution, at the top of Edit details (stage 5).
function ActivityCaution({ nucleus, details, disabled, readOnly, onChanged }: CautionProps) {
  return <CautionField nucleus={nucleus} individualId={details.individual.id} caution={details.caution ?? null} canAdd={details.canEditCaution === true}
    disabled={disabled} readOnly={readOnly} onChanged={caution => onChanged({ ...details, caution })} />;
}

// After Add person's Save: "How do you know Ben?" (Q197).
function ActivityAfterCreate({ person, onDone }: AfterCreateProps) {
  return <HowKnown firstName={person.individual.firstName || individualDisplayName(person.individual)} individualId={person.individual.id} onDone={onDone} />;
}

// Every call activity-ui makes goes through this app's own routes.
// A person's SRP check (#31, from components/people/SrpActivities.tsx): POST asks once, GET only reads (#368).
async function srpCheckCall(url: string, init: RequestInit): Promise<SrpCheckAnswer> {
  try {
    const res = await apiFetch(url, init);
    const data = await res.json().catch(() => ({}));
    return res.ok ? { s: (data.srpActivities ?? null) as PersonSrpActivities | null, error: null }
      : { s: null, error: data.error || "Couldn't check SRP." };
  } catch {
    return { s: null, error: "Couldn't reach the server." };
  }
}

export const activityClient: ActivityUi['client'] = {
  srpActivities: {
    check: individualId => srpCheckCall('/api/person-srp-activities', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ individualId }),
    }),
    read: individualId => srpCheckCall(`/api/person-srp-activities?individualId=${encodeURIComponent(individualId)}`, {}),
  },
  studyItems: (owner, code) =>
    apiFetch(`/api/activities?${ownerParam(owner)}&type=${code}&items=1`)
      .then(r => readJsonLenient(r, "Couldn't load the list of grades, texts and books."))
      .then(d => d.studyItems),
  searchPeople: (owner, query) =>
    // forCircle (#593): cluster-notebook gives age group on a place search only for these screens.
    apiFetch(`/api/individuals?${ownerParam(owner)}&search=${encodeURIComponent(query)}&forCircle=1`)
      .then(r => readJsonStrict(r, 'Search failed'))
      .then(d => ({ people: d.individuals, more: Boolean(d.more) })),
  ...personClient,
};

const UI: ActivityUi = {
  client: activityClient, Screen: ActivityScreen, PersonName: ActivityPersonName, PersonLine: ActivityPersonLine, AddNew: ActivityAddNew,
  // The person editor's own parts. An archive request for someone in SRP under way (#362) keeps the editor re-reading.
  ArchivedBanner: { Banner: ArchivedBanner, waiting: d => archiveOpen(d.archive) },
  Caution: ActivityCaution, RecordLocation, Comment: CommentSegments, AfterCreate: ActivityAfterCreate,
};

export default function ActivityUiRoot({ children }: { children: ReactNode }) {
  return <ActivityUiProvider value={UI}>{children}</ActivityUiProvider>;
}
