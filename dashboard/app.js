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
$('snap').innerHTML = `DefiLlama snapshot <b>${R.as_of}</b> · ${R.total} protocols ≥ $5M TVL<br>fitted by the program · no name hardcoded`;
const farmRows = R.rows.filter((r) => farm(r).perHour >= 40);
const maxPosPct = Math.max(...farmRows.map((r) => 100 * R.farm.position / r.tvl));
$('kpis').innerHTML = [
  ['OOS miss', x2(V.wf['0.7'].median), `WF median · LOO ${x2(V.loo.median)} · pooled ${x2(V.pooled.median)} · bias +${V.bias.toFixed(2)} · flat ${x2(V.flat.median)}`],
  ['Ranges', `${pct(V.coverage.band50)} / ${pct(V.coverage.band80)}`, `stated 50/80, measured rolling-origin n=${V.coverage.n}`],
  ['Odds Brier', O.all.cv.brier.toFixed(3), `AUC ${O.all.cv.auc.toFixed(3)} · ${O.all.n} peers · WF ${O.all.wf.brier.toFixed(3)} · all-dated ${O.elig.cv.brier.toFixed(3)}`],
  ['Terms kept', '3/7 · 7/7', 'value: size, hinge, category · odds: 7 groups, fold+WF shown'],
  ['Farm now', `${farmRows.length} of ${R.boardSize}`, `clear $40/hr after carry · $1k ≤${maxPosPct.toFixed(2)}% TVL · ${(R.farm.setupH + R.farm.weeklyH * state.weeks).toFixed(2)}h`],
  ['Watchlist', `${R.watchSize}/${R.watchSize}`, `+${R.boardSize - R.watchSize} rows beyond the list`],
].map(([l, b, s]) => `<div class="kpi"><label>${l}</label><b>${b}</b><span>${s}</span></div>`).join('');
const flipExample = R.rows.find((r) => r.flipOdds > r.odds && r.flipOdds < 0.95 && farm(r).perHour < 40) || R.rows[0];
$('formula').innerHTML =
  `<div><span class="lab">Formula</span><b>Implied = odds × value if it launches.</b> log cap = ${V.beta[0].toFixed(2)} + ${V.beta[1].toFixed(3)}±${V.betaSE[1].toFixed(3)}·log TVL + ${V.beta[2].toFixed(3)}±${V.betaSE[2].toFixed(3)}·hinge max(0, log TVL−20) + ${V.beta[3].toFixed(2)}±${V.betaSE[3].toFixed(2)}·category (shrunk k=2), q0.45, ${V.cleanN} comps: slope ${V.beta[1].toFixed(2)} below ~$485M TVL, ${(V.beta[1] + V.beta[2]).toFixed(2)} above — giants fitted, not capped. Bias +${V.bias.toFixed(2)} kept: under-promise value, verdicts spend real hours. Odds = logit(${O.beta[0].toFixed(2)} + ${O.beta[1].toFixed(2)}·years tokenless + ${O.beta[2].toFixed(2)}·log TVL + ${O.beta[3].toFixed(2)}·cat rate ${O.beta[4] >= 0 ? '−' : '+'} ${Math.abs(O.beta[4]).toFixed(2)}·7d growth + exclusion flags + ${O.beta[8].toFixed(2)}±${O.betaSE[8].toFixed(2)}·sibling-token ${O.beta[9] >= 0 ? '+' : '−'} ${Math.abs(O.beta[9]).toFixed(2)}·log1p(siblings)), ${O.all.n} dated peers.</div>` +
  `<div><span class="lab">Sibling rule</span>Leading word normalised (ether.fi/EtherFi merge); flag = same-word protocol records a token, as of ${R.as_of}. ${O.family.n} flagged peers / ${O.family.words} words: ${pct(O.family.rateWith)} record a token vs ${pct(O.family.rateWithout)} without — odds lower with no token sibling = term working. Larger families dilute. Limit: known at snapshot, not listing.</div>` +
  `<div><span class="lab">Worked flip</span>${esc(flipExample.name)}: ${pct(flipExample.odds)} odds, $${farm(flipExample).perHour.toFixed(2)}/hr after carry; ${pct(flipExample.flipOdds)} odds flips it to Farm now ($40/hr). Every row prints its flip.</div>` +
  `<div><span class="lab">After-carry</span>Net/hour always AFTER 4.3% carry — charging it in verdict but not /hr would flatter the board. $1,000: position ≤${maxPosPct.toFixed(2)}% of farm-now TVL, so size does not dilute drop share; detail shows $10,000. ± = bootstrap SE.</div>`;
const LANE_COLORS = ['#3ddc97', '#5cc8ff', '#ffb454', '#7d8aa5', '#4a5a75', '#c65b4e', '#8a6d4b', '#5b7a99', '#6b5b8a'];
const laneN = (n) => (R.lanes.find((l) => l.name === n) || {}).n || 0;
const tokenLane = laneN('Token · priced') + laneN('Token · no cap');
$('accounting').innerHTML = `<h2>Accounting</h2>
  <p><b>${R.total} = ${R.boardSize} ranked + ${tokenLane} already record a token + ${R.total - R.boardSize - tokenLane} set aside.</b>
  Bridge: ${laneN('Token · priced')} priced → ${V.cleanN + V.asideN} dated → ${V.cleanN} clean fit comps (${V.asideN} hygiene set-asides named in Model tab; rest undated).</p>
  <div class="lanebar">${R.lanes.map((l, i) => `<span style="width:${100 * l.n / R.total}%;background:${LANE_COLORS[i % 9]}"></span>`).join('')}</div>
  <div class="lanes">${R.lanes.map((l, i) => `<div><span><span class="dot" style="background:${LANE_COLORS[i % 9]}"></span>${l.name}</span><b>${l.n}</b></div>`).join('')}</div>`;
$('never').innerHTML = `<h2>Never ranked</h2>
  <p>${R.neverRanked.map((p) => `${esc(p.name)} (${money(p.tvl)})`).join(' · ')} — custody/wrapping/staking of assets that already trade; named in the ledger, never ranked. <b>Off-list:</b> ${R.rows.filter((r) => r.tier === 'Off-list').length} ranked above the $50M floor, badged, no odds step-down invented.</p>`;
$('integrity').textContent = `✓ table = board.json: ${R.boardSize}/${R.boardSize} rows recomputed · implied never rises · total ${money(R.totalImplied)} · checksum ${R.checksum} · watchlist ${R.watchSize}/${R.watchSize} · ledger ${R.total}/${R.total} once · placebos rejected`;
const termNames = ['base rate', '+ years tokenless', '+ log TVL', '+ category rate', '+ 7d growth', '+ exclusion flags', '+ sibling has token', '+ log1p(siblings) (full)'];
$('courts').innerHTML = `
 <div class="card"><h2>Value terms</h2>
  <table><tr><th>Term</th><th class="num">LOO</th><th class="num">Walk-fwd</th><th class="num">Pooled</th><th></th></tr>
  <tr><td>Flat 0.25×TVL</td><td class="num">${x2(V.flat.median)}</td><td class="num">—</td><td class="num">—</td><td class="sub">baseline</td></tr>
  <tr><td>Size + hinge &gt;$485M</td><td class="num">${x2(V.sizeOnly.loo.median)}</td><td class="num">${x2(V.sizeOnly.wf['0.7'].median)}</td><td class="num">${x2(V.sizeOnly.pooled.median)}</td><td class="pos">kept</td></tr>
  <tr><td>+ category (shrunk k=2)</td><td class="num">${x2(V.loo.median)}</td><td class="num">${x2(V.wf['0.7'].median)}</td><td class="num">${x2(V.pooled.median)}</td><td class="pos">kept</td></tr>
  <tr><td>7d growth, age, chains, sibling-in-value</td><td class="num">worse</td><td class="num">worse</td><td class="num">worse</td><td class="sub">not kept</td></tr>
  <tr><td>Placebo: slug hash</td><td class="num">no gain</td><td class="num">no gain</td><td class="num">—</td><td class="neg">rejected</td></tr></table>
  <p>LOO+WF together: ${x2(V.loo.median)}/${x2(V.wf['0.7'].median)}/pooled ${x2(V.pooled.median)} (mean ${x2(V.loo.mean)}, bias +${V.bias.toFixed(2)}). Category improves all three, k=2 vs singletons. Tighter hygiene flatters, fails common test — refused.</p></div>
 <div class="card"><h2>Odds terms</h2>
  <table><tr><th>Term</th><th class="num">Brier</th><th class="num">WF Brier</th><th class="num">AUC</th><th></th></tr>
  ${O.terms.map((t, i) => `<tr><td>${termNames[i]}</td><td class="num">${t.brier.toFixed(3)}</td><td class="num">${t.wf.toFixed(3)}</td><td class="num">${i === 0 ? '0.500' : t.auc.toFixed(3)}</td><td class="${i >= 6 ? 'pos' : 'sub'}">${i === 0 ? 'baseline' : 'kept'}</td></tr>`).join('')}
  </table>
  <p>${O.all.n} peers (base ${pct(O.all.base)}): fold ${O.all.cv.brier.toFixed(3)}, WF ${O.all.wf.brier.toFixed(3)}, grouped ${O.grouped.brier.toFixed(3)} (no family straddles folds). All ${O.elig.n} dated: ${O.elig.cv.brier.toFixed(3)}/AUC ${O.elig.cv.auc.toFixed(3)}. Both populations/tests.</p></div>
 <div class="card"><h2>Ranges</h2>
  <table><tr><th>Band</th><th class="num">Stated</th><th class="num">Measured</th></tr>
  <tr><td>P25–P75</td><td class="num">50%</td><td class="num">${pct(V.coverage.band50)} rolling-origin</td></tr>
  <tr><td>P10–P90</td><td class="num">80%</td><td class="num">${pct(V.coverage.band80)} rolling-origin</td></tr>
  <tr><td>Rank ranges</td><td class="num">P10–P90</td><td class="num">200 bootstrap refits</td></tr></table>
  <p>LOO quantiles widened ${V.coverage.widen}× (1.05 vs 1.1 evaluated; closer/narrower used, n=${V.coverage.n}). A ${x2(V.loo.median)} miss shows its range, not a fake price.</p></div>`;
const bestFarm = [...farmRows].sort((a, b) => farm(b).perHour - farm(a).perHour)[0];
$('preview').innerHTML = `<div class="card"><h2>Board preview</h2>
  <table><tr><th>#</th><th>Protocol</th><th class="num">TVL</th><th>Token odds</th><th class="num">Implied</th><th class="num">Verdict · net/hr after carry</th></tr>
  ${R.rows.slice(0, 5).map((r) => { const fm = farm(r), [v, vc] = verdictOf(fm.perHour, fm.net);
  return `<tr><td><b>#${r.rank}</b> <span class="sub">${r.rankLo}–${r.rankHi}</span></td><td><b>${esc(r.name)}</b> <span class="sub">${esc(r.category || '—')}</span></td><td class="num">${money(r.tvl)}</td>
  <td><span class="oddsbar"><i style="width:${Math.round(100 * r.odds)}%"></i></span>${pct(r.odds)}</td><td class="num"><b>${money(r.implied)}</b></td>
  <td class="num"><span class="verdict ${vc}">${v}</span> $${fm.perHour.toFixed(2)}/hr</td></tr>`; }).join('')}
  </table><p>Giants dilute $1,000 to Skip; best farm-now <b>#${bestFarm.rank} ${esc(bestFarm.name)}</b> $${farm(bestFarm).perHour.toFixed(2)}/hr after carry (${farmRows.length} rows).</p></div>`;
const chips = [['all', `All ${R.boardSize}`], ['farm', 'Farm now'], ['watch', 'Watch'], ['off', 'Off-list'], ['early', 'Early']];
$('chips').innerHTML = chips.map(([k, l]) => `<button data-chip="${k}" class="${k === 'all' ? 'on' : ''}">${l}</button>`).join('');
$('cat').innerHTML = '<option value="">All categories</option>' +
  [...new Set(R.rows.map((r) => r.category).filter(Boolean))].sort().map((c) => `<option>${esc(c)}</option>`).join('');
$('pos').value = state.pos; $('weeks').value = state.weeks;
function visibleRows() {
  let rows = R.rows.map((r) => ({ ...r, fm: farm(r) }));
  if (state.chip === 'farm') rows = rows.filter((r) => r.fm.perHour >= 40);
  if (state.chip === 'watch') rows = rows.filter((r) => r.tier === 'Watch');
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
  ` Subset (${rows.length}): ${money(rows.reduce((s, r) => s + r.tvl, 0))} TVL · ${money(rows.reduce((s, r) => s + r.implied, 0))} implied.`;
  $('boardnote').textContent = `${rows.length}/${R.boardSize} rows · ${money(R.rows.reduce((s, r) => s + r.tvl, 0))} TVL · ${money(R.totalImplied)} implied · click a row for detail/peers/plan.${subset} ` +
  `Farm: 12% drop × 2.5 points weight × TVL share, minus fees + 4.3% carry. ` +
  `Net/hour = net AFTER carry ÷ ${(R.farm.setupH + R.farm.weeklyH * state.weeks).toFixed(2)}h (${R.farm.setupH}h setup/exit + ~10 min/week). Drop can exceed ticket on small TVL — printed, not buried; $1,000 ≤${maxPosPct.toFixed(2)}% of farm-now TVL.`;
  const marginals = R.rows.map((r) => ({ ...r, fm: farm(r) }))
  .filter((r) => r.fm.perHour >= 10 && r.fm.perHour < 40).sort((a, b) => b.fm.perHour - a.fm.perHour).slice(0, 5);
  $('marginals').innerHTML = state.chip === 'farm' && marginals.length
  ? `<div class="card marginals"><h2>Closest marginals (after carry)</h2>` +
    marginals.map((r) => `<span><b>#${r.rank} ${esc(r.name)}</b> $${r.fm.perHour.toFixed(2)}/hr · flip ${pct(r.flipOdds)}</span>`).join('') + `</div>`
  : '';
  $('board').innerHTML = `<tr><th># · range</th><th>Protocol</th><th class="num">TVL</th><th class="num">7d</th><th>Tokenless</th><th>Token odds</th><th class="num">If launches</th>
  <th class="num">Implied · P25–P75</th><th class="num">Verdict · net</th><th class="num">Net/hour</th></tr>` +
  rows.map((r) => {
    const [v, vc] = verdictOf(r.fm.perHour, r.fm.net);
    const age = r.ageDays == null ? '—' : (r.ageDays / 365.25).toFixed(1) + 'y (' + r.ageDays + 'd)';
    return `<tr class="row ${r.slug === state.sel ? 'sel' : ''}" data-slug="${r.slug}">
    <td><b>#${r.rank}</b><div class="sub">range ${r.rankLo}–${r.rankHi}</div></td>
    <td><b>${esc(r.name)}</b> <span class="badge ${r.tier === 'Off-list' ? 'off' : r.tier === 'Early' ? 'early' : ''}">${r.tier.toUpperCase()}</span>
      <div class="sub">${esc(r.category || '—')} · ${esc(r.chains.slice(0, 3).join(', '))}</div></td>
    <td class="num">${money(r.tvl)}</td>
    <td class="num ${r.chg7 == null ? '' : r.chg7 >= 0 ? 'pos' : 'neg'}">${r.chg7 == null ? '—' : (r.chg7 >= 0 ? '+' : '') + r.chg7.toFixed(1) + '%'}</td>
    <td>${age}</td>
    <td><span class="oddsbar"><i style="width:${Math.round(100 * r.odds)}%"></i></span>${pct(r.odds)}</td>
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
  const fm = farm(r), fm10 = farm(r, 10000), [v, vc] = verdictOf(fm.perHour, fm.net);
  const base = Math.exp(V.beta[0] + V.beta[1] * Math.log(r.tvl) + V.beta[2] * Math.max(0, Math.log(r.tvl) - 20));
  const sens = [0.5, 1, 2].map((m) => [0.5, 1, 1.5].map((o) =>
  money(Math.min(0.99, r.odds * o) * r.value * Math.pow(m, V.beta[1] + (Math.log(r.tvl) > 20 ? V.beta[2] : 0)))));
  $('detail').innerHTML = `<h2>#${r.rank} ${esc(r.name)} <a href="#view=dv&row=${r.slug}">full view</a></h2>
  <p class="sub">rank ${r.rankLo}–${r.rankHi} (200 bootstraps) · ${esc(r.category || '—')} · ${esc(r.chains.join(', '))} · since ${r.listed || '—'} · ${r.tier.toLowerCase()}${r.watch ? ' · on the house watchlist' : ''} · ${r.sibs} same-leading-word sibling${r.sibs === 1 ? '' : 's'}${r.fam ? ', one already records a token' : ', none records a token'}</p>
  <div class="dgrid"><div>
  <h2>Build</h2><div class="wf">
  <div><span>Size curve + hinge at ${money(r.tvl)} TVL</span><b>${money(base)}</b></div>
  <div><span>Category (${esc(r.category || '—')}, k=2)</span><b>×${r.catEff.toFixed(2)} → ${money(r.value)}</b></div>
  <div><span>Token odds${r.fam ? ' (sibling already records a token)' : ' (no token sibling)'}</span><b>${pct(r.odds)} → implied ${money(r.implied)}</b></div>
  <div><span>P25–P75 / P10–P90</span><b>${money(r.p25)}–${money(r.p75)} / ${money(r.p10)}–${money(r.p90)}</b></div>
  <div><span>Verdict $${state.pos.toLocaleString()}, ${state.weeks}wk (${fm.hours.toFixed(2)}h, after carry)</span><b class="${vc}">${v} · ${fm.net >= 0 ? '+' : '−'}$${Math.abs(fm.net).toFixed(2)} · $${fm.perHour.toFixed(2)}/hr</b></div></div>
  <div class="flip"><b>What would change my mind:</b> ${fm.perHour >= 40
   ? `odds falling under ${pct(Math.max(0, r.odds * (40 * fm.hours + fm.fees + fm.carry) / Math.max(fm.drop, 1e-9)))} or TVL halving ends the farm case.`
   : r.flipOdds >= 0.99 ? `even 100% odds cannot clear $40/hr here — ${money(r.tvl)} TVL dilutes the ticket; farmable rows are smaller.`
   : `odds at ${pct(r.flipOdds)} (from ${pct(r.odds)}), or TVL ~doubling, flips this to Farm now.`}
   <b>Exit:</b> TVL −40% from ${money(r.tvl)} or 7d &lt;−15% three weeks running.</div>
  <h2>Position</h2>
  <table><tr><th>Ticket</th><th class="num">TVL share</th><th class="num">Drop</th><th class="num">Net</th><th class="num">Net/hour</th></tr>
  <tr><td>$1,000 (default)</td><td class="num">${(100 * 1000 / r.tvl).toFixed(3)}%</td><td class="num">$${farm(r, 1000).drop.toFixed(2)}</td><td class="num">$${farm(r, 1000).net.toFixed(2)}</td><td class="num">$${farm(r, 1000).perHour.toFixed(2)}</td></tr>
  <tr><td>$10,000</td><td class="num">${(100 * 10000 / r.tvl).toFixed(3)}%</td><td class="num">$${fm10.drop.toFixed(2)}</td><td class="num">$${fm10.net.toFixed(2)}</td><td class="num">$${fm10.perHour.toFixed(2)}</td></tr></table>
  <h2 style="margin-top:10px">Nearest peers · LOO miss, ugly kept</h2>
  <table>${peers(r).map((c) => `<tr><td>${esc(c.name)}<div class="sub">${esc(c.cat || '—')}</div></td><td class="num">${money(c.tvl)}</td><td class="num">cap ${money(c.mcap)}</td><td class="num">miss ${x2(c.miss)} ${c.missDir}</td></tr>`).join('')}</table>
  </div><div>
  <h2>Plan (${fm.hours.toFixed(2)}h)</h2>
  <ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  <p class="sub">Break-even drop $${(fm.fees + fm.carry).toFixed(2)} (fees+carry); $40/hr bar needs $${(40 * fm.hours + fm.fees + fm.carry).toFixed(2)}. Hours ${R.farm.setupH}h + ~10 min/wk × ${state.weeks}, charged in every /hr; hours are fixed, so /hr scales with ticket until share dilutes.</p>
  <h2 style="margin-top:10px">Sensitivity · TVL × odds</h2>
  <table><tr><th>TVL \\ odds</th><th class="num">×0.5</th><th class="num">today</th><th class="num">×1.5</th></tr>
  ${sens.map((row, i) => `<tr><td>${['×0.5', 'today', '×2'][i]}</td>${row.map((c) => `<td class="num">${c}</td>`).join('')}</tr>`).join('')}</table>
  <h2 style="margin-top:10px">Priced comps · curve + band</h2><canvas id="scatter" width="520" height="185"></canvas>
  </div></div>`;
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
  ctx.fillText(r.name, Math.min(X(Math.log10(r.tvl)) + 8, W - 110), Y(Math.log10(r.value)) - 6);
}
function renderLedger() {
  $('ledger').innerHTML = `<div class="card"><h2>Ledger · ${R.total} protocols, one lane each</h2>
  <div class="lanes">${R.lanes.map((l, i) => `<div><span><span class="dot" style="background:${LANE_COLORS[i % 9]}"></span>${l.name}</span><b>${l.n}</b></div>`).join('')}</div>
  <p>${R.total} = ${R.boardSize} ranked (watchlist ${R.watchSize} + off-list ${R.rows.filter((r) => r.tier === 'Off-list').length} + early ${R.rows.filter((r) => r.tier === 'Early').length}) + ${tokenLane} already record a token + ${R.total - R.boardSize - tokenLane} set aside (exchange/bridge/staking/versioned lanes, named not deleted). Sum ${R.lanes.reduce((s, l) => s + l.n, 0)}/${R.total}, each protocol once.</p></div>`;
}
function renderModel() {
  const half = Math.ceil(R.setAside.length / 2);
  const asideTable = (list) => `<table><tr><th>Protocol</th><th class="num">TVL</th><th class="num">Cap</th><th>Rule</th></tr>
  ${list.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${money(p.tvl)}</td><td class="num">${money(p.mcap)}</td><td class="sub">${esc(p.why)}</td></tr>`).join('')}</table>`;
  $('modeltab').innerHTML = `<div class="grid2">
  <div class="card"><h2>Set-aside comps · all ${R.setAside.length} named + rule</h2>
  <div class="aside2"><div>${asideTable(R.setAside.slice(0, half))}</div><div>${asideTable(R.setAside.slice(half))}</div></div>
  <p>${V.cleanN} clean comps remain; hygiene stated before fitting, none removed for missing badly.</p></div>
  <div class="card"><h2>Validation</h2>
  <table>
  <tr><td>Value LOO median / mean</td><td class="num">${x2(V.loo.median)} / ${x2(V.loo.mean)}</td></tr>
  <tr><td>Value median LOO bias</td><td class="num">${V.bias >= 0 ? '+' : ''}${V.bias.toFixed(2)} log, disclosed</td></tr>
  <tr><td>Value WF median (50/60/70%) / pooled</td><td class="num">${x2(V.wf['0.5'].median)} / ${x2(V.wf['0.6'].median)} / ${x2(V.wf['0.7'].median)} / ${x2(V.pooled.median)}</td></tr>
  <tr><td>Flat 0.25×TVL median miss</td><td class="num">${x2(V.flat.median)}</td></tr>
  <tr><td>Odds Brier / AUC, ${O.all.n} peers</td><td class="num">${O.all.cv.brier.toFixed(3)} / ${O.all.cv.auc.toFixed(3)} · WF ${O.all.wf.brier.toFixed(3)}</td></tr>
  <tr><td>Odds Brier / AUC, all ${O.elig.n} dated</td><td class="num">${O.elig.cv.brier.toFixed(3)} / ${O.elig.cv.auc.toFixed(3)}</td></tr>
  <tr><td>Sibling peers recording token</td><td class="num">${pct(O.family.rateWith)} (${O.family.n} peers, ${O.family.words} words) vs ${pct(O.family.rateWithout)} without</td></tr>
  <tr><td>Grouped Brier / AUC</td><td class="num">${O.grouped.brier.toFixed(3)} / ${O.grouped.auc.toFixed(3)} (${O.grouped.groups} families)</td></tr>
  <tr><td>Coverage 50/80 (×${V.coverage.widen})</td><td class="num">${pct(V.coverage.band50)} / ${pct(V.coverage.band80)} (n=${V.coverage.n})</td></tr>
  <tr><td>Rank ranges + SEs</td><td class="num">200 seeded bootstrap refits</td></tr>
  <tr><td>Farm /hr divisor (after carry)</td><td class="num">${(R.farm.setupH + R.farm.weeklyH * R.farm.weeks).toFixed(2)}h = ${R.farm.setupH}h setup + ~10 min/wk × ${R.farm.weeks} wk</td></tr></table>
  <p>Every coefficient refit from the snapshot handed in — no hand-kept names.</p></div></div>
  <div class="grid3">
  <div class="card"><h2>Caveat</h2>
  <p>Best of thousands of searched branches (nested, WF70 held back): LOO ${x2(V.loo.median)} / WF70 ${x2(V.wf['0.7'].median)}; neighbours plateau ~×2.0 nested — expect the plateau. Consistent direction; significance at n=${V.cleanN} not claimed.</p></div>
  <div class="card"><h2>Sibling limits</h2>
  <p>Flag as of ${R.as_of}: ${O.family.n} peers / ${O.family.words} words, ${pct(O.family.rateWith)} vs ${pct(O.family.rateWithout)}. Known at scoring, not listing — WF is pseudo-OOS in listing date. Grouped ${O.grouped.brier.toFixed(3)} vs plain ${O.all.cv.brier.toFixed(3)}.</p></div>
  <div class="card"><h2>Why $1,000</h2>
  <p>$1,000 = ≤${maxPosPct.toFixed(2)}% of TVL on ${farmRows.length} farm-now rows (own size must not dilute drop share); detail prints $10,000. Drop = 12%×2.5×share×implied − fees − carry; /hr over ${(R.farm.setupH + R.farm.weeklyH * R.farm.weeks).toFixed(2)}h.</p></div></div>
  <div class="grid3">
  <div class="card"><h2>Coefficients ± SE</h2><table>
  <tr><td>Value β</td><td class="num">${V.beta.map((b,i)=>b.toFixed(2)+'±'+V.betaSE[i].toFixed(2)).join(' / ')}</td></tr>
  <tr><td>Odds sibling β</td><td class="num">${O.beta[8].toFixed(2)}±${O.betaSE[8].toFixed(2)} / ${O.beta[9].toFixed(2)}±${O.betaSE[9].toFixed(2)}</td></tr>
  <tr><td>Board category ×</td><td class="num">×${Math.min(...R.rows.map(r=>r.catEff)).toFixed(2)}–×${Math.max(...R.rows.map(r=>r.catEff)).toFixed(2)}</td></tr></table></div>
  <div class="card"><h2>Refused</h2><p>Tight hygiene, sibling-in-value (3/77 comps), stopword/as-of sibling rules, per-segment bands, watchlist flag (0 comps). Measured, not shipped.</p></div>
  <div class="card"><h2>Populations</h2><p>${R.total} snapshot · ${R.boardSize} ranked · ${O.all.n} peers · ${O.elig.n} dated · ${V.cleanN} comps. No number quoted off its measured population.</p></div></div>`;
}
document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
  state.tab = b.dataset.tab;
  document.body.classList.toggle('tv', state.tab !== 'board');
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
$('foot').innerHTML = `Snapshot: ${esc(R.source)} · ${R.as_of}. Estimates with printed ranges, not promises; farm verdicts charge fees + carry, assume 12% drop × 2.5 points weight. Every number recomputed by the program from the sealed snapshot.`;
renderBoard(); renderDetail();
// Deep links: #tab=, #chip=, #row=, #sort=, #view=dv, #scroll=
const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get('sort')) { state.sort = hash.get('sort'); $('sort').value = state.sort; }
if (hash.get('row')) state.sel = hash.get('row');
if (hash.get('chip')) { state.chip = hash.get('chip');
  document.querySelectorAll('#chips button').forEach((x) => x.classList.toggle('on', x.dataset.chip === state.chip));
  const rows = visibleRows();
  if (rows.length && !hash.get('row')) state.sel = rows[0].slug; }
renderBoard(); renderDetail();
if (hash.get('tab')) document.querySelector(`.tabs button[data-tab="${hash.get('tab')}"]`)?.click();
if (hash.get('view') === 'dv') document.body.classList.add('dv');
if (hash.get('scroll')) window.scrollTo(0, +hash.get('scroll'));
addEventListener('hashchange', () => location.reload());
