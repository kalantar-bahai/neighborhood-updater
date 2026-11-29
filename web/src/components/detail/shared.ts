import type { NucleusRow } from '@/types';

export type FormState = NucleusRow;

export function isValidInt(v: string) { return !v || /^\d+$/.test(v.trim()); }

// The three actually-editable Activity fields -- excludes isOverridden, which is
// server-computed display state, never something a blur/change event commits.
export type ActivityNumericField = 'act' | 'part' | 'fof';

export type TextFieldKey = 'totalPop' | 'totalHH' | 'hhNum' | 'makeup' | 'notesPresence' | 'notesGatherings' | 'narrative'
  | 'inConversation' | 'inCommunityActivities' | 'protagonists' | 'devotionalHosts'
  | 'inEducationalActivities' | 'educationalFacilitators' | 'helpingOthers' | 'accompanying';

export type EstimateKey = 'totalPop' | 'inConversation' | 'inCommunityActivities' | 'protagonists' | 'devotionalHosts'
  | 'inEducationalActivities' | 'educationalFacilitators' | 'helpingOthers' | 'accompanying';
export type EstimateEdit = { key: EstimateKey; value: string; error: string };

// The DetailView functions handed to its cards.
export type SetOpen = (v: boolean | ((o: boolean) => boolean)) => void;
export type SetField = <K extends keyof FormState>(key: K, val: FormState[K]) => void;
export type CommitField = (key: TextFieldKey, label: string, integer?: boolean) => void;
export type SetAndSave = <K extends keyof FormState>(key: K, value: FormState[K], fragment: Record<string, unknown>, label: string, reloadAfter?: boolean) => void;
