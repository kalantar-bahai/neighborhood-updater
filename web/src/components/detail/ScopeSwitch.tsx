import { scopeSwitchLabel, type Scope } from '@/lib/parentScope';
import SwitchButtons from './SwitchButtons';

// The parent page's one switch (#189): this nucleus with its child neighbourhoods, or this one only. Nothing when
// there are no child neighbourhoods.
export default function ScopeSwitch({ count, scope, onChange }: { count: number; scope: Scope; onChange: (s: Scope) => void }) {
  const including = scopeSwitchLabel(count);
  if (!including) return null;
  return <SwitchButtons label="Show" value={scope} onChange={onChange} options={[['including', including], ['only', 'This neighbourhood only']]} />;
}
