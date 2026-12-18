import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/ui';

export function HowItWorksPage({ queueCount, onGoToQueue, onGoToNewReport }) {
  return (
    <div>
      <PageHeader
        title="How it works"
        summary="BugSense turns incoming bug reports into one continuous review loop."
        primaryAction={
          <Button
            variant="primary"
            onClick={queueCount > 0 ? onGoToQueue : onGoToNewReport}
          >
            {queueCount > 0 ? 'Review queue' : 'New report'}
          </Button>
        }
      />

      {/* Simple diagram of the loop */}
      <section
        aria-label="Review loop diagram"
        style={{
          padding: '20px 0 24px',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div className="loop-desktop">
          <svg
            viewBox="0 0 860 176"
            width="100%"
            role="img"
            aria-label="Loop diagram: Report comes in, reviewer sets priority, reviewer checks duplicates, report is done, next report."
            style={{ maxWidth: '860px', display: 'block' }}
          >
            <defs>
              <marker
                id="loop-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--muted)" />
              </marker>
            </defs>

            {[
              { x: 4, label: '1. Report comes in', sub: 'New report or queue' },
              { x: 222, label: '2. Set priority', sub: 'Accept AI or choose P1–P4' },
              { x: 440, label: '3. Check duplicates', sub: 'Merge or not a duplicate' },
              { x: 658, label: '4. Report is done', sub: 'Auto-advance to next' },
            ].map((step) => (
              <g key={step.label}>
                <rect
                  x={step.x}
                  y="16"
                  width="194"
                  height="76"
                  rx="8"
                  fill="var(--panel)"
                  stroke="var(--line)"
                  strokeWidth="1"
                />
                <text
                  x={step.x + 16}
                  y="46"
                  fill="var(--text)"
                  fontSize="14"
                  fontWeight="600"
                  fontFamily="var(--font-sans)"
                >
                  {step.label}
                </text>
                <text
                  x={step.x + 16}
                  y="68"
                  fill="var(--muted)"
                  fontSize="12"
                  fontFamily="var(--font-sans)"
                >
                  {step.sub}
                </text>
              </g>
            ))}

            <line
              x1="198"
              y1="54"
              x2="220"
              y2="54"
              stroke="var(--muted)"
              strokeWidth="1.5"
              markerEnd="url(#loop-arrow)"
            />
            <line
              x1="416"
              y1="54"
              x2="438"
              y2="54"
              stroke="var(--muted)"
              strokeWidth="1.5"
              markerEnd="url(#loop-arrow)"
            />
            <line
              x1="634"
              y1="54"
              x2="656"
              y2="54"
              stroke="var(--muted)"
              strokeWidth="1.5"
              markerEnd="url(#loop-arrow)"
            />

            <path
              d="M 755 92 L 755 138 L 101 138 L 101 95"
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.5"
              strokeDasharray="4 4"
              markerEnd="url(#loop-arrow)"
            />
            <rect x="370" y="126" width="120" height="24" fill="var(--bg)" />
            <text
              x="430"
              y="142"
              textAnchor="middle"
              fill="var(--muted)"
              fontSize="12"
              fontFamily="var(--font-sans)"
            >
              Next report
            </text>
          </svg>
        </div>

        <div className="loop-mobile">
          {[
            { label: '1. Report comes in', sub: 'New report or queue' },
            { label: '2. Set priority', sub: 'Accept AI or choose P1–P4' },
            { label: '3. Check duplicates', sub: 'Merge or not a duplicate' },
            { label: '4. Report is done', sub: 'Next report' },
          ].map((step) => (
            <div key={step.label} className="loop-mobile-step">
              <span style={{ fontSize: '14px', fontWeight: 600 }}>{step.label}</span>
              <span style={{ fontSize: '12px', color: 'var(--muted)' }}>{step.sub}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Plain-language breakdown */}
      <section
        style={{
          padding: '24px 0',
          borderBottom: '1px solid var(--line)',
          maxWidth: '640px',
        }}
      >
        <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>
          Priority suggestions
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--muted)', lineHeight: 1.6 }}>
          When a report arrives, BugSense strips repetitive browser user-agent headers, scores the title and description with a TF-IDF and logistic regression model trained on 10,120 Firefox reports, and suggests P1 through P5. The suggestion never overwrites the human priority until you accept or change it.
        </p>
      </section>

      <section
        style={{
          padding: '24px 0',
          borderBottom: '1px solid var(--line)',
          maxWidth: '640px',
        }}
      >
        <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>
          Possible duplicates
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--muted)', lineHeight: 1.6 }}>
          A second TF-IDF index compares each new report against all stored reports using cosine similarity and saves up to five matches above 8%. Every match stays pending until a reviewer chooses Merge or Not a duplicate.
        </p>
      </section>

      <section style={{ padding: '24px 0', maxWidth: '640px' }}>
        <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px' }}>
          Keyboard navigation
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--muted)', lineHeight: 1.6 }}>
          In any report list, press J or K to move selection, Enter to accept the suggested priority or open the report, keys 1 through 4 to set P1 through P4 directly, and D to jump to possible duplicates for the selected report.
        </p>
      </section>
    </div>
  );
}
