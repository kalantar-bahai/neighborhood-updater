import type { CSSProperties, ReactNode, Ref } from 'react';

interface Props {
  title: ReactNode;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
  // Closed hides the body instead of removing it, so what is in it keeps its state.
  keepBody?: boolean;
  // There is nothing to show, so no body even when open.
  noBody?: boolean;
  // Inside the card after the body, open or not.
  after?: ReactNode;
  style?: CSSProperties;
  headerStyle?: CSSProperties;
  titleStyle?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
}

// A card whose header opens and closes it. The caller holds the open state.
export default function CollapsibleCard({ title, open, onToggle, children, keepBody, noBody, after, style, headerStyle, titleStyle, ref }: Props) {
  return (
    <div className="card" style={style} ref={ref}>
      <div className="card-header" onClick={onToggle} style={{ cursor: 'pointer', userSelect: 'none', ...headerStyle }}>
        <span style={titleStyle}><span style={{ fontSize: 11, marginRight: 6 }}>{open ? '▼' : '▶'}</span>{title}</span>
      </div>
      {(keepBody || (open && !noBody)) && (
        <div className="card-body" style={keepBody ? { display: open ? undefined : 'none' } : undefined}>
          {children}
        </div>
      )}
      {after}
    </div>
  );
}
