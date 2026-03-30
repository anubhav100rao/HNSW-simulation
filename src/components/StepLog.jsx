import { useRef, useEffect } from 'react';
import { COLORS } from '../constants.js';

const FORMAT = (s) => {
  switch (s.type) {
    case 'separator':     return { text: s.text, cls: 'log-separator' };
    case 'insert_entry': return { text: `⊕ Node ${s.nodeId} inserted as entry point (L${s.level})`, cls: '' };
    case 'traverse':     return { text: `↓ Layer ${s.layer}: at node ${s.current}, traversing down`, cls: '' };
    case 'greedy_move':  return { text: `→ Layer ${s.layer}: greedy move ${s.from} → ${s.to}`, cls: '' };
    case 'search_layer': return { text: `◎ Layer ${s.layer}: searching from node ${s.current}`, cls: '' };
    case 'add_edge':     return { text: `── Layer ${s.layer}: edge ${s.from} ↔ ${s.to}`, cls: 'log-edge' };
    case 'search_enter_layer': return { text: `▸ Search L${s.layer}: enter at node ${s.current}`, cls: '' };
    case 'search_move':  return { text: `→ Search L${s.layer}: ${s.from} → ${s.to} (closer)`, cls: '' };
    case 'search_visit': return { text: `  Visit node ${s.nodeId} (d=${s.dist.toFixed(1)})`, cls: '' };
    case 'search_result':return { text: `✓ Result: [${s.results.map((r) => `${r.id}(${r.dist.toFixed(1)})`).join(', ')}]`, cls: 'log-result' };
    default:             return { text: JSON.stringify(s), cls: '' };
  }
};

/**
 * Scrollable log of all HNSW insert/search operations.
 */
export default function StepLog({ steps }) {
  const ref = useRef(null);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [steps]);

  return (
    <div ref={ref} className="op-log">
      {steps.length === 0 && (
        <div className="op-log-empty">No operations yet. Click the canvas to insert nodes.</div>
      )}
      {steps.map((s, i) => {
        const { text, cls } = FORMAT(s);
        let color;
        if (cls === 'log-result') color = COLORS.accent;
        else if (cls === 'log-edge') color = COLORS.blue;
        else if (cls === 'log-separator') color = '#334155';
        else color = COLORS.textDim;

        return (
          <div key={i} style={{ color }}>
            {text}
          </div>
        );
      })}
    </div>
  );
}
