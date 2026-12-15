import { Button, PriorityTag, Select, StatusText } from './ui';
import { PRIORITY_OPTIONS, buildStatusOptions } from '../constants/triage';

export function QueueRow({
  bug,
  selected = false,
  suggestedPriority,
  onOpen,
  onSelectPriority,
  onSelectStatus,
  onAcceptSuggested,
  busy = false,
  showPriorityActions = true,
}) {
  const displayId = bug.external_issue_id || `#${bug.id}`;
  const aiPriority = suggestedPriority || bug.predicted_priority;
  const statusChoices = buildStatusOptions(bug.status);

  return (
    <div
      className={`queue-row ${selected ? 'selected' : ''}`}
      data-bug-id={bug.id}
    >
      <button
        type="button"
        className="queue-row-main"
        onClick={() => onOpen(bug.id)}
      >
        <div className="queue-row-top">
          <span className="queue-row-id">{displayId}</span>
          <span className="queue-row-title">{bug.title}</span>
        </div>
        <div className="queue-row-meta">
          <StatusText>{bug.status}</StatusText>
          {bug.priority ? (
            <PriorityTag priority={bug.priority} />
          ) : aiPriority ? (
            <PriorityTag priority={aiPriority} prefix="Suggested " />
          ) : (
            <PriorityTag priority={null} />
          )}
          <StatusText>
            {bug.is_seeded ? 'Seeded Firefox' : 'Submitted'}
          </StatusText>
        </div>
      </button>

      {showPriorityActions && (
        <div className="queue-row-actions">
          {onSelectStatus && (
            <Select
              size="sm"
              aria-label={`Change state for ${displayId}`}
              value={bug.status || 'Open'}
              disabled={busy}
              onChange={(e) => {
                if (e.target.value && e.target.value !== bug.status) {
                  onSelectStatus(bug, e.target.value);
                }
              }}
            >
              {statusChoices.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </Select>
          )}

          <Select
            size="sm"
            aria-label={`Set priority for ${displayId}`}
            value={bug.priority || ''}
            disabled={busy}
            onChange={(e) => {
              if (e.target.value) onSelectPriority?.(bug, e.target.value);
            }}
          >
            <option value="" disabled>
              Set priority
            </option>
            {PRIORITY_OPTIONS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </Select>

          {aiPriority && !bug.priority && (
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() => onAcceptSuggested?.(bug, aiPriority)}
            >
              Accept {aiPriority}
            </Button>
          )}

          {bug.priority && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onOpen(bug.id)}
            >
              Open
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
