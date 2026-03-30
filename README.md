# HNSW Simulator

An interactive, browser-based visualizer for the **Hierarchical Navigable Small World (HNSW)** approximate nearest-neighbor algorithm — built with React + Vite.

![HNSW Simulator](https://img.shields.io/badge/React-18-61dafb?style=flat-square&logo=react) ![Vite](https://img.shields.io/badge/Vite-5-646cff?style=flat-square&logo=vite) ![License](https://img.shields.io/badge/license-MIT-green?style=flat-square)

---

## What is HNSW?

HNSW is a graph-based data structure for **approximate nearest-neighbor (ANN) search** in high-dimensional spaces. It's the algorithm behind vector search in databases like Qdrant, Weaviate, pgvector, and FAISS.

The key idea is a **hierarchy of layers**:

```
Layer 4  ●────────────────────────────────●         ← fewest nodes, long-range links
Layer 3       ●──────────●────────────────●
Layer 2  ●────●──────────●──●─────────────●
Layer 1  ●────●──────────●──●──●──────────●──●──●
Layer 0  ● ●──●──●───●───●──●──●──●───●───●──●──●   ← all nodes, dense connections
```

- **Insert** assigns each node a random level (exponential decay). The node is linked to its `M` nearest neighbors at every layer from 0 up to its assigned level.
- **Search** starts at the top layer entry point and greedily descends toward the query, zooming in at each layer until reaching a precise k-NN result at layer 0.
- **Complexity**: O(log n) average search — upper layers act as "express lanes" that skip large distances.

---

## Features

- 🖱️ **Click-to-insert** nodes anywhere on the canvas
- 🔍 **Click-to-search** and find k nearest neighbors instantly
- ⚡ **+15 random** bulk insert to populate the graph quickly
- 🎨 **Layer isolation** — click any layer badge to highlight just that layer
- 📋 **Structured operation log** — every insert and search step rendered with icons, badges, and node chips
- 📊 **Live graph stats** — node count, max level, entry point, per-layer breakdown bars

---

## Getting Started

```bash
# Install dependencies
npm install

# Start the dev server
npm run dev
```

Then open **http://localhost:5173** in your browser.

```bash
# Production build
npm run build

# Preview the production build
npm run preview
```

---

## How to Use

| Action | What to do |
|---|---|
| Insert a node | Make sure **⊕ Insert** mode is active, then click anywhere on the canvas |
| Search for neighbors | Switch to **◎ Search** mode, set `k`, then click a point on the canvas |
| Bulk populate | Click **+15 random** to insert 15 nodes at once |
| Isolate a layer | Click any **L0–L4** button below the canvas |
| Reset everything | Click **Reset** |

---

## Project Structure

```
HNSW-simulator/
├── index.html                  # Entry point with SEO meta tags & Google Fonts
├── vite.config.js              # Vite + React plugin config
├── package.json
├── public/
│   └── favicon.svg             # Custom graph-themed SVG favicon
└── src/
    ├── main.jsx                # React root
    ├── index.css               # Full CSS design system (dark theme)
    ├── App.jsx                 # Main simulator component & state
    ├── hnsw.js                 # Core HNSW algorithm (pure JS, no deps)
    ├── constants.js            # Color palette & canvas dimensions
    └── components/
        ├── LayerView.jsx       # SVG renderer for a single graph layer
        └── StepLog.jsx         # Structured operation log panel
```

### Core Algorithm (`src/hnsw.js`)

| Function | Description |
|---|---|
| `createHNSW()` | Initializes an empty graph with 5 layers, M=4, mL=0.35 |
| `insertNode(graph, point)` | Inserts a point, assigns a random level, links to M nearest neighbors at each layer |
| `searchNN(graph, query, k)` | Greedy descent from the entry point down to layer 0, returns k nearest nodes |
| `addEdge / pruneEdges` | Bidirectional edge management with degree pruning to keep the graph navigable |

---

## Algorithm Parameters

| Parameter | Default | Meaning |
|---|---|---|
| `M` | 4 | Max edges per node per layer |
| `mL` | 0.35 | Level multiplier (controls how many layers a node appears in) |
| Max layers | 5 (L0–L4) | Fixed for this visualizer |

Roughly 35% of nodes appear at L1, ~12% at L2, ~4% at L3, and so on.

---

## Tech Stack

- **React 18** — UI and state
- **Vite 5** — dev server and bundler
- **Vanilla CSS** — custom dark-theme design system, no CSS frameworks
- **SVG** — graph rendering (no canvas, no third-party chart libs)

---

## License

MIT
