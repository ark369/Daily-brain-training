# Daily Thinking Studio

A calm, privacy-first, evidence-based static web app for kids ages **5 to 11+**, built around a short daily 4-pillar workout plus an open **Free Play Lab**.

## Why These Games? (Evidence-Backed Design)

Decades of developmental and cognitive psychology meta-analyses (Simons et al., 2016; Melby-Lervåg, Redick, & Hulme, 2016; Sala & Gobet, 2019; Hawes, Gilligan-Lee, & Mix, 2022) show that abstract "IQ-boosting" memory drills rarely transfer broadly—**but** short, spaced daily practice on foundational skills **does** deliver real, lasting learning:

- **Visualize** *(Cube Architect, Shape Shifter, Shape Composer, Track & Beam Lab)* — 3D isometric block counting with layer splitting & Reverse Build Mode, orthographic top views, vertical/horizontal/diagonal symmetry, predict-first chiral mental rotation, 2D mosaic tiling & 3D cube-net folding, plus Train Track routing and 45° Mirror / Beam Splitter laser optics. Spatial training is highly malleable ($g \approx 0.47$) and uniquely transfers to mathematics ($g \approx 0.28\text{–}0.41$).
- **Compute** *(Number Line Jumper, Fact Studio, Target Forge, Cage Math)* — Linear number-line magnitude with spoken count-on hops and self-partitioning fraction bars, strategy-first math fluency (ten-frames & split multiplication arrays) with spaced-retrieval scheduling, constructive target-number & factor forging, and unique-solution KenKen-style arithmetic-logic cages (`3×3` → `5×5`).
- **Analyze** *(Balance Lab, Clue Grid Detective, Traffic Jam, Code Cracker)* — Animated pan-balance algebra with interactive pan simplification + Round 5 Mystery Function Machines (with live experimental input probes), solver-verified `3×3`/`4×4` deductive logic grids, BFS-verified Rush Hour lookahead puzzles, and Mastermind-style active hypothesis testing.
- **WordCraft** *(Word Builder, Word Connections, Story Detective, Word Groups)* — 490+ spaced-retrieval items covering phonics & rhymes, compounds, affixes, Greek/Latin roots + Word Family Cousins, visual Analogy Bridges, Shades of Meaning ladders, 128 contextual micro-stories, and 64 curated kid-friendly Connections grouping boards.

### Research-Aligned Timer & Motivation Policy
- **Untimed** across all spatial, logic, word, and Tier 1 (ages 5–6) activities so kids can reflect and test strategies without anxiety.
- **One calm, self-referenced 60-second Fluency Sprint** inside *Fact Studio* for Tiers 2–4 (following IES Practice Guide 2021, Recommendation 6), always preceded by an untimed visual strategy warm-up and toggleable via per-kid **Calm Mode**.
- **Forgiving Monthly Sticker Calendar, Studio Shelf Keepsakes, 3-Stage Mastery Progression & 16 Competence Milestones** instead of punitive streak counters that reset to zero.

## Per-Kid Profiles & Difficulty Tiers

1. **Sprout (Ages 5–6)** — Untimed, auto Read-Aloud prompts, numbers 0–20, symmetry, mosaic tiling, train track curves, `3×3` `+` math cages, `4×4` Traffic Jam, direct-slot Code Cracker, picture-assisted Word Groups & read-aloud micro-stories.
2. **Explorer (Ages 7–8)** — 3D blocks with hidden supports, predict-first rotation, `5×5` tracks, 0–100 estimation, intro multiplication, `3×3`/`4×4` `+−` cages, `5×5` Traffic Jam, `3×3` logic grids, compounds, visual analogies & word groups.
3. **Challenger (Ages 9–10)** — Orthographic top views & Reverse Build Mode, 3D cube nets, `5×5` 45° Laser Mirror Lab, fractions/decimals with self-partitioning, Factor Forge, `4×4` `+−×` cages, `6×6` Traffic Jam, 4-symbol Code Cracker, Function Machines, `4×4` deduction grids, Greek/Latin roots & science vignettes.
4. **Trailblazer (Ages 11+)** — Stretch tier with `6×6` Beam Splitter dual-target optics, negative numbers & percents, 3-card expression forge, `5×5` `+−×÷` cages, deep 11–17 move Traffic Jam, duplicate-allowed Code Cracker, two-scale algebra systems, pure-deduction grids, lateral `4×4` Word Groups & critical-thinking micro-passages.

Open **Parent Corner** inside the app to customize kids' names, animal avatars, per-pillar tier overrides, Read-Aloud / Calm Mode settings, and download/restore JSON progress backups. All data stays 100% locally in the browser (`localStorage`) with zero tracking or ads.

## Running Locally & Testing

Because this is a zero-build static ES-module web app, serve the folder with any static HTTP server:

```bash
python3 -m http.server 8000
```

Run the full zero-dependency verification suite (syntax, PWA/registry integrity, generators, sync/QR, and headless UI smoke/leak checks):

```bash
npm test
# or directly:
node tests/run_all.mjs
```
