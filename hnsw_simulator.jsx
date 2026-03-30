import { useState, useCallback, useRef, useEffect, useMemo } from "react";

// ─── HNSW Core Logic ────────────────────────────────────────────────────────
const euclidean = (a, b) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);

function randomLevel(mL) {
  let level = 0;
  while (Math.random() < mL && level < 4) level++;
  return level;
}

function createHNSW() {
  return {
    nodes: [],
    layers: [[], [], [], [], []],
    edges: [new Map(), new Map(), new Map(), new Map(), new Map()],
    maxLevel: 0,
    entryPoint: null,
    M: 4,
    mL: 0.35,
  };
}

function getNeighbors(graph, nodeId, layer) {
  return graph.edges[layer].get(nodeId) || [];
}

function addEdge(graph, a, b, layer) {
  if (!graph.edges[layer].has(a)) graph.edges[layer].set(a, []);
  if (!graph.edges[layer].has(b)) graph.edges[layer].set(b, []);
  const aN = graph.edges[layer].get(a);
  const bN = graph.edges[layer].get(b);
  if (!aN.includes(b)) aN.push(b);
  if (!bN.includes(a)) bN.push(a);
}

function pruneEdges(graph, nodeId, layer, M) {
  const neighbors = graph.edges[layer].get(nodeId) || [];
  if (neighbors.length <= M) return;
  const node = graph.nodes[nodeId];
  neighbors.sort((a, b) => euclidean(node, graph.nodes[a]) - euclidean(node, graph.nodes[b]));
  const removed = neighbors.splice(M);
  removed.forEach((r) => {
    const rN = graph.edges[layer].get(r);
    if (rN) {
      const idx = rN.indexOf(nodeId);
      if (idx !== -1) rN.splice(idx, 1);
    }
  });
}

function insertNode(graph, point) {
  const id = graph.nodes.length;
  const level = randomLevel(graph.mL);
  const node = { ...point, id, level };
  graph.nodes.push(node);

  const steps = [];

  for (let l = level; l >= 0; l--) {
    graph.layers[l].push(id);
  }

  if (graph.entryPoint === null) {
    graph.entryPoint = id;
    graph.maxLevel = level;
    steps.push({ type: "insert_entry", nodeId: id, level });
    return { graph, steps, node };
  }

  let ep = graph.entryPoint;

  // Traverse from top to node's level
  for (let l = graph.maxLevel; l > level; l--) {
    steps.push({ type: "traverse", layer: l, current: ep, target: id });
    let changed = true;
    while (changed) {
      changed = false;
      const neighbors = getNeighbors(graph, ep, l);
      for (const n of neighbors) {
        if (euclidean(graph.nodes[n], node) < euclidean(graph.nodes[ep], node)) {
          ep = n;
          changed = true;
          steps.push({ type: "greedy_move", layer: l, from: ep, to: n, target: id });
        }
      }
    }
  }

  // Insert at each layer from level down to 0
  for (let l = Math.min(level, graph.maxLevel); l >= 0; l--) {
    steps.push({ type: "search_layer", layer: l, current: ep, target: id });

    // Find closest nodes in this layer
    const candidates = graph.layers[l].filter((n) => n !== id);
    candidates.sort((a, b) => euclidean(graph.nodes[a], node) - euclidean(graph.nodes[b], node));

    const closest = candidates.slice(0, graph.M);
    for (const c of closest) {
      addEdge(graph, id, c, l);
      steps.push({ type: "add_edge", layer: l, from: id, to: c });
    }

    // Prune
    for (const c of closest) {
      pruneEdges(graph, c, l, graph.M * 2);
    }

    if (closest.length > 0) ep = closest[0];
  }

  if (level > graph.maxLevel) {
    graph.maxLevel = level;
    graph.entryPoint = id;
  }

  return { graph, steps, node };
}

function searchNN(graph, query, k = 1) {
  if (!graph.nodes.length) return { results: [], steps: [] };
  const steps = [];
  let ep = graph.entryPoint;

  for (let l = graph.maxLevel; l >= 1; l--) {
    steps.push({ type: "search_enter_layer", layer: l, current: ep });
    let changed = true;
    while (changed) {
      changed = false;
      const neighbors = getNeighbors(graph, ep, l);
      for (const n of neighbors) {
        if (euclidean(graph.nodes[n], query) < euclidean(graph.nodes[ep], query)) {
          steps.push({ type: "search_move", layer: l, from: ep, to: n });
          ep = n;
          changed = true;
        }
      }
    }
  }

  // Layer 0: collect k nearest
  steps.push({ type: "search_enter_layer", layer: 0, current: ep });
  const visited = new Set([ep]);
  const candidates = [{ id: ep, dist: euclidean(graph.nodes[ep], query) }];
  const results = [...candidates];
  let ptr = 0;

  while (ptr < candidates.length) {
    const curr = candidates[ptr++];
    const neighbors = getNeighbors(graph, curr.id, 0);
    for (const n of neighbors) {
      if (visited.has(n)) continue;
      visited.add(n);
      const dist = euclidean(graph.nodes[n], query);
      steps.push({ type: "search_visit", layer: 0, nodeId: n, dist });
      candidates.push({ id: n, dist });
      results.push({ id: n, dist });
    }
  }

  results.sort((a, b) => a.dist - b.dist);
  const topK = results.slice(0, k);
  steps.push({ type: "search_result", results: topK });
  return { results: topK, steps };
}

// ─── Color Palette ──────────────────────────────────────────────────────────
const COLORS = {
  bg: "#0a0e17",
  panel: "#111827",
  panelBorder: "#1e293b",
  text: "#e2e8f0",
  textDim: "#64748b",
  accent: "#06d6a0",
  accentDim: "#06d6a040",
  search: "#f72585",
  searchDim: "#f7258540",
  orange: "#fb8500",
  blue: "#4cc9f0",
  purple: "#7b2ff7",
  yellow: "#ffd60a",
  layers: ["#06d6a0", "#4cc9f0", "#fb8500", "#f72585", "#7b2ff7"],
  edgeDefault: "#1e293b",
};

// ─── Components ─────────────────────────────────────────────────────────────
const CANVAS_W = 600;
const CANVAS_H = 400;

function LayerView({ graph, layerIdx, highlightEdges, highlightNodes, searchTarget, activeLayer }) {
  const isActive = activeLayer === layerIdx;
  const layerColor = COLORS.layers[layerIdx];
  const nodeIds = graph.layers[layerIdx];
  const edges = graph.edges[layerIdx];
  const opacity = activeLayer === null || isActive ? 1 : 0.2;

  const renderedEdges = [];
  const visited = new Set();
  edges.forEach((neighbors, nodeId) => {
    neighbors.forEach((nId) => {
      const key = `${Math.min(nodeId, nId)}-${Math.max(nodeId, nId)}`;
      if (visited.has(key)) return;
      visited.add(key);
      const a = graph.nodes[nodeId];
      const b = graph.nodes[nId];
      if (!a || !b) return;
      const isHighlighted =
        highlightEdges &&
        highlightEdges.some(
          (e) =>
            (e.from === nodeId && e.to === nId) || (e.from === nId && e.to === nodeId)
        );
      renderedEdges.push(
        <line
          key={key}
          x1={a.x}
          y1={a.y}
          x2={b.x}
          y2={b.y}
          stroke={isHighlighted ? COLORS.yellow : layerColor}
          strokeWidth={isHighlighted ? 2.5 : 1}
          strokeOpacity={isHighlighted ? 0.95 : 0.25}
        />
      );
    });
  });

  return (
    <g opacity={opacity} style={{ transition: "opacity 0.3s" }}>
      {renderedEdges}
      {nodeIds.map((nId) => {
        const node = graph.nodes[nId];
        if (!node) return null;
        const isHL = highlightNodes && highlightNodes.includes(nId);
        const isEntry = graph.entryPoint === nId;
        return (
          <g key={nId}>
            {isHL && (
              <circle cx={node.x} cy={node.y} r={10} fill={COLORS.yellow} opacity={0.25} />
            )}
            <circle
              cx={node.x}
              cy={node.y}
              r={isEntry ? 6 : 4.5}
              fill={isHL ? COLORS.yellow : layerColor}
              stroke={isEntry ? "#fff" : "none"}
              strokeWidth={isEntry ? 1.5 : 0}
              opacity={0.9}
            />
            <text
              x={node.x}
              y={node.y - 9}
              textAnchor="middle"
              fill={COLORS.textDim}
              fontSize="9"
              fontFamily="'JetBrains Mono', monospace"
            >
              {nId}
            </text>
          </g>
        );
      })}
      {searchTarget && (
        <g>
          <circle cx={searchTarget.x} cy={searchTarget.y} r={8} fill="none" stroke={COLORS.search} strokeWidth={2} strokeDasharray="3 2" />
          <circle cx={searchTarget.x} cy={searchTarget.y} r={3} fill={COLORS.search} />
          <text x={searchTarget.x} y={searchTarget.y - 12} textAnchor="middle" fill={COLORS.search} fontSize="9" fontWeight="bold" fontFamily="'JetBrains Mono', monospace">Q</text>
        </g>
      )}
    </g>
  );
}

function StepLog({ steps }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [steps]);

  const format = (s) => {
    switch (s.type) {
      case "insert_entry": return `⊕ Node ${s.nodeId} inserted as entry point (L${s.level})`;
      case "traverse": return `↓ Layer ${s.layer}: at node ${s.current}, traversing down`;
      case "greedy_move": return `→ Layer ${s.layer}: greedy move ${s.from} → ${s.to}`;
      case "search_layer": return `◎ Layer ${s.layer}: searching from node ${s.current}`;
      case "add_edge": return `── Layer ${s.layer}: edge ${s.from} ↔ ${s.to}`;
      case "search_enter_layer": return `▸ Search L${s.layer}: enter at node ${s.current}`;
      case "search_move": return `→ Search L${s.layer}: ${s.from} → ${s.to} (closer)`;
      case "search_visit": return `  Visit node ${s.nodeId} (d=${s.dist.toFixed(1)})`;
      case "search_result": return `✓ Result: [${s.results.map((r) => `${r.id}(${r.dist.toFixed(1)})`).join(", ")}]`;
      default: return JSON.stringify(s);
    }
  };

  return (
    <div ref={ref} style={{ fontFamily: "'JetBrains Mono', monospace", fontSize: 11, color: COLORS.textDim, maxHeight: 200, overflowY: "auto", padding: "8px 0", lineHeight: 1.7 }}>
      {steps.length === 0 && <div style={{ opacity: 0.5 }}>No operations yet. Click the canvas to insert nodes.</div>}
      {steps.map((s, i) => (
        <div key={i} style={{ color: s.type.includes("result") ? COLORS.accent : s.type.includes("add_edge") ? COLORS.blue : COLORS.textDim }}>
          {format(s)}
        </div>
      ))}
    </div>
  );
}

// ─── Main App ───────────────────────────────────────────────────────────────
export default function HNSWSimulator() {
  const [graph, setGraph] = useState(createHNSW);
  const [mode, setMode] = useState("insert"); // insert | search
  const [allSteps, setAllSteps] = useState([]);
  const [activeLayer, setActiveLayer] = useState(null);
  const [highlightEdges, setHighlightEdges] = useState([]);
  const [highlightNodes, setHighlightNodes] = useState([]);
  const [searchTarget, setSearchTarget] = useState(null);
  const [searchResults, setSearchResults] = useState([]);
  const [k, setK] = useState(3);
  const [info, setInfo] = useState(null);

  const handleCanvasClick = useCallback(
    (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const scaleX = CANVAS_W / rect.width;
      const scaleY = CANVAS_H / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;

      if (mode === "insert") {
        const newGraph = { ...graph, nodes: [...graph.nodes], layers: graph.layers.map((l) => [...l]), edges: graph.edges.map((e) => new Map(e)) };
        // Deep copy edge lists
        newGraph.edges.forEach((m, i) => { const nm = new Map(); m.forEach((v, k) => nm.set(k, [...v])); newGraph.edges[i] = nm; });
        const { graph: updated, steps, node } = insertNode(newGraph, { x, y });
        setGraph(updated);
        setAllSteps((prev) => [...prev, { type: "separator", text: `── Insert node ${node.id} (level=${node.level}) ──` }, ...steps]);
        setHighlightNodes([node.id]);
        setHighlightEdges(steps.filter((s) => s.type === "add_edge").map((s) => ({ from: s.from, to: s.to })));
        setSearchTarget(null);
        setSearchResults([]);
        setInfo(`Inserted node ${node.id} at level ${node.level}`);
        setTimeout(() => { setHighlightEdges([]); setHighlightNodes([]); }, 1500);
      } else {
        const query = { x, y };
        setSearchTarget(query);
        const { results, steps } = searchNN(graph, query, k);
        setSearchResults(results);
        setAllSteps((prev) => [...prev, { type: "separator", text: `── Search k=${k} ──` }, ...steps]);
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
    let g = { ...graph, nodes: [...graph.nodes], layers: graph.layers.map((l) => [...l]), edges: graph.edges.map((e) => new Map(e)) };
    g.edges.forEach((m, i) => { const nm = new Map(); m.forEach((v, k) => nm.set(k, [...v])); g.edges[i] = nm; });
    const allNewSteps = [];
    pts.forEach((p) => {
      const { graph: updated, steps, node } = insertNode(g, p);
      g = updated;
      allNewSteps.push({ type: "separator", text: `── Insert node ${node.id} (L${node.level}) ──` }, ...steps);
    });
    setGraph(g);
    setAllSteps((prev) => [...prev, ...allNewSteps]);
    setInfo(`Inserted 15 random nodes`);
  };

  const stats = useMemo(() => {
    const layerCounts = graph.layers.map((l) => l.length);
    const edgeCounts = graph.edges.map((e) => { let c = 0; e.forEach((v) => (c += v.length)); return c / 2; });
    return { layerCounts, edgeCounts };
  }, [graph]);

  return (
    <div style={{ background: COLORS.bg, minHeight: "100vh", padding: "24px 20px", fontFamily: "'DM Sans', 'Segoe UI', sans-serif", color: COLORS.text }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {/* Header */}
      <div style={{ maxWidth: 980, margin: "0 auto 20px" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 4 }}>
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0, letterSpacing: "-0.5px" }}>
            <span style={{ color: COLORS.accent }}>HNSW</span> Simulator
          </h1>
          <span style={{ fontSize: 12, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace" }}>
            Hierarchical Navigable Small World
          </span>
        </div>
        <p style={{ fontSize: 13, color: COLORS.textDim, margin: 0, maxWidth: 700, lineHeight: 1.5 }}>
          Click the canvas to <strong style={{ color: COLORS.text }}>insert</strong> nodes or <strong style={{ color: COLORS.text }}>search</strong> for nearest neighbors. Each node is assigned a random layer level — higher layers act as express lanes for fast approximate search.
        </p>
      </div>

      <div style={{ maxWidth: 980, margin: "0 auto", display: "grid", gridTemplateColumns: "1fr 320px", gap: 16 }}>
        {/* Canvas */}
        <div>
          {/* Toolbar */}
          <div style={{ display: "flex", gap: 8, marginBottom: 10, alignItems: "center", flexWrap: "wrap" }}>
            <button
              onClick={() => setMode("insert")}
              style={{
                padding: "6px 16px", borderRadius: 6, border: "1px solid",
                borderColor: mode === "insert" ? COLORS.accent : COLORS.panelBorder,
                background: mode === "insert" ? COLORS.accentDim : "transparent",
                color: mode === "insert" ? COLORS.accent : COLORS.textDim,
                cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              ⊕ Insert
            </button>
            <button
              onClick={() => setMode("search")}
              style={{
                padding: "6px 16px", borderRadius: 6, border: "1px solid",
                borderColor: mode === "search" ? COLORS.search : COLORS.panelBorder,
                background: mode === "search" ? COLORS.searchDim : "transparent",
                color: mode === "search" ? COLORS.search : COLORS.textDim,
                cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              ◎ Search
            </button>
            {mode === "search" && (
              <label style={{ fontSize: 11, color: COLORS.textDim, display: "flex", alignItems: "center", gap: 6, fontFamily: "'JetBrains Mono', monospace" }}>
                k=
                <input type="number" min={1} max={10} value={k} onChange={(e) => setK(Math.max(1, +e.target.value))}
                  style={{ width: 36, background: COLORS.panel, border: `1px solid ${COLORS.panelBorder}`, color: COLORS.text, borderRadius: 4, padding: "3px 6px", fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }}
                />
              </label>
            )}
            <div style={{ flex: 1 }} />
            <button onClick={randomInsert} style={{ padding: "6px 14px", borderRadius: 6, border: `1px solid ${COLORS.panelBorder}`, background: "transparent", color: COLORS.textDim, cursor: "pointer", fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }}>
              +15 random
            </button>
            <button onClick={reset} style={{ padding: "6px 14px", borderRadius: 6, border: `1px solid ${COLORS.panelBorder}`, background: "transparent", color: COLORS.textDim, cursor: "pointer", fontSize: 11, fontFamily: "'JetBrains Mono', monospace" }}>
              Reset
            </button>
          </div>

          {/* SVG Canvas */}
          <div style={{ background: COLORS.panel, borderRadius: 10, border: `1px solid ${COLORS.panelBorder}`, overflow: "hidden", cursor: mode === "insert" ? "crosshair" : "cell" }}>
            <svg viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} width="100%" onClick={handleCanvasClick} style={{ display: "block" }}>
              {/* Grid */}
              <defs>
                <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke={COLORS.panelBorder} strokeWidth="0.5" />
                </pattern>
              </defs>
              <rect width={CANVAS_W} height={CANVAS_H} fill="url(#grid)" />
              {/* Render layers bottom-up */}
              {[0, 1, 2, 3, 4].map((l) => (
                <LayerView
                  key={l}
                  graph={graph}
                  layerIdx={l}
                  highlightEdges={highlightEdges}
                  highlightNodes={highlightNodes}
                  searchTarget={mode === "search" ? searchTarget : null}
                  activeLayer={activeLayer}
                />
              ))}
            </svg>
          </div>

          {/* Info bar */}
          {info && (
            <div style={{ marginTop: 8, fontSize: 12, color: COLORS.accent, fontFamily: "'JetBrains Mono', monospace", opacity: 0.8 }}>
              {info}
            </div>
          )}

          {/* Layer filter */}
          <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "center" }}>
            <span style={{ fontSize: 11, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace", marginRight: 4 }}>Layer:</span>
            <button
              onClick={() => setActiveLayer(null)}
              style={{
                padding: "3px 10px", borderRadius: 4, border: `1px solid ${activeLayer === null ? COLORS.text : COLORS.panelBorder}`,
                background: activeLayer === null ? COLORS.text + "18" : "transparent",
                color: activeLayer === null ? COLORS.text : COLORS.textDim,
                cursor: "pointer", fontSize: 10, fontFamily: "'JetBrains Mono', monospace",
              }}
            >
              All
            </button>
            {[0, 1, 2, 3, 4].map((l) => (
              <button
                key={l}
                onClick={() => setActiveLayer(activeLayer === l ? null : l)}
                style={{
                  padding: "3px 10px", borderRadius: 4, border: `1px solid ${activeLayer === l ? COLORS.layers[l] : COLORS.panelBorder}`,
                  background: activeLayer === l ? COLORS.layers[l] + "20" : "transparent",
                  color: activeLayer === l ? COLORS.layers[l] : COLORS.textDim,
                  cursor: "pointer", fontSize: 10, fontFamily: "'JetBrains Mono', monospace",
                }}
              >
                L{l} ({stats.layerCounts[l]})
              </button>
            ))}
          </div>
        </div>

        {/* Right Panel */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Stats */}
          <div style={{ background: COLORS.panel, borderRadius: 10, border: `1px solid ${COLORS.panelBorder}`, padding: 16 }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, margin: "0 0 10px", color: COLORS.textDim, letterSpacing: 1, textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace" }}>
              Graph Stats
            </h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ background: COLORS.bg, borderRadius: 6, padding: "8px 10px" }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.accent }}>{graph.nodes.length}</div>
                <div style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace" }}>nodes</div>
              </div>
              <div style={{ background: COLORS.bg, borderRadius: 6, padding: "8px 10px" }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.blue }}>{graph.maxLevel}</div>
                <div style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace" }}>max level</div>
              </div>
              <div style={{ background: COLORS.bg, borderRadius: 6, padding: "8px 10px" }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.orange }}>M={graph.M}</div>
                <div style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace" }}>max edges</div>
              </div>
              <div style={{ background: COLORS.bg, borderRadius: 6, padding: "8px 10px" }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: COLORS.purple }}>{graph.entryPoint ?? "–"}</div>
                <div style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace" }}>entry pt</div>
              </div>
            </div>

            {/* Layer breakdown */}
            <div style={{ marginTop: 12 }}>
              {[4, 3, 2, 1, 0].map((l) => {
                const pct = graph.nodes.length ? (stats.layerCounts[l] / graph.nodes.length) * 100 : 0;
                return (
                  <div key={l} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 10, color: COLORS.layers[l], fontFamily: "'JetBrains Mono', monospace", width: 20 }}>L{l}</span>
                    <div style={{ flex: 1, height: 6, background: COLORS.bg, borderRadius: 3, overflow: "hidden" }}>
                      <div style={{ width: `${pct}%`, height: "100%", background: COLORS.layers[l], borderRadius: 3, transition: "width 0.3s" }} />
                    </div>
                    <span style={{ fontSize: 10, color: COLORS.textDim, fontFamily: "'JetBrains Mono', monospace", width: 24, textAlign: "right" }}>
                      {stats.layerCounts[l]}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Search Results */}
          {searchResults.length > 0 && (
            <div style={{ background: COLORS.panel, borderRadius: 10, border: `1px solid ${COLORS.panelBorder}`, padding: 16 }}>
              <h3 style={{ fontSize: 12, fontWeight: 600, margin: "0 0 10px", color: COLORS.search, letterSpacing: 1, textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace" }}>
                Search Results (k={k})
              </h3>
              {searchResults.map((r, i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", borderBottom: `1px solid ${COLORS.panelBorder}`, fontFamily: "'JetBrains Mono', monospace", fontSize: 11 }}>
                  <span style={{ color: COLORS.text }}>Node {r.id}</span>
                  <span style={{ color: COLORS.textDim }}>d={r.dist.toFixed(2)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Operation Log */}
          <div style={{ background: COLORS.panel, borderRadius: 10, border: `1px solid ${COLORS.panelBorder}`, padding: 16, flex: 1, minHeight: 180 }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, margin: "0 0 6px", color: COLORS.textDim, letterSpacing: 1, textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace" }}>
              Operation Log
            </h3>
            <StepLog steps={allSteps} />
          </div>

          {/* Concepts */}
          <div style={{ background: COLORS.panel, borderRadius: 10, border: `1px solid ${COLORS.panelBorder}`, padding: 16 }}>
            <h3 style={{ fontSize: 12, fontWeight: 600, margin: "0 0 8px", color: COLORS.textDim, letterSpacing: 1, textTransform: "uppercase", fontFamily: "'JetBrains Mono', monospace" }}>
              How it Works
            </h3>
            <div style={{ fontSize: 12, color: COLORS.textDim, lineHeight: 1.65 }}>
              <p style={{ margin: "0 0 6px" }}><strong style={{ color: COLORS.accent }}>Insert:</strong> Each node gets a random level ℓ (exponential decay). It's linked at layers 0…ℓ to its M nearest neighbors.</p>
              <p style={{ margin: "0 0 6px" }}><strong style={{ color: COLORS.search }}>Search:</strong> Start at the entry point on the top layer. Greedily descend through layers, navigating to the closest neighbor at each step. At layer 0, expand search to find k-NN.</p>
              <p style={{ margin: 0 }}><strong style={{ color: COLORS.orange }}>Complexity:</strong> O(log n) average search — upper layers act as "express lanes" skipping large distances.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
