'use client';

import { useEffect, useState } from 'react';
import { activityListAsOf } from '@/lib/rostersRead';
import type { Activity, ActivityRole, ActivityStudyItem, ActivityTypeCode, RosterPerson } from '@/lib/clusterNotebook';
import { ALREADY_SENDING, ActivityDatesFlow, activityTopLine, rosterRows, type RowChange, activityDeleteLabel, activityDeleteNotice, activityTypeFromParam, DeleteZone, deleteZoneCount, EndedAddFlow, endedRemovable, endedRemoveChange, removable, rosterRemoveChange, shownActivity, AddPersonScreen, allowedActions, CompleteFlow, CorrectFlow, facilitatorWords, ownerBody, ownerName, ownerParam, RosterPeople, SuspendFlow, type Send } from '@kalantar-bahai/activity-ui';
import { dateRange, deleteOffered, endedConfirm, itemLabel, pageEdits, participantsHeading, studyingText } from '@/lib/activityView';
import { changeBanner } from '@/lib/activityEdit';
import { apiFetch, readJsonLenient } from '@/lib/apiClient';
import CollapsibleCard from './CollapsibleCard';
import { deleteActivityRequest, sendActivityChange } from './activityApi';
import { CommentText } from './people/CommentSegments';
import AppHeader from './AppHeader';
import type { OwnerShown } from '@/lib/participation';

interface Props {
  owner: OwnerShown;
  code: string;
  activityId: string;
  // Edit access to the nucleus (Q60): Dismiss on its refused changes. Which changes it may start comes from
  // the activity itself (changeKinds).
  canWrite: boolean;
  onBack: () => void;
}

const BTN: React.CSSProperties = { minHeight: 44, padding: '4px 14px', borderRadius: 6, fontSize: 13, cursor: 'pointer', border: '1px solid #cbd5e0', background: 'white', color: '#2a4365' };
const MUTED: React.CSSProperties = { fontSize: 13, color: '#718096' };
const LABEL: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: '#4a5568', textTransform: 'uppercase', letterSpacing: 0.3, margin: '12px 0 4px' };
const CHIP: React.CSSProperties = { display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, background: '#ebf8ff', color: '#2a4365', border: '1px solid #bee3f8' };
// Re-read while a change waits for SRP, as the people screens do.
const POLL_MS = 10_000;

type Flow = null | { kind: 'add'; role: ActivityRole } | { kind: 'endedAdd'; role: ActivityRole } | { kind: 'dates' } | { kind: 'complete' } | { kind: 'suspend' } | { kind: 'correct'; index: number };

// With onCorrect, a "Correct" link opens the screen to fix who completed it (#259).
function CompletedItem({ item, code, onCorrect }: { item: ActivityStudyItem; code: ActivityTypeCode; onCorrect?: () => void }) {
  const dates = dateRange(item.startDate, item.endDate, item.startDatePrecision, item.endDatePrecision);
  return (
    <div style={{ padding: '8px 0', borderBottom: '1px solid #edf2f7' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#2d3748' }}>{itemLabel(item) || 'Study item'}</span>
        {onCorrect && <button type="button" onClick={onCorrect} style={{ ...BTN, minHeight: 44 }}>Correct</button>}
      </div>
      <div style={MUTED}>{[dates, `${item.completedCount} completed`].filter(Boolean).join(' · ')}</div>
      <div style={LABEL}>{facilitatorWords(code).Many} then</div>
      <RosterPeople roster={item.facilitators} />
      <div style={LABEL}>Participants then</div>
      <RosterPeople roster={item.participants} marks />
    </div>
  );
}

// A card with a header that may hold an action (+ Add).
function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card">
      <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span>{title}</span>{action}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

// One children's class, junior youth group or study circle: who teaches and takes part now, what it studies, and what
// it completed before (#257; a study circle's finished books too, #640, owner Q31). With edit access, the guided changes
// (#259): add and remove people now; each change shows until SRP confirms it.
export default function ActivityView({ owner, code, activityId, canWrite, onBack }: Props) {
  const kind = activityTypeFromParam(code);
  const [loaded, setActivity] = useState<Activity | null>(null);
  // Changes waiting for SRP drawn on it, from cluster-notebook's records (owner 2026-12-03, no indicator; #270, #274).
  const activity = loaded ? shownActivity(loaded) : null;
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [flow, setFlow] = useState<Flow>(null);
  const [busy, setBusy] = useState(false);
  const [changeError, setChangeError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const url = `/api/activities?${ownerParam(owner)}&type=${encodeURIComponent(code)}&activity=${encodeURIComponent(activityId)}`;
  function load() {
    return apiFetch(url).then(async r => {
      if (r.status === 404) { setNotFound(true); return; }
      const d = await readJsonLenient(r, 'Could not load this activity.');
      setActivity(d.activity);
      setLoadError('');
    }).catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
  }
  useEffect(() => { void load(); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps

  const waiting = !!activity?.pendingChanges.some(c => c.status === 'PENDING' || c.status === 'SENDING');
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => { void load(); }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, url]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sends one change, then re-reads the page (its pendingChanges now hold it). Returns the refusal, if any.
  async function change(body: Parameters<typeof sendActivityChange>[0]): Promise<{ error: string; code: string | null } | null> {
    setBusy(true);
    setChangeError('');
    const r = await sendActivityChange(body);
    setBusy(false);
    if (!r.ok) return { error: r.error, code: r.code };
    await load();
    return null;
  }
  async function pageChange(body: Parameters<typeof sendActivityChange>[0]) {
    const refused = await change(body);
    if (!refused) return;
    setChangeError(refused.error);
    // A cancel that came too late (#635): re-read, so the add shows as on its way and its "−" goes until SRP has it.
    if (refused.code === ALREADY_SENDING) await load();
  }

  const header = (
    <AppHeader title={activity?.title ?? kind?.singular ?? 'Activity'} onBack={onBack}>
      <div className="meta">{activity?.placeName ?? ownerName(owner)}</div>
      {activity && <div className="meta" style={{ fontSize: 12 }}>{activityListAsOf(activity.rostersReadAt, new Date())}</div>}
    </AppHeader>
  );

  if (notFound || !activity) {
    return (
      <>
        {header}
        <div className="container"><div className="card"><div className="card-body">
          {notFound ? (
            <>
              <div style={{ fontSize: 14, color: '#4a5568', marginBottom: 12 }}>That activity wasn&apos;t found.</div>
              <button onClick={onBack} style={BTN}>Back</button>
            </>
          ) : loadError ? (
            <>
              <div style={{ color: '#e53e3e', fontSize: 13, marginBottom: 8 }}>{loadError}</div>
              <button onClick={() => { setLoadError(''); void load(); }} style={BTN}>Try again</button>
            </>
          ) : <div style={MUTED}>Loading…</div>}
        </div></div></div>
      </>
    );
  }

  // Each change shows only when cluster-notebook says this caller may ask for it (allowedActions; once finished,
  // editActions, #647).
  const allowed = allowedActions(activity);
  const edits = pageEdits(activity);
  // A person whose add still waits for SRP is taken off by cancelling that add (#635); anyone else by a remove. On a
  // finished activity, likewise (a waiting ENDED_ADD is cancelled, #649), else by removeFromEndedActivity after the
  // one-line confirm (#647).
  const remove = (role: ActivityRole) => (individualId: string) => {
    void pageChange(edits.remove === 'ended'
      ? { ...ownerBody(owner), ...endedRemoveChange(activity, individualId, role) }
      : { ...ownerBody(owner), ...rosterRemoveChange(activity, individualId, role) });
  };
  const markCurrent = (role: ActivityRole) => (individualId: string, current: boolean) => {
    void pageChange({ ...ownerBody(owner), action: 'endedCurrent', activityId: activity.id, individualId, role, current });
  };

  const send: Send = async body => (await change(body))?.error ?? null;
  // Deleted, or its delete now waits for SRP: back to the page this one was opened from (#637).
  async function removeActivity() {
    if (!activity) return;
    setDeleting(true);
    setDeleteError(null);
    const r = await deleteActivityRequest(ownerBody(owner), activity.id);
    setDeleting(false);
    if (!r.ok) { setDeleteError(r.error); return; }
    onBack();
  }
  const close = () => setFlow(null);
  if (flow?.kind === 'complete' && activity.currentStudyItem) return <CompleteFlow owner={owner} activity={activity} send={send} onClose={close} />;
  if (flow?.kind === 'suspend') return <SuspendFlow owner={owner} activity={activity} send={send} onClose={close} />;
  if (flow?.kind === 'correct') return <CorrectFlow owner={owner} activity={activity} itemIndex={flow.index} send={send} onClose={close} edits={edits.item ?? undefined} />;
  if (flow?.kind === 'dates') return <ActivityDatesFlow owner={owner} activity={activity} send={send} onClose={close} />;
  if (flow?.kind === 'endedAdd') {
    const current = (flow.role === 'FACILITATOR' ? activity.facilitators : activity.participants).people;
    return (
      <EndedAddFlow owner={owner} role={flow.role} send={send} onClose={close} activity={{
        id: activity.id, activityType: activity.activityType, title: activity.title, completedStudyItems: activity.completedStudyItems,
        currentIds: current.map(p => p.individualId).filter((id): id is string => !!id),
      }} />
    );
  }

  if (flow?.kind === 'add') {
    const role = flow.role;
    const current = (role === 'FACILITATOR' ? activity.facilitators : activity.participants).people;
    return (
      <AddPersonScreen owner={owner} role={role} code={activity.activityType} title={activity.title} allowNew={activity.canAddPeopleNotInSrp}
        currentIds={current.map(p => p.individualId).filter((id): id is string => !!id)}
        onCancel={() => setFlow(null)}
        onAdd={async id => {
          const refused = await change({ ...ownerBody(owner), action: 'add', activityId: activity.id, individualId: id, role });
          if (!refused) { setFlow(null); return null; }
          return refused;
        }} busy={busy} />
    );
  }

  return (
    <>
      {header}
      <div className="container">
        {activity.pendingChanges.map(c => {
          const b = changeBanner(c);
          if (!b) return null;
          return (
            <div key={c.id} role="status" style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, fontSize: 13,
              background: b.tone === 'error' ? '#fff5f5' : '#ebf8ff', border: `1px solid ${b.tone === 'error' ? '#feb2b2' : '#bee3f8'}`, color: b.tone === 'error' ? '#9b2c2c' : '#2a4365',
            }}>
              <span>{b.text}</span>
              {b.action && canWrite && (
                <button type="button" disabled={busy} style={BTN}
                  onClick={() => void pageChange({ ...ownerBody(owner), action: 'dismiss', changeId: c.id })}>
                  Dismiss
                </button>
              )}
            </div>
          );
        })}
        {changeError && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{changeError}</div>}
        <ActivityCards activity={activity}
          teachersAction={edits.add && <button type="button" style={BTN} onClick={() => setFlow({ kind: edits.add === 'ended' ? 'endedAdd' : 'add', role: 'FACILITATOR' })}>+ Add</button>}
          participantsAction={edits.add && <button type="button" style={BTN} onClick={() => setFlow({ kind: edits.add === 'ended' ? 'endedAdd' : 'add', role: 'PARTICIPANT' })}>+ Add</button>}
          onRow={busy ? undefined : c => void pageChange({ ...ownerBody(owner), ...c })}
          onRemove={edits.remove && !busy ? remove : undefined}
          onCurrent={edits.current && !busy ? markCurrent : undefined}
          onDates={edits.dates ? () => setFlow({ kind: 'dates' }) : undefined}
          onCorrect={edits.item ? i => setFlow({ kind: 'correct', index: i }) : undefined}
          actions={(allowed.complete || allowed.suspend) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {allowed.complete && (
                <button type="button" onClick={() => setFlow({ kind: 'complete' })}
                  style={{ ...BTN, minHeight: 48, fontSize: 15, fontWeight: 600, background: '#2b6cb0', color: 'white', border: 'none' }}>
                  Complete {activity.currentStudyItem?.name}
                </button>
              )}
              {allowed.suspend && (
                <button type="button" onClick={() => setFlow({ kind: 'suspend' })} style={{ ...BTN, minHeight: 48, fontSize: 15 }}>
                  Suspend {activity.activityType === 'cc' ? 'class' : activity.activityType === 'jyg' ? 'group' : 'circle'}
                </button>
              )}
            </div>
          )} />
        {/* #637: a duplicate, or one created by mistake, deleted by whoever cluster-notebook allows (canDelete). */}
        {deleteOffered(activity) && (
          <DeleteZone name={activity.title} notice={activityDeleteNotice(activity.activityType)} buttonLabel={activityDeleteLabel(activity.activityType)}
            count={deleteZoneCount(activity.deleteImpact)} busy={deleting} error={deleteError} onDelete={() => void removeActivity()} />
        )}
      </div>
    </>
  );
}

// What an activity is and who is in it, read only: the page's cards from type and grade down to the tags and SRP's
// comment. The activity page passes its changes in (#259); the Admin page's linking view shows it as is (#266).
// A study circle (#651, owner 2026-12-30): one list per section, each person with a checkbox and a bin where
// cluster-notebook allows, and no Completed card; a class or group keeps today's rows until the owner decides (tutor Q69).
// A finished activity (#647): its "−" for whoever is in SRP, after the one-line confirm; Current ticks with onCurrent;
// "Edit dates" with onDates.
export function ActivityCards({ activity, teachersAction, participantsAction, onRow, onRemove, onCurrent, onDates, onCorrect, actions }: {
  activity: Activity;
  // #651: a study circle's checkbox and bin send their change through this (activity-ui's rosterRows); without it the
  // rows are read only.
  onRow?: (change: RowChange) => void;
  teachersAction?: React.ReactNode;
  participantsAction?: React.ReactNode;
  onRemove?: (role: ActivityRole) => (individualId: string) => void;
  onCurrent?: (role: ActivityRole) => (individualId: string, current: boolean) => void;
  onDates?: () => void;
  onCorrect?: (index: number) => void;
  actions?: React.ReactNode;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const studying = studyingText(activity);
  const finished = activity.completed;
  const rosterEdits = (role: ActivityRole) => ({ canRemove: finished ? endedRemovable : removable, confirmRemove: finished ? endedConfirm(activity, role) : undefined });
  const oneRoster = activity.activityType === 'sc';
  const roster = (role: ActivityRole) => {
    const words = role === 'FACILITATOR' ? 'facilitator' : 'participant';
    const rows = rosterRows(activity, role);
    if (!rows) {
      return (
        <RosterPeople roster={role === 'FACILITATOR' ? activity.facilitators : activity.participants} role={words} code={activity.activityType}
          onRemove={onRemove?.(role)} {...rosterEdits(role)} onCurrent={onCurrent?.(role)} />
      );
    }
    const { check, bin } = rows;
    const may = (p: RosterPerson) => Boolean(onRow) && Boolean(p.individualId);
    return (
      <RosterPeople roster={rows.roster} role={words} code={activity.activityType}
        check={check ? { ...check, can: p => may(p) && check.can(p), onChange: (id, on) => onRow?.(check.change(id, on)) } : undefined}
        bin={bin ? { ...bin, can: p => may(p) && bin.can(p), onDelete: id => onRow?.(bin.change(id)) } : undefined} />
    );
  };
  return (
    <>
        <div className="card"><div className="card-body">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div style={MUTED}>{activityTopLine({ startDate: activity.startDate, endDate: activity.endDate, completed: activity.completed, suspended: activity.suspended,
              startPrecision: activity.startDatePrecision, endPrecision: activity.endDatePrecision })}</div>
            {onDates && <button type="button" onClick={onDates} style={BTN}>Edit dates</button>}
          </div>
          {studying && <div style={{ fontSize: 15, color: '#2d3748', marginTop: 8 }}>{studying}</div>}
        </div></div>

        <Section title={facilitatorWords(activity.activityType).Many} action={teachersAction}>
          {roster('FACILITATOR')}
        </Section>

        <Section title={participantsHeading(activity)} action={participantsAction}>
          {roster('PARTICIPANT')}
        </Section>

        {actions}

        {!oneRoster && activity.completedStudyItems.length > 0 && (
          <CollapsibleCard title={`Completed (${activity.completedStudyItems.length})`} open={historyOpen} onToggle={() => setHistoryOpen(o => !o)}>
            {activity.completedStudyItems.map((item, i) => <CompletedItem key={i} item={item} code={activity.activityType} onCorrect={onCorrect && item.name && item.startDate ? () => onCorrect(i) : undefined} />)}
          </CollapsibleCard>
        )}

        {/* Owner 2026-12-03: the tags, then SRP's comment as on the person page, at the end of the page (#263). */}
        {(activity.commentTags.length > 0 || activity.comments?.trim()) && (
          <div className="card"><div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {activity.commentTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {activity.commentTags.map(t => <span key={t} style={CHIP}>{t}</span>)}
              </div>
            )}
            {activity.comments?.trim() && <CommentText text={activity.comments.trim()} />}
          </div></div>
        )}
    </>
  );
}
