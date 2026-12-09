# Token Launch Radar

[![make.fun](https://img.shields.io/badge/make.fun-token--radar--01-3ddc97)](https://make.fun/c/token-radar-01)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![node](https://img.shields.io/badge/node-22%20stdlib%20only-5cc8ff)](#run-it)

Pre-token protocols ranked by implied launch value: **token odds × value if it launches**,
with an honest range on every row and a costed farm plan for each protocol.

## How it works

The program (`main.ts`, Node standard library only) reads the sealed DefiLlama snapshot,
fits everything from that snapshot at run time — no name is hardcoded — and writes
`board.json`, the dashboard data, and the judge dossier.

- **Value**: quantile-0.45 fit of `log cap ~ log TVL + size curvature + shrunk category`
  on clean priced comps (stated hygiene rules; set-aside comps named in the dashboard).
  Walk-forward and leave-one-out median miss are printed on the cover, beside the
  flat-multiple baseline and the disclosed median bias.
- **Odds**: regularized logit for P(records a token) on dated peers that could rank or
  already record a token, including a sibling-token term defined exactly on the cover
  (another snapshot protocol with the same leading name word already records a token);
  Brier/AUC printed for that population and for all dated protocols.
- **Ranges**: leave-one-out residual quantiles widened 1.1×; rolling-origin coverage
  printed next to the stated band, so the P25–P75 / P10–P90 labels can be checked, not trusted.
- **Ranks**: 200 seeded bootstrap refits of both model halves give every row a rank range.
- **Accounting**: all 758 snapshot protocols land in exactly one lane — ranked watchlist /
  off-list / early, priced comps, recorded caps, or named out-lanes (exchange, bridge,
  liquid staking, versioned/wrapped). Custody and wrapping giants are never ranked as pre-token.
- **Farm verdicts**: 12% community drop at 2.5× early-user points weight, your share of TVL,
  minus chain fees and 4.3% T-bill carry — net and net/hour both after carry, with sliders
  for position and horizon, plus a per-row "what would change my mind" flip condition.

Because every coefficient is refitted from the snapshot it is handed, a protocol that does
not exist yet is ranked the day it appears in the data.

## Run it

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
# open out/dashboard/index.html (it reads ../data.js)
```

Two runs on the same snapshot produce byte-identical output.

## Layout

- `main.ts` — entry program: snapshot in, board + dashboard + dossier out
- `lib/model.ts` — model fitting, lanes, bootstrap, farm economics
- `dashboard/` — static page, no framework, no network
- `screenshots/` — board, detail and model views
- `vendor/makefun-board.ts` — make.fun dossier library, as shipped in the kit
