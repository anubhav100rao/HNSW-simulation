import { useRef, useEffect } from 'react';
import { COLORS } from '../constants.js';

// ── Layer badge ───────────────────────────────────────────────────────────────
function LayerBadge({ layer }) {
  const color = COLORS.layers[layer] ?? 'var(--color-text-dim)';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 9,
        fontWeight: 700,
        color,
        border: `1px solid ${color}55`,
        background: `${color}14`,
        borderRadius: 4,
        padding: '0 5px',
        height: 16,
        letterSpacing: '0.04em',
        flexShrink: 0,
      }}
    >
      L{layer}
    </span>
  );
}

// ── Node chip ─────────────────────────────────────────────────────────────────
function NodeChip({ id, color = 'var(--color-text)' }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        fontSize: 10,
        fontWeight: 600,
        color,
        background: `${color}18`,
        borderRadius: 4,
        padding: '0 5px',
        height: 16,
        flexShrink: 0,
      }}
    >
      #{id}
    </span>
  );
}

// ── Icon ──────────────────────────────────────────────────────────────────────
function Icon({ emoji, color }) {
  return (
    <span
      style={{
        fontSize: 12,
        lineHeight: 1,
        color,
        flexShrink: 0,
        width: 16,
        textAlign: 'center',
      }}
    >
      {emoji}
    </span>
  );
}

// ── Arrow between nodes ───────────────────────────────────────────────────────
function Arrow({ bidirectional = false }) {
  return (
    <span style={{ color: '#475569', fontSize: 10 }}>
      {bidirectional ? '↔' : '→'}
    </span>
  );
}

// ── Separator row (marks a new operation group) ───────────────────────────────
function SeparatorRow({ text }) {
  const isSearch = text.toLowerCase().includes('search');
  const color = isSearch ? COLORS.search : COLORS.accent;
  return (
    <div className="log-separator-row">
      <div className="log-separator-line" style={{ background: `${color}30` }} />
      <span
        className="log-separator-text"
        style={{ color, border: `1px solid ${color}40`, background: `${color}10` }}
      >
        {isSearch ? '◎' : '⊕'} {text.replace(/^──\s*/, '').replace(/\s*──$/, '')}
      </span>
      <div className="log-separator-line" style={{ background: `${color}30` }} />
    </div>
  );
}

// ── Individual step renderers ─────────────────────────────────────────────────
function StepRow({ step }) {
  const { type } = step;

  switch (type) {
    case 'insert_entry':
      return (
        <div className="log-row">
          <Icon emoji="⊕" color={COLORS.accent} />
          <span className="log-text" style={{ color: COLORS.accent }}>
            Entry point
          </span>
          <NodeChip id={step.nodeId} color={COLORS.accent} />
          <LayerBadge layer={step.level} />
        </div>
      );

    case 'traverse':
      return (
        <div className="log-row log-row-indent">
          <Icon emoji="↓" color={'var(--color-text-dim)'} />
          <LayerBadge layer={step.layer} />
          <span className="log-text">Traverse from</span>
          <NodeChip id={step.current} color={'var(--color-text)'} />
        </div>
      );

    case 'greedy_move':
      return (
        <div className="log-row log-row-indent log-row-indent2">
          <Icon emoji="⤳" color={COLORS.orange} />
          <LayerBadge layer={step.layer} />
          <span className="log-text">Greedy</span>
          <NodeChip id={step.from} color={'var(--color-text-dim)'} />
          <Arrow />
          <NodeChip id={step.to} color={COLORS.orange} />
        </div>
      );

    case 'search_layer':
      return (
        <div className="log-row log-row-indent">
          <Icon emoji="◎" color={'var(--color-text-dim)'} />
          <LayerBadge layer={step.layer} />
          <span className="log-text">Search from</span>
          <NodeChip id={step.current} color={'var(--color-text)'} />
        </div>
      );

    case 'add_edge':
      return (
        <div className="log-row log-row-indent log-row-indent2">
          <Icon emoji="╌" color={COLORS.blue} />
          <LayerBadge layer={step.layer} />
          <span className="log-text" style={{ color: COLORS.blue }}>
            Edge
          </span>
          <NodeChip id={step.from} color={COLORS.blue} />
          <Arrow bidirectional />
          <NodeChip id={step.to} color={COLORS.blue} />
        </div>
      );

    case 'search_enter_layer':
      return (
        <div className="log-row log-row-indent">
          <Icon emoji="▸" color={COLORS.search} />
          <LayerBadge layer={step.layer} />
          <span className="log-text">Enter at</span>
          <NodeChip id={step.current} color={'var(--color-text)'} />
        </div>
      );

    case 'search_move':
      return (
        <div className="log-row log-row-indent log-row-indent2">
          <Icon emoji="→" color={COLORS.search} />
          <LayerBadge layer={step.layer} />
          <span className="log-text" style={{ color: COLORS.search }}>
            Closer
          </span>
          <NodeChip id={step.from} color={'var(--color-text-dim)'} />
          <Arrow />
          <NodeChip id={step.to} color={'var(--color-text-dim)'} />
        </div>
      );

    case 'search_visit':
      return (
        <div className="log-row log-row-indent log-row-indent2">
          <Icon emoji="·" color={'var(--color-text-dim)'} />
          <span className="log-text">Visit</span>
          <NodeChip id={step.nodeId} color={'var(--color-text-dim)'} />
          <span className="log-dist">d={step.dist.toFixed(1)}</span>
        </div>
      );

    case 'search_result':
      return (
        <div className="log-result-row">
          <span className="log-result-icon">✓</span>
          <div className="log-result-chips">
            {step.results.map((r) => (
              <span key={r.id} className="log-result-chip">
                <span className="log-result-chip-id">#{r.id}</span>
                <span className="log-result-chip-dist">{r.dist.toFixed(1)}</span>
              </span>
            ))}
          </div>
        </div>
      );

    default:
      return (
        <div className="log-row">
          <Icon emoji="?" color={'var(--color-text-dim)'} />
          <span className="log-text">{JSON.stringify(step)}</span>
        </div>
      );
  }
}

// ── Main StepLog ──────────────────────────────────────────────────────────────
export default function StepLog({ steps }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [steps]);

  return (
    <div ref={ref} className="op-log">
      {steps.length === 0 && (
        <div className="op-log-empty">
          <span className="op-log-empty-icon">◈</span>
          <span>No operations yet — click the canvas to insert nodes.</span>
        </div>
      )}
      {steps.map((s, i) =>
        s.type === 'separator' ? (
          <SeparatorRow key={i} text={s.text} />
        ) : (
          <StepRow key={i} step={s} />
        )
      )}
    </div>
  );
}
