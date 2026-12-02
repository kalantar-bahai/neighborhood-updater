import { request } from './request';
import type { AgeCategory } from './people';
import type { ItemKind } from '../personEdit';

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
}
export interface ItemDefinition extends Omit<ItemDefinitionInput, 'options'> {
  id: string; options: (ItemOptionDef & { key: string })[];
  retired: boolean; retiredAt: string | null; valueCount: number;
}

const SELECTION = 'id name kind options { key label srpTag } appliesToPlaces appliesToAges seeRoles editRoles srpTag srpVariants position retired retiredAt valueCount';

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
