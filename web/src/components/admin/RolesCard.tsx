'use client';

import { useState } from 'react';
import type { PersonSummary } from '@/lib/clusterNotebook';
import RolesList from './RolesList';
import { relist } from '@/lib/adminRolesList';
import AdminPersonPanel from './AdminPersonPanel';
import CollapsibleCard from '../CollapsibleCard';

// Roles on one person at a time. The card is keyed by cluster in
// AdminClient, so switching cluster remounts it and clears the pick and any open form.
export default function RolesCard({ cluster }: { cluster: string }) {
  const [open, setOpen] = useState(true);
  // The list is read only once the card has been opened (its body may be kept while closed).
  const [opened, setOpened] = useState(open);
  // The person open, and whether they were just added (the list doesn't have them yet). seq keys the panel.
  const [person, setPerson] = useState<{ individual: PersonSummary; isNew: boolean; seq: number } | null>(null);
  const [listVersion, setListVersion] = useState(0);

  // Change: back to the list, read again only if something changed while they were open (relist), keeping its
  // filters, search and place.
  const closed = (changed: boolean) => {
    if (relist(changed, 0).reread) setListVersion(v => v + 1);
    setPerson(null);
  };

  return (
    <CollapsibleCard
      title="Roles"
      open={open}
      onToggle={() => { setOpen(o => !o); setOpened(true); }}
      keepBody
    >
      {/* Kept while someone is open, so going back finds the same filters, search and place in the list. */}
      <RolesList cluster={cluster} hidden={Boolean(person)} active={opened} version={listVersion}
        onPick={(p, isNew) => setPerson(x => ({ individual: p.individual, isNew, seq: (x?.seq ?? 0) + 1 }))} />
      {person && (
        <AdminPersonPanel key={`${person.individual.id}:${person.seq}`} cluster={cluster} person={person} isNew={person.isNew}
          closeBy="change" onClose={closed} />
      )}
    </CollapsibleCard>
  );
}
