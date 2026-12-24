// Beside someone kept on an activity here only who has the same name and role as someone SRP lists on it (#568,
// cluster-notebook #616): grey like the Archived tag. Both stay listed; nothing is merged from the roster.
const WHY = 'Same name and role as someone SRP lists on this activity';
export function PossibleMatchTag() {
  return (
    <span title={WHY}
      style={{ marginLeft: 6, fontSize: 11, color: '#4a5568', background: '#edf2f7', borderRadius: 8, padding: '1px 6px', whiteSpace: 'nowrap' }}>
      Possible match
    </span>
  );
}
