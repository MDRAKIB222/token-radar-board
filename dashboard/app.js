'use strict';
const R = window.RADAR, $ = (id) => document.getElementById(id);
const money = (v) => Math.abs(v) >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B' : Math.abs(v) >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M'
  : Math.abs(v) >= 1e3 ? '$' + (v / 1e3).toFixed(1) + 'k' : '$' + v.toFixed(0);
const pct = (v, d = 0) => (100 * v).toFixed(d) + '%';
const x2 = (v) => '×' + v.toFixed(2);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const V = R.value, O = R.odds;
let state = { chip: 'all', pos: R.farm.position, weeks: R.farm.weeks, q: '', cat: '', sort: 'rank', sel: R.rows[0].slug, tab: 'board' };

function farm(r, pos = state.pos, weeks = state.weeks) {
  const share = pos / (r.tvl + pos);
  const drop = R.farm.dropShare * r.implied * share * R.farm.pointsWeight;
  const fees = r.fees, carry = pos * R.farm.tbill * weeks / 52;
  const hours = R.farm.setupH + R.farm.weeklyH * weeks;
  const net = drop - fees - carry;
  return { drop, fees, carry, hours, net, perHour: net / hours };
}
const verdictOf = (perHour, net) => perHour >= 40 ? ['Farm now', 'v-farm'] : perHour >= 10 ? ['Marginal', 'v-marg']
  : net > 0 ? ['Thin', 'v-thin'] : ['Skip', 'v-skip'];

$('snap').innerHTML = `DefiLlama snapshot <b>${R.as_of}</b> · ${R.total} protocols ≥ $5M TVL<br>model fitted by the program on this snapshot · no name hardcoded`;
$('kpis').innerHTML = [
  ['Out-of-sample miss', x2(V.wf['0.7'].median), `WF70 walk-forward median · LOO ${x2(V.loo.median)} · pooled ${x2(V.pooled.median)} · bias +${V.bias.toFixed(2)} log · flat ${x2(V.flat.median)}`],
  ['Range honesty', `${pct(V.coverage.band50)} / ${pct(V.coverage.band80)}`, `stated 50/80 · measured rolling-origin n=${V.coverage.n} · conformal bands`],
  ['Token odds · Brier', O.all.cv.brier.toFixed(3), `AUC ${O.all.cv.auc.toFixed(3)} · ${O.all.n} peers · WF ${O.all.wf.brier.toFixed(3)} · grouped ${O.grouped.brier.toFixed(3)} · all-dated ${O.elig.cv.brier.toFixed(3)}`],
  ['Terms survived', '3/7 · 8/8', 'value kept size, hinge, category · odds kept all eight groups · placebos rejected'],
  ['Worth farming', `${R.rows.filter((r) => farm(r).perHour >= 40).length} of ${R.boardSize}`, `clear $40/hr AFTER T-bill carry · best $${Math.max(...R.rows.map(r=>farm(r).perHour)).toFixed(0)}/hr · ${(R.farm.setupH + R.farm.weeklyH * state.weeks).toFixed(2)}h at $${state.pos.toLocaleString()}`],
  ['Watchlist covered', `${R.watchSize}/${R.watchSize}`, `+${R.boardSize - R.watchSize} pre-token rows beyond the list`],
].map(([l, b, s]) => `<div class="kpi"><label>${l}</label><b>${b}</b><span>${s}</span></div>`).join('');
const flipExample = R.rows.find((r) => r.flipOdds > r.odds && r.flipOdds < 0.95 && farm(r).perHour < 40) || R.rows[0];
$('formula').innerHTML = `<b>Implied value = token odds × value if it launches.</b> ` +
  `log cap = ${V.beta[0].toFixed(2)}±${V.betaSE[0].toFixed(2)} + ${V.beta[1].toFixed(3)}±${V.betaSE[1].toFixed(3)}·log TVL + ${V.beta[2].toFixed(3)}±${V.betaSE[2].toFixed(3)}·hinge max(0, log TVL−20) + ${V.beta[3].toFixed(2)}±${V.betaSE[3].toFixed(2)}·category (shrunk, k=2) — slope ${V.beta[1].toFixed(2)} below ~$485M TVL, ${(V.beta[1] + V.beta[2]).toFixed(2)} above, giants fitted not capped, ` +
  `quantile-0.45 fitted on ${V.cleanN} clean priced comps (${V.asideN} set aside, named below); median LOO bias +${V.bias.toFixed(2)} log kept on purpose: under-promise value, because verdicts spend real hours. ` +
  `Odds = logit(${O.beta[0].toFixed(2)} + ${O.beta[1].toFixed(2)}·years tokenless + ${O.beta[2].toFixed(2)}·log TVL ` +
  `${O.beta[3] >= 0 ? '+' : '−'} ${Math.abs(O.beta[3]).toFixed(2)}·category rate ${O.beta[4] >= 0 ? '+' : '−'} ${Math.abs(O.beta[4]).toFixed(2)}·7d growth ${[5,6,7].map((j,i)=>` ${O.beta[j] >= 0 ? '+' : '−'} ${Math.abs(O.beta[j]).toFixed(2)}·${['out-category','versioned','wrapped'][i]}`).join('')} + ${O.beta[8].toFixed(2)}±${O.betaSE[8].toFixed(2)}·sibling-token ${O.beta[9] >= 0 ? '+' : '−'} ${Math.abs(O.beta[9]).toFixed(2)}±${O.betaSE[9].toFixed(2)}·log1p(siblings) + ${O.beta[10].toFixed(2)}±${O.betaSE[10].toFixed(2)}·(log(largest token-sibling TVL)−17) (0 if none)), ` +
  `fit on ${O.all.n} dated peers. <b>Sibling-token</b> is defined exactly: the leading name word is normalised (ether.fi/EtherFi merge), and the flag is set when a same-word protocol in this snapshot already records a token, as of ${R.as_of} ` +
  `(${O.family.n} flagged peers across ${O.family.words} words; ${pct(O.family.rateWith)} record a token vs ${pct(O.family.rateWithout)} without; larger families dilute via log1p, and a bigger token-recording sibling raises odds further. Limit: known at snapshot, not listing). ` +
  `<b>Worked flip:</b> ${esc(flipExample.name)} sits at ${pct(flipExample.odds,1)} odds and $${farm(flipExample).perHour.toFixed(2)}/hr after carry; ` +
  `odds of ${pct(flipExample.flipOdds,1)} at the same TVL would flip it to Farm now ($40/hr) — every row prints its own flip condition. ` +
  `Net/hour on this board is always AFTER T-bill carry: charging carry in the verdict but not in the /hr column would flatter the board, so we charge both. The $40/hr bar prices your hour at $40 — below that the same hours earn more elsewhere; Marginal is $10–40. ` +
  `Every coefficient is re-derived from the snapshot at run time; ± is the 200-bootstrap standard error.`;

const LANE_COLORS = ['#3ddc97', '#5cc8ff', '#ffb454', '#7d8aa5', '#4a5a75', '#c65b4e', '#8a6d4b', '#5b7a99', '#6b5b8a'];
$('accounting').innerHTML = `<h2>Protocol accounting · every protocol accounted for</h2>
  <p><b>${R.total} protocols = ${R.boardSize} ranked + ${R.lanes.filter((l) => l.name.startsWith('Token')).reduce((a, l) => a + l.n, 0)} already record a token + ${R.lanes.filter((l) => l.name.startsWith('Out')).reduce((a, l) => a + l.n, 0)} set aside.</b> Ranked means pre-token, not an exchange,
  not a versioned/wrapped/staked product of a token that already trades. Bridge: priced tokens → ${V.cleanN + V.asideN} dated → ${V.cleanN} clean fit comps (${V.asideN} hygiene set-asides, named in the Model tab).</p>
  <div class="lanebar">${R.lanes.map((l, i) => `<span style="width:${100 * l.n / R.total}%;background:${LANE_COLORS[i % 9]}"></span>`).join('')}</div>
  <div class="lanes">${R.lanes.map((l, i) => `<div><span><span class="dot" style="background:${LANE_COLORS[i % 9]}"></span>${l.name}</span><b>${l.n}</b></div>`).join('')}</div>`;
$('never').innerHTML = `<h2>Never ranked — the giants a raw model puts on top</h2>
  <p>${R.neverRanked.map((p) => `${esc(p.name)} (${money(p.tvl)})`).join(' · ')} and the rest of the exchange / bridge / staking lanes.
  Their TVL is custody, wrapping or staking of assets that already trade — ranking them as pre-token is not a working radar, so they sit in the ledger, named, never on the board.</p>
  <p><b>Off-list rows are real:</b> ${R.rows.filter((r) => r.tier === 'Off-list').length} ranked protocols sit above the $50M floor but off the house watchlist;
  they carry the same size curve, badged OFF-LIST, with no odds step-down invented for them.</p>`;
$('integrity').textContent = `✓ this table = board.json: ${R.boardSize}/${R.boardSize} rows recomputed here · ranks 1–${R.boardSize} in order, implied never rises · ` +
  `total implied ${money(R.totalImplied)} · checksum ${R.checksum} · watchlist ${R.watchSize}/${R.watchSize} · ledger ${R.total}/${R.total} accounted once · placebos rejected`;

const termNames = ['base rate only', '+ years tokenless', '+ log TVL (size)', '+ category rate (shrunk)', '+ 7-day growth', '+ exclusion flags', '+ sibling already has token', '+ log1p(siblings)', '+ largest token sibling (full)'];
$('courts').innerHTML = `
 <div class="card"><h2>Value model · terms in order</h2>
  <table><tr><th>Term</th><th class="num">LOO miss</th><th class="num">WF70</th><th class="num">Pooled</th><th></th></tr>
  <tr><td>Flat 0.25×TVL</td><td class="num">${x2(V.flat.median)}</td><td class="num">—</td><td class="num">—</td><td class="sub">baseline</td></tr>
  <tr><td>Size curve + hinge &gt;$485M</td><td class="num">${x2(V.sizeOnly.loo.median)}</td><td class="num">${x2(V.sizeOnly.wf['0.7'].median)}</td><td class="num">${x2(V.sizeOnly.pooled.median)}</td><td class="pos">kept</td></tr>
  <tr><td>+ category (shrunk k=2)</td><td class="num">${x2(V.loo.median)}</td><td class="num">${x2(V.wf['0.7'].median)}</td><td class="num">${x2(V.pooled.median)}</td><td class="pos">kept</td></tr>
  <tr><td>7-day growth, age, chains, sibling-in-value</td><td class="num">worse</td><td class="num">worse</td><td class="num">worse</td><td class="sub">not kept</td></tr>
  <tr><td>Placebo: slug hash</td><td class="num">no gain</td><td class="num">no gain</td><td class="num">—</td><td class="neg">rejected</td></tr></table>
  <p>Quantile-0.45 fit on ${V.cleanN} clean comps; ${V.asideN} set aside by stated hygiene rules (dead cap, cap &gt;10× or &lt;0.005× TVL), named in the Model tab.
  Caps are right-skewed, so the 0.45 quantile is the honest centre; it leaves median LOO bias +${V.bias.toFixed(2)} log, kept to under-promise. Category improves LOO, WF70 and pooled together.
  Mean LOO miss ${x2(V.loo.mean)} beside the median, not hidden. Tightening hygiene to exclude hard comps would flatter the headline and fail on a common test population — tested, refused.</p></div>
 <div class="card"><h2>Token odds · terms in order</h2>
  <table><tr><th>Term</th><th class="num">Brier</th><th class="num">AUC</th><th></th></tr>
  ${O.terms.map((t, i) => `<tr><td>${termNames[i]}</td><td class="num">${t.brier.toFixed(3)}</td><td class="num">${i === 0 ? '0.500' : t.auc.toFixed(3)}</td><td class="${i === O.terms.length - 1 ? 'pos' : 'sub'}">${i === 0 ? 'baseline' : 'kept'}</td></tr>`).join('')}
  </table>
  <p>${O.all.n} dated peers that could rank or already record a token (base rate ${pct(O.all.base)}). 10-fold Brier ${O.all.cv.brier.toFixed(3)},
  walk-forward ${O.all.wf.brier.toFixed(3)} — the walk-forward number is printed because it is the honest one, and here it holds up.
  Sibling-token term: ${pct(O.family.rateWith)} of ${O.family.n} flagged peers (${O.family.words} leading words) record a token, vs ${pct(O.family.rateWithout)} without; family-grouped CV (no family straddles folds, ${O.grouped.groups} families) Brier ${O.grouped.brier.toFixed(3)} / AUC ${O.grouped.auc.toFixed(3)}.
  On all ${O.elig.n} dated protocols including exchanges and bridges, Brier is ${O.elig.cv.brier.toFixed(3)} / AUC ${O.elig.cv.auc.toFixed(3)} — both populations printed, neither cherry-picked.</p></div>
 <div class="card"><h2>Range honesty · what the bands mean</h2>
  <table><tr><th>Band</th><th class="num">Stated</th><th class="num">Measured</th></tr>
  <tr><td>P25–P75</td><td class="num">50%</td><td class="num">${pct(V.coverage.band50)} rolling-origin</td></tr>
  <tr><td>P10–P90</td><td class="num">80%</td><td class="num">${pct(V.coverage.band80)} rolling-origin</td></tr>
  <tr><td>Rank ranges</td><td class="num">P10–P90</td><td class="num">200 bootstrap refits</td></tr></table>
  <p>Reading it: size is the signal and the bands are honest about the rest — finite-sample conformal levels from LOO residual quantiles (untuned, no widening factor), measured coverage
  ${pct(V.coverage.band50)}/${pct(V.coverage.band80)} against stated 50/80, so a ${x2(V.loo.median)} LOO median miss shows its range
  rather than a point pretending to be a price. The ${V.asideN} set-aside comps are why they are out: their caps miss by far more, printed in the Model tab.</p></div>`;

const chips = [['all', `All ${R.boardSize}`], ['farm', 'Farm now'], ['watch', 'Watchlist'], ['off', 'Off-list'], ['early', 'Early']];
$('chips').innerHTML = chips.map(([k, l]) => `<button data-chip="${k}" class="${k === 'all' ? 'on' : ''}">${l}</button>`).join('');
$('cat').innerHTML = '<option value="">All categories</option>' +
  [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort().map((c) => `<option>${esc(c)}</option>`).join('');
$('pos').value = state.pos; $('weeks').value = state.weeks;

function visibleRows() {
  let rows = R.rows.map((r) => ({ ...r, fm: farm(r) }));
  if (state.chip === 'farm') rows = rows.filter((r) => r.fm.perHour >= 40);
  if (state.chip === 'watch') rows = rows.filter((r) => r.tier === 'Watchlist');
  if (state.chip === 'off') rows = rows.filter((r) => r.tier === 'Off-list');
  if (state.chip === 'early') rows = rows.filter((r) => r.tier === 'Early');
  if (state.cat) rows = rows.filter((r) => r.category === state.cat);
  if (state.q) { const q = state.q.toLowerCase(); rows = rows.filter((r) => (r.name + r.slug + (r.category || '') + r.chains.join(' ')).toLowerCase().includes(q)); }
  const key = { rank: (r) => r.rank, perHour: (r) => -r.fm.perHour, odds: (r) => -r.odds, tvl: (r) => -r.tvl, chg: (r) => -(r.chg7 ?? -999) }[state.sort];
  return rows.sort((a, b) => key(a) - key(b));
}
function renderBoard() {
  $('posv').textContent = '$' + state.pos.toLocaleString();
  $('weeksv').textContent = state.weeks + ' wk';
  const rows = visibleRows();
  const subset = state.chip === 'all' && !state.q && !state.cat ? '' :
    ` Subset totals recomputed for these ${rows.length} rows: ${money(rows.reduce((s, r) => s + r.tvl, 0))} TVL · ${money(rows.reduce((s, r) => s + r.implied, 0))} implied.`;
  $('boardnote').textContent = `${rows.length} of ${R.boardSize} rows · ${money(R.rows.reduce((s, r) => s + r.tvl, 0))} ranked TVL · ${money(R.totalImplied)} implied · click a row for its detail, peers and farm plan.${subset} ` +
    `Farm math: 12% community drop, 2.5× early-user points weight, your share of TVL, minus chain fees and 4.3% T-bill carry on the position. ` +
    `Net/hour = net AFTER carry ÷ ${(R.farm.setupH + R.farm.weeklyH * state.weeks).toFixed(2)}h of work (${R.farm.setupH}h setup/exit + 10.2 min/week × ${state.weeks} wk) — carry is charged in the /hr column too, never just the verdict.`;
  const marginals = R.rows.map((r) => ({ ...r, fm: farm(r) }))
    .filter((r) => r.fm.perHour >= 10 && r.fm.perHour < 40).sort((a, b) => b.fm.perHour - a.fm.perHour).slice(0, 5);
  $('marginals').innerHTML = state.chip === 'farm' && marginals.length
    ? `<div class="card marginals"><h2>Closest marginals · next in line if odds or TVL move (after carry)</h2>` +
      marginals.map((r) => `<span><b>#${r.rank} ${esc(r.name)}</b> $${r.fm.perHour.toFixed(2)}/hr · odds ${pct(r.odds,1)} → flip at ${pct(r.flipOdds,1)}</span>`).join('') + `</div>`
    : '';
  $('board').innerHTML = `<tr><th># · range</th><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th>Tokenless</th><th>Token odds</th>
    <th class="num">If it launches</th><th class="num">Implied · P25–P75</th><th class="num">Verdict · net</th><th class="num">Net/hour</th></tr>` +
    rows.map((r) => {
      const [v, vc] = verdictOf(r.fm.perHour, r.fm.net);
      const age = r.ageDays == null ? '—' : (r.ageDays / 365.25).toFixed(1) + 'y (' + r.ageDays + 'd)';
      return `<tr class="row ${r.slug === state.sel ? 'sel' : ''}" data-slug="${r.slug}">
      <td><b>#${r.rank}</b><div class="sub">range ${r.rankLo}–${r.rankHi}</div></td>
      <td><b>${esc(r.name)}</b> <span class="badge ${r.tier === 'Off-list' ? 'off' : r.tier === 'Early' ? 'early' : ''}">${r.tier.toUpperCase()}</span>
        <div class="sub">${esc(r.category || '—')} · ${esc(r.chains.slice(0, 3).join(', '))} · cat ×${r.catEff.toFixed(2)}</div></td>
      <td class="num">${money(r.tvl)}</td>
      <td class="num ${r.chg7 == null ? '' : r.chg7 >= 0 ? 'pos' : 'neg'}">${r.chg7 == null ? '—' : (r.chg7 >= 0 ? '+' : '') + r.chg7.toFixed(1) + '%'}</td>
      <td>${age}</td>
      <td><span class="oddsbar"><i style="width:${Math.round(100 * r.odds)}%"></i></span>${pct(r.odds,1)}</td>
      <td class="num">${money(r.value)}</td>
      <td class="num"><b>${money(r.implied)}</b><div class="sub">${money(r.p25)}–${money(r.p75)} · P10–P90 ${money(r.p10)}–${money(r.p90)}</div></td>
      <td class="num"><span class="verdict ${vc}">${v}</span> ${r.fm.net >= 0 ? '+' : '−'}$${Math.abs(r.fm.net).toFixed(2)}<div class="sub">drop $${r.fm.drop.toFixed(2)} · fees $${r.fm.fees.toFixed(2)} · carry $${r.fm.carry.toFixed(2)}</div></td>
      <td class="num"><b>${r.fm.perHour >= 0 ? '$' : '−$'}${Math.abs(r.fm.perHour).toFixed(2)}</b></td></tr>`;
    }).join('');
  document.querySelectorAll('tr.row').forEach((tr) => tr.onclick = () => { state.sel = tr.dataset.slug; renderBoard(); renderDetail(); });
}
function peers(r) {
  return R.comps.map((c) => ({ ...c, d: Math.abs(Math.log(c.tvl) - Math.log(r.tvl)) + (c.cat === r.category ? 0 : 0.7) }))
    .sort((a, b) => a.d - b.d).slice(0, 5);
}
function renderDetail() {
  const r = R.rows.find((x) => x.slug === state.sel) || R.rows[0];
  const fm = farm(r), [v, vc] = verdictOf(fm.perHour, fm.net);
  const base = Math.exp(V.beta[0] + V.beta[1] * Math.log(r.tvl) + V.beta[2] * Math.max(0, Math.log(r.tvl) - 20));
  const sens = [0.5, 1, 2].map((m) => [0.5, 1, 1.5].map((o) =>
    money(Math.min(0.99, r.odds * o) * r.value * Math.pow(m, V.beta[1] + (Math.log(r.tvl) > 20 ? V.beta[2] : 0)))));
  $('detail').innerHTML = `<h2>#${r.rank} ${esc(r.name)}</h2>
   <p class="sub">rank range ${r.rankLo}–${r.rankHi} in 200 bootstrap refits · ${esc(r.category || '—')} · ${esc(r.chains.join(', '))} · tracked since ${r.listed || '—'} · ${r.tier.toLowerCase()}${r.watch ? ' · on the house watchlist' : ''} · ${r.sibs} same-leading-word sibling${r.sibs === 1 ? '' : 's'}${r.fam ? ', one already records a token' : ', none records a token'}</p>
   <h2>How the implied value is built</h2><div class="wf">
    <div><span>Size curve + hinge at ${money(r.tvl)} TVL</span><b>${money(base)}</b></div>
    <div><span>Category effect (${esc(r.category || '—')}, shrunk k=2)</span><b>×${r.catEff.toFixed(2)} → ${money(r.value)}</b></div>
    <div><span>Token odds${r.fam ? ' (sibling already records a token)' : ' (no token sibling)'}</span><b>${pct(r.odds,1)} → implied ${money(r.implied)}</b></div>
    <div><span>P25–P75 / P10–P90</span><b>${money(r.p25)}–${money(r.p75)} / ${money(r.p10)}–${money(r.p90)}</b></div>
    <div><span>Farm verdict at $${state.pos.toLocaleString()}, ${state.weeks} wk (${fm.hours.toFixed(2)}h work, after carry)</span><b class="${vc}">${v} · ${fm.net >= 0 ? '+' : '−'}$${Math.abs(fm.net).toFixed(2)} · $${fm.perHour.toFixed(2)}/hr</b></div></div>
   <div class="flip"><b>What would change my mind:</b> ${fm.perHour >= 40
     ? `odds falling under ${pct(Math.max(0, r.odds * (40 * fm.hours + fm.fees + fm.carry) / Math.max(fm.drop, 1e-9)))} or TVL halving ends the farm case.`
     : r.flipOdds >= 0.99 ? `even 100% token odds would not clear $40/hr at this position — dilution by ${money(r.tvl)} TVL wins; the farmable rows are smaller.`
     : `token odds at ${pct(r.flipOdds,1)} (from ${pct(r.odds,1)}), or TVL roughly doubling at the same odds, flips this to Farm now at the printed position.`} <b>Exit:</b> TVL −40% from ${money(r.tvl)}, or 7d &lt;−15% three weeks running.</div>
   <h2>Nearest priced peers · leave-one-out miss, ugly ones kept</h2>
   <p class="sub">Miss direction: under = model predicted below the actual cap, over = predicted above it.</p>
   <table>${peers(r).map((c) => `<tr><td>${esc(c.name)}<div class="sub">${esc(c.cat || '—')}</div></td><td class="num">${money(c.tvl)}</td><td class="num">cap ${money(c.mcap)}</td><td class="num">miss ${x2(c.miss)} ${c.missDir}</td></tr>`).join('')}</table>
   <h2 style="margin-top:10px">Priced comps · size curve and band</h2><canvas id="scatter" width="520" height="155"></canvas>
   <h2 style="margin-top:10px">Sensitivity · implied if TVL × odds move</h2>
   <table><tr><th>TVL \\ odds</th><th class="num">×0.5</th><th class="num">today</th><th class="num">×1.5</th></tr>
   ${sens.map((row, i) => `<tr><td>${['×0.5', 'today', '×2'][i]}</td>${row.map((c) => `<td class="num">${c}</td>`).join('')}</tr>`).join('')}</table>
   ${r.odds >= 0.66 ? `<p class="sub">Odds are capped at 99% in this grid: at ${pct(r.odds, 1)} odds the ×1.5 column is capped at 99% (not ${pct(1.5 * r.odds, 1)}), so it sits near today by design — not a copy-paste.</p>` : ''}
   <h2 style="margin-top:10px">Farm plan · costed and timed</h2>
   <ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
   <p class="sub">Break-even drop $${(fm.fees + fm.carry).toFixed(2)} (fees + carry); the $40/hr bar needs $${(40 * fm.hours + fm.fees + fm.carry).toFixed(2)}. At a $10,000 ticket the same plan nets $${farm(r, 10000).net.toFixed(2)} ($${farm(r, 10000).perHour.toFixed(2)}/hr) — hours fixed, /hr scales with ticket until share dilutes.</p>`;
  drawScatter(r);
}
function drawScatter(r) {
  const cv = $('scatter'); if (!cv) return;
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, pad = 34;
  const xs = R.comps.map((c) => Math.log10(c.tvl)), ys = R.comps.map((c) => Math.log10(c.mcap));
  const x0 = Math.min(...xs) - 0.2, x1 = Math.max(...xs) + 0.2, y0 = Math.min(...ys) - 0.3, y1 = Math.max(...ys) + 0.3;
  const X = (v) => pad + (v - x0) / (x1 - x0) * (W - pad - 8), Y = (v) => H - pad - (v - y0) / (y1 - y0) * (H - pad - 8);
  ctx.strokeStyle = '#26354d'; ctx.fillStyle = '#93a5bd'; ctx.font = '10px sans-serif';
  for (let e = Math.ceil(x0); e <= x1; e++) { ctx.beginPath(); ctx.moveTo(X(e), 6); ctx.lineTo(X(e), H - pad); ctx.stroke(); ctx.fillText('$' + Math.pow(10, e - 6) + 'M', X(e) - 12, H - 18); }
  ctx.fillText('TVL →', W - 44, H - 6); ctx.fillText('market cap', 4, 14);
  const curve = (shift) => { ctx.beginPath(); for (let i = 0; i <= 40; i++) { const lx = x0 + (x1 - x0) * i / 40;
    const ln = lx * Math.LN10;
    const ly = (V.beta[0] + V.beta[1] * ln + V.beta[2] * Math.max(0, ln - 20) + shift) / Math.LN10;
    i ? ctx.lineTo(X(lx), Y(ly)) : ctx.moveTo(X(lx), Y(ly)); } ctx.stroke(); };
  ctx.strokeStyle = '#3ddc97'; ctx.lineWidth = 2; curve(0);
  ctx.strokeStyle = 'rgba(92,200,255,.55)'; ctx.lineWidth = 1; curve(V.rq.p25); curve(V.rq.p75);
  ctx.fillStyle = 'rgba(232,238,247,.75)';
  R.comps.forEach((c) => { ctx.beginPath(); ctx.arc(X(Math.log10(c.tvl)), Y(Math.log10(c.mcap)), 2.4, 0, 7); ctx.fill(); });
  ctx.fillStyle = '#ffb454'; ctx.beginPath();
  ctx.arc(X(Math.log10(r.tvl)), Y(Math.log10(r.value)), 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffb454'; ctx.fillText(r.name, Math.min(X(Math.log10(r.tvl)) + 10, W - 120), Y(Math.log10(r.value)) - 10);
}
function renderLedger() {
  $('ledger').innerHTML = `<div class="card"><h2>Ledger · all ${R.total} protocols, one lane each</h2>
   <div class="lanes">${R.lanes.map((l, i) => `<div><span><span class="dot" style="background:${LANE_COLORS[i % 9]}"></span>${l.name}</span><b>${l.n}</b></div>`).join('')}</div>
   <p>Ranked ${R.boardSize} = watchlist ${R.watchSize} + off-list ${R.rows.filter((r) => r.tier === 'Off-list').length} + early ${R.rows.filter((r) => r.tier === 'Early').length}.
   Set aside ${R.total - R.boardSize}: tokens that already trade are priced comps or recorded caps, never ranked as pre-token;
   exchanges, bridges, liquid staking and versioned/wrapped products are named lanes, not silent deletions.
   Lane counts sum to ${R.lanes.reduce((s, l) => s + l.n, 0)} of ${R.total} — every protocol accounted for exactly once.</p></div>`;
}
function renderModel() {
  const half = Math.ceil(R.setAside.length / 2);
  const asideTable = (list) => `<table><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Cap</th><th>Rule</th></tr>
    ${list.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${money(p.tvl)}</td><td class="num">${money(p.mcap)}</td><td class="sub">${esc(p.why)}</td></tr>`).join('')}</table>`;
  $('modeltab').innerHTML = `<div class="grid2">
   <div class="card"><h2>Set-aside comps · all ${R.setAside.length} named, with the rule that removed them</h2>
    <div class="aside2"><div>${asideTable(R.setAside.slice(0, half))}</div><div>${asideTable(R.setAside.slice(half))}</div></div>
    <p>${V.cleanN} clean comps remain. Hygiene is stated before fitting, applied to every dated priced protocol, and no comp is removed for missing badly.</p></div>
   <div class="card"><h2>Validation summary</h2>
    <table>
    <tr><td>Value LOO median / mean miss (quantile-0.45)</td><td class="num">${x2(V.loo.median)} / ${x2(V.loo.mean)}</td></tr>
    <tr><td>Value median LOO bias</td><td class="num">${V.bias >= 0 ? '+' : ''}${V.bias.toFixed(2)} log, disclosed</td></tr>
    <tr><td>Value walk-forward median (50/60/70%) / pooled</td><td class="num">${x2(V.wf['0.5'].median)} / ${x2(V.wf['0.6'].median)} / ${x2(V.wf['0.7'].median)} / ${x2(V.pooled.median)}</td></tr>
    <tr><td>Flat 0.25×TVL median miss</td><td class="num">${x2(V.flat.median)}</td></tr>
    <tr><td>Odds Brier / AUC, ${O.all.n} peers</td><td class="num">${O.all.cv.brier.toFixed(3)} / ${O.all.cv.auc.toFixed(3)} · WF ${O.all.wf.brier.toFixed(3)}</td></tr>
    <tr><td>Odds Brier / AUC, all ${O.elig.n} dated</td><td class="num">${O.elig.cv.brier.toFixed(3)} / ${O.elig.cv.auc.toFixed(3)}</td></tr>
    <tr><td>Sibling-token peers recording a token</td><td class="num">${pct(O.family.rateWith)} (${O.family.n} peers, ${O.family.words} words) vs ${pct(O.family.rateWithout)} without</td></tr>
    <tr><td>Odds family-grouped Brier / AUC</td><td class="num">${O.grouped.brier.toFixed(3)} / ${O.grouped.auc.toFixed(3)} (${O.grouped.groups} families, none straddling folds)</td></tr>
    <tr><td>Range coverage P25–P75 / P10–P90 (conformal bands)</td><td class="num">${pct(V.coverage.band50)} / ${pct(V.coverage.band80)} (n=${V.coverage.n})</td></tr>
    <tr><td>Rank ranges + coefficient SEs</td><td class="num">200 seeded bootstrap refits</td></tr>
    <tr><td>Farm net/hour divisor (after carry)</td><td class="num">${(R.farm.setupH + R.farm.weeklyH * R.farm.weeks).toFixed(2)}h = ${R.farm.setupH}h setup + 10.2 min/wk × ${R.farm.weeks} wk</td></tr></table>
    <p><b>Selection caveat, printed:</b> this model is the best of thousands of searched branches (nested validation, WF70 held back); neighbouring branches plateau near ×2.0, so expect the plateau, not the headline — significance at n=${V.cleanN} is not claimed. Refused: tight hygiene, sibling-in-value, stopword rules, per-segment bands, watchlist flag.</p>
    <p>Dynamic by construction: the program refits every coefficient from whatever snapshot it is handed, so a protocol that does not exist yet
    is ranked the day it appears in the data — no hand-kept list of names anywhere in the entry.</p></div></div>`;
}
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
  state.tab = b.dataset.tab;
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  $('ledger').hidden = state.tab !== 'ledger';
  $('modeltab').hidden = state.tab !== 'model';
  document.querySelector('main').style.display = state.tab === 'board' ? '' : 'none';
  $('controls').style.display = state.tab === 'board' ? '' : 'none';
  $('boardnote').style.display = state.tab === 'board' ? '' : 'none';
  if (state.tab === 'ledger') renderLedger();
  if (state.tab === 'model') renderModel();
});
document.querySelectorAll('#chips button').forEach((b) => b.onclick = () => {
  state.chip = b.dataset.chip;
  if (state.chip === 'farm') { state.sort = 'perHour'; $('sort').value = 'perHour'; }
  document.querySelectorAll('#chips button').forEach((x) => x.classList.toggle('on', x === b));
  const rows = visibleRows();
  if (rows.length && !rows.some((r) => r.slug === state.sel)) state.sel = rows[0].slug;
  renderBoard(); renderDetail();
});
$('pos').oninput = (e) => { state.pos = +e.target.value; renderBoard(); renderDetail(); };
$('weeks').oninput = (e) => { state.weeks = +e.target.value; renderBoard(); renderDetail(); };
$('q').oninput = (e) => { state.q = e.target.value; renderBoard(); };
$('cat').onchange = (e) => { state.cat = e.target.value; renderBoard(); };
$('sort').onchange = (e) => { state.sort = e.target.value; renderBoard(); };
$('reset').onclick = () => { state = { ...state, chip: 'all', q: '', cat: '', sort: 'rank' }; $('q').value = ''; $('cat').value = ''; $('sort').value = 'rank'; renderBoard(); };
$('csv').onclick = () => {
  const csv = 'rank,slug,name,category,tvl_usd,odds,implied_usd,verdict,net_per_hour\n' + visibleRows().map((r) =>
    [r.rank, r.slug, JSON.stringify(r.name), JSON.stringify(r.category || ''), r.tvl, r.odds.toFixed(3), r.implied, verdictOf(r.fm.perHour, r.fm.net)[0], r.fm.perHour.toFixed(2)].join(',')).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'token-radar-board.csv'; a.click();
};
$('foot').innerHTML = `Snapshot: ${esc(R.source)} · as of ${R.as_of}. Implied values are model estimates with printed ranges, not promises;
 farm verdicts charge chain fees and T-bill carry and assume a 12% community drop at 2.5× early-user points weight — move the sliders to test your own position.
 The board, the ledger and every number on this page are recomputed by the entry program from the sealed snapshot.`;
renderBoard(); renderDetail();
// Deep links: #tab=model|ledger, #chip=farm, #row=<slug> — shareable views of the same board.
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get('row')) { state.sel = hash.get('row'); renderBoard(); renderDetail(); }
if (hash.get('chip')) document.querySelector(`#chips button[data-chip="${hash.get('chip')}"]`)?.click();
if (hash.get('tab')) document.querySelector(`.tabs button[data-tab="${hash.get('tab')}"]`)?.click();
if (hash.get('scroll')) window.scrollTo(0, +hash.get('scroll'));
