// The People list grouped by address (person edit stage 4): one group per street and per building, then "Other" for
// addresses nothing was recognised in. Browser-safe.

// Confirmed with cluster-notebook 2026-12-02 (their #181): what the server recognised in an address; null when nothing
// was (or the address is hidden). A building has no street: with a house number it's a street, without one a
// building (unless a street word says otherwise: "Elm St, Apt 3"). The keys are normalised for grouping ("S. Elm St"
// and "South Elm Street" share one; "Elm Apts" and "Elm Apartments" too); street and building are as written.
export interface AddressParts {
  number: string | null; street: string | null; streetKey: string | null;
  building: string | null; buildingKey: string | null; unit: string | null;
}
// Each key once, under its most used spelling (after merges), from the people the caller may see.
export interface AddressName { name: string; key: string }
export interface AddressBook { streets: AddressName[]; buildings: AddressName[] }

export interface AddressGroup<R> { key: string; title: string; rows: R[] }

const byText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true });

// Streets order by house number (2, 10, 10A), then unit, then name; buildings by unit, then name.
export function groupByAddress<R extends { name: string; addressParts?: AddressParts | null }>(rows: R[], book: AddressBook): AddressGroup<R>[] {
  const titles = new Map<string, string>();
  for (const s of book.streets) titles.set(`street:${s.key}`, s.name);
  for (const b of book.buildings) titles.set(`building:${b.key}`, b.name);

  const groups = new Map<string, AddressGroup<R>>();
  const other: R[] = [];
  for (const r of rows) {
    const p = r.addressParts;
    const key = p?.streetKey ? `street:${p.streetKey}` : p?.buildingKey ? `building:${p.buildingKey}` : null;
    if (!p || !key) { other.push(r); continue; }
    let g = groups.get(key);
    if (!g) {
      g = { key, title: titles.get(key) ?? (p.streetKey ? p.street : p.building) ?? key, rows: [] };
      groups.set(key, g);
    }
    g.rows.push(r);
  }
  const out = [...groups.values()].sort((a, b) => byText(a.title, b.title));
  for (const g of out) {
    g.rows.sort((a, b) => byText(a.addressParts?.number ?? '', b.addressParts?.number ?? '')
      || byText(a.addressParts?.unit ?? '', b.addressParts?.unit ?? '') || byText(a.name, b.name));
  }
  if (other.length) out.push({ key: 'other', title: 'Other', rows: other.sort((a, b) => byText(a.name, b.name)) });
  return out;
}

// Whether a location can be recorded for this address (stage 4b): cluster-notebook needs a building, or a street with a
// house number (ADDRESS_NOT_RECOGNISED otherwise).
export function canRecordLocation(p: AddressParts | null | undefined): boolean {
  return Boolean(p && (p.buildingKey || (p.streetKey && p.number)));
}
