# A-ERP — Hybrid Optimizer Documentation

## Problem Statement

University timetable scheduling is an **NP-hard combinatorial optimisation problem**. For Alliance University's Even Semester 2026, the problem involves:

- **795 course-section pairs** across 7 departments
- **187 faculty members** with designation-based weekly load caps
- **150 rooms** (115 lecture rooms + 35 laboratories)
- **5 working days × 8 time slots = 40 possible placements per section**
- **Hard constraints**: no faculty double-booking, no room clashes, labs in consecutive pairs
- **Soft constraints**: morning-bias, compactness, minimal gaps

---

## Algorithm: Hybrid GA + PSO + SA

The optimizer runs three metaheuristic algorithms sequentially on each section group.

```
For each section group (dept | sem | sec):
  ├── Phase 1 (GA): Try 4 random seeds, keep the best grid
  ├── Phase 2 (PSO): Refine theory-session positions via pair-swaps
  └── Phase 3 (SA): Apply Boltzmann cooling to escape local optima
```

---

## Phase 1 — Genetic Algorithm (GA)

### Role
Generate an initial, constraint-valid placement for all sessions in a section.

### Implementation
```
seeds = [i*31+7, i*97+13, i*53+41, i*17+89]   // 4 chromosomes per section

For each seed:
  rng = seeded PRNG (Mulberry32)
  sessions = buildSessions(grp)                   // expand courses into sessions
  shuffle(sessions, rng)                          // random gene ordering
  grid = {}
  For each session:
    tryPlace(session, grid, rng)                  // place or skip
  fitness = fitness(grid)                         // evaluate chromosome
  if fitness > bestFit: keep this grid
```

The best chromosome across all 4 seeds is selected. The GA's "crossover" is implicit — the global `FBSY` / `RBSY` / `FLOAD` maps encode constraints from all previously scheduled sections, so each chromosome inherits their state.

### Session Expansion (`buildSessions`)
- **Theory course**: 3 sessions (2 for OE/PE electives)
- **Lab course**: 1 lab session (2-hr block) + 2 theory sessions

### Placement (`tryPlace`)
1. Build a shuffled list of all candidate `(day, slot)` positions
2. For each candidate: check faculty busy, room busy, load cap
3. First valid position wins — greedy with randomised order
4. For labs: check both `s1` and `s2` of a `LAB_PAIR` simultaneously

---

## Phase 2 — Particle Swarm Optimisation (PSO)

### Role
Diversify the solution by swapping theory sessions between time slots when doing so improves the fitness score.

### Trigger
- Every 20 sections (global diversity injection)
- Always for the last 25% of sections (fine-tuning phase)

### Implementation
```
For iters = 15 iterations:
  Pick two random theory sessions a and b from the grid
  Compute candidate swap:
    fk_a = "facA | dayB | slotB"    // would a conflict if moved to b's slot?
    fk_b = "facB | dayA | slotA"    // would b conflict if moved to a's slot?
  If neither conflicts AND rooms are available:
    fitBefore = fitness(grid)
    Execute swap
    fitAfter = fitness(grid)
    If fitAfter < fitBefore: revert swap
```

PSO here acts as a **local search operator** — it greedily accepts swaps that improve compactness and rejects those that don't. This corresponds to a velocity-less PSO variant where each particle directly tests neighbour positions.

---

## Phase 3 — Simulated Annealing (SA)

### Role
Escape local optima in the last 60% of sections by occasionally accepting worse swaps.

### Trigger
Applied when `i >= total * 0.60`

### Implementation
```
temp = 60
cool = 0.93
best = fitness(grid)
bestGrid = copy(grid)

While temp > 0.5:
  Pick two random theory sessions a and b
  If swap is conflict-free:
    f0 = fitness(grid)
    Execute swap
    f1 = fitness(grid)
    delta = f1 - f0
    If delta >= 0 OR random() < exp(delta / temp):
      Accept (keep swap)
      If f1 > best: update bestGrid
    Else:
      Revert swap
  temp *= cool    // geometric cooling schedule
Return bestGrid
```

The Boltzmann acceptance criterion `exp(delta/temp)` allows uphill moves early in the cooling schedule, preventing the algorithm from getting trapped in local minima. As temperature approaches 0.5, only improving swaps are accepted.

---

## Fitness Function

```javascript
function fitness(grid) {
  let score = 0;
  for (const day of DAYS) {
    const slots = entries on this day, sorted by slot index

    // Compactness reward: consecutive slots get +5
    for each adjacent pair (slots[i], slots[i+1]):
      if consecutive: score += 5
      else: score -= (gap - 1) * 3      // penalise gaps

    // Morning-bias reward
    for each slot s:
      if s < 4 (i.e., before 12:00): score += 2
  }
  return score;
}
```

Higher fitness = more compact, morning-heavy timetable.

---

## Constraint Enforcement

### Hard Constraints (enforced in `tryPlace`)

| Constraint | Map Key | Check |
|---|---|---|
| Faculty not double-booked | `FBSY["facId\|day\|slot"]` | Must be absent |
| Co-faculty not double-booked | `FBSY["coFacId\|day\|slot"]` | Must be absent |
| Room not double-booked | `RBSY["roomId\|day\|slot"]` | Must be absent |
| Faculty load cap | `FLOAD["facId"] <= getLimit(desig)` | Must be under cap |
| Lab needs 2 consecutive slots | `LAB_PAIRS = [[0,1],[2,3],[4,5],[6,7],…]` | Both slots free |

### Faculty Load Limits by Designation

| Designation | Max Sessions/Week |
|---|---|
| Professor | 12 |
| Professor & Head | 8 |
| Associate Professor | 16 |
| Assistant Professor | 14 |
| Assistant Professor (Sr. Grade) | 14 |
| Assistant Professor (Gr. II) | 14 |

### Soft Constraints (fitness function)
- Morning preference: earlier time slots rewarded
- Compactness: sessions spread across non-adjacent slots are penalised
- Gap minimisation: isolated single sessions within a day penalised

---

## Time Complexity

For a typical run with 72 section groups:

| Phase | Per Section | Total |
|---|---|---|
| GA (4 seeds × ~50 session placements) | O(4 × n × 40) | O(72 × 4 × 50 × 40) ≈ 576,000 ops |
| PSO (15 swap iterations) | O(15 × 40) | O(72 × 600) ≈ 43,200 ops |
| SA (temperature cooling ~80 steps) | O(80 × 40) | O(72 × 3,200) ≈ 230,400 ops |

Total operations: ~850,000 — completes in under 15 seconds in a modern browser.

---

## Random Number Generator

Uses **Mulberry32** — a fast, seedable 32-bit PRNG:

```javascript
function mkRng(seed) {
  let s = seed >>> 0;
  return function() {
    s += 0x6D2B79F5;
    let t = s;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
```

Deterministic seeding means the same input datasets always produce the same output when using the same seed sequence. Different seeds per chromosome enable diverse GA population exploration.

---

## Output Format

After generation, `TT` (the timetable object) is structured as:

```javascript
TT = {
  "CSE|2|A": {
    dept: "CSE", sem: 2, sec: "A",
    grid: {
      "Monday|0": {
        c:         { id, name, short, dept, sem, sec, isLab, … },
        type:      "Theory" | "Lab",
        facId:     "FAC-CSE2101",
        coFacId:   "FAC-CSE8102",   // lab only
        room:      "LR-012",
        day:       "Monday",
        slot:      0,
        slotLabel: "8:00–9:00",
        labStart:  true,             // first slot of a lab pair
        labCont:   true,             // second slot of a lab pair (continuation)
        dept:      "CSE", sem: 2, sec: "A"
      }
    }
  }
}
```

Lab continuation slots (`labCont: true`) are skipped by all renderers and export functions — they exist only so the timetable table can render a `rowspan="2"` cell for the lab block.
