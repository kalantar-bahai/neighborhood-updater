// SRP's comment for an Administrator or CSO (stage 2b), collapsed at the bottom of Edit details. Text turned into items
// reads normally; text not converted is grey italics. Read only.
export function CommentSegments({ segments }: { segments: { text: string; definitionId: string | null }[] }) {
  return (
    <details>
      <summary style={{ fontSize: 13, fontWeight: 600, color: '#2d3748', cursor: 'pointer' }}>Comment</summary>
      <div style={{ marginTop: 6, fontSize: 14, color: '#2d3748', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
        {segments.map((s, i) => (
          <span key={i} style={s.definitionId === null ? { color: '#718096', fontStyle: 'italic' } : undefined}>{s.text}</span>
        ))}
      </div>
    </details>
  );
}
