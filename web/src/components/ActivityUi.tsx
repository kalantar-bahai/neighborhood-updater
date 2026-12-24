'use client';

import type { ReactNode } from 'react';
import { ActivityUiProvider, ownerParam, type ActivityUi, type ScreenProps } from '@kalantar-bahai/activity-ui';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import AppHeader from './AppHeader';
import { ActivityPersonSearch } from './ActivityFlows';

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

// Every call activity-ui makes goes through this app's own routes.
export const activityClient: ActivityUi['client'] = {
  studyItems: (owner, code) =>
    apiFetch(`/api/activities?${ownerParam(owner)}&type=${code}&items=1`)
      .then(r => readJsonLenient(r, "Couldn't load the list of grades, texts and books."))
      .then(d => d.studyItems),
};

const UI: ActivityUi = { client: activityClient, Screen: ActivityScreen, PersonPicker: ActivityPersonSearch };

export default function ActivityUiRoot({ children }: { children: ReactNode }) {
  return <ActivityUiProvider value={UI}>{children}</ActivityUiProvider>;
}
