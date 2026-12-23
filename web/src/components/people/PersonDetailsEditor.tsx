import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Links, Shown, telHref } from './Shown';
import type { PersonDetails } from '@/lib/clusterNotebook';
import {
  CODE_FIELD, RELATIONSHIP_LABELS, SaveError, ageText, askToDiscard, birthdateAgain, diffForm, hostChoice, fieldSyncNote, hasChanges, goAheadWithCreate, sentRow, isPending, itemSyncNote, saveFailureMessage, splitName, srpText, toForm, validateContacts, validateForm,
  type FieldNote, type FormErrors, type PersonField, type PersonForm,
} from '@/lib/personEdit';
import { individualDisplayName } from '@/lib/personName';
import Modal from '../Modal';
import { useVisibleArea } from '../useVisibleArea';
import { localToday } from '../PersonPanel';
import { createPersonDetails, fetchAddressNucleus, fetchLocalities, fetchDetails, fetchMoveChoices, saveDetails, writeRole } from './api';
import { NeighborhoodField } from './NeighborhoodField';
import { askAddressNucleus, neighborhoodChoice, rolesHeldAt, shownSuggestion } from '@/lib/personActions';
import { placeCluster, rolesToClear } from '@/lib/people';
import { holdSave, keepStart, srpMissing, type SrpNeed } from '@/lib/addPerson';
import { ItemField } from './ItemField';
import { EntriesField } from './EntriesField';
import { Note } from './FieldNote';
import { CommentSegments } from './CommentSegments';
import { btn } from './shared';
import { ListField, rowInputId } from './ListField';
import { ContactsField, contactInputId } from './ContactsField';
import { CautionField } from './CautionField';
import { ArchivedBanner } from './ArchiveField';
import { archiveOpen } from '@/lib/archiveInSrp';
import { suggestAddresses } from '@/lib/addressSuggest';
import { canRecordLocation, type AddressBook } from '@/lib/addressGroups';
import { sendJson } from '@/lib/apiClient';

// "Edit details" (People card): one person's name, sex, age, address, phones, emails, contacts, devotional hosting and items,
// saved together in one call. Phone first: one column, the Save bar always in reach at the bottom.

const LABEL: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748' };
const INPUT: React.CSSProperties = { fontSize: 16, padding: '8px 10px', borderRadius: 6, border: '1px solid #cbd5e0', width: '100%', boxSizing: 'border-box' };
const CHOICE: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, fontSize: 15, padding: '8px 12px', border: '1px solid #cbd5e0', borderRadius: 6, cursor: 'pointer' };

// Each form field and the PersonField its sending state is kept under.
const SYNC_FIELD: Partial<Record<keyof FormErrors, PersonField>> = {
  firstName: 'FIRST_NAME', familyName: 'FAMILY_NAME', sex: 'SEX', birthdate: 'BIRTHDATE', estAge: 'BIRTHDATE',
  address: 'ADDRESS', phones: 'PHONES', emails: 'EMAILS', devotionalHost: 'DEVOTIONAL_HOST',
};
// The order fields appear in, for focusing the first one with an error.
const ORDER: (keyof FormErrors)[] = ['firstName', 'familyName', 'sex', 'birthdate', 'estAge', 'address', 'phones', 'emails', 'contacts', 'devotionalHost'];
// How often to re-read while a change is on its way to SRP (the same as moves).
const POLL_MS = 10_000;
// The input an age error shows under, by how the age is entered.
const AGE_FIELD = { birthdate: 'birthdate', age: 'estAge' } as const;
const inputId = (f: keyof FormErrors) => `person-edit-${f}`;
const noteId = (f: keyof FormErrors) => `person-edit-${f}-note`;
// Ties an input to its note, so a screen reader reads the error when the input gets focus.
const describe = (f: keyof FormErrors, error: string | undefined) => ({ 'aria-describedby': noteId(f), 'aria-invalid': Boolean(error) });


// readOnly: Inspect (Q191), the same screen with nothing to change, and Edit at the top when the server says canEdit.
// A place page's Add person (#538): no neighborhood offered. One list, so it never changes the effects that read it.
const NO_NEIGHBORHOODS: string[] = [];

export function PersonDetailsEditor({ nucleus, details, inSrp, householdSize, addressBook, readOnly = false, onSaved, onClose, onMoved, create, needs, fixBirthdate = false }: {
  // null: opened from Home's search (#220), read and saved without a nucleus.
  nucleus: string | null; details: PersonDetails; inSrp: boolean;
  // The neighbourhood's streets and buildings, for suggestions under Address (stage 4a).
  addressBook?: AddressBook;
  // Members in the person's household (0 when none): from 2 up, the address is the household's.
  householdSize: number;
  readOnly?: boolean;
  onSaved: (d: PersonDetails) => void; onClose: () => void;
  // After it closes, when a move was saved here (Q191 part C).
  onMoved?: () => void;
  // Add to SRP (Admin → People not in SRP): the details SRP still needs from this person, marked with * and checked
  // before Save, so they're filled in here and the send can go on.
  needs?: SrpNeed[];
  // Opened to enter the birthdate again (BirthdateFix), when the person's own details can't say it is needed.
  fixBirthdate?: boolean;
  // Add person (coordinator 2026-12-12): the same form for someone not made yet. details is cluster-notebook's
  // newPersonTemplate; Save makes them (createPerson), then onMade. start: the name already typed elsewhere. top: above
  // the fields (the Cluster). belowName: under the name, given the name as typed (people it may already be).
  create?: {
    cluster: string; start?: { firstName: string; familyName: string }; startNucleus?: string | null; top?: React.ReactNode;
    // Q201: the neighborhoods they may add into, when a role on a neighborhood is all that lets them add (a place is
    // then required, and nothing else is offered); null or left out for anywhere in the cluster.
    only?: string[] | null;
    // A locality's or cluster's page (#538): only these localities, one required, in no nucleus.
    atLocalities?: { id: string; name: string }[];
    // A cluster Area's page (#550): `only` is offered, but none need be chosen (they then go at the cluster).
    placeOptional?: boolean;
    // recheck: goes up when a create's answer was lost, so the list under the name is asked again.
    belowName?: (name: { firstName: string; familyName: string }, recheck: number) => React.ReactNode;
    // Called before onClose, so Add person can stay to ask how they're known (HowKnown).
    onMade: (d: PersonDetails) => void;
    // 'srp': for a class, group or study circle: SRP needs a family name, sex, a birthdate or an age, and a place (Q195).
    require?: 'srp';
    // What has been entered: anything, and anything beyond the name (so the caller asks before dropping it).
    onEntered?: (entered: { any: boolean; beyondName: boolean }) => void;
  };
}) {
  const [saved, setSaved] = useState(details);
  // Inspect until Edit is tapped (Q191: one component, so Inspect and Edit can't drift).
  const [viewing, setViewing] = useState(readOnly);
  // Keep Save in reach while typing on a phone (owner, 2026-12-01): the dialog fits above the keyboard, and the field
  // being typed in stays in view as the keyboard opens.
  const area = useVisibleArea();
  const areaHeight = area?.height;
  useEffect(() => {
    const el = document.activeElement;
    if (el instanceof HTMLElement && el.closest('[aria-labelledby="person-edit-title"]')) el.scrollIntoView({ block: 'nearest' });
  }, [areaHeight]);
  const [baseline, setBaseline] = useState(() => toForm(details));
  const [form, setForm] = useState(() => (create?.start ? { ...baseline, ...create.start } : baseline));
  const [errors, setErrors] = useState<FormErrors>({});
  // Each contact row's problem, by index (validateContacts).
  const [contactErrors, setContactErrors] = useState<Record<number, string>>({});
  // The phone row a save refused (BAD_PHONE, #547), so its words show under that row.
  const [badPhone, setBadPhone] = useState<number | null>(null);
  // The input a refused save brings into view, focused once Save has finished (inputs are disabled while saving).
  const focusAfterSave = useRef<string | null>(null);
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  // "Saved." after a save, until the next change (#173).
  const [justSaved, setJustSaved] = useState(false);
  // The last save couldn't be confirmed: closing re-reads the person first (#173).
  const unconfirmed = useRef(false);
  // Add person: a create whose answer was lost may have made them; the next Save asks first (goAheadWithCreate).
  const createUnconfirmed = useRef(false);
  const [recheck, setRecheck] = useState(0);
  // Fields SRP needs (create.require 'srp'): marked with *, and checked before Save.
  const needSrp = create?.require === 'srp';
  // A family name is never required (owner 2026-12-14).
  const markOf = (n: SrpNeed) => (needs?.includes(n) || (needSrp && n !== 'familyName') ? ' *' : '');
  const [hoodError, setHoodError] = useState('');
  // ...and the cluster's localities under the neighborhoods, as NewPersonForm allowed (coordinator 2026-12-12).
  const [fetchedLocalities, setLocalities] = useState<{ id: string; name: string }[] | undefined>(undefined);
  const localities = create?.atLocalities ?? fetchedLocalities;
  // On a place page no neighborhood is offered: only its localities.
  const only = create?.only ?? (create?.atLocalities ? NO_NEIGHBORHOODS : null);
  const srpCluster = needSrp && !only ? create?.cluster ?? null : null;
  useEffect(() => {
    if (!srpCluster) return;
    let live = true;
    fetchLocalities(srpCluster).then(l => { if (live) setLocalities(l); }, () => {});
    return () => { live = false; };
  }, [srpCluster]);
  // Guards against a second tap before React re-renders with saving set.
  const sending = useRef(false);
  // Suggestions show while the address is being typed in; tapping one keeps the spelling the same (stage 4a).
  const [addressFocus, setAddressFocus] = useState(false);
  // "Record location here" (stage 4b): waiting for the phone's position or the save, and what went wrong.
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  // Focus goes to the dialog once, when it opens, so Escape and Tab work from the start.
  const opened = useRef(false);

  // While a field shows the pending mark, re-read so its note follows it. Untouched values follow the read too
  // (SRP's value comes back after a refusal or conflict); a form with unsaved edits keeps them.
  const refreshed = useEffectEvent((next: PersonDetails) => {
    if (sending.current) return;
    setSaved(next);
    if (!hasChanges(baseline, form, localToday())) {
      const nextForm = toForm(next);
      setBaseline(nextForm);
      setForm(nextForm);
    }
    onSaved(next);
  });
  // Also while an archive request for someone in SRP is under way (#362), so its steps follow it.
  const waiting = isPending(saved.fieldSync) || archiveOpen(saved.archive);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => {
      fetchDetails(nucleus, details.individual.id).then(d => { if (d.status === 'ok' && d.details) refreshed(d.details); });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, nucleus, details.individual.id]);

  // SRP holds two birthdates for them (#486): the date shown, once checked, can be sent again unchanged.
  const [resend, setResend] = useState(false);
  const ageUnchanged = form.ageMode === baseline.ageMode && form.birthdate === baseline.birthdate && form.estAge === baseline.estAge;
  const offerResend = (fixBirthdate || birthdateAgain(saved.individual, saved.fieldSync)) && ageUnchanged && (form.ageMode === 'birthdate' ? form.birthdate : form.estAge) !== '';
  const sendBirth = offerResend && resend;
  const patch = diffForm(baseline, form, localToday(), sendBirth);
  const age = ageText(form, localToday());
  // Neighborhood (Q191 part C): only for someone the user may move, in a cluster. chosen is the user's pick, null until
  // they pick; what's shown otherwise follows where they are (saved), so a re-read never makes a move by itself
  // (neighborhoodChoice). A pick other than where they are is saved with the rest (moveTo), the household too.
  const cluster = create?.cluster ?? placeCluster(saved.individual.place);
  const canMove = Boolean(saved.canMove) && cluster !== null;
  const current = saved.homeNucleus?.name ?? null;
  const [chosen, setChosen] = useState<string | null>(create?.startNucleus ?? null);
  // null while loading; 'failed' when they couldn't be read.
  const [fetchedChoices, setHoodChoices] = useState<string[] | null | 'failed'>(null);
  // Allowed only by neighborhood (Q201): just theirs, no need to read the cluster's.
  const hoodChoices = only ?? fetchedChoices;
  // A starting nucleus that isn't a neighborhood they can be placed in (Add person from a page that isn't one) is no pick.
  const hood = neighborhoodChoice(keepStart(chosen, create?.startNucleus ?? null, hoodChoices), current);
  const moving = canMove && hood.moveTo !== null;
  // A move saved from here: the screen hears of it once the editor closes (the People card closes the panel and
  // re-reads the people and the name lists, as after Move).
  const movedHere = useRef(false);
  // The suggestion with the address it was asked for: shown only while that's what is typed (shownSuggestion).
  const [suggestion, setSuggestion] = useState<{ address: string; nucleus: string | null } | null>(null);
  // The roles they hold where they leave that the user may end (PersonDetails.rolesAt, cluster-notebook #435).
  const oldRoles = rolesHeldAt(saved, current).changeable;
  const [keepRoles, setKeepRoles] = useState(true);
  const editingHood = canMove && !viewing;
  // Add person with a starting neighborhood: Save waits for the choices (or their failure), so a quick Save can't lose
  // it; only while they're being read (holdSave), so someone who can't be placed is never held.
  const waitingChoices = holdSave(editingHood, create?.startNucleus ?? null, hoodChoices);
  useEffect(() => {
    if (!editingHood || !cluster || only) return;
    let live = true;
    fetchMoveChoices(cluster, null).then(c => { if (live) setHoodChoices(c); }, () => { if (live) setHoodChoices('failed'); });
    return () => { live = false; };
  }, [editingHood, cluster, only]);
  // What we hold suggests for a new address (or for someone in no nucleus), a moment after typing stops.
  const typed = form.address.trim();
  const ask = editingHood && askAddressNucleus(typed, baseline.address, current);
  const askCluster = create?.cluster ?? null;
  useEffect(() => {
    if (!ask) return;
    let live = true;
    const t = setTimeout(() => {
      void fetchAddressNucleus(askCluster ? { cluster: askCluster } : { individualId: details.individual.id }, typed).then(n => { if (live) setSuggestion({ address: typed, nucleus: n }); });
    }, 400);
    return () => { live = false; clearTimeout(t); };
  }, [ask, typed, details.individual.id, askCluster]);
  const dirty = hasChanges(baseline, form, localToday(), sendBirth) || moving;
  // Add person: tell the caller what has been entered (a Cluster change or "Already here?" asks before dropping it).
  const beyondName = Boolean(create) && (hasChanges(baseline, { ...form, firstName: baseline.firstName, familyName: baseline.familyName }, localToday()) || moving);
  const onEntered = create?.onEntered;
  useEffect(() => { onEntered?.({ any: dirty, beyondName }); }, [onEntered, dirty, beyondName]);
  useEffect(() => {
    if (saving || !focusAfterSave.current) return;
    document.getElementById(focusAfterSave.current)?.focus();
    focusAfterSave.current = null;
  }, [saving]);
  const set = <K extends keyof PersonForm>(key: K, value: PersonForm[K]) => {
    setForm(f => ({ ...f, [key]: value }));
    if (key !== 'items') setErrors(e => ({ ...e, [key]: undefined }));
    if (key === 'contacts') setContactErrors({});
    if (key === 'phones') setBadPhone(null);
    setJustSaved(false);
  };

  const noteFor = (f: keyof FormErrors): FieldNote | null => {
    const field = SYNC_FIELD[f];
    const sync = field && saved.fieldSync.find(s => s.field === field);
    return sync ? fieldSyncNote(sync, srpText(sync.field, saved.srp)) : null;
  };
  const errorFor = (f: keyof FormErrors) => errors[f];

  // After an unconfirmed save, re-read the person so the panel shows what was really saved, and ask about
  // discarding only if the typed changes aren't in it (#173).
  async function close() {
    if (saving || sending.current) return;
    let confirmed: PersonForm | null = null;
    let confirmedHome: string | null = null;
    if (unconfirmed.current) {
      // The ref alone blocks a second close or a save meanwhile; disabling the buttons would drop focus out of
      // the dialog, and Esc with it.
      sending.current = true;
      try {
        const d = await fetchDetails(nucleus, details.individual.id);
        if (d.status === 'ok' && d.details) {
          unconfirmed.current = false;
          setSaved(d.details);
          confirmed = toForm(d.details);
          confirmedHome = d.details.homeNucleus?.name ?? null;
          onSaved(d.details);
        }
      } catch {
        // fetchDetails reports a failed read as status 'error' rather than throwing; anything else that throws here
        // must not trap the user in the dialog either: ask as usual.
        confirmed = null;
      } finally {
        sending.current = false;
      }
    }
    // After an unconfirmed save, the re-read says whether the move went through.
    const stillMoving = confirmed ? canMove && neighborhoodChoice(chosen, confirmedHome).moveTo !== null : moving;
    if ((askToDiscard(baseline, form, confirmed) || stillMoving) && !window.confirm('Discard your changes?')) return;
    onClose();
    if (movedHere.current || (confirmed && chosen !== null && chosen === confirmedHome)) onMoved?.();
  }

  // The phone's position, with the person's permission, for the address as saved (shared by its building, or its
  // street and number). Separate from Save: it records at once.
  function recordLocation() {
    if (locating) return;
    if (!('geolocation' in navigator)) { setLocationError('Location not available'); return; }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(async pos => {
      try {
        const res = await sendJson('/api/person-location', 'POST', {
          nucleus, individualId: details.individual.id, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.location) { setLocationError(data.error || "Couldn't record the location."); return; }
        const next = { ...saved, location: data.location };
        setSaved(next);
        onSaved(next);
      } catch {
        setLocationError('No connection. Nothing was recorded.');
      } finally {
        setLocating(false);
      }
    }, () => { setLocating(false); setLocationError('Location not available'); }, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 });
  }
  const canLocate = saved.canEdit && canRecordLocation(saved.addressParts) && form.address.trim() === baseline.address.trim();

  async function save() {
    if (sending.current || !dirty || waitingChoices) return;
    if (create && !goAheadWithCreate(createUnconfirmed.current)) return;
    const found = validateForm(form, baseline, { inSrp, today: localToday() });
    if (needSrp) {
      const miss = srpMissing(form, hood.value);
      if (miss.sex) found.sex ??= miss.sex;
      if (miss.age) found[AGE_FIELD[form.ageMode]] ??= miss.age;
      setHoodError(miss.neighborhood ?? '');
      if (miss.neighborhood && Object.keys(found).length === 0) return;
    } else if (needs?.length) {
      // Add to SRP: only what SRP said is missing.
      const miss = srpMissing(form, hood.value);
      if (needs.includes('sex') && miss.sex) found.sex ??= miss.sex;
      if (needs.includes('age') && miss.age) found[AGE_FIELD[form.ageMode]] ??= miss.age;
      if (needs.includes('address') && !form.address.trim()) found.address ??= 'Enter an address';
      const hoodMiss = needs.includes('neighborhood') ? miss.neighborhood ?? '' : '';
      setHoodError(hoodMiss);
      if (hoodMiss && Object.keys(found).length === 0) return;
    } else if (only && !create?.placeOptional) {
      // A place is required (Q201): one of their neighborhoods.
      const miss = srpMissing(form, hood.value).neighborhood ?? '';
      setHoodError(miss);
      if (miss && Object.keys(found).length === 0) return;
    }
    const badContacts = validateContacts(form.contacts);
    const firstBadContact = Object.keys(badContacts).map(Number).sort((a, b) => a - b)[0];
    if (Object.keys(found).length > 0 || firstBadContact !== undefined) {
      setErrors(found);
      setContactErrors(badContacts);
      setBadPhone(null);
      const first = ORDER.find(f => found[f] || (f === 'contacts' && firstBadContact !== undefined));
      if (first === 'contacts') document.getElementById(contactInputId(inputId('contacts'), firstBadContact))?.focus();
      else if (first) document.getElementById(inputId(first))?.focus();
      return;
    }
    sending.current = true;
    setSaving(true);
    setFailure('');
    setBadPhone(null);
    setJustSaved(false);
    try {
      const moveTo = moving ? hood.moveTo : null;
      if (create) {
        // One Save makes them, all or nothing; then the caller shows them.
        const made = await createPersonDetails(create.cluster, patch, moveTo);
        // onMade first: Add person may keep itself open to ask how they're known (HowKnown).
        create.onMade(made);
        onClose();
        return;
      }
      const next = await saveDetails(nucleus, details.individual.id, patch, moveTo);
      setSaved(next);
      setChosen(null);
      if (moveTo) {
        movedHere.current = true;
        // Unticked, their roles where they left end, as every move does (KeepRoles).
        if (current) {
          try {
            for (const role of rolesToClear(oldRoles, () => true, keepRoles)) await writeRole(current, role, details.individual.id, false);
          } catch (e: unknown) {
            setFailure(`${individualDisplayName(saved.individual)} was moved, but a role change didn't save: ${e instanceof Error ? e.message : ''}`);
          }
        }
      }
      const nextForm = toForm(next);
      setBaseline(nextForm);
      setForm(nextForm);
      setResend(false);
      onSaved(next);
      unconfirmed.current = false;
      setJustSaved(true);
    } catch (e: unknown) {
      const err = e instanceof SaveError ? e : new SaveError('refused', e instanceof Error ? e.message : '');
      if (err.kind === 'unconfirmed' && create) { createUnconfirmed.current = true; setRecheck(n => n + 1); }
      else if (err.kind === 'unconfirmed') unconfirmed.current = true;
      const field = err.kind === 'refused' && err.code ? CODE_FIELD[err.code] : undefined;
      const phoneRow = err.code === 'BAD_PHONE' && err.index !== undefined ? sentRow(form.phones, err.index) : -1;
      if (phoneRow >= 0) {
        setBadPhone(phoneRow);
        setErrors(x => ({ ...x, phones: saveFailureMessage(err) }));
        focusAfterSave.current = rowInputId('phones', phoneRow);
      } else if (field) {
        const shown = field === 'birthdate' ? AGE_FIELD[form.ageMode] : field;
        setErrors(x => ({ ...x, [shown]: saveFailureMessage(err, { create: Boolean(create) }) }));
        // Bring it into view: on a phone the field may be scrolled away from the Save bar.
        focusAfterSave.current = inputId(shown);
      } else {
        setFailure(saveFailureMessage(err, { create: Boolean(create) }));
      }
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }

  const split = form.familyName.trim() ? null : splitName(form.firstName);
  const list = (key: 'phones' | 'emails', type: 'tel' | 'email', addLabel: string, removeLabel: string) => (
    <ListField name={key} type={type} label={key === 'phones' ? 'Phone' : 'Email'} values={form[key]} disabled={saving}
      addLabel={addLabel} removeLabel={removeLabel} inputStyle={INPUT} onChange={v => set(key, v)}
      bad={key === 'phones' && badPhone !== null && errors.phones ? { row: badPhone, error: errors.phones } : null} />
  );

  return (
    <Modal portal area={area} onBackdropClick={close} onEscape={close} role="dialog" aria-modal="true" aria-labelledby="person-edit-title"
      style={{ background: 'white', borderRadius: 10, width: '100%', maxWidth: 480, maxHeight: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: '1px solid #e2e8f0' }}>
        <div style={{ flexGrow: 1, minWidth: 0 }}>
          <div id="person-edit-title" tabIndex={-1} ref={el => { if (el && !opened.current) { opened.current = true; el.focus({ preventScroll: true }); } }}
            style={{ fontWeight: 700, fontSize: 17, outline: 'none' }}>{create ? 'Add person' : individualDisplayName(saved.individual)}</div>
        </div>
        {viewing && saved.canEdit && (
          <button type="button" onClick={() => setViewing(false)} style={{ ...btn('#3182ce', 'white'), fontWeight: 600 }}>Edit</button>
        )}
        <button type="button" disabled={saving} onClick={close} style={btn('white', '#4a5568', '#cbd5e0')}>Close</button>
      </div>

      {/* Inspect (viewing): each field below shows its value as text (Shown), in the same place; empty ones aren't shown. */}
      <div style={{ overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {create?.top}
        {/* An archive and a caution belong to someone who exists: not while adding. */}
        {!create && <ArchivedBanner details={saved} disabled={saving} onChanged={next => { setSaved(next); onSaved(next); }} />}
        {!create && <CautionField nucleus={nucleus} individualId={details.individual.id} caution={saved.caution ?? null} canAdd={saved.canEditCaution === true}
          disabled={saving} readOnly={viewing} onChanged={caution => { const next = { ...saved, caution }; setSaved(next); onSaved(next); }} />}
        {viewing ? <Shown label="First name">{form.firstName.trim()}</Shown> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor={inputId('firstName')} style={LABEL}>First name{needs?.includes('firstName') ? ' *' : ''}</label>
          <input id={inputId('firstName')} {...describe('firstName', errorFor('firstName'))} value={form.firstName} disabled={saving} autoComplete="off" style={INPUT}
            onChange={ev => set('firstName', ev.target.value)} />
          <Note id={noteId('firstName')} error={errorFor('firstName')} note={noteFor('firstName')} />
          {split && (
            <button type="button" disabled={saving} style={{ ...btn('white', '#3182ce', 'white'), alignSelf: 'flex-start', padding: 0 }}
              onClick={() => { set('firstName', split.firstName); set('familyName', split.familyName); }}>
              Split into first and family name
            </button>
          )}
        </div>
        )}

        {viewing ? <Shown label="Family name">{form.familyName.trim()}</Shown> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor={inputId('familyName')} style={LABEL}>Family name{markOf('familyName')}</label>
          <input id={inputId('familyName')} {...describe('familyName', errorFor('familyName'))} value={form.familyName} disabled={saving} autoComplete="off" style={INPUT}
            onChange={ev => set('familyName', ev.target.value)} />
          <Note id={noteId('familyName')} error={errorFor('familyName')} note={noteFor('familyName')} />
        </div>
        )}
        {create?.belowName?.({ firstName: form.firstName, familyName: form.familyName }, recheck)}

        {viewing ? <Shown label="Sex">{form.sex === 'FEMALE' ? 'Female' : form.sex === 'MALE' ? 'Male' : null}</Shown> : (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>Sex{markOf('sex')}</legend>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['FEMALE', 'MALE'] as const).map((v, i) => (
              <label key={v} style={CHOICE}>
                <input id={i === 0 ? inputId('sex') : undefined} {...describe('sex', errorFor('sex'))} type="radio" name="person-edit-sex" checked={form.sex === v} disabled={saving}
                  onChange={() => set('sex', v)} />
                {v === 'FEMALE' ? 'Female' : 'Male'}
              </label>
            ))}
          </div>
          <Note id={noteId('sex')} error={errorFor('sex')} note={noteFor('sex')} />
        </fieldset>
        )}

        {viewing ? <Shown label="Age">{form.ageMode === 'birthdate' ? (form.birthdate ? [form.birthdate, age].filter(Boolean).join(' · ') : null) : (form.estAge.trim() ? `About ${form.estAge.trim()} (estimated)` : null)}</Shown> : (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>Age{markOf('age')}</legend>
          <div role="group" aria-label="Enter age as" style={{ display: 'flex' }}>
            {/* Exact birthdate or estimated age only (owner, 2026-12-12): no estimated birth year. */}
            {([['birthdate', 'Birthdate'], ['age', 'Estimated age']] as const).map(([mode, text], i, all) => (
              <button key={mode} type="button" disabled={saving} aria-pressed={form.ageMode === mode}
                onClick={() => { set('ageMode', mode); setErrors(e => ({ ...e, birthdate: undefined, estAge: undefined })); }}
                style={{
                  ...btn(form.ageMode === mode ? '#3182ce' : 'white', form.ageMode === mode ? 'white' : '#4a5568', '#3182ce'),
                  fontSize: 14, padding: '6px 10px', flex: '1 1 auto', lineHeight: 1.2,
                  borderRadius: i === 0 ? '6px 0 0 6px' : i === all.length - 1 ? '0 6px 6px 0' : 0,
                }}>{text}</button>
            ))}
          </div>
          {/* The age worked out from what is typed, grey and read-only: it is never sent (owner, 2026-11-30). */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {form.ageMode === 'age' ? (
              <input id={inputId('estAge')} {...describe('estAge', errorFor('estAge'))} inputMode="numeric" aria-label="Estimated age" placeholder="e.g. 30" maxLength={3}
                value={form.estAge} disabled={saving} autoComplete="off" style={{ ...INPUT, flex: 1, minWidth: 0 }} onChange={ev => set('estAge', ev.target.value)} />
            ) : (
              <input id={inputId('birthdate')} {...describe('birthdate', errorFor('birthdate'))} type="date" aria-label="Birthdate" value={form.birthdate} max={localToday()} disabled={saving}
                style={{ ...INPUT, flex: 1, minWidth: 0 }} onChange={ev => set('birthdate', ev.target.value)} />
            )}
            {age && <span style={{ fontSize: 14, color: '#718096', whiteSpace: 'nowrap' }}>{age}</span>}
          </div>
          <Note id={noteId(AGE_FIELD[form.ageMode])} error={errorFor(AGE_FIELD[form.ageMode])} note={noteFor('birthdate')} />
          {offerResend && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: '#2d3748', cursor: 'pointer' }}>
              <input type="checkbox" checked={resend} disabled={saving} onChange={ev => { setResend(ev.target.checked); setJustSaved(false); }} />
              This {form.ageMode === 'birthdate' ? 'date' : 'age'} is right: send it again
            </label>
          )}
        </fieldset>
        )}

        {viewing ? <>
          <Shown label="Address">{form.address.trim()}</Shown>
          <Shown label="Neighborhood">{saved.homeNucleus?.name}</Shown>
        </> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor={inputId('address')} style={LABEL}>Address{needs?.includes('address') ? ' *' : ''}</label>
          {householdSize >= 2 && !viewing && (
            <div style={{ fontSize: 13, color: '#4a5568' }}>Household address: changes it for all {householdSize} people in this household.</div>
          )}
          <input id={inputId('address')} {...describe('address', errorFor('address'))} value={form.address} disabled={saving} autoComplete="off" style={INPUT}
            onChange={ev => set('address', ev.target.value)} onFocus={() => setAddressFocus(true)} onBlur={() => setAddressFocus(false)} />
          {addressFocus && addressBook && (
            <div role="group" aria-label="Suggestions" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {suggestAddresses(addressBook, form.address).map(a => (
                // mousedown: keep the input focused, so the tap lands before the list goes away.
                <button key={a} type="button" disabled={saving} onMouseDown={ev => ev.preventDefault()} onClick={() => set('address', a)}
                  style={{ ...btn('white', '#2b6cb0', '#bee3f8'), fontSize: 14, padding: '6px 10px' }}>{a}</button>
              ))}
            </div>
          )}
          <Note id={noteId('address')} error={errorFor('address')} note={noteFor('address')} />
          {canLocate && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" disabled={saving || locating} onClick={recordLocation} style={btn('white', '#2b6cb0', '#bee3f8')}>
                {locating ? 'Recording…' : 'Record location here'}
              </button>
              {saved.location && (
                <span style={{ fontSize: 13, color: '#718096' }}>
                  Recorded {new Date(saved.location.recordedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}
                </span>
              )}
            </div>
          )}
          {locationError && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{locationError}</div>}
        </div>
        )}
        {!viewing && !canMove && <Shown label="Neighborhood">{current}</Shown>}
        {editingHood && (
          <NeighborhoodField name={individualDisplayName(saved.individual)} value={hood.value} current={current} here={nucleus} choices={Array.isArray(hoodChoices) ? hoodChoices : []} suggestion={shownSuggestion(suggestion, form.address)}
            alsoMoves={(saved.individual.household?.members ?? []).filter(m => m.id !== saved.individual.id).map(m => m.firstName ?? individualDisplayName(m))}
            oldRoles={oldRoles} keep={keepRoles} disabled={saving} onChoose={n => { setChosen(n); setHoodError(''); setJustSaved(false); }} onKeep={setKeepRoles}
            required={needSrp || (Boolean(only) && !create?.placeOptional) || Boolean(needs?.includes('neighborhood'))} error={hoodError} localities={localities} />
        )}

        {viewing ? <Shown label="Phones">{form.phones.some(v => v.trim()) && <Links values={form.phones} kind="tel" />}</Shown> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={LABEL}>Phones</div>
          {list('phones', 'tel', '+ Add phone', 'Remove phone')}
          <Note id={noteId('phones')} error={badPhone === null ? errorFor('phones') : undefined} note={noteFor('phones')} />
        </div>
        )}

        {viewing ? <Shown label="Emails">{form.emails.some(v => v.trim()) && <Links values={form.emails} kind="mailto" />}</Shown> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={LABEL}>Emails</div>
          {list('emails', 'email', '+ Add email', 'Remove email')}
          <Note id={noteId('emails')} error={errorFor('emails')} note={noteFor('emails')} />
        </div>
        )}

        {viewing ? <Shown label="Contacts">{(saved.contacts ?? []).map(c => (
          <span key={c.id} style={{ display: 'block' }}>
            {[RELATIONSHIP_LABELS[c.relationship], c.name].filter(Boolean).join(': ')}
            {c.phone && <> · <a href={telHref(c.phone)} style={{ color: '#2b6cb0' }}>{c.phone}</a></>}
            {c.email && <> · <a href={`mailto:${c.email}`} style={{ color: '#2b6cb0' }}>{c.email}</a></>}
          </span>
        ))}</Shown> : saved.canEditContacts && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={LABEL}>Contacts</div>
            <ContactsField rows={form.contacts} rowErrors={contactErrors} firstId={inputId('contacts')} disabled={saving} onChange={rows => set('contacts', rows)} />
            <Note id={noteId('contacts')} error={errorFor('contacts')} note={null} />
          </div>
        )}

        {viewing ? <Shown label="Hosts devotionals">{form.devotionalHost === 'HOST' ? 'Host' : form.devotionalHost === 'CO_HOST' ? 'Co-host' : null}</Shown> : (
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <legend style={{ ...LABEL, padding: 0, marginBottom: 6 }}>Hosts devotionals</legend>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {([[true, 'Yes'], [false, 'No']] as const).map(([yes, text], i) => (
              <label key={text} style={CHOICE}>
                <input id={i === 0 ? inputId('devotionalHost') : undefined} type="radio" name="person-edit-host"
                  checked={(form.devotionalHost !== null) === yes} disabled={saving}
                  onChange={() => set('devotionalHost', hostChoice(yes, baseline.devotionalHost))} />
                {text}
              </label>
            ))}
          </div>
          <Note id={noteId('devotionalHost')} error={errorFor('devotionalHost')} note={noteFor('devotionalHost')} />
        </fieldset>
        )}

        {saved.items.map(item => {
          // Inspect: every item read-only (no editable entry), so it shows as text, entries already open.
          const props = {
            item, entry: viewing ? undefined : form.items[item.definitionId], disabled: saving, note: itemSyncNote(saved.fieldSync, item.definitionId),
            onChange: (next: PersonForm['items'][string]) => set('items', { ...form.items, [item.definitionId]: next }),
          };
          return item.kind === 'ENTRIES'
            ? <EntriesField key={item.definitionId} {...props} readOnly={viewing} ownAge={saved.individual.ageCategory ?? null} thisYear={Number(localToday().slice(0, 4))} />
            : <ItemField key={item.definitionId} {...props} />;
        })}

        {saved.comment && saved.comment.segments.length > 0 && <CommentSegments segments={saved.comment.segments} />}

      </div>

      {!viewing && <div style={{ borderTop: '1px solid #e2e8f0', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {failure && <div role="alert" style={{ fontSize: 13, color: '#c53030' }}>{failure}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center' }}>
          <span role="status" style={{ fontSize: 13, color: '#2f855a', marginRight: 'auto' }}>{justSaved ? 'Saved.' : ''}</span>
          <button type="button" disabled={saving} onClick={close} style={{ ...btn('white', '#4a5568', '#cbd5e0'), fontSize: 15, padding: '8px 14px' }}>Cancel</button>
          <button type="button" disabled={saving || !dirty || waitingChoices} onClick={save}
            style={{ ...btn('#3182ce', 'white'), fontSize: 15, padding: '8px 18px', fontWeight: 600, opacity: saving || !dirty || waitingChoices ? 0.6 : 1 }}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>}
    </Modal>
  );
}
