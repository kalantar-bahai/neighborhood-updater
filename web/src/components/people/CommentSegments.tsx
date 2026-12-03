// SRP's comment, collapsed at the bottom of a page and read only. CommentSegments: a person's, for an Administrator or
// CSO (stage 2b), at the bottom of Edit details; text turned into items reads normally, text not converted is grey
// italics. CommentText: an activity's, whole (#263).
const SUMMARY: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: '#2d3748', cursor: 'pointer' };
const BODY: React.CSSProperties = { marginTop: 6, fontSize: 14, color: '#2d3748', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };

export function CommentSegments({ segments }: { segments: { text: string; definitionId: string | null }[] }) {
  return (
    <details>
      <summary style={SUMMARY}>Comment</summary>
      <div style={BODY}>
        {segments.map((s, i) => (
          <span key={i} style={s.definitionId === null ? { color: '#718096', fontStyle: 'italic' } : undefined}>{s.text}</span>
        ))}
      </div>
    </details>
  );
}

export function CommentText({ text }: { text: string }) {
  return (
    <details>
      <summary style={SUMMARY}>Comment</summary>
      <div style={BODY}>{text}</div>
    </details>
  );
}
