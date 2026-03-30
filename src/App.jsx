import { useState, useCallback, useMemo } from 'react';
import { createHNSW, insertNode, searchNN } from './hnsw.js';
import { COLORS, CANVAS_W, CANVAS_H } from './constants.js';
import LayerView from './components/LayerView.jsx';
import StepLog from './components/StepLog.jsx';
import { useTheme } from './hooks/useTheme.js';

const THEMES = [
  { value: 'dark',   icon: '🌙', label: 'Dark' },
  { value: 'light',  icon: '☀️', label: 'Light' },
];

function ThemeToggle({ preference, setPreference }) {
  return (
    <div className="theme-toggle" role="group" aria-label="Color theme">
      {THEMES.map(({ value, icon, label }) => (
        <button
          key={value}
          className={`theme-btn ${preference === value ? 'theme-btn-active' : ''}`}
          onClick={() => setPreference(value)}
          title={`${label} theme`}
          aria-pressed={preference === value}
        >
          <span className="theme-btn-icon">{icon}</span>
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Deep-clones a graph structure so mutations inside HNSW functions
 * don't affect React's existing state reference.
 */
function cloneGraph(graph) {
  const cloned = {
    ...graph,
    nodes: [...graph.nodes],
    layers: graph.layers.map((l) => [...l]),
    edges: graph.edges.map((m) => {
      const nm = new Map();
      m.forEach((v, k) => nm.set(k, [...v]));
      return nm;
    }),
  };
  return cloned;
}

export default function App() {
  const [preference, setPreference] = useTheme();
  const [graph, setGraph] = useState(createHNSW);
  const [mode, setMode] = useState('insert'); // 'insert' | 'search'
  const [allSteps, setAllSteps] = useState([]);
  const [activeLayer, setActiveLayer] = useState(null);
  const [highlightEdges, setHighlightEdges] = useState([]);
  const [highlightNodes, setHighlightNodes] = useState([]);
  const [searchTarget, setSearchTarget] = useState(null);
  const [searchResults, setSearchResults] = useState([]);
  const [k, setK] = useState(3);
  const [info, setInfo] = useState(null);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleCanvasClick = useCallback(
    (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      const scaleY = CANVAS_H / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      if (mode === 'insert') {
        const newGraph = cloneGraph(graph);
        const { graph: updated, steps, node } = insertNode(newGraph, { x, y });
        setGraph(updated);
        setAllSteps((prev) => [
          ...prev,
          { type: 'separator', text: `── Insert node ${node.id} (level=${node.level}) ──` },
          ...steps,
        ]);
        setHighlightNodes([node.id]);
        setHighlightEdges(
          steps
            .filter((s) => s.type === 'add_edge')
            .map((s) => ({ from: s.from, to: s.to }))
        );
        setSearchTarget(null);
        setSearchResults([]);
        setInfo(`Inserted node ${node.id} at level ${node.level}`);
        setTimeout(() => {
          setHighlightEdges([]);
          setHighlightNodes([]);
        }, 1500);
      } else {
        const query = { x, y };
        setSearchTarget(query);
        const { results, steps } = searchNN(graph, query, k);
        setSearchResults(results);
        setAllSteps((prev) => [
          ...prev,
          { type: 'separator', text: `── Search k=${k} ──` },
          ...steps,
        ]);
        setHighlightNodes(results.map((r) => r.id));
        setInfo(`Found ${results.length} nearest neighbor(s)`);
      }
    },
    [graph, mode, k]
  );

  const reset = () => {
    setGraph(createHNSW());
    setAllSteps([]);
    setHighlightEdges([]);
    setHighlightNodes([]);
    setSearchTarget(null);
    setSearchResults([]);
    setActiveLayer(null);
    setInfo(null);
  };

  const randomInsert = () => {
    const pts = Array.from({ length: 15 }, () => ({
      x: 40 + Math.random() * (CANVAS_W - 80),
      y: 40 + Math.random() * (CANVAS_H - 80),
    }));
    let g = cloneGraph(graph);
    const allNewSteps = [];
    pts.forEach((p) => {
      const { graph: updated, steps, node } = insertNode(g, p);
      g = updated;
      allNewSteps.push(
        { type: 'separator', text: `── Insert node ${node.id} (L${node.level}) ──` },
        ...steps
      );
    });
    setGraph(g);
    setAllSteps((prev) => [...prev, ...allNewSteps]);
    setInfo('Inserted 15 random nodes');
  };

  // ── Derived data ───────────────────────────────────────────────────────────

  const stats = useMemo(() => {
    const layerCounts = graph.layers.map((l) => l.length);
    const edgeCounts = graph.edges.map((e) => {
      let c = 0;
      e.forEach((v) => (c += v.length));
      return c / 2;
    });
    return { layerCounts, edgeCounts };
  }, [graph]);

  const cursorStyle = mode === 'insert' ? 'crosshair' : 'cell';

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="app">
      {/* ── Header ── */}
      <header className="header">
        <div className="header-main">
          <div>
            <div className="header-row">
              <h1>
                <span className="accent">HNSW</span> Simulator
              </h1>
              <span className="header-subtitle">Hierarchical Navigable Small World</span>
            </div>
            <p>
              Click the canvas to <strong>insert</strong> nodes or <strong>search</strong> for
              nearest neighbors. Each node is assigned a random layer level — higher layers act
              as express lanes for fast approximate search.
            </p>
          </div>
          <div className="header-actions">
            <a
              href="https://github.com/anubhav100rao/HNSW-simulation"
              target="_blank"
              rel="noopener noreferrer"
              className="github-link"
              title="See Source Code"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
              <span>Source Code</span>
            </a>
            <ThemeToggle preference={preference} setPreference={setPreference} />
          </div>
        </div>
      </header>

      <div className="main-grid">
        {/* ── Left: Canvas column ── */}
        <div>
          {/* Toolbar */}
          <div className="toolbar" role="toolbar" aria-label="Simulator controls">
            <button
              id="btn-mode-insert"
              className={`btn ${mode === 'insert' ? 'btn-insert' : ''}`}
              onClick={() => setMode('insert')}
              aria-pressed={mode === 'insert'}
            >
              ⊕ Insert
            </button>
            <button
              id="btn-mode-search"
              className={`btn ${mode === 'search' ? 'btn-search' : ''}`}
              onClick={() => setMode('search')}
              aria-pressed={mode === 'search'}
            >
              ◎ Search
            </button>

            {mode === 'search' && (
              <label className="k-label" htmlFor="k-input">
                k=
                <input
                  id="k-input"
                  type="number"
                  min={1}
                  max={10}
                  value={k}
                  onChange={(e) => setK(Math.max(1, +e.target.value))}
                  className="k-input"
                />
              </label>
            )}

            <div className="toolbar-spacer" />

            <button id="btn-random" className="btn" onClick={randomInsert}>
              +15 random
            </button>
            <button id="btn-reset" className="btn" onClick={reset}>
              Reset
            </button>
          </div>

          {/* SVG Canvas */}
          <div
            className="canvas-wrapper"
            style={{ cursor: cursorStyle }}
            role="application"
            aria-label="HNSW graph canvas"
          >
            <svg
              viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
              width="100%"
              onClick={handleCanvasClick}
            >
              <defs>
                <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path
                    d="M 40 0 L 0 0 0 40"
                    fill="none"
                    style={{ stroke: 'var(--color-border)' }}
                    strokeWidth="0.5"
                  />
                </pattern>
              </defs>
              <rect width={CANVAS_W} height={CANVAS_H} fill="url(#grid)" />

              {[0, 1, 2, 3, 4].map((l) => (
                <LayerView
                  key={l}
                  graph={graph}
                  layerIdx={l}
                  highlightEdges={highlightEdges}
                  highlightNodes={highlightNodes}
                  searchTarget={mode === 'search' ? searchTarget : null}
                  activeLayer={activeLayer}
                />
              ))}
            </svg>
          </div>

          {/* Info bar */}
          <div className="info-bar" role="status">
            {info}
          </div>

          {/* Layer filter */}
          <div className="layer-filter" role="group" aria-label="Layer filter">
            <span className="layer-filter-label">Layer:</span>
            <button
              id="layer-filter-all"
              className={`btn-sm ${activeLayer === null ? 'active-all' : ''}`}
              onClick={() => setActiveLayer(null)}
            >
              All
            </button>
            {[0, 1, 2, 3, 4].map((l) => {
              const isActive = activeLayer === l;
              return (
                <button
                  key={l}
                  id={`layer-filter-${l}`}
                  className="btn-sm"
                  onClick={() => setActiveLayer(isActive ? null : l)}
                  style={{
                    borderColor: isActive ? COLORS.layers[l] : 'var(--color-border)',
                    background: isActive ? COLORS.layers[l] + '22' : 'transparent',
                    color: isActive ? COLORS.layers[l] : 'var(--color-text-dim)',
                  }}
                >
                  L{l} ({stats.layerCounts[l]})
                </button>
              );
            })}
          </div>

          {/* How it Works — placed here so it's always visible without scrolling */}
          <section className="panel how-it-works how-it-works-row" aria-label="Algorithm explanation" style={{ marginTop: 12 }}>
            <div className="how-it-works-item">
              <span className="how-it-works-label" style={{ color: COLORS.accent }}>⊕ Insert</span>
              <p>Each node gets a random level ℓ (exponential decay). It&apos;s linked at layers 0…ℓ to its M nearest neighbors.</p>
            </div>
            <div className="how-it-works-divider" />
            <div className="how-it-works-item">
              <span className="how-it-works-label" style={{ color: COLORS.search }}>◎ Search</span>
              <p>Start at the entry point on the top layer. Greedily descend through layers to the closest neighbor. At layer 0, expand to find k-NN.</p>
            </div>
            <div className="how-it-works-divider" />
            <div className="how-it-works-item">
              <span className="how-it-works-label" style={{ color: COLORS.orange }}>⚡ Complexity</span>
              <p>O(log n) average search — upper layers act as express lanes that skip large distances.</p>
            </div>
          </section>
        </div>

        {/* ── Right: Stats panel column ── */}
        <aside className="right-panel">
          {/* Graph Stats */}
          <section className="panel" aria-label="Graph statistics">
            <h2 className="panel-title">Graph Stats</h2>
            <div className="stats-grid">
              <div className="stat-cell">
                <div className="stat-value" style={{ color: COLORS.accent }}>
                  {graph.nodes.length}
                </div>
                <div className="stat-label">nodes</div>
              </div>
              <div className="stat-cell">
                <div className="stat-value" style={{ color: COLORS.blue }}>
                  {graph.maxLevel}
                </div>
                <div className="stat-label">max level</div>
              </div>
              <div className="stat-cell">
                <div className="stat-value" style={{ color: COLORS.orange }}>
                  M={graph.M}
                </div>
                <div className="stat-label">max edges</div>
              </div>
              <div className="stat-cell">
                <div className="stat-value" style={{ color: COLORS.purple }}>
                  {graph.entryPoint ?? '–'}
                </div>
                <div className="stat-label">entry pt</div>
              </div>
            </div>

            {/* Layer breakdown bars */}
            <div className="layer-bars">
              {[4, 3, 2, 1, 0].map((l) => {
                const pct = graph.nodes.length
                  ? (stats.layerCounts[l] / graph.nodes.length) * 100
                  : 0;
                return (
                  <div key={l} className="layer-bar-row">
                    <span
                      className="layer-bar-label"
                      style={{ color: COLORS.layers[l] }}
                    >
                      L{l}
                    </span>
                    <div className="layer-bar-track">
                      <div
                        className="layer-bar-fill"
                        style={{
                          width: `${pct}%`,
                          background: COLORS.layers[l],
                        }}
                      />
                    </div>
                    <span className="layer-bar-count">{stats.layerCounts[l]}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Search Results */}
          {searchResults.length > 0 && (
            <section className="panel" aria-label="Search results">
              <h2 className="panel-title" style={{ color: COLORS.search }}>
                Search Results (k={k})
              </h2>
              {searchResults.map((r, i) => (
                <div key={i} className="search-result-row">
                  <span style={{ color: 'var(--color-text)' }}>Node {r.id}</span>
                  <span style={{ color: 'var(--color-text-dim)' }}>d={r.dist.toFixed(2)}</span>
                </div>
              ))}
            </section>
          )}

          {/* Operation Log */}
          <section className="panel" style={{ flex: 1, minHeight: 180 }} aria-label="Operation log">
            <h2 className="panel-title">Operation Log</h2>
            <StepLog steps={allSteps} />
          </section>


        </aside>
      </div>
    </div>
  );
}
