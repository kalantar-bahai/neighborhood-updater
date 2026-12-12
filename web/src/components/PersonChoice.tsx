import type { AgeCategory } from '@/lib/clusterNotebook';
import { personChoiceLines } from '@/lib/personChoice';
import { PersonName } from './PersonName';

// A person in a picker list (#201): "Ada Example ● (Adult)" and, under it, the address or the current place. On a
// phone the second line is cut short with "…", never wrapped. `note` follows the name (e.g. "(hidden here)"). The name is
// PersonName (#371), so the SRP dot is the same as in every list; inSrp is required so no picker leaves it out.
export default function PersonChoice({ name, inSrp, ageCategory, address, place, note, second: secondOverride }: {
  name: string; inSrp: boolean; ageCategory: AgeCategory | null; address: string | null; place: string | null;
  note?: string; second?: string | null;
}) {
  const { age, second } = personChoiceLines({ name, ageCategory, address, place });
  const line2 = secondOverride ?? second;
  return (
    <span style={{ display: 'block', minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 14, color: '#2d3748' }}><PersonName name={name} inSrp={inSrp} />{age && ` (${age})`}{note && <span style={{ color: '#718096' }}> {note}</span>}</span>
      {line2 && <span style={{ display: 'block', fontSize: 12, color: '#718096', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{line2}</span>}
    </span>
  );
}

// What a person search result may carry for the picker's two lines; ageCategory and address only once the server
// sends them (cluster-notebook, #201 follow-up), else the place shows as before.
// inSrp is always sent by the cluster search (PersonSummary), for the dot (#371).
export type ChoiceFields = { place?: string | null; ageCategory?: AgeCategory | null; address?: string | null; inSrp: boolean };
