'use client';

import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import type { NucleusSummary } from '@/types';
import { includedNucleiTitle, opensAtFirst } from '@/lib/cards';
import { contactWaiting } from '@/lib/contactSync';
import { assemblyWaiting } from '@/lib/assembly';
import { nucleiLabel, placeIdentity, showsTotals, srpCardTitle, srpReadLine, type AssignedHere, type PlaceData } from '@/lib/place';
import { apiFetch, readJson } from '@/lib/apiClient';
import type { PlaceShow } from '@/lib/nucleusUrl';
import { activitiesTitle, activityTotalsFor, countsFor, listTitle, placeFigures, type PlaceCounts } from '@/lib/placeCounts';
import { placeNuclei } from '@/lib/placeNuclei';
import { ringFigures } from '@/lib/ringFigures';
import AppHeader from './AppHeader';
import CollapsibleCard from './CollapsibleCard';
import ConcentricCirclesCard from './detail/ConcentricCirclesCard';
import { GroupActivitiesTable } from './detail/activityRows';
import { Field } from './detail/fields';
import { ColorDot } from './SrpBadge';
import { FROM_SRP_DOT } from '@/lib/srp';
import MapCard from './detail/MapCard';
import OverviewCard from './detail/OverviewCard';
import type { SetOpen } from './detail/shared';
import SwitchButtons from './detail/SwitchButtons';
import { PersonPopup } from './PersonPopup';
import { usePlaceRoles } from './place/PlaceRoles';
import { averageText } from '@/lib/participation';
import ParticipationCard from './ParticipationCard';
import AssemblyCard from './place/AssemblyCard';
import { PlaceContact, PlaceNarrative, PlaceOrganization, PlaceTotal } from './place/PlaceEdit';
import type { OpenPerson } from './place/lists';
import FamiliesList from './FamiliesList';
import PeopleCard from './PeopleCard';
import { NucleusGroupRows, type AddChild, type OpenState } from './NucleusGroup';

// A locality's or cluster's page (#492): its own page type, drawn with the nucleus page's cards.
// Its cards sit, open and work as a nucleus page's do (#518). Which are open lives in AppClient, by the place's id, so coming back finds the page as it was.

export default function PlaceView({ place, show, onShow, rows, openState, addChild, onBack, onOpenNucleus, onOpenPlace, onOpenSpace, onOpenActivities, refreshKey, onSaved }: {
  place: PlaceData;
  // Whom the page shows, kept in the address.
  show: PlaceShow;
  onShow: (show: PlaceShow) => void;
  // The user's own nuclei; the place says which of them are in it.
  rows: NucleusSummary[];
  openState: OpenState;
  addChild: AddChild;
  onBack: () => void;
  onOpenNucleus: (name: string) => void;
  onOpenPlace: (id: string) => void;
  onOpenSpace: (id: string) => void;
  // A kind of activity's list (#538): cc, jyg or sc.
  onOpenActivities: (code: string) => void;
  // Changes when a gathering may have been recorded on a space's page: the counts and averages are read again.
  refreshKey: number;
  // What an edit changed, as it now is.
  onSaved: (change: Partial<PlaceData>) => void;
}) {
  const isOpen = (key: string) => openState.open[key] ?? opensAtFirst(key);
  const setOpen = (key: string): SetOpen => v => openState.onOpenChange(key, typeof v === 'function' ? v(isOpen(key)) : v);
  const card = (key: string, title: string, body: ReactNode) => (
    <CollapsibleCard title={title} open={isOpen(key)} onToggle={() => setOpen(key)(o => !o)}>{body}</CollapsibleCard>
  );
  // The counts come after the page: they take longer. All six at once, so the switches ask for nothing.
  const [counts, setCounts] = useState<PlaceCounts | null>(null);
  const [countsError, setCountsError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Counts the changes made in the person popup (#514): the lists, the counts and the names on the page are read again.
  const [peopleChanges, setPeopleChanges] = useState(0);
  useEffect(() => {
    let live = true;
    apiFetch(`/api/place/counts?id=${encodeURIComponent(place.id)}`)
      .then(r => readJson(r, "Couldn't load the counts."))
      .then(d => { if (live) { setCounts(d as PlaceCounts); setCountsError(''); } },
        (e: unknown) => { if (live) setCountsError(e instanceof Error ? e.message : "Couldn't load the counts."); });
    return () => { live = false; };
  }, [place.id, attempt, refreshKey, peopleChanges]);
  const row = counts && countsFor(counts.counts, show);
  const figure = placeFigures(row);
  const assembly = place.assembly;
  const [person, setPerson] = useState<OpenPerson | null>(null);
  function closePerson(changed: boolean) {
    setPerson(null);
    if (!changed) return;
    setPeopleChanges(n => n + 1);
    // Only what names people: a field being saved meanwhile is left alone. If it fails, the names stay as they were.
    apiFetch(`/api/place?id=${encodeURIComponent(place.id)}`).then(r => readJson(r, '')).then(
      ({ place: now }: { place: PlaceData }) => onSaved({ assembly: now.assembly, roles: now.roles, holders: now.holders }), () => {});
  }
  // While a contact or an Assembly member's tag (#535) is on its way to SRP, read again every 10 seconds until it changes, as a person's details are, for five
  // minutes at most: SRP may be busy for longer (cluster-notebook, 2026-12-20). Only what
  // is read here is taken. A read begun before a save is dropped: the save changes when it was asked for.
  const contactRead = useEffectEvent((now: PlaceData) => onSaved({
    contactEmail: now.contactEmail, contactEmailNote: now.contactEmailNote, contactEmailSync: now.contactEmailSync,
    contactPhone: now.contactPhone, contactPhoneNote: now.contactPhoneNote, contactPhoneSync: now.contactPhoneSync, srp: now.srp,
    ...(assemblyWaiting(place.assembly) && { assembly: now.assembly }),
  }));
  const waiting = contactWaiting(place) || assemblyWaiting(assembly);
  const assemblyAsked = assembly?.members.map(m => m.sync?.requestedAt ?? '').join();
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    let reads = 0;
    const timer = setInterval(() => {
      if (++reads >= 30) clearInterval(timer);
      apiFetch(`/api/place?id=${encodeURIComponent(place.id)}`).then(r => readJson(r, '')).then(
        ({ place: now }: { place: PlaceData }) => { if (live) contactRead(now); }, () => {});
    }, 10_000);
    return () => { live = false; clearInterval(timer); };
  }, [waiting, place.id, place.contactEmailSync?.requestedAt, place.contactPhoneSync?.requestedAt, assemblyAsked]);
  const [diagramType, setDiagramType] = useState<'simple' | 'aligned' | 'rainbow'>('rainbow');
  const totals = showsTotals(show);
  const activityTotals = activityTotalsFor(counts, show.side);
  const countsNote = countsError
    ? <p role="alert" style={{ fontSize: 13, color: '#c53030', margin: '8px 0 0' }}>{countsError}{' '}
        <button type="button" onClick={() => { setCountsError(''); setAttempt(n => n + 1); }}
          style={{ fontSize: 13, color: '#2b6cb0', background: 'none', border: 'none', textDecoration: 'underline', cursor: 'pointer', minHeight: 32, padding: '0 4px' }}>Try again</button></p>
    : <p className="field-note" style={{ margin: '8px 0 0' }}>{!counts ? 'Loading…' : totals ? 'All but the population: people on record, each counted once.' : 'People on record, each counted once.'}</p>;
  const everyone = show.side === 'EVERYONE';
  const isCluster = place.type === 'CLUSTER';
  const nodes = placeNuclei(rows, place.nucleusIds);
  const { srp } = place;
  const assign = usePlaceRoles(place, onSaved);

  return (
    <>
      <AppHeader title={place.name} onBack={onBack}>
        {!isCluster && (
          <div className="meta">{place.cluster.name}</div>
        )}
      </AppHeader>
      <div className="container">
        <SwitchButtons label="Show" value={show.side} onChange={side => onShow({ ...show, side })}
          options={[['EVERYONE', 'Everyone'], ['NOT_IN_NUCLEUS', 'Not in a nucleus']]} />
        <SwitchButtons label="Registration" value={show.registered} onChange={registered => onShow({ ...show, registered })}
          options={[['ALL', 'All'], ['REGISTERED', 'Registered'], ['NOT_REGISTERED', 'Not registered']]} />
        {card('identity', 'Identity', (
          <div className="field-grid-4">
            {placeIdentity(place).map(f => (
              f.edit === 'organization' ? <PlaceOrganization key={f.label} place={place} label={f.label} onSaved={onSaved} />
              : f.edit ? <PlaceContact key={f.label} place={place} field={f.edit} label={f.label} onSaved={onSaved} />
              : <Field key={f.label} label={f.label} value={f.value} labelExtra={f.fromSrp && <ColorDot dot={FROM_SRP_DOT} />} readonly
                onLabelClick={f.role && assign.can.includes(f.role) ? () => assign.open(f.role as AssignedHere) : undefined} />
            ))}
          </div>
        ))}
        {everyone && assembly && place.organization === 'ASSEMBLY' && card('assembly', 'Assembly', (
          <AssemblyCard placeId={place.id} placeName={place.name} cluster={place.cluster.name} assembly={assembly} onChanged={a => { if (a) onSaved({ assembly: a }); else window.location.assign('/'); }} onOpenPerson={setPerson} />
        ))}
        {/* About the whole place, so not shown beside only part of its people. */}
        {everyone && (srp || !isCluster) && card('srp', srpCardTitle(place), (
          <>
            <div className="field-grid-4">
              {!isCluster && <>
                <Field label="Feast, average" value={averageText(counts?.feastAverage)} readonly />
                <Field label="Holy Days, average" value={averageText(counts?.holyDayAverage)} readonly />
              </>}
              {srp?.facts.map(f => <Field key={f.label} label={f.label} value={f.value} readonly />)}
            </div>
            {srp?.comments && (
              <div className="field" style={{ marginTop: 10 }}>
                <label>Comments</label>
                <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{srp.comments}</div>
              </div>
            )}
            {srp && <p className="field-note" style={{ margin: '8px 0 0' }}>{isCluster ? srpReadLine(srp.readAt) : `Fund and home visits: ${srpReadLine(srp.readAt)}`}</p>}
          </>
        ))}
        {everyone && (
          <MapCard name={place.name} url={`/api/place/boundaries?id=${encodeURIComponent(place.id)}`} mapOpen={isOpen('map')} setMapOpen={setOpen('map')}
            openNucleus={{ can: id => rows.some(r => r.id === id), open: onOpenNucleus }} />
        )}
        {everyone && card('nuclei', isCluster ? `Localities · ${place.localities.length}` : includedNucleiTitle(place.nucleusIds.length), (
          <>
            {place.localities.map(l => (
              <button key={l.id} type="button" className="picker-item" onClick={() => onOpenPlace(l.id)}
                style={{ width: '100%', textAlign: 'left', font: 'inherit', minHeight: 44 }}>
                <span className="name">{l.name}</span>
                <span className="cluster-count">{nucleiLabel(l.nuclei)}</span>
              </button>
            ))}
            {/* Under the localities, the nuclei at the cluster itself: labelled, so they don't read as the last locality's. */}
            {place.localities.length > 0 && nodes.length > 0 && <div className="grouping-label" style={{ color: '#718096' }}>At the cluster</div>}
            {/* These rows are indented for a list under a parent; here they start at the edge. */}
            <div style={{ marginLeft: -16 }}>
              <NucleusGroupRows nodes={nodes} onSelect={onOpenNucleus} openState={openState} keyPrefix="nuclei" addChild={addChild} />
            </div>
            {place.localities.length + place.nucleusIds.length === 0 && <p className="field-note" style={{ margin: 0 }}>None yet.</p>}
          </>
        ))}
        <ConcentricCirclesCard
          diagramCardOpen={isOpen('diagram')} setDiagramCardOpen={setOpen('diagram')}
          diagramType={diagramType} setDiagramType={setDiagramType} groupNoteLine={countsNote}
          {...ringFigures({ value: key => (key !== 'totalPop' ? figure(key) : place.population === null ? '' : String(place.population)), residing: totals })}
        />
        {card('people', listTitle('People', row?.people), <PeopleCard key={`${place.id}|${show.side}|${show.registered}`} place={place} show={show} refreshKey={peopleChanges} onOpenNucleus={onOpenNucleus} onPeopleChanged={() => setPeopleChanges(n => n + 1)} />)}
        {card('families', listTitle('Families', row?.families), (
          <>
            {totals && <div className="field-grid-2"><PlaceTotal place={place} field="households" label="Total Households" onSaved={onSaved} /></div>}
            <FamiliesList key={`${place.id}|${show.side}|${show.registered}`} place={place} show={show} refreshKey={peopleChanges} onChanged={() => setPeopleChanges(n => n + 1)} />
          </>
        ))}
        {card('activities', activitiesTitle(row), <>
          {/* A kind opens its list, as on a nucleus (#538). */}
          {activityTotals && <GroupActivitiesTable totals={activityTotals} onOpen={onOpenActivities} />}
        </>)}
        {everyone && (
          <ParticipationCard owner={{ place: place.id, name: place.name, cluster: place.cluster.name }} canWrite={place.canEditSpaces === true}
            open={isOpen('gatherings')} onOpenChange={setOpen('gatherings')}
            onOpenSpace={onOpenSpace} refreshKey={refreshKey} />
        )}
        {everyone && (place.canEditFields || place.narrative) && card('narrative', 'Narrative', (place.canEditFields
          ? <PlaceNarrative placeId={place.id} value={place.narrative ?? ''} onSaved={onSaved} />
          : <div style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{place.narrative}</div>
        ))}
        <OverviewCard open={isOpen('overview')} setOpen={setOpen('overview')} note={countsNote}
          figure={(key, text) => (key !== 'totalPop' ? <Field {...text} value={figure(key)} readonly />
            : totals && <PlaceTotal place={place} field="population" label={text.label} onSaved={onSaved} />)} />
      </div>
      {assign.popup}
      {person && <PersonPopup person={person} onClose={closePerson} onOpenNucleus={name => { setPerson(null); onOpenNucleus(name); }} />}
    </>
  );
}
