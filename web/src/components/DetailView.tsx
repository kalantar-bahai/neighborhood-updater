'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { NucleusDetail, NucleusRow, NucleusSummary } from '@/types';
import type { Worker } from '@/types';
import type { PermissionSet } from '@/lib/access';
import type { LastUpdated, NamedCounts } from '@/lib/clusterNotebook';
import { actTotal } from '@/lib/activityTotals';
import WorkerListModal from './WorkerListModal';
import type { AddChild } from './NucleusGroup';
import { childTree } from '@/lib/children';
import { SrpDot } from './SrpBadge';
import { canRenameNucleus, pendingIdentityLocks, nextNameAfterRename, pushToSrpMode, srpDetailMessage, srpOutOfStepMessage } from '@/lib/srp';
import type { AlignedLabel } from './ConcentricRainbow';
import { groupCountsNote } from '@/lib/people';
import { identityControls, resolveParentInput, typeChangePrompt } from '@/lib/nucleusIdentity';
import ParticipationCard from './ParticipationCard';
import { activityKey, SaveQueue, type SaveJob, type SaveView } from '@/lib/autosave';
import { readJsonStrict, sendJson } from '@/lib/apiClient';
import { activityFragment, fieldFragment, nucleusSaveBody, parentNucleusFragment, renameFragment, typeFragment, typeWithMembersFragment } from '@/lib/savePayloads';
import ActivitiesCard from './detail/ActivitiesCard';
import ChildNucleiCard from './detail/ChildNucleiCard';
import ConcentricCirclesCard from './detail/ConcentricCirclesCard';
import DangerZoneCard from './detail/DangerZoneCard';
import DetailsCard from './detail/DetailsCard';
import type { AlignedRingContent } from './detail/diagrams/AlignedConcentricDiagram';
import FamiliesCard from './detail/FamiliesCard';
import { DarkHeaderButton, HeaderActions } from './PageHeader';
import IdentityCard from './detail/IdentityCard';
import MapCard from './detail/MapCard';
import { areaText, sourceNote } from '@/lib/sourceNote';
import ManageAccessSectionCard from './detail/ManageAccessSectionCard';
import NarrativeCard from './detail/NarrativeCard';
import OverviewCard from './detail/OverviewCard';
import PeopleSectionCard from './detail/PeopleSectionCard';
import ScopeSwitch from './detail/ScopeSwitch';
import { breakdownRows, deviceStore, likelyChildCount, readScope, shownFigure, writeScope, type GroupTotals, type Scope } from '@/lib/parentScope';
import { TotalsCaption } from './detail/TotalsBreakdown';
import type { EstimateFigures } from '@/lib/clusterNotebook';
type NucleusGroupActivities = GroupTotals['activities'];
import { isValidInt, type ActivityNumericField, type EstimateEdit, type EstimateKey, type FormState, type TextFieldKey } from './detail/shared';

interface Props {
  detail: NucleusDetail;
  permissions: PermissionSet;
  email: string;
  showBack: boolean;
  onBack: () => void;
  // Back to the Home list.
  onHome: () => void;
  // Every nucleus's permissions: a child's item on a parent page is edited with that child's (#189).
  allPermissions: Record<string, PermissionSet>;
  onSaved: (savedBy: string, savedAt: string) => void;
  // Re-fetches this nucleus (used after Push to SRP and by the PENDING "Refresh" link).
  // notice: a one-shot status shown by the reloaded view (it remounts, losing this one's state).
  onReload: (notice?: string) => void;
  initialNotice: string | null;
  initialNoticeFailed?: boolean;
  // Called after a successful rename with the new name, so the shell reloads under it.
  onRenamed: (newName: string) => void;
  // Opens another nucleus the way the home list does (Back returns here).
  // The Parent Nucleus picker's suggestions (lib/nucleusIdentity parentOptions).
  parentChoices: string[];
  onOpenNucleus: (name: string) => void;
  // True when the user can create a nucleus in this nucleus's cluster (the capability lives on the Cluster).
  canCreateInCluster: boolean;
  // Backs the Parent Nucleus picker's suggestions (2026-10-08) -- every nucleus
  // name the current user can read, same list the main picker uses. Filtered to
  // exclude this nucleus's own name before rendering.
  allNucleusNames: string[];
  // How many nuclei name this one as their parent; they move up to its parent if it is deleted.
  childCount: number;
  // Every nucleus the user can see, for the Child nuclei card.
  rows: NucleusSummary[];
  // "+ Add" on the Child nuclei card and its nested parent bars (owner, 2026-11-27).
  addChild: AddChild;
  // Administrators see the temporary map switch (#303).
  isAdmin: boolean;
  // Open/closed state per card, keyed by card name; a missing key means the card's default.
  cardOpen: Record<string, boolean>;
  onCardOpenChange: (key: string, open: boolean) => void;
  // Opens a participation space's page (Back returns here).
  onOpenSpace: (spaceId: string) => void;
  // Opens the list of one kind of activity (cc, jyg or sc; #257; Back returns here).
  onOpenActivities: (code: string) => void;
  // Changes on coming back from a space: the Participation and People cards re-read.
  participationRefresh: number;
}

function rowToForm(row: NucleusRow): FormState {
  return { ...row };
}

export default function DetailView({ detail, permissions, email, showBack, onBack, onHome, allPermissions, onSaved, onReload, initialNotice, initialNoticeFailed, onRenamed, onOpenNucleus, canCreateInCluster, allNucleusNames, parentChoices, childCount, rows, addChild, isAdmin, cardOpen, onCardOpenChange, onOpenSpace, onOpenActivities, participationRefresh }: Props) {
  const { row } = detail;
  const [form, setForm] = useState<FormState>(() => rowToForm(row));
  const [pushing, setPushing] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ msg: string; type: SaveView['type'] }>(
    () => initialNotice ? { msg: initialNotice, type: initialNoticeFailed ? 'error' : 'success' } : { msg: '', type: 'idle' });
  // True while some field's save has failed, so the status bar can offer a one-click Retry
  // instead of requiring the user to re-edit the field to re-trigger a blur.
  const [canRetry, setCanRetry] = useState(false);
  // Queues each field's saves and remembers what was last sent and what failed (lib/autosave). A field
  // that was never sent compares against `row`, so clicking into it and back out sends nothing.
  const [saves] = useState(() => new SaveQueue(({ msg, type, canRetry }) => {
    setSaveStatus({ msg, type });
    setCanRetry(canRetry);
  }));
  // Real, persisted data from cluster-notebook's audit log (confirmed 2026-10-04) --
  // not fabricated client-side state. Initialized from the detail we loaded, kept
  // fresh after each save from that save's own response. Always one of three shapes:
  // null (no audit row exists at all -- predates audit logging), { at, by: null }
  // (history exists, actor withheld by role), or { at, by } (full info) -- see
  // LastUpdated/updatedLine below for how each renders.
  const [lastUpdated, setLastUpdated] = useState<LastUpdated | null>(() => detail.lastUpdated);
  // Which of the three concentric-circle diagrams the Concentric Circles card
  // currently shows -- replaces three separate full-screen modals (one per type,
  // each reachable only from its own page-header button) with one switcher inside
  // the single card, 2026-10-08. Defaults to 'rainbow' (the 9-figure diagram,
  // drawn as half rings since 2026-11-25), the one already embedded directly in the card.
  const [diagramType, setDiagramType] = useState<'simple' | 'aligned' | 'rainbow'>('rainbow');
  const [accompanierNames, setAccompanierNames] = useState<Worker[]>(() => detail.accompanierNames);
  const [showAccompaniersModal, setShowAccompaniersModal] = useState(false);
  const [protagonistNames, setProtagonistNames] = useState<Worker[]>(() => detail.protagonistNames);
  const [showProtagonistsModal, setShowProtagonistsModal] = useState(false);
  const [abmAssistantNames, setAbmAssistantNames] = useState<Worker[]>(() => detail.abmAssistantNames);
  const [showAbmAssistantModal, setShowAbmAssistantModal] = useState(false);
  const [contactNames, setContactNames] = useState<Worker[]>(() => detail.contactNames);
  const [showContactModal, setShowContactModal] = useState(false);
  const [promoterNames, setPromoterNames] = useState<Worker[]>(() => detail.promoterNames);
  // memberCount: this nucleus's own members (residents on a Neighborhood), for the type-change prompts.
  // named: the "(x)" beside each Overview estimate, counted by cluster-notebook over this nucleus and its
  // Neighborhood descendants (owner 2026-11-27). Both are re-read after each change on the page, so the figures
  // update at once (owner 2026-11-26).
  const [memberCount, setMemberCount] = useState(detail.memberCount);
  const [named, setNamed] = useState<NamedCounts | null>(detail.namedCounts);
  // A parent page (#189): its child neighbourhoods (first as the Home list suggests, then as the counts say), the
  // switch, remembered on this device, and the totals over the group shown in "including".
  const [childTotal, setChildTotal] = useState(() => likelyChildCount(rows, detail.row.nucleus));
  const [scope, setScopeState] = useState<Scope>(() => readScope(deviceStore()));
  const [groupTotals, setGroupTotals] = useState<GroupTotals | null>(null);
  const including = scope === 'including' && childTotal > 0;
  // Where this nucleus's own imported figures came from (#307, cluster-notebook #286). Each is gone once its figure is
  // edited here, since cluster-notebook then clears the source; population's is also off the group's totals.
  const populationNote = !including && form.totalPop === row.totalPop ? sourceNote(row.populationSource) : null;
  const householdsNote = form.totalHH === row.totalHH ? sourceNote(row.householdsSource) : null;
  const makeupNote = form.makeup === row.makeup ? sourceNote(row.populationMakeupSource) : null;
  function setScope(next: Scope) { writeScope(deviceStore(), next); setScopeState(next); setTotalsPrompt(null); }
  const countsSeq = useRef(0);
  // The counts and the child count; on a parent page also the figures for the switch's side (#193): "with" the
  // group's totals and "(x)" counts, "own" this nucleus's own "(x)" counts (the plain read counts the children too).
  // A page without children never asks for either. Only the newest answer is kept; on failure the old figures stay
  // until the next change or a reload.
  const readCounts = useCallback((side: 'with' | 'own' | null) => {
    const seq = ++countsSeq.current;
    fetch(`/api/nucleus/counts?name=${encodeURIComponent(row.nucleus)}${side === 'with' ? '&includeChildren=1' : side === 'own' ? '&includeChildren=0' : ''}`)
      .then(res => (res.ok && seq === countsSeq.current ? res.json() : null))
      .then(data => {
        if (!data || seq !== countsSeq.current) return;
        setMemberCount(data.memberCount);
        setNamed(data.group?.namedCounts ?? data.namedCounts);
        setChildTotal(data.group?.childCount ?? 0);
        setGroupTotals(data.group?.activities && data.group?.estimates ? { activities: data.group.activities, estimates: data.group.estimates } : null);
      })
      .catch(() => { /* as above */ });
  }, [row.nucleus]);
  const countsSide = including ? 'with' : childTotal > 0 ? 'own' : null;
  function refreshCounts() { readCounts(countsSide); }
  // Read with the page, and again when the side changes (the child count arriving, or the switch).
  useEffect(() => { readCounts(countsSide); }, [readCounts, countsSide]);
  // undefined shows no "(x)".
  const nc = (key: Exclude<keyof NamedCounts, 'nucleiCounted'>) => named?.[key];
  const groupNote = groupCountsNote(named?.nucleiCounted);
  const groupNoteLine = groupNote && <p style={{ fontSize: 12, color: '#718096', margin: '4px 0 0' }}>{groupNote}</p>;
  const [showPromotersModal, setShowPromotersModal] = useState(false);
  // Which cards are open lives in AppClient, so an in-place reload (Refresh, Push, Location
  // save), which remounts this view, keeps the cards the user had open.
  const card = (key: string, initial: boolean) => {
    const open = cardOpen[key] ?? initial;
    const setOpen = (v: boolean | ((o: boolean) => boolean)) => onCardOpenChange(key, typeof v === 'function' ? v(open) : v);
    return [open, setOpen] as const;
  };
  const [identityOpen, setIdentityOpen] = card('identity', false);
  const [childrenOpen, setChildrenOpen] = card('children', false);
  // The map (#297): closed at first, so its shapes and MapLibre load only when opened.
  const [mapOpen, setMapOpen] = card('map', false);
  const childNodes = childTree(rows, detail.row.nucleus);
  const canAddChild = addChild.can(detail.row.nucleus);
  // Open by default, right after Identity; the Overview moved after Narrative, closed (owner, 2026-11-23).
  const [diagramCardOpen, setDiagramCardOpen] = card('diagram', true);
  const [accessOpen, setAccessOpen] = card('access', false);
  const [dangerOpen, setDangerOpen] = card('danger', false);
  // Open by default (2026-10-08) -- these five were previously always shown with
  // no way to collapse them at all; now they're collapsible like every other card,
  // just starting open instead of closed.
  const [overviewOpen, setOverviewOpen] = card('overview', false);
  // People opens by default; Additional Details starts closed (owner, 2026-11-27).
  const [peopleOpen, setPeopleOpen] = card('people', true);
  const [familiesOpen, setFamiliesOpen] = card('families', true);
  // The Families list's entry count, shown as "(C)" after Households Connected; undefined until it loads.
  const [familyCount, setFamilyCount] = useState<number | undefined>(undefined);
  const [activitiesOpen, setActivitiesOpen] = card('activities', true);
  const [participationOpen, setParticipationOpen] = card('participation', false);
  const [detailsOpen, setDetailsOpen] = card('details', false);
  const [narrativeOpen, setNarrativeOpen] = card('narrative', true);
  const [deleteInput, setDeleteInput] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const canWrite = permissions.canWrite;

  // Local-only: updates what's displayed as the user types/selects. Never talks to the
  // network by itself -- see commitField/setAndSave/commitActField below for that.
  const set = useCallback(<K extends keyof FormState>(key: K, val: FormState[K]) => {
    setForm(f => ({ ...f, [key]: val }));
  }, []);

  const setAct = useCallback((actKey: keyof FormState['activities'], field: ActivityNumericField, val: string) => {
    saves.edited(activityKey(actKey, field));
    setForm(f => ({ ...f, activities: { ...f.activities, [actKey]: { ...f.activities[actKey], [field]: val } } }));
  }, [saves]);

  // Sends one small formData fragment to the same /api/nucleus POST saveRowData always
  // used -- every field this app writes is already a partial update on cluster-notebook's
  // side (undefined = leave alone), so autosave needed no new or smaller APIs, just
  // smaller/more frequent calls to the ones that already existed (2026-09-15).
  function saveField(fragment: Record<string, unknown>, job: Omit<SaveJob<FormState['activities'] | undefined>, 'send'>) {
    saves.submit({ ...job, send: () => postFragment(fragment) });
  }

  async function postFragment(fragment: Record<string, unknown>) {
    const res = await sendJson('/api/nucleus', 'POST', nucleusSaveBody(row.nucleus, fragment));
    const data = await readJsonStrict(res, 'Save failed');

    // data.lastUpdated is always present on a successful save (saveRowData reads it
    // fresh after writing) -- undefined would only mean an old server response
    // shape, so `!== undefined` (not a truthiness check) is what actually guards
    // against that, while still accepting a legitimate null.
    if (data.lastUpdated !== undefined) setLastUpdated(data.lastUpdated as LastUpdated | null);
    onSaved(data.lastUpdated?.by ?? email, data.lastUpdated?.at ?? new Date().toISOString());
    // Only present when the fragment included `activities`.
    return data.activities as FormState['activities'] | undefined;
  }

  // Blur/Enter-triggered fields: totalPop, totalHH, hhNum, makeup,
  // notesPresence, notesGatherings, narrative, and the Overview card's eight new
  // fields. Skips the request entirely if the value hasn't changed since it was
  // last sent (and that send didn't fail), or (for integer fields) is invalid -- an invalid number is
  // never sent, and doesn't block saving any other field. (indNum removed 2026-10-08
  // along with the Individuals Connected field itself -- see the Families card.)
  function commitField(key: TextFieldKey, label: string, integer?: boolean) {
    const value = form[key];
    if (!saves.needsSend(key, value, row[key])) return;
    if (integer && !isValidInt(value)) {
      setSaveStatus({ msg: `${label} must be a number`, type: 'error' });
      return;
    }
    saveField(fieldFragment(key, value), { key, label, value });
  }

  // Clicking a diagram label edits that estimate's number (owner, 2026-11-23); it used to open the
  // role's name list, which stays on the Overview card's labels.
  const ESTIMATE_LABELS: Record<EstimateKey, string> = {
    totalPop: 'Total Population', inConversation: 'In Conversation', inCommunityActivities: 'Participating',
    protagonists: 'Promoting', devotionalHosts: 'Hosting Devotional Gatherings',
    inEducationalActivities: 'In Educational Activity', educationalFacilitators: 'Facilitating Educational Activity',
    helpingOthers: 'Helping Others', accompanying: 'Accompanying',
  };
  const [estimateEdit, setEstimateEdit] = useState<EstimateEdit | null>(null);
  // In "including" (#189) the circle shows the group's totals, read only: a tap says how to change a figure.
  const showTotals = including && groupTotals !== null;
  const [totalsPrompt, setTotalsPrompt] = useState<'circle' | 'activities' | 'overview' | null>(null);
  // While the totals load (or if they fail), "including" shows nothing editable: blank figures and a note.
  // The circle and the Overview show the same figures: the group's totals in "including", this nucleus's own otherwise.
  const est = (key: EstimateKey) => shownFigure(key, including, groupTotals?.estimates.totals ?? null, form[key]);
  const totalsPending = including && !showTotals && <p style={{ fontSize: 12, color: '#718096', margin: '6px 0 0' }}>Loading totals…</p>;
  const editEstimate = (key: EstimateKey) => including ? () => setTotalsPrompt('circle')
    : canWrite ? () => setEstimateEdit({ key, value: form[key], error: '' }) : undefined;
  const CIRCLE_COLUMNS: [keyof EstimateFigures, string][] = [
    ['population', 'Residing'], ['inConversation', 'In conversation'], ['inCommunityActivities', 'Participating'],
    ['protagonists', 'Promoting'], ['devotionalHosts', 'Devotional hosts'], ['inEducationalActivities', 'In ed. activity'],
    ['educationalFacilitators', 'Facilitating'], ['helpingOthers', 'Helping others'], ['accompanying', 'Accompanying'],
  ];
  const overviewNote = totalsPending || showTotals && (
    <TotalsCaption count={childTotal} title="Overview: each neighbourhood" prompt={totalsPrompt === 'overview'}
      columns={CIRCLE_COLUMNS.map(([, label]) => label)}
      rows={breakdownRows(groupTotals.estimates.byNucleus, groupTotals.estimates.totals, CIRCLE_COLUMNS.map(([k]) => k))} />
  );
  const circleNote = totalsPending || showTotals && (
    <TotalsCaption count={childTotal} title="Concentric circles: each neighbourhood" prompt={totalsPrompt === 'circle'}
      columns={CIRCLE_COLUMNS.map(([, label]) => label)}
      rows={breakdownRows(groupTotals.estimates.byNucleus, groupTotals.estimates.totals, CIRCLE_COLUMNS.map(([k]) => k))} />
  );
  const ACTIVITY_COLUMNS = [['childrensClasses', "Children's classes"], ['juniorYouthGroups', 'Junior youth groups'], ['studyCircles', 'Study circles'], ['devotionalGathering', 'Devotional gatherings']] as const;
  const activityFigures = (t: Pick<NucleusGroupActivities, (typeof ACTIVITY_COLUMNS)[number][0]>) => Object.fromEntries(ACTIVITY_COLUMNS.map(([k]) => [k, t[k].number])) as Record<(typeof ACTIVITY_COLUMNS)[number][0], number | null>;
  const activitiesNote = totalsPending || showTotals && (
    <TotalsCaption count={childTotal} title="Activities: each neighbourhood" prompt={totalsPrompt === 'activities'}
      columns={ACTIVITY_COLUMNS.map(([, label]) => `${label} (number)`)}
      rows={breakdownRows(groupTotals.activities.byNucleus.map(r => ({ nucleus: r.nucleus, figures: activityFigures(r) })), activityFigures(groupTotals.activities), ACTIVITY_COLUMNS.map(([k]) => k))} />
  );
  function saveEstimate() {
    if (!estimateEdit) return;
    const { key } = estimateEdit;
    const value = estimateEdit.value.trim();
    const label = ESTIMATE_LABELS[key];
    if (!isValidInt(value)) { setEstimateEdit({ ...estimateEdit, error: `${label} must be a number` }); return; }
    setEstimateEdit(null);
    if (!saves.needsSend(key, value, row[key])) { setForm(f => ({ ...f, [key]: value })); return; }
    setAndSave(key, value, fieldFragment(key, value), label);
  }

  // Immediate-trigger fields: stage, nucleusType (admin dropdowns), presence, gatherings
  // (toggles) -- the change event itself is the complete, discrete action, no blur needed.
  function setAndSave<K extends keyof FormState>(key: K, value: FormState[K], fragment: Record<string, unknown>, label: string, reloadAfter = false) {
    setForm(f => ({ ...f, [key]: value }));
    // Moving changes SRP state, permissions and the Push gate; refresh them.
    saveField(fragment, { key, label, value, reload: reloadAfter ? () => onReload() : undefined });
  }

  // Type: changes to or from Neighborhood ask about members first (spec 2026-11-26, nucleus members).
  // Crossing Neighborhood creates or archives the nucleus's Setting, so the view reloads to pick up
  // isHome, memberCount and the Locality/Location control; Move them in's message rides the reload.
  const [membersIn, setMembersIn] = useState<{ text: string } | null>(null);
  // Escape cancels the dialog; the listener lives only while it is open, and setState runs in the handler.
  const membersDialogOpen = membersIn !== null;
  useEffect(() => {
    if (!membersDialogOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMembersIn(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [membersDialogOpen]);
  function changeType(to: string) {
    const from = form.nucleusType;
    const prompt = typeChangePrompt({ from, to, isHome: detail.srp.isHome, memberCount });
    if (prompt.kind === 'membersIn') { setMembersIn({ text: prompt.text }); return; }
    if (prompt.kind === 'residentsOut' && !window.confirm(prompt.text)) return;
    setAndSave('nucleusType', to, typeFragment(to), 'Type', from === 'Neighborhood' || to === 'Neighborhood');
  }
  function membersOnTypeChange(choice: 'MOVE_IN' | 'END') {
    setMembersIn(null);
    const moved = memberCount;
    setForm(f => ({ ...f, nucleusType: 'Neighborhood' }));
    saveField(typeWithMembersFragment(choice), {
      key: 'nucleusType', label: 'Type', value: 'Neighborhood', retryable: false,
      // Refused as a whole (e.g. MOVE_REFUSED): nothing changed, so neither does Type.
      onError: ({ latest, confirmed }) => {
        if (latest) setForm(f => ({ ...f, nucleusType: (confirmed as string | undefined) ?? row.nucleusType }));
      },
      reload: () => onReload(choice === 'MOVE_IN' ? `${moved} moved in; SRP is being updated` : 'Memberships ended'),
    });
  }

  // Rename: sends ONLY the name (saveRowData re-reads by the old name, so it must never be
  // bundled with other fields). On success the shell reloads under the new name, which remounts
  // this view; on failure the field reverts and the error shows in the save-status bar.
  const canRename = canRenameNucleus(permissions.canChangeIdentity, detail.srp.state);
  const pendingLocks = pendingIdentityLocks(detail.srp.state, detail.srp.action?.action);
  function commitName() {
    const value = form.nucleus.trim();
    if (saves.saving() && value !== row.nucleus) {
      set('nucleus', row.nucleus);
      setSaveStatus({ msg: 'Wait for the current save to finish, then rename.', type: 'error' });
      return;
    }
    if (value === row.nucleus) {
      if (form.nucleus !== row.nucleus) set('nucleus', row.nucleus);
      return;
    }
    if (!value) { set('nucleus', row.nucleus); return; }
    saveField(renameFragment(value), {
      key: 'name', label: 'Nucleus', value, retryable: false,
      onSuccess: () => onRenamed(nextNameAfterRename(row.nucleus, value, true)),
      onError: () => set('nucleus', row.nucleus),
    });
  }

  // Parent Nucleus: blur/Enter-triggered like commitField, but (like nucleusType/
  // location) its patch fragment is nested under identity -- commitField only
  // builds flat top-level fragments, so this gets its own small commit function
  // rather than trying to make that one handle both shapes.
  // Typed text that names no choice goes back to the parent last sent; a match in any case saves its real name.
  function commitParentNucleus(label: string, typed: string = form.parentNucleus) {
    if (!saves.needsSend('parentNucleus', typed, row.parentNucleus)) return;
    const value = resolveParentInput(parentChoices, typed);
    if (value === null) { set('parentNucleus', saves.latest('parentNucleus', row.parentNucleus)); return; }
    if (value !== typed) set('parentNucleus', value);
    if (!saves.needsSend('parentNucleus', value, row.parentNucleus)) return;
    saveField(parentNucleusFragment(value), { key: 'parentNucleus', label, value });
  }

  // The Parent Nucleus options list (owner, 2026-11-28): open while the box has focus, filtered by what's typed.
  const [parentOpen, setParentOpen] = useState(false);
  const [parentQuery, setParentQuery] = useState('');
  const parentInputRef = useRef<HTMLInputElement>(null);
  // Set when an option is tapped, so the blur that follows doesn't commit again.
  const skipParentBlur = useRef(false);
  // Leaving the box waits a moment before closing the list and saving what was typed. On iPhone Safari a tap
  // on an option takes focus from the box before the tap registers; closing at once removed the option, the
  // partial text reverted, and the pick was lost (owner, 2026-11-28). A pick in that moment cancels the wait.
  const parentBlurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function pickParent(name: string) {
    if (parentBlurTimer.current) { clearTimeout(parentBlurTimer.current); parentBlurTimer.current = null; }
    setParentOpen(false);
    setParentQuery('');
    set('parentNucleus', name);
    commitParentNucleus('Parent Nucleus', name);
    if (document.activeElement === parentInputRef.current) {
      skipParentBlur.current = true;
      parentInputRef.current?.blur();
    }
  }
  function onParentFocus() {
    if (parentBlurTimer.current) { clearTimeout(parentBlurTimer.current); parentBlurTimer.current = null; }
    setParentQuery(''); setParentOpen(true);
  }
  function onParentChange(typed: string) { set('parentNucleus', typed); setParentQuery(typed); setParentOpen(true); }
  function onParentBlur() {
    if (skipParentBlur.current) { skipParentBlur.current = false; setParentOpen(false); return; }
    parentBlurTimer.current = setTimeout(() => {
      parentBlurTimer.current = null;
      setParentOpen(false);
      commitParentNucleus('Parent Nucleus');
    }, 300);
  }

  // Activities: blur/Enter-triggered, per sub-field (act/part/fof independently) --
  // updateActivitySummary's fields are each genuinely optional, server-side: cluster-
  // notebook's resolver defaults them to strawberry.UNSET and only assigns a field
  // when it's not UNSET, so omitting a field here really does leave it untouched --
  // it is NOT the same as sending it as null (a real, explicit clear). Confirmed with
  // cluster-notebook directly, 2026-10-03, after their audit log caught an earlier
  // version of this function sending a partial {act} fragment that activityUpdateWrites/
  // updateActivitySummary (at the time) defaulted into clearing nulls for participants/
  // fof. Both of those now only include a sub-field when the caller actually provided
  // one, so a blur on just "Number" can safely send only {act: value} again.
  const ACT_FIELD_LABEL: Record<ActivityNumericField, string> = { act: 'Number', part: 'Participants', fof: 'Friends of the Faith' };
  function commitActField(actKey: keyof FormState['activities'], field: ActivityNumericField, rowLabel: string) {
    const key = activityKey(actKey, field);
    const value = form.activities[actKey][field];
    if (!saves.needsSend(key, value, row.activities[actKey][field])) { saves.unchanged(key); return; }
    const label = `${rowLabel} ${ACT_FIELD_LABEL[field]}`;
    if (!isValidInt(String(value ?? ''))) {
      setSaveStatus({ msg: `${label} must be a number`, type: 'error' });
      return;
    }
    // One lane for all activity cells: each reply carries every cell, so they must arrive in order.
    saveField(activityFragment(actKey, field, value), {
      key, lane: 'activities', label, value,
      onSuccess: (server, { stamp }) => {
        void refreshCounts();
        // Server-recomputed isOverridden (and current act/part/fof) -- without this the amber
        // highlight wouldn't appear until reload. Cells being edited or not yet saved are kept.
        if (!server) return;
        const merge = saves.takeActivities(server, stamp);
        setForm(f => ({ ...f, activities: merge(f.activities) }));
      },
    });
  }

  function handleBack() {
    if (saves.saving() && !confirm('A save is still in progress. Leave anyway?')) return;
    onBack();
  }

  // True to stay: a save still running asks first (Home, My account, Sign out).
  function stay() {
    return saves.saving() && !confirm('A save is still in progress. Leave anyway?');
  }

  function onDeleteInput(typed: string) { setDeleteInput(typed); setDeleteError(null); }

  async function deleteNucleus() {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/nucleus?name=${encodeURIComponent(row.nucleus)}`, { method: 'DELETE' });
      const data = await readJsonStrict(res, 'Delete failed');
      // Queued in SRP: the nucleus stays, shown as "Deleting in SRP".
      // Otherwise it is gone, and the permission-less GET would 403, so go back.
      if (data.queued) onReload(); else onBack();
    } catch (e: unknown) {
      setDeleteError(e instanceof Error ? e.message : 'Delete failed');
    } finally {
      setDeleting(false);
    }
  }

  const edTotal  = actTotal([form.activities.ccs, form.activities.jygs, form.activities.scs]);
  const allTotal = actTotal([form.activities.ccs, form.activities.jygs, form.activities.scs, form.activities.devotionals]);

  // All three diagrams below were switched 2026-10-07 to the Overview card's own
  // nine independently-editable, SRP-synced fields, for the same reason the
  // Overview card itself switched: these numbers no longer come from our role-
  // assignment lists (promoter/protagonist/accompanier workers) or from summing
  // activity data, so showing the diagrams' old computed/counted values would
  // silently disagree with what the Overview card now shows for the exact same
  // concept. Clicking a label edits that number (2026-11-23); the role name lists open from the
  // Overview card's labels.
  const diagramData = [
    { label: 'Residing',      value: est('totalPop'), onClick: editEstimate('totalPop') },
    { label: 'Connected',     value: est('inConversation'), named: nc('inConversation'), onClick: editEstimate('inConversation') },
    { label: 'Participating', value: est('inCommunityActivities'), onClick: editEstimate('inCommunityActivities') },
    { label: 'Helping Others', value: est('helpingOthers'), named: nc('helpingOthers'), onClick: editEstimate('helpingOthers') },
    { label: 'Accompanying',  value: est('accompanying'), named: nc('accompanying'), onClick: editEstimate('accompanying') },
  ];

  const alignedResiding = { label: 'Residing', value: est('totalPop'), onClick: editEstimate('totalPop') };
  const alignedRings: AlignedRingContent[] = [
    { single: { label: 'In conversation', value: est('inConversation'), named: nc('inConversation'), onClick: editEstimate('inConversation') } },
    {
      right: { label: 'In core activity', value: est('inEducationalActivities'), named: nc('inEducationalActivities'), onClick: editEstimate('inEducationalActivities') },
      left:  { label: 'Participating',    value: est('inCommunityActivities'), onClick: editEstimate('inCommunityActivities') },
    },
    {
      right: { label: 'Facilitating', value: est('educationalFacilitators'), named: nc('educationalFacilitators'), onClick: editEstimate('educationalFacilitators') },
      left:  { label: 'Promoting',    value: est('protagonists'), named: nc('protagonists'), onClick: editEstimate('protagonists') },
    },
    {
      right: { label: 'Accompanying', value: est('accompanying'), named: nc('accompanying'), onClick: editEstimate('accompanying') },
      left:  { label: 'Helping Others', value: est('helpingOthers'), named: nc('helpingOthers'), onClick: editEstimate('helpingOthers') },
    },
  ];

  // Innermost -> outermost, same values as the Aligned diagram's rings. Hosting
  // Devotional Meetings/Gatherings has a real mapping now (devotionalHosts,
  // 2026-10-07) -- was always blank before, no field existed for it yet.
  const rainbowLabels: AlignedLabel[] = [
    { label: 'Accompanying',                           value: est('accompanying'), named: nc('accompanying'), onClick: editEstimate('accompanying') },
    { label: 'Helping Others',                          value: est('helpingOthers'), named: nc('helpingOthers'), onClick: editEstimate('helpingOthers') },
    { label: 'Facilitating Ed. Act.',                   value: est('educationalFacilitators'), named: nc('educationalFacilitators'), onClick: editEstimate('educationalFacilitators') },
    { label: 'Participating in Ed. Act.',               value: est('inEducationalActivities'), named: nc('inEducationalActivities'), onClick: editEstimate('inEducationalActivities') },
    { label: 'Hosting Devotional Meetings/Gatherings',  value: est('devotionalHosts'), named: nc('devotionalHosts'), onClick: editEstimate('devotionalHosts') },
    { label: 'Protagonists/Promoting',                  value: est('protagonists'), named: nc('protagonists'), onClick: editEstimate('protagonists') },
    { label: 'Participating',                           value: est('inCommunityActivities'), onClick: editEstimate('inCommunityActivities') },
    { label: 'In Conversation',                         value: est('inConversation'), named: nc('inConversation'), onClick: editEstimate('inConversation') },
    { label: 'Population/Residing',                     value: est('totalPop'), onClick: editEstimate('totalPop') },
  ];

  // Three cases, confirmed with cluster-notebook 2026-10-04 -- null means no audit
  // row exists at all (predates audit logging, 2026-09-25: no date to show, not an
  // unknown one), `by` null with `at` set means the actor is withheld by role (not
  // "unknown" either -- the server already decided, so no "unknown person" wording),
  // both set is the full line. Deliberately NOT "System" for the null case (2026-10-04,
  // reported by the user as confusing) -- "System" is cluster-notebook's own real label
  // for a script/seed write that DID get audited (a case `lastUpdated.by` can equal,
  // rendered by the second branch below); reusing that word here, for a nucleus with
  // no audit row at all, made it look like the same thing when it isn't.
  const updatedLine = !lastUpdated
    ? 'No update history recorded'
    : lastUpdated.by
      ? `Last updated by ${lastUpdated.by} on ${new Date(lastUpdated.at).toLocaleString()}`
      : `Last updated on ${new Date(lastUpdated.at).toLocaleString()}`;

  const srpState = detail.srp.state;
  const srpMessage = srpState ? srpDetailMessage(srpState, detail.srp.action, detail.srp.srpName === row.nucleus) : null;
  const controls = identityControls({
    isHome: detail.srp.isHome,
    inSrp: detail.srp.inSrp,
    // While SRP works on this nucleus, its place and type stay put (cluster-notebook refuses moves: SRP_ACTION_PENDING).
    pending: pendingLocks.location || pendingLocks.type,
    canChangeIdentity: permissions.canChangeIdentity,
    locationType: row.locationType,
    nucleusType: row.nucleusType,
  });
  const currentLocalityId = detail.locationOptions.find(l => l.name === form.locality)?.id ?? '';
  const locationSetting = row.locationType === 'SETTING'
    ? detail.locationOptions.flatMap(l => l.settings).find(st => st.name === row.locationName)
    : undefined;
  const pushMode = pushToSrpMode({
    state: srpState,
    name: row.nucleus,
    srpName: detail.srp.srpName,
    locationType: row.locationType,
    settingLinked: locationSetting?.srpLinked,
    isHome: detail.srp.isHome,
    canCreateInCluster,
  });
  // "Open ↗" beside Parent Nucleus, so the parent opens without going home first (owner 2026-11-26). Only for a
  // parent this user can read: allNucleusNames is their readable list.
  const parentName = form.parentNucleus.trim();
  const openParent = parentName && parentName !== row.nucleus && allNucleusNames.includes(parentName) ? (
    <button type="button" onClick={() => onOpenNucleus(parentName)} aria-label={`Open ${parentName}`} title={`Open ${parentName}`}
      style={{ background: 'none', border: 'none', padding: '0 4px', marginLeft: 4, color: '#3182ce', cursor: 'pointer', fontSize: 12 }}>
      Open ↗
    </button>
  ) : null;
  // Bumped when a name list changes in a WorkerListModal, so the People card re-reads.
  const [peopleRefresh, setPeopleRefresh] = useState(0);
  // Bumped when the People card itself changes people (move, hide), so the Families card re-reads.
  const [peopleChanged, setPeopleChanged] = useState(0);
  function handlePeopleChanged() { setPeopleChanged(n => n + 1); void refreshCounts(); }
  // After the People card changes roles, re-read just those name lists (no page reload, so the
  // card keeps its filter, search and any error message).
  const roleListSetters: Record<string, (w: Worker[]) => void> = {
    accompanier: setAccompanierNames, protagonist: setProtagonistNames, 'abm-assistant': setAbmAssistantNames,
    contact: setContactNames, promoter: setPromoterNames,
  };
  async function refreshRoleLists(roles: string[]) {
    await Promise.all(roles.filter(r => roleListSetters[r]).map(async role => {
      const res = await fetch(`/api/workers?nucleus=${encodeURIComponent(row.nucleus)}&type=${encodeURIComponent(role)}`);
      if (res.ok) roleListSetters[role]((await res.json()).workers);
    }));
  }
  const srpOutOfStep = srpOutOfStepMessage(srpState, row.nucleus, detail.srp.srpName);
  // SRP status shows as a dot beside the Location label (owner, 2026-11-18); Refresh sits beside it
  // while a change is pending, and Push and the messages sit with the notes at the bottom of the card.
  const srpLabelExtra = (
    <>
      <SrpDot state={srpState} action={detail.srp.action?.action} />
      {srpState === 'PENDING' && (
        <button type="button" onClick={() => onReload()} aria-label="Refresh SRP status" title="Refresh" style={{ background: 'none', border: 'none', padding: '0 4px', color: '#3182ce', cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>↻</button>
      )}
    </>
  );

  async function pushToSrp() {
    if (pushMode === 'newNeighbourhood'
      && !window.confirm(`This creates a new neighbourhood in SRP named “${row.nucleus}” and moves this nucleus there.`)) return;
    setPushing(true);
    try {
      const res = await sendJson('/api/nucleus/push-srp', 'POST', { name: row.nucleus });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveStatus({ msg: body.error ?? 'Failed to push to SRP', type: 'error' });
        return;
      }
      onReload();
    } catch {
      setSaveStatus({ msg: 'Failed to push to SRP', type: 'error' });
    } finally {
      setPushing(false);
    }
  }

  return (
    <>
      {/* On a phone the buttons wrap onto their own line below the name rather than squeezing it. */}
      <div className="page-header" style={{ flexWrap: 'wrap', rowGap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flex: '1 1 240px', minWidth: 0 }}>
          {showBack && <button className="back-btn" onClick={handleBack}>← Back</button>}
          <div style={{ minWidth: 0 }}>
            <h1>{row.nucleus}</h1>
            <div className="meta">{row.clusterCode} · {row.cluster} · {row.locality}</div>
            {/* A child neighbourhood names its parent (#189): a link when the parent is in this user's list. */}
            {row.parentNucleus && (
              <div className="meta">
                Part of{' '}
                {rows.some(r => r.nucleus === row.parentNucleus)
                  ? <button type="button" onClick={() => { if (!stay()) onOpenNucleus(row.parentNucleus); }}
                      style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>{row.parentNucleus}</button>
                  : row.parentNucleus}
              </div>
            )}
            <div className="last-updated">{updatedLine}</div>
          </div>
        </div>
        {/* The Home page's buttons, with Home in place of Admin and no "+ Add" (owner, 2026-11-30). */}
        <HeaderActions dark stay={stay}>
          <DarkHeaderButton onClick={() => { if (!stay()) onHome(); }}>Home</DarkHeaderButton>
        </HeaderActions>
      </div>

      <div className="container">
        <ScopeSwitch count={childTotal} scope={scope} onChange={setScope} />

        <IdentityCard
          identityOpen={identityOpen} setIdentityOpen={setIdentityOpen} form={form} detail={detail}
          permissions={permissions} set={set} setAndSave={setAndSave} controls={controls}
          currentLocalityId={currentLocalityId} srpLabelExtra={srpLabelExtra} canRename={canRename}
          commitName={commitName} changeType={changeType} contactNames={contactNames}
          setShowContactModal={setShowContactModal} abmAssistantNames={abmAssistantNames}
          setShowAbmAssistantModal={setShowAbmAssistantModal} openParent={openParent}
          parentInputRef={parentInputRef} parentOpen={parentOpen} onParentFocus={onParentFocus}
          onParentChange={onParentChange} onParentBlur={onParentBlur} parentChoices={parentChoices}
          parentQuery={parentQuery} pickParent={pickParent} membersIn={membersIn} setMembersIn={setMembersIn}
          membersOnTypeChange={membersOnTypeChange} srpState={srpState} srpMessage={srpMessage}
          srpOutOfStep={srpOutOfStep} pushMode={pushMode} pushing={pushing} pushToSrp={pushToSrp}
        />

        <MapCard nucleus={row.nucleus} mapOpen={mapOpen} setMapOpen={setMapOpen} isAdmin={isAdmin} area={areaText(row.areaSqMi)} areaNote={sourceNote(row.areaSource)} />

        {/* Child nuclei: a card like the others, closed at first, listing the children the way the home page does
            (owner, 2026-11-27). Shown when there are children or the user can add one; the title carries the
            count, so "· 0" says there are none yet. */}
        {(childNodes.length > 0 || canAddChild) && (
          <ChildNucleiCard
            childrenOpen={childrenOpen} setChildrenOpen={setChildrenOpen} childNodes={childNodes}
            canAddChild={canAddChild} detail={detail} addChild={addChild} onOpenNucleus={onOpenNucleus}
            cardOpen={cardOpen} onCardOpenChange={onCardOpenChange}
          />
        )}

        <ConcentricCirclesCard
          diagramCardOpen={diagramCardOpen} setDiagramCardOpen={setDiagramCardOpen} diagramType={diagramType}
          setDiagramType={setDiagramType} diagramData={diagramData} alignedRings={alignedRings}
          alignedResiding={alignedResiding} rainbowLabels={rainbowLabels} groupNoteLine={groupNoteLine} totalsNote={circleNote}
          estimateEdit={estimateEdit} setEstimateEdit={setEstimateEdit} saveEstimate={saveEstimate}
          ESTIMATE_LABELS={ESTIMATE_LABELS}
        />

        {/* Keyed by the switch: changing it closes any open person or family, so nothing stays on a stale list (#189). */}
        <PeopleSectionCard key={including ? 'people-with-children' : 'people-own'} canCheckSrp={isAdmin}
          peopleOpen={peopleOpen} setPeopleOpen={setPeopleOpen} row={row} detail={detail}
          permissions={permissions} includeChildren={including} allPermissions={allPermissions} onOpenNucleus={name => { if (!stay()) onOpenNucleus(name); }}
          onShowOwn={() => { setScope('only'); window.scrollTo(0, 0); }} peopleRefresh={peopleRefresh} participationRefresh={participationRefresh}
          refreshRoleLists={refreshRoleLists} handlePeopleChanged={handlePeopleChanged}
        />

        <FamiliesCard key={including ? 'families-with-children' : 'families-own'}
          familiesOpen={familiesOpen} setFamiliesOpen={setFamiliesOpen} form={form} set={set}
          commitField={commitField} canWrite={canWrite} permissions={permissions} includeChildren={including} allPermissions={allPermissions} row={row}
          familyCount={familyCount} setFamilyCount={setFamilyCount} peopleRefresh={peopleRefresh}
          peopleChanged={peopleChanged} setPeopleRefresh={setPeopleRefresh} householdsNote={householdsNote}
        />

        <ActivitiesCard
          activitiesOpen={activitiesOpen} setActivitiesOpen={setActivitiesOpen}
          groupTotals={showTotals ? groupTotals.activities : null} including={including} totalsNote={activitiesNote}
          onReadOnlyTap={() => setTotalsPrompt('activities')} childTotal={childTotal} form={form}
          canWrite={canWrite} setAct={setAct} commitActField={commitActField} edTotal={edTotal}
          allTotal={allTotal} onOpenActivities={onOpenActivities}
        />

        {/* Participation */}
        <ParticipationCard nucleus={row.nucleus} canWrite={permissions.canWrite} open={participationOpen} onOpenChange={setParticipationOpen} onOpenSpace={onOpenSpace} refreshKey={participationRefresh} />

        <DetailsCard
          detailsOpen={detailsOpen} setDetailsOpen={setDetailsOpen} form={form} canWrite={canWrite} set={set}
          setAndSave={setAndSave} commitField={commitField}
        />

        <NarrativeCard
          narrativeOpen={narrativeOpen} setNarrativeOpen={setNarrativeOpen} form={form} canWrite={canWrite}
          set={set} commitField={commitField}
        />

        <OverviewCard
          overviewOpen={overviewOpen} setOverviewOpen={setOverviewOpen} groupNoteLine={groupNoteLine} form={form}
          figure={est} totals={including} totalsNote={overviewNote} onReadOnlyTap={() => setTotalsPrompt('overview')}
          set={set} commitField={commitField} canWrite={canWrite} nc={nc} permissions={permissions}
          setShowPromotersModal={setShowPromotersModal} setShowProtagonistsModal={setShowProtagonistsModal}
          setShowAccompaniersModal={setShowAccompaniersModal}
          populationNote={populationNote} makeupNote={makeupNote}
        />

        {/* Manage Access — anyone cluster-notebook lets assign roles here */}
        {permissions.canAssignRoles && (
          <ManageAccessSectionCard accessOpen={accessOpen} setAccessOpen={setAccessOpen} row={row} />
        )}

        {/* Danger Zone — requires delete permission on this specific nucleus */}
        {permissions.canDelete && (
          <DangerZoneCard
            dangerOpen={dangerOpen} setDangerOpen={setDangerOpen} srpState={srpState} childCount={childCount}
            row={row} deleteInput={deleteInput} onDeleteInput={onDeleteInput} deleting={deleting}
            deleteNucleus={deleteNucleus} deleteError={deleteError}
          />
        )}
      </div>

      {showAccompaniersModal && (
        <WorkerListModal
          title="Accompanying"
          role="accompanier"
          nucleus={row.nucleus}
          workers={accompanierNames}
          onChange={workers => { setAccompanierNames(workers); setPeopleRefresh(n => n + 1); refreshCounts(); }}
          onClose={() => setShowAccompaniersModal(false)}
        />
      )}

      {showProtagonistsModal && (
        <WorkerListModal
          title="Helping Others"
          role="protagonist"
          nucleus={row.nucleus}
          workers={protagonistNames}
          importWorkers={accompanierNames}
          onChange={workers => { setProtagonistNames(workers); setPeopleRefresh(n => n + 1); refreshCounts(); }}
          onClose={() => setShowProtagonistsModal(false)}
        />
      )}

      {showAbmAssistantModal && (
        <WorkerListModal
          title="ABm Assistant"
          role="abm-assistant"
          nucleus={row.nucleus}
          workers={abmAssistantNames}
          onChange={workers => { setAbmAssistantNames(workers); setPeopleRefresh(n => n + 1); refreshCounts(); }}
          onClose={() => setShowAbmAssistantModal(false)}
        />
      )}

      {showContactModal && (
        <WorkerListModal
          title="Contact"
          role="contact"
          nucleus={row.nucleus}
          workers={contactNames}
          single
          onChange={workers => { setContactNames(workers); setPeopleRefresh(n => n + 1); refreshCounts(); }}
          onClose={() => setShowContactModal(false)}
        />
      )}

      {showPromotersModal && (
        <WorkerListModal
          title="Promoters"
          role="promoter"
          nucleus={row.nucleus}
          workers={promoterNames}
          onChange={workers => { setPromoterNames(workers); setPeopleRefresh(n => n + 1); refreshCounts(); }}
          onClose={() => setShowPromotersModal(false)}
        />
      )}

      <div className="footer">
        <span className={`save-status${saveStatus.type !== 'idle' ? ` ${saveStatus.type}` : ''}`}>
          {saveStatus.msg}
        </span>
        {canRetry && <button className="btn-cancel" onClick={() => saves.retry()}>Retry</button>}
      </div>
    </>
  );
}
