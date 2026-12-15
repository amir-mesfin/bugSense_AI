import { PriorityTag, StatusText } from './ui';

export function DuplicatePair({
  source,
  candidate,
  similarityScore,
}) {
  const pct = Math.round((similarityScore || 0) * 100);

  return (
    <div className="dup-pair">
      <div className="dup-pane">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)' }}>
            {source.externalId || `#${source.id}`}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <StatusText>{source.status}</StatusText>
            <PriorityTag priority={source.priority} />
          </div>
        </div>
        <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text)' }}>
          {source.title}
        </h2>
        <p className="dup-pane-desc">
          {source.description || 'No description provided.'}
        </p>
      </div>

      <div className="dup-center">
        <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Similarity</span>
        <span className="dup-score">{pct}%</span>
        <span style={{ fontSize: '12px', color: 'var(--muted)' }}>Possible duplicate</span>
      </div>

      <div className="dup-pane">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: '12px', color: 'var(--muted)' }}>
            {candidate.externalId || `#${candidate.id}`}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <StatusText>{candidate.status}</StatusText>
            <PriorityTag priority={candidate.priority} />
          </div>
        </div>
        <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text)' }}>
          {candidate.title}
        </h2>
        <p className="dup-pane-desc">
          {candidate.description || 'No description provided.'}
        </p>
      </div>
    </div>
  );
}
