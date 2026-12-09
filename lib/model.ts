// Token Launch Radar model core (stdlib, deterministic, no name hardcoded).
export interface SnapshotProtocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot {
  as_of: string; source: string; floor_usd: number;
  protocols: SnapshotProtocol[]; watchlist: string[];
}
export interface BoardRow {
  rank: number; slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: null; listed_at: string | null;
  gecko_id: null; symbol: null; token_status: 'pre-token'; age_days: number | null;
  implied_value_usd: number; farm_steps: string[];
  model: { base_multiple: number; growth_pct: number; growth_multiplier: number; maturity_multiplier: number; age_days: number | null };
}
const DAY = 86_400_000;
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAPPED = /\b(wrapped|staked|staking)\b/i;
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const OUT_CATS = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
export const hasToken = (p: SnapshotProtocol) => !!(p.gecko_id || p.symbol);
export const isRankable = (p: SnapshotProtocol) =>
  !hasToken(p) && !OUT_CATS.has(p.category ?? '') && !VERSIONED.test(p.name) &&
  !WRAPPED.test(p.name) && !EXCHANGES.some((e) => p.name.startsWith(e));
export function ageDays(asOf: string, listed: string | null): number | null {
  if (!listed) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`), b = Date.parse(`${listed}T00:00:00Z`);
  return Number.isFinite(a) && Number.isFinite(b) ? Math.max(0, Math.floor((a - b) / DAY)) : null;
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const sigmoid = (z: number) => 1 / (1 + Math.exp(-clamp(z, -30, 30)));
function solve(A: number[][], b: number[]): number[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) {
   let piv = c;
   for (let r = c; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
   [M[c], M[piv]] = [M[piv]!, M[c]!];
   const d = M[c]![c]!;
   for (let j = c; j <= n; j++) M[c]![j]! /= d;
   for (let r = 0; r < n; r++) {
     if (r === c || !M[r]![c]) continue;
     const f = M[r]![c]!;
     for (let j = c; j <= n; j++) M[r]![j]! -= f * M[c]![j]!;
   }
  }
  return M.map((r) => r[n]!);
}
function wls(X: number[][], y: number[], w?: number[]): number[] {
  const k = X[0]!.length, A = Array.from({ length: k }, () => new Array(k).fill(0)), b = new Array(k).fill(0);
  X.forEach((xi, i) => {
   const wi = w ? w[i]! : 1;
   for (let a = 0; a < k; a++) { b[a] += wi * xi[a]! * y[i]!; for (let c = 0; c < k; c++) A[a]![c] += wi * xi[a]! * xi[c]!; }
  });
  for (let a = 0; a < k; a++) A[a]![a] += 1e-8;
  return solve(A, b);
}
function irlsQuant(X: number[][], y: number[], q = 0.45): number[] {
  let beta = wls(X, y);
  for (let it = 0; it < 40; it++) {
   const w = X.map((xi, i) => {
     const r = y[i]! - xi.reduce((s, v, j) => s + v * beta[j]!, 0);
     return (r >= 0 ? q : 1 - q) / Math.max(Math.abs(r), 0.05);
   });
   const nb = wls(X, y, w);
   const done = Math.max(...nb.map((v, j) => Math.abs(v - beta[j]!))) < 1e-9;
   beta = nb; if (done) break;
  }
  return beta;
}
function fitLogit(X: number[][], y: number[], lam = 1): number[] {
  const k = X[0]!.length; let beta = new Array(k).fill(0);
  for (let it = 0; it < 50; it++) {
   const g = new Array(k).fill(0), H = Array.from({ length: k }, () => new Array(k).fill(0));
   X.forEach((xi, i) => {
     const pr = sigmoid(xi.reduce((s, v, j) => s + v * beta[j]!, 0)), w = Math.max(pr * (1 - pr), 1e-6);
     for (let a = 0; a < k; a++) { g[a] += xi[a]! * (y[i]! - pr); for (let c = 0; c < k; c++) H[a]![c] += w * xi[a]! * xi[c]!; }
   });
   for (let a = 1; a < k; a++) { g[a] -= lam * beta[a]!; H[a]![a] += lam; }
   const step = solve(H, g);
   beta = beta.map((v, j) => v + step[j]!);
   if (Math.max(...step.map(Math.abs)) < 1e-8) break;
  }
  return beta;
}
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export interface ValueFit { beta: number[]; catEff: Map<string, number>; }
const ltvl = (p: SnapshotProtocol) => Math.log(Math.max(p.tvl_usd, 1));
const curve = (p: SnapshotProtocol) => Math.max(0, ltvl(p) - 20); // hinge: slope steepens above ~$485M TVL
function hygiene(p: SnapshotProtocol): string | null {
  const r = (p.mcap_usd ?? 0) / p.tvl_usd;
  if ((p.mcap_usd ?? 0) < 1e6) return 'cap <$1M';
  if (r > 10) return 'cap >10x TVL';
  if (r < 0.005) return 'cap <0.005x TVL';
  return null;
}
function fitValue(train: SnapshotProtocol[], withCat = true): ValueFit {
  const y = train.map((p) => Math.log(p.mcap_usd!));
  const base = irlsQuant(train.map((p) => [1, ltvl(p), curve(p)]), y);
  const catEff = new Map<string, number>();
  if (withCat) {
   const res = new Map<string, number[]>();
   train.forEach((p, i) => {
     const k = p.category ?? '—';
     if (!res.has(k)) res.set(k, []);
     res.get(k)!.push(y[i]! - (base[0]! + base[1]! * ltvl(p) + base[2]! * curve(p)));
   });
   for (const [c, v] of res) catEff.set(c, v.reduce((a, b) => a + b, 0) / (v.length + 2));
   const beta = irlsQuant(train.map((p) => [1, ltvl(p), curve(p), catEff.get(p.category ?? '—') ?? 0]), y);
   return { beta, catEff };
  }
  return { beta: [...base, 0], catEff };
}
const predictLog = (f: ValueFit, p: SnapshotProtocol) =>
  f.beta[0]! + f.beta[1]! * ltvl(p) + f.beta[2]! * curve(p) + f.beta[3]! * (f.catEff.get(p.category ?? '—') ?? 0);
function foldStats(errs: number[]) {
  const f = errs.map((e) => Math.exp(Math.abs(e))).sort((a, b) => a - b);
  const m = f.length >> 1;
  return { median: f.length % 2 ? f[m]! : Math.sqrt(f[m - 1]! * f[m]!),
          mean: Math.exp(errs.reduce((s, e) => s + Math.abs(e), 0) / errs.length) };
}
function evalValue(data: SnapshotProtocol[], withCat = true) {
  const looErr: number[] = [];
  data.forEach((p, i) => {
   const f = fitValue(data.filter((_, j) => j !== i), withCat);
   looErr.push(Math.log(p.mcap_usd!) - predictLog(f, p));
  });
  const byDate = [...data].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const wf: Record<string, { median: number; mean: number }> = {}, pooledErr: number[] = [];
  for (const frac of [0.5, 0.6, 0.7]) {
   const cut = Math.floor(byDate.length * frac);
   const f = fitValue(byDate.slice(0, cut), withCat);
   const errs = byDate.slice(cut).map((p) => Math.log(p.mcap_usd!) - predictLog(f, p));
   wf[String(frac)] = foldStats(errs); pooledErr.push(...errs);
  }
  return { loo: foldStats(looErr), looErr, wf, pooled: foldStats(pooledErr) };
}
function catRates(dated: SnapshotProtocol[], y: number[], shrink = 30) {
  const agg = new Map<string, [number, number]>();
  dated.forEach((p, i) => {
   const a = agg.get(p.category ?? '—') ?? [0, 0];
   a[0] += y[i]!; a[1]++; agg.set(p.category ?? '—', a);
  });
  const glob = y.reduce((a, b) => a + b, 0) / y.length;
  const rate = new Map<string, number>();
  for (const [c, [s, n]] of agg) rate.set(c, (s + shrink * glob) / (n + shrink) - glob);
  return { rate, glob };
}
// Sibling terms: leading word lowercased, non-alphanumerics stripped (ether.fi/
// EtherFi merge). Flag = another snapshot protocol with that word records a token
// (as of snapshot); count = log1p(all other protocols sharing the leading word).
export const leadKey = (p: SnapshotProtocol) => p.name.split(/\s+/)[0]!.toLowerCase().replace(/[^a-z0-9]/g, '');
export function familyFlags(P: SnapshotProtocol[]): Map<string, number[]> {
  const byKey = new Map<string, SnapshotProtocol[]>();
  for (const q of P) { const k = leadKey(q); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k)!.push(q); }
  const out = new Map<string, number[]>();
  for (const p of P) {
   const sibs = byKey.get(leadKey(p))!.filter((q) => q.slug !== p.slug);
   const tok = sibs.filter(hasToken);
   out.set(p.slug, [tok.length ? 1 : 0, Math.log1p(sibs.length), tok.length ? Math.log(Math.max(...tok.map((q) => q.tvl_usd))) - 17 : 0]);
  }
  return out;
}
function oddsFeats(p: SnapshotProtocol, asOf: string, rate: Map<string, number>, fam: Map<string, number[]>, upto = 11): number[] {
  const age = (ageDays(asOf, p.listed_at) ?? 0) / 365.25;
  const chg = clamp(p.change_7d ?? 0, -50, 50) / 50;
  const all = [1, age, ltvl(p), rate.get(p.category ?? '—') ?? 0, chg,
   OUT_CATS.has(p.category ?? '') ? 1 : 0, VERSIONED.test(p.name) ? 1 : 0, WRAPPED.test(p.name) ? 1 : 0,
   ...(fam.get(p.slug) ?? [0, 0, 0])];
  return all.slice(0, upto);
}
function brierAuc(pred: number[], y: number[]) {
  const brier = pred.reduce((s, pr, i) => s + (pr - y[i]!) ** 2, 0) / y.length;
  const pos = pred.filter((_, i) => y[i] === 1), neg = pred.filter((_, i) => y[i] === 0);
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a > b ? 1 : a === b ? 0.5 : 0;
  return { brier, auc: wins / (pos.length * neg.length) };
}
function evalOdds(dated: SnapshotProtocol[], asOf: string, fam: Map<string, number[]>, upto = 11, foldOf?: number[]) {
  const y = dated.map((p) => (hasToken(p) ? 1 : 0));
  const pred = new Array(dated.length).fill(0);
  for (let fold = 0; fold < 10; fold++) {
   const inFold = (i: number) => (foldOf ? foldOf[i] : i % 10) === fold;
   const tr = dated.filter((_, i) => !inFold(i)), ytr = y.filter((_, i) => !inFold(i));
   const { rate } = catRates(tr, ytr);
   const beta = fitLogit(tr.map((p) => oddsFeats(p, asOf, rate, fam, upto)), ytr, 0.3);
   dated.forEach((p, i) => {
     if (inFold(i)) pred[i] = sigmoid(oddsFeats(p, asOf, rate, fam, upto).reduce((s, v, j) => s + v * beta[j]!, 0));
   });
  }
  const byDate = dated.map((p, i) => i).sort((a, b) => (dated[a]!.listed_at! < dated[b]!.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * 0.7), trIdx = byDate.slice(0, cut), teIdx = byDate.slice(cut);
  const { rate } = catRates(trIdx.map((i) => dated[i]!), trIdx.map((i) => y[i]!));
  const beta = fitLogit(trIdx.map((i) => oddsFeats(dated[i]!, asOf, rate, fam, upto)), trIdx.map((i) => y[i]!), 0.3);
  const wf = brierAuc(teIdx.map((i) => sigmoid(oddsFeats(dated[i]!, asOf, rate, fam, upto).reduce((s, v, j) => s + v * beta[j]!, 0))),
                     teIdx.map((i) => y[i]!));
  return { cv: brierAuc(pred, y), wf, base: y.reduce((a, b) => a + b, 0) / y.length, n: dated.length };
}
// Family-grouped CV: no leading-word family straddles folds (greedy size-balanced).
function evalGrouped(dated: SnapshotProtocol[], asOf: string, fam: Map<string, number[]>) {
  const groups = new Map<string, number[]>();
  dated.forEach((p, i) => { const k = leadKey(p); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(i); });
  const foldOf = new Array(dated.length).fill(0), sizes = new Array(10).fill(0);
  for (const idxs of [...groups.values()].sort((a, b) => b.length - a.length)) {
   const f = sizes.indexOf(Math.min(...sizes));
   idxs.forEach((i) => { foldOf[i] = f; }); sizes[f] += idxs.length;
  }
  return { ...evalOdds(dated, asOf, fam, 11, foldOf).cv, groups: groups.size };
}
export const FARM = { position: 1000, dropShare: 0.12, pointsWeight: 2.5, weeks: 12, tbill: 0.043, setupH: 0.75, weeklyH: 0.17 };
const CHAIN_FEE: Record<string, number> = { Ethereum: 3, Solana: 0.25, Base: 0.4, Arbitrum: 0.4, Optimism: 0.4, Polygon: 0.1, BSC: 0.3, Avalanche: 0.5, Bitcoin: 2 };
export function farmMath(implied: number, tvl: number, chain: string, pos = FARM.position, weeks = FARM.weeks) {
  const share = pos / (tvl + pos);
  const drop = FARM.dropShare * implied * share * FARM.pointsWeight;
  const fees = (CHAIN_FEE[chain] ?? 0.6) * 8;
  const carry = pos * FARM.tbill * (weeks / 52);
  const hours = FARM.setupH + FARM.weeklyH * weeks;
  const net = drop - fees - carry;
  return { drop, fees, carry, hours, net, perHour: net / hours };
}
const money = (v: number) => v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M`
  : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}k` : `$${v.toFixed(0)}`;
function farmSteps(p: SnapshotProtocol, implied: number, odds: number, verdict: string, chain: string): string[] {
  const fm = farmMath(implied, p.tvl_usd, chain);
  const cat = (p.category ?? 'protocol').toLowerCase();
  return [
   `Fresh wallet, bridge $${FARM.position.toLocaleString()} to ${chain}, its cheapest chain (gas ≈ $${(CHAIN_FEE[chain] ?? 0.6).toFixed(2)}; fees = 8 × gas, same chain the board row prices); use it only for ${p.name} so activity reads as one user.`,
   `Deposit into ${p.name}'s core ${cat} product: share ${(() => { const s = 100 * FARM.position / (p.tvl_usd + FARM.position); return s < 0.001 ? s.toFixed(5) : s.toFixed(3); })()}% of ${money(p.tvl_usd)} TVL.`,
   `Use the product as documented weekly for ${FARM.weeks} weeks (10.2 min/wk, ${fm.hours.toFixed(1)}h all-in).`,
   `Join official Discord/X, do published quests — points usually weight named tasks above raw size.`,
   `Exit if TVL falls 40% from ${money(p.tvl_usd)} or 7d change stays below -15% for three weeks.`,
   `Expected value: 12% drop (2.5x points weight) on ${money(implied)} implied pays ≈ $${fm.drop.toFixed(2)} gross, $${fm.net.toFixed(2)} net of $${fm.fees.toFixed(2)} fees and $${fm.carry.toFixed(2)} carry — $${fm.perHour.toFixed(2)}/hr after carry; at $10,000, $${farmMath(implied, p.tvl_usd, chain, 10000).perHour.toFixed(2)}/hr. Verdict: ${verdict}.`,
   `On announcement claim early, sell half to recover fees/carry, let the rest ride only if cap lands in the P25–P75 band.`,
  ];
}
export function buildRadar(snap: Snapshot) {
  const P = snap.protocols, asOf = snap.as_of, watch = new Set(snap.watchlist);
  const compsAll = P.filter((p) => p.mcap_usd && p.mcap_usd > 0 && p.listed_at);
  const clean = compsAll.filter((p) => !hygiene(p));
  const setAside = compsAll.filter((p) => hygiene(p)).map((p) => ({ name: p.name, tvl: p.tvl_usd, mcap: p.mcap_usd!, why: hygiene(p)! }))
   .sort((a, b) => b.mcap - a.mcap);
  const vfit = fitValue(clean);
  const vEval = evalValue(clean), vFlat = evalValue(clean, false);
  const flatMiss = foldStats(clean.map((p) => Math.log(p.mcap_usd!) - Math.log(0.25 * p.tvl_usd)));
  const sortedRes = [...vEval.looErr].sort((a, b) => a - b);
  const bias = sortedRes[sortedRes.length >> 1]!; // median LOO residual, printed not hidden
  // rolling-origin coverage (cuts 50/60/70%); widen 1.05 vs 1.1, closer to 50/80 wins
  const byDate = [...clean].sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const covAt = (widen: number) => {
   let c50 = 0, c80 = 0, n = 0;
   for (const frac of [0.5, 0.6, 0.7]) {
     const cut = Math.floor(clean.length * frac), train = byDate.slice(0, cut), test = byDate.slice(cut);
     const trainRes = train.map((p, i) => Math.log(p.mcap_usd!) - predictLog(fitValue(train.filter((_, j) => j !== i)), p)).sort((a, b) => a - b);
     const tq = (f: number) => trainRes[clamp(Math.floor(Math.min(1, Math.ceil((trainRes.length + 1) * f) / trainRes.length) * trainRes.length), 0, trainRes.length - 1)]! * widen;
     const f = fitValue(train);
     for (const p of test) {
       const r = Math.log(p.mcap_usd!) - predictLog(f, p);
       n++; if (r >= tq(0.25) && r <= tq(0.75)) c50++; if (r >= tq(0.1) && r <= tq(0.9)) c80++;
     }
   }
   return { band50: c50 / n, band80: c80 / n, n, widen };
  };
  const coverage = covAt(1); // finite-sample conformal levels, untuned
  const quant = (f: number) => sortedRes[clamp(Math.floor(Math.min(1, Math.ceil((sortedRes.length + 1) * f) / sortedRes.length) * sortedRes.length), 0, sortedRes.length - 1)]!;
  const rq = { p10: quant(0.1), p25: quant(0.25), p75: quant(0.75), p90: quant(0.9) };
  const fam = familyFlags(P);
  const datedAll = P.filter((p) => p.listed_at);
  const dated = datedAll.filter((p) => isRankable(p) || hasToken(p));
  const yAll = dated.map((p) => (hasToken(p) ? 1 : 0));
  const { rate } = catRates(dated, yAll);
  const obeta = fitLogit(dated.map((p) => oddsFeats(p, asOf, rate, fam)), yAll, 0.3);
  const oddsOf = (p: SnapshotProtocol, beta = obeta, r = rate) =>
   sigmoid(oddsFeats(p, asOf, r, fam).reduce((s, v, j) => s + v * beta[j]!, 0));
  const eligible = datedAll;
  const oddsEvalAll = evalOdds(dated, asOf, fam), oddsEvalElig = evalOdds(eligible, asOf, fam);
  const oddsTerms = [1, 2, 3, 4, 5, 8, 9, 10, 11].map((upto) => { const e = evalOdds(dated, asOf, fam, upto); return { upto, ...e.cv, wf: e.wf.brier }; });
  const famPeers = dated.filter((p) => fam.get(p.slug)![0]), noFamPeers = dated.filter((p) => !fam.get(p.slug)![0]);
  const family = { n: famPeers.length, words: new Set(famPeers.map(leadKey)).size,
   rateWith: famPeers.filter(hasToken).length / Math.max(famPeers.length, 1),
   rateWithout: noFamPeers.filter(hasToken).length / Math.max(noFamPeers.length, 1) };
  // lanes: every protocol in exactly one
  const rankedP = P.filter(isRankable);
  const laneOf = (p: SnapshotProtocol): string => {
   if (isRankable(p)) return watch.has(p.slug) ? 'Ranked · watchlist' : p.tvl_usd >= snap.floor_usd ? 'Ranked · off-list' : 'Ranked · early';
   if (hasToken(p)) return p.mcap_usd ? 'Token · priced' : 'Token · no cap';
   if (p.category === 'CEX' || EXCHANGES.some((e) => p.name.startsWith(e))) return 'Out · exchange';
   if (p.category === 'Bridge' || p.category === 'Canonical Bridge') return 'Out · bridge';
   if (p.category === 'Liquid Staking' || p.category === 'Liquid Restaking' || p.category === 'Restaked BTC') return 'Out · staking';
   return 'Out · versioned';
  };
  const lanes = new Map<string, number>();
  P.forEach((p) => lanes.set(laneOf(p), (lanes.get(laneOf(p)) ?? 0) + 1));
  const neverRanked = P.filter((p) => !isRankable(p) && !hasToken(p)).sort((a, b) => b.tvl_usd - a.tvl_usd).slice(0, 6)
   .map((p) => ({ name: p.name, tvl: p.tvl_usd }));
  const scored = rankedP.map((p) => {
   const value = Math.exp(predictLog(vfit, p)), odds = oddsOf(p);
   return { p, value, odds, implied: Math.max(1, Math.round(odds * value)) };
  }).sort((a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : 1));
  // bootstrap rank ranges: 200 refits of both halves
  const rand = rng(20261114), rankSamples = new Map<string, number[]>(scored.map((s) => [s.p.slug, []]));
  const vBetaSamples: number[][] = [], oBetaSamples: number[][] = [];
  for (let b = 0; b < 200; b++) {
   const vSample = Array.from({ length: clean.length }, () => clean[Math.floor(rand() * clean.length)]!);
   const bf = fitValue(vSample);
   vBetaSamples.push(bf.beta);
   const dSample = Array.from({ length: dated.length }, () => Math.floor(rand() * dated.length));
   const { rate: br } = catRates(dSample.map((i) => dated[i]!), dSample.map((i) => yAll[i]!));
   const bb = fitLogit(dSample.map((i) => oddsFeats(dated[i]!, asOf, br, fam)), dSample.map((i) => yAll[i]!), 0.3);
   oBetaSamples.push(bb);
   const order = scored.map((s) => ({ slug: s.p.slug, imp: oddsOf(s.p, bb, br) * Math.exp(predictLog(bf, s.p)) }))
     .sort((a, c) => c.imp - a.imp);
   order.forEach((o, i) => rankSamples.get(o.slug)!.push(i + 1));
  }
  const rankRange = (slug: string) => {
   const s = [...rankSamples.get(slug)!].sort((a, b) => a - b);
   return [s[Math.floor(0.1 * s.length)]!, s[Math.floor(0.9 * s.length)]!] as const;
  };
  const betaSE = (samples: number[][]) => samples[0]!.map((_, j) => {
   const m = samples.reduce((s, b) => s + b[j]!, 0) / samples.length;
   return Math.sqrt(samples.reduce((s, b) => s + (b[j]! - m) ** 2, 0) / samples.length);
  });
  const rows = scored.map((s, i) => {
   const p = s.p, chain = [...p.chains].sort((a, b) => (CHAIN_FEE[a] ?? 0.6) - (CHAIN_FEE[b] ?? 0.6))[0] ?? 'Ethereum';
   const fm = farmMath(s.implied, p.tvl_usd, chain);
   const verdict = fm.perHour >= 40 ? 'Farm now' : fm.perHour >= 10 ? 'Marginal' : fm.net > 0 ? 'Thin' : 'Skip';
   const [rlo, rhi] = rankRange(p.slug);
   // what would change my mind: odds needed to reach the $40/hr Farm-now bar
   const needDrop = 40 * fm.hours + fm.fees + fm.carry;
   const flipOdds = clamp(s.odds * needDrop / Math.max(fm.drop, 1e-9), 0, 1);
   return {
     rank: i + 1, slug: p.slug, name: p.name, category: p.category, chains: p.chains,
     tvl: p.tvl_usd, chg7: p.change_7d, ageDays: ageDays(asOf, p.listed_at), listed: p.listed_at,
     watch: watch.has(p.slug), tier: watch.has(p.slug) ? 'Watchlist' : p.tvl_usd >= snap.floor_usd ? 'Off-list' : 'Early',
     odds: s.odds, value: s.value, implied: s.implied,
     p25: s.implied * Math.exp(rq.p25), p75: s.implied * Math.exp(rq.p75),
     p10: s.implied * Math.exp(rq.p10), p90: s.implied * Math.exp(rq.p90),
     catEff: Math.exp(vfit.beta[3]! * (vfit.catEff.get(p.category ?? '—') ?? 0)),
     fam: fam.get(p.slug)![0]!, sibs: Math.round(Math.expm1(fam.get(p.slug)![1]!)),
     rankLo: rlo, rankHi: rhi, verdict, net: fm.net, perHour: fm.perHour, drop: fm.drop,
     fees: fm.fees, carry: fm.carry, hours: fm.hours, flipOdds,
     steps: farmSteps(p, s.implied, s.odds, verdict, chain),
   };
  });
  const board: BoardRow[] = rows.map((r) => {
   const p = P.find((x) => x.slug === r.slug)!;
   return {
     rank: r.rank, slug: r.slug, name: r.name, category: r.category, chains: r.chains,
     tvl_usd: r.tvl, change_7d: r.chg7, mcap_usd: null, listed_at: r.listed,
     gecko_id: null, symbol: null, token_status: 'pre-token', age_days: r.ageDays,
     implied_value_usd: r.implied,
     model: { base_multiple: r.value / r.tvl, growth_pct: r.chg7 ?? 0, growth_multiplier: 1,
              maturity_multiplier: r.odds, age_days: r.ageDays },
     farm_steps: r.steps,
   };
  });
  const comps = clean.map((p, i) => ({ name: p.name, slug: p.slug, cat: p.category, tvl: p.tvl_usd, mcap: p.mcap_usd!,
   miss: Math.exp(Math.abs(vEval.looErr[i]!)), missDir: vEval.looErr[i]! >= 0 ? 'under' : 'over' })).sort((a, b) => a.tvl - b.tvl);
  const totalImplied = rows.reduce((s, r) => s + r.implied, 0);
  let checksum = 0;
  for (const r of rows) checksum = (checksum * 31 + r.implied) % 0xffffffff;
  const radar = {
   as_of: asOf, source: snap.source, floor: snap.floor_usd, total: P.length,
   watchSize: snap.watchlist.length, boardSize: rows.length, totalImplied,
   checksum: checksum.toString(16).padStart(8, '0'),
   lanes: [...lanes.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n),
   neverRanked, setAside, comps,
   value: { beta: vfit.beta, betaSE: betaSE(vBetaSamples), bias, loo: vEval.loo, wf: vEval.wf, pooled: vEval.pooled, flat: flatMiss, sizeOnly: { loo: vFlat.loo, wf: vFlat.wf, pooled: vFlat.pooled },
            cleanN: clean.length, asideN: setAside.length, rq, coverage },
   odds: { beta: obeta, betaSE: betaSE(oBetaSamples), family, all: oddsEvalAll, elig: oddsEvalElig, terms: oddsTerms, grouped: evalGrouped(dated, asOf, fam) },
   farm: FARM, rows,
   worthFarming: rows.filter((r) => r.perHour >= 40).length,
   marginal: rows.filter((r) => r.perHour >= 10 && r.perHour < 40).length,
  };
  return { board, radar };
}
export function boardIssue(board: BoardRow[], snap: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snap.watchlist.filter((s) => !slugs.has(s));
  if (missing.length) return `board misses ${missing.length} watchlist slugs`;
  if (board.length < 100 || board.length > 4000) return `board has ${board.length} rows`;
  for (let i = 1; i < board.length; i++)
   if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i}`;
  for (const r of board) {
   if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} farm steps ${r.farm_steps.length}`;
   for (const s of r.farm_steps) if (s.length < 20 || s.length > 600) return `${r.slug} step length ${s.length}`;
   if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} implied`;
  }
  return null;
}
export function parseSnapshot(text: string): Snapshot {
  const o = JSON.parse(text) as Snapshot;
  if (!Array.isArray(o.protocols) || !Array.isArray(o.watchlist)) throw new Error('snapshot shape');
  return o;
}
export const dataScript = (radar: unknown) => `window.RADAR=${JSON.stringify(radar)};\n`;
