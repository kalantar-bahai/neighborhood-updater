'use client';

import { useEffect, useState } from 'react';
import type { Activity, ActivityRole, ActivityStudyItem, Roster } from '@/lib/clusterNotebook';
import { activityTypeFromParam, dateRange, itemLabel, othersLines, participantsHeading, personName, studyingText } from '@/lib/activityView';
import { allowedActions, changeBanner, removeLabel } from '@/lib/activityEdit';
import { applyChange, shownActivity } from '@/lib/activityOptimistic';
import { formatDate } from '@/lib/people';
import { readJsonLenient } from '@/lib/apiClient';
import CollapsibleCard from './CollapsibleCard';
import FlowScreen from './FlowScreen';
import { sendActivityChange } from './activityApi';
import { PersonDetailsEditor } from './people/PersonDetailsEditor';
import { CommentText } from './people/CommentSegments';
import { fetchDetails } from './people/api';
import type { PersonDetails } from '@/lib/clusterNotebook';
import { ActivityPersonSearch, CompleteFlow, CorrectFlow, SuspendFlow, type Send } from './ActivityFlows';

interface Props {
  nucleus: string;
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
const ROUND: React.CSSProperties = {
  width: 36, height: 36, minWidth: 36, borderRadius: 18, border: '1px solid #cbd5e0', background: 'white', color: '#4a5568', fontSize: 20, lineHeight: '20px', cursor: 'pointer',
};
// Re-read while a change waits for SRP, as the people screens do.
const POLL_MS = 10_000;

type Flow = null | { kind: 'add'; role: ActivityRole } | { kind: 'complete' } | { kind: 'suspend' } | { kind: 'correct'; index: number };

// Named people, one per line (✓ completed, ✗ not, when `marks`), then who else there is. With `onRemove`, a round
// "−" beside each person with a record here (#259).
function People({ roster, marks = false, onRemove, role }: { roster: Roster; marks?: boolean; onRemove?: (id: string) => void; role?: 'teacher' | 'participant' }) {
  const others = othersLines(roster);
  if (roster.people.length === 0 && others.length === 0) return <div style={MUTED}>No one recorded.</div>;
  return (
    <div style={{ fontSize: 14, color: '#2d3748', lineHeight: 1.6 }}>
      {roster.people.map((p, i) => {
        const name = personName(p) || 'Someone';
        const mark = marks && p.completed !== null ? (p.completed ? ' ✓' : ' ✗') : '';
        return (
          <div key={p.individualId ?? `srp-${i}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, minHeight: onRemove ? 44 : undefined }}>
            <span>{name}{mark}</span>
            {onRemove && p.individualId && (
              <button type="button" style={ROUND} aria-label={removeLabel(name, role ?? 'participant')} title={removeLabel(name, role ?? 'participant')}
                onClick={() => onRemove(p.individualId!)}>−</button>
            )}
          </div>
        );
      })}
      {others.map(line => <div key={line} style={MUTED}>{line}</div>)}
    </div>
  );
}

// With onCorrect, a "Correct" link opens the screen to fix who completed it (#259).
function CompletedItem({ item, onCorrect }: { item: ActivityStudyItem; onCorrect?: () => void }) {
  const dates = dateRange(item.startDate, item.endDate);
  return (
    <div style={{ padding: '8px 0', borderBottom: '1px solid #edf2f7' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#2d3748' }}>{itemLabel(item) || 'Study item'}</span>
        {onCorrect && <button type="button" onClick={onCorrect} style={{ ...BTN, minHeight: 36 }}>Correct</button>}
      </div>
      <div style={MUTED}>{[dates, `${item.completedCount} completed`].filter(Boolean).join(' · ')}</div>
      <div style={LABEL}>Teachers then</div>
      <People roster={item.facilitators} />
      <div style={LABEL}>Participants then</div>
      <People roster={item.participants} marks />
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

// One children's class, junior youth group or study circle: who teaches and takes part now, what it studies, and (not
// for study circles, which keep no history) what it completed before (#257). With edit access, the guided changes
// (#259): add and remove people now; each change shows until SRP confirms it.
export default function ActivityView({ nucleus, code, activityId, canWrite, onBack }: Props) {
  const kind = activityTypeFromParam(code);
  const [loaded, setActivity] = useState<Activity | null>(null);
  // Changes sent from this page, shown at once while they wait for SRP (owner 2026-12-03, no indicator; #270), by
  // change id. One SRP no longer has waiting (done, refused or failed) stops applying, so the re-read stands.
  const [applied, setApplied] = useState<Record<string, (a: Activity) => Activity>>({});
  const activity = loaded ? shownActivity(loaded, applied) : null;
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [flow, setFlow] = useState<Flow>(null);
  const [busy, setBusy] = useState(false);
  const [changeError, setChangeError] = useState('');

  const url = `/api/activities?nucleus=${encodeURIComponent(nucleus)}&type=${encodeURIComponent(code)}&activity=${encodeURIComponent(activityId)}`;
  function load() {
    return fetch(url).then(async r => {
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
  async function change(body: Parameters<typeof sendActivityChange>[0], name = ''): Promise<{ error: string; code: string | null } | null> {
    setBusy(true);
    setChangeError('');
    const r = await sendActivityChange(body);
    setBusy(false);
    if (!r.ok) return { error: r.error, code: r.code };
    const shows = body.action === 'add' || body.action === 'remove' || body.action === 'complete' || body.action === 'suspend' || body.action === 'correct';
    if (r.change && shows) {
      const id = r.change.id;
      setApplied(was => ({ ...was, [id]: a => applyChange(a, body, name) }));
    }
    await load();
    return null;
  }
  async function pageChange(body: Parameters<typeof sendActivityChange>[0]) {
    const refused = await change(body);
    if (refused) setChangeError(refused.error);
  }

  const header = (
    <div className="page-header">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: 1, minWidth: 0 }}>
        <button className="back-btn" onClick={onBack} style={{ minHeight: 44 }}>← Back</button>
        <div style={{ minWidth: 0 }}>
          <h1>{activity?.title ?? kind?.singular ?? 'Activity'}</h1>
          <div className="meta">{activity?.placeName ?? nucleus}</div>
        </div>
      </div>
    </div>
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

  // Each change shows only when cluster-notebook says this caller may ask for it (allowedActions).
  const allowed = allowedActions(activity);
  const remove = (role: ActivityRole) => (individualId: string) =>
    void pageChange({ nucleus, action: 'remove', activityId: activity.id, individualId, role });

  const send: Send = async (body, name) => (await change(body, name))?.error ?? null;
  const close = () => setFlow(null);
  if (flow?.kind === 'complete' && activity.currentStudyItem) return <CompleteFlow nucleus={nucleus} activity={activity} send={send} onClose={close} />;
  if (flow?.kind === 'suspend') return <SuspendFlow nucleus={nucleus} activity={activity} send={send} onClose={close} />;
  if (flow?.kind === 'correct') return <CorrectFlow nucleus={nucleus} activity={activity} itemIndex={flow.index} send={send} onClose={close} />;

  if (flow?.kind === 'add') {
    const role = flow.role;
    const current = (role === 'FACILITATOR' ? activity.facilitators : activity.participants).people;
    return (
      <AddPerson nucleus={nucleus} role={role} title={activity.title} allowNew={activity.canAddPeopleNotInSrp}
        currentIds={current.map(p => p.individualId).filter((id): id is string => !!id)}
        onCancel={() => setFlow(null)}
        onAdd={async (id, name) => {
          const refused = await change({ nucleus, action: 'add', activityId: activity.id, individualId: id, role }, name);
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
                  onClick={() => void pageChange({ nucleus, action: 'dismiss', changeId: c.id })}>
                  Dismiss
                </button>
              )}
            </div>
          );
        })}
        {changeError && <div role="alert" style={{ color: '#c53030', fontSize: 13 }}>{changeError}</div>}
        <ActivityCards activity={activity}
          teachersAction={allowed.add && <button type="button" style={BTN} onClick={() => setFlow({ kind: 'add', role: 'FACILITATOR' })}>+ Add</button>}
          participantsAction={allowed.add && <button type="button" style={BTN} onClick={() => setFlow({ kind: 'add', role: 'PARTICIPANT' })}>+ Add</button>}
          onRemove={allowed.remove && !busy ? remove : undefined}
          onCorrect={allowed.correct ? i => setFlow({ kind: 'correct', index: i }) : undefined}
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
      </div>
    </>
  );
}

// "+ Add" for teachers or participants: the cluster search, without creating anyone (an activity takes only people in
// SRP; creating someone in SRP comes later, cluster-notebook #226). One tap adds; a refusal stays on this screen.
function AddPerson({ nucleus, role, title, currentIds, onAdd, onCancel, busy, allowNew }: {
  nucleus: string; role: ActivityRole; title: string; currentIds: string[]; allowNew: boolean;
  onAdd: (id: string, name: string) => Promise<{ error: string; code: string | null } | null>; onCancel: () => void; busy: boolean;
}) {
  const [error, setError] = useState('');
  // Someone SRP needs more details for (PERSON_DETAILS_MISSING, cluster-notebook #235): their details, then try again.
  const [missing, setMissing] = useState<{ id: string; name: string } | null>(null);
  const [editing, setEditing] = useState<PersonDetails | null>(null);
  const who = role === 'FACILITATOR' ? 'teacher' : 'participant';

  async function add(p: { id: string; name: string }) {
    if (busy) return;
    if (currentIds.includes(p.id)) { setError(`${p.name} is already a ${who}.`); return; }
    setMissing(null);
    const refused = await onAdd(p.id, p.name);
    setError(refused?.error ?? '');
    if (refused?.code === 'PERSON_DETAILS_MISSING') setMissing(p);
  }

  return (
    <FlowScreen title={`Add a ${who}`} onBack={onCancel} error={error}>
      <div style={{ fontSize: 14, color: '#4a5568' }}>{title}</div>
      {missing && (
        <button type="button" style={BTN} onClick={async () => {
          const d = await fetchDetails(nucleus, missing.id).catch(() => null);
          if (d?.status === 'ok' && d.details) setEditing(d.details); else setError(d?.error || "Couldn't load their details.");
        }}>Add {missing.name}&apos;s details</button>
      )}
      {editing && missing && (
        <PersonDetailsEditor nucleus={nucleus} details={editing} inSrp={editing.individual.inSrp} householdSize={1}
          onSaved={() => { setEditing(null); void add(missing); }} onClose={() => setEditing(null)} />
      )}
      <ActivityPersonSearch nucleus={nucleus} allowNew={allowNew} onPick={p => void add(p)} />
    </FlowScreen>
  );
}

// What an activity is and who is in it, read only: the page's cards from type and grade down to the tags and SRP's
// comment. The activity page passes its changes in (#259); the Admin page's linking view shows it as is (#266).
export function ActivityCards({ activity, teachersAction, participantsAction, onRemove, onCorrect, actions }: {
  activity: Activity;
  teachersAction?: React.ReactNode;
  participantsAction?: React.ReactNode;
  onRemove?: (role: ActivityRole) => (individualId: string) => void;
  onCorrect?: (index: number) => void;
  actions?: React.ReactNode;
}) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const kind = activityTypeFromParam(activity.activityType);
  const studying = studyingText(activity);
  const started = activity.startDate ? `started ${formatDate(activity.startDate)}` : '';
  const ended = activity.completed && activity.endDate ? `ended ${formatDate(activity.endDate)}` : '';
  const history = activity.activityType === 'sc' ? [] : activity.completedStudyItems;
  return (
    <>
        <div className="card"><div className="card-body">
          <div style={MUTED}>{[kind?.singular, started, ended].filter(Boolean).join(' · ')}</div>
          {studying && <div style={{ fontSize: 15, color: '#2d3748', marginTop: 8 }}>{studying}</div>}
        </div></div>

        <Section title="Teachers" action={teachersAction}>
          <People roster={activity.facilitators} role="teacher" onRemove={onRemove?.('FACILITATOR')} />
        </Section>

        <Section title={participantsHeading(activity)} action={participantsAction}>
          <People roster={activity.participants} role="participant" onRemove={onRemove?.('PARTICIPANT')} />
        </Section>

        {actions}

        {history.length > 0 && (
          <CollapsibleCard title={`Completed (${history.length})`} open={historyOpen} onToggle={() => setHistoryOpen(o => !o)}>
            {history.map((item, i) => <CompletedItem key={i} item={item} onCorrect={onCorrect && item.name && item.startDate ? () => onCorrect(i) : undefined} />)}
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
