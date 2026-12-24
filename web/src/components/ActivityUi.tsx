'use client';

import type { ReactNode } from 'react';
import {
  ActivityUiProvider, ownerParam, type ActivityUi, type AddNewProps, type PersonLineProps, type PersonNameProps, type ScreenProps,
} from '@kalantar-bahai/activity-ui';
import { apiFetch, readJsonLenient, readJsonStrict } from '@/lib/apiClient';
import AppHeader from './AppHeader';
import { PersonName } from './PersonName';
import PersonChoice from './PersonChoice';
import { PossibleMatchTag } from './PossibleMatchTag';
import { AddPersonButton } from './people/AddPersonButton';
import { personClient } from './personClient';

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

// Every call activity-ui makes goes through this app's own routes.
export const activityClient: ActivityUi['client'] = {
  studyItems: (owner, code) =>
    apiFetch(`/api/activities?${ownerParam(owner)}&type=${code}&items=1`)
      .then(r => readJsonLenient(r, "Couldn't load the list of grades, texts and books."))
      .then(d => d.studyItems),
  searchPeople: (owner, query) =>
    apiFetch(`/api/individuals?${ownerParam(owner)}&search=${encodeURIComponent(query)}`)
      .then(r => readJsonStrict(r, 'Search failed'))
      .then(d => ({ people: d.individuals, more: Boolean(d.more) })),
  ...personClient,
};

const UI: ActivityUi = {
  client: activityClient, Screen: ActivityScreen, PersonName: ActivityPersonName, PersonLine: ActivityPersonLine, AddNew: ActivityAddNew,
};

export default function ActivityUiRoot({ children }: { children: ReactNode }) {
  return <ActivityUiProvider value={UI}>{children}</ActivityUiProvider>;
}
