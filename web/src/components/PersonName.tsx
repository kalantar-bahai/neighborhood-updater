import { PersonSrpDot } from './SrpBadge';
import { ArchivedTag } from './ArchivedTag';

// A person's name as every list and header shows it (#371, owner: the same dot everywhere): the name, the SRP dot
// (green: in SRP, red: not linked), and the Archived tag when archived. Screens add only what is theirs after it.
export function PersonName({ name, inSrp, archived = false }: { name: string; inSrp: boolean; archived?: boolean }) {
  return <>{name}<PersonSrpDot inSrp={inSrp} />{archived && <ArchivedTag />}</>;
}
