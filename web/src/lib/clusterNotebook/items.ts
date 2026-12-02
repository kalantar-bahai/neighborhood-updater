import { request } from './request';
import type { AgeCategory } from './people';
import type { ItemDisplay, ItemKind } from '../personEdit';
import type { EntryChoice, YearEntry } from '../itemEntries';

// Comment item definitions (person edit stage 2a), agreed with cluster-notebook 2026-12-02 (their #177). Administrator
// or CSO of the cluster only. appliesToPlaces empty: the whole cluster; appliesToAges empty: all ages; seeRoles or
// editRoles null: whoever may edit the person (an Administrator or CSO always may). A new option has no key; giving an
// option's key keeps that option.
export interface ItemOptionDef { key?: string; label: string; srpTag: string | null }
export interface ItemDefinitionInput {
  name: string; kind: ItemKind; options: ItemOptionDef[];
  appliesToPlaces: string[]; appliesToAges: AgeCategory[];
  seeRoles: string[] | null; editRoles: string[] | null;
  srpTag: string | null; srpVariants: string[]; position: number;
  // ENTRIES only (cluster-notebook #206): the combinations offered when adding, besides those people already have. Left
  // out for other kinds. program: an option's key or its tag. An age category here is ignored.
  known?: Omit<YearEntry, 'ageCategory'>[];
  // PROGRAMS only (cluster-notebook #211): checkboxes, or a tag picker where whoever may edit the item adds options.
  // Left out for other kinds (refused there); left out keeps the current setting.
  display?: ItemDisplay;
}
export interface ItemDefinition extends Omit<ItemDefinitionInput, 'options' | 'known' | 'display'> {
  id: string; options: (ItemOptionDef & { key: string })[]; known?: YearEntry[]; display: ItemDisplay;
  retired: boolean; retiredAt: string | null; valueCount: number;
}

const SELECTION = 'id name kind options { key label srpTag } appliesToPlaces appliesToAges seeRoles editRoles srpTag srpVariants position retired retiredAt valueCount known { year program name session ageCategory } display';

export async function itemDefinitions(clusterName: string, includeRetired: boolean): Promise<ItemDefinition[]> {
  const query = `
    query ItemDefinitions($clusterName: String!, $includeRetired: Boolean) {
      itemDefinitions(clusterName: $clusterName, includeRetired: $includeRetired) { ${SELECTION} }
    }
  `;
  return (await request<{ itemDefinitions: ItemDefinition[] }>(query, { clusterName, includeRetired })).itemDefinitions;
}

export async function createItemDefinition(clusterName: string, input: ItemDefinitionInput): Promise<ItemDefinition> {
  const mutation = `
    mutation CreateItemDefinition($clusterName: String!, $input: ItemDefinitionInput!) {
      createItemDefinition(clusterName: $clusterName, input: $input) { ${SELECTION} }
    }
  `;
  return (await request<{ createItemDefinition: ItemDefinition }>(mutation, { clusterName, input })).createItemDefinition;
}

export async function updateItemDefinition(id: string, input: ItemDefinitionInput): Promise<ItemDefinition> {
  const mutation = `
    mutation UpdateItemDefinition($id: String!, $input: ItemDefinitionInput!) {
      updateItemDefinition(id: $id, input: $input) { ${SELECTION} }
    }
  `;
  return (await request<{ updateItemDefinition: ItemDefinition }>(mutation, { id, input })).updateItemDefinition;
}

export async function retireItemDefinition(id: string): Promise<ItemDefinition> {
  const mutation = `
    mutation RetireItemDefinition($id: String!) {
      retireItemDefinition(id: $id) { ${SELECTION} }
    }
  `;
  return (await request<{ retireItemDefinition: ItemDefinition }>(mutation, { id })).retireItemDefinition;
}

export async function restoreItemDefinition(id: string): Promise<ItemDefinition> {
  const mutation = `
    mutation RestoreItemDefinition($id: String!) {
      restoreItemDefinition(id: $id) { ${SELECTION} }
    }
  `;
  return (await request<{ restoreItemDefinition: ItemDefinition }>(mutation, { id })).restoreItemDefinition;
}

// Quick fill for an ENTRIES item (cluster-notebook #206): the years that have entries, newest first, and a year's
// combinations. Anyone who can edit the item may ask; a FORBIDDEN answer means typing the entry in instead.
export async function itemEntryYears(definitionId: string): Promise<number[]> {
  const query = `
    query ItemEntryYears($definitionId: String!) {
      itemEntryYears(definitionId: $definitionId)
    }
  `;
  return (await request<{ itemEntryYears: number[] }>(query, { definitionId })).itemEntryYears;
}

export async function itemEntryChoices(definitionId: string, year: number): Promise<EntryChoice[]> {
  const query = `
    query ItemEntryChoices($definitionId: String!, $year: Int!) {
      itemEntryChoices(definitionId: $definitionId, year: $year) { program name session people }
    }
  `;
  return (await request<{ itemEntryChoices: EntryChoice[] }>(query, { definitionId, year })).itemEntryChoices;
}
