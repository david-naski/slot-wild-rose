// Drives real rounds against an engine and asserts what the client relies on:
// money, line sums, the free spins list, sticky/held reels and seeds.
//   node scripts/verify-engine.mjs [engineUrl=http://localhost:3000] [plainRounds=400]
const BASE = process.argv[2] || 'http://localhost:3000';
const N = +(process.argv[3] || 400);
const post = async (p, b) => { const r = await fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(`${p} ${r.status} ${await r.text()}`); return r.json(); };
const cents = (x) => Math.round(x * 100);
const PRICE = { null: 1, bet: 1.5, 'buy:FS_3SC': 100, 'buy:FS_POWER': 200, 'buy:POWER_SPIN': 100 };
let fails = 0, rounds = 0;
const fail = (m) => { fails++; if (fails < 25) console.log('FAIL', m); };
const init = await post('/init', { gameId: 'wild-rose', playerId: 'verify' });
const paylines = init.paylines;
if (!paylines || paylines.length !== 15) fail('15 paylines expected');
if (init.maxWin !== 20000) fail(`maxWin ${init.maxWin}`);
let balance = init.balance;
const checkSpin = (s, bet, where, prevHeld) => {
  const sum = s.lines.reduce((t, l) => t + cents(l.win), 0);
  if (Math.abs(sum - cents(s.win)) > s.lines.length) fail(`${where}: lines ${sum} != win ${cents(s.win)}`);
  for (const l of s.lines) {
    const idx = Number(l.line) - 1;
    if (!(idx >= 0 && idx < 15)) fail(`${where}: line id ${l.line}`);
    l.coordinates.forEach((c, i) => { if (c.reel !== i || paylines[idx][i] !== c.row) fail(`${where}: line ${l.line} cell ${JSON.stringify(c)}`); });
    if (Math.abs(cents(l.pay * l.multiplier * bet) - cents(l.win)) > 1) fail(`${where}: pay*mult ${l.pay}*${l.multiplier}*${bet} != ${l.win}`);
    const mults = new Set(l.coordinates.filter((c) => s.expanding.some((e) => e.reel === c.reel)).map((c) => c.reel));
    const expect = [...mults].reduce((t, r) => t + s.expanding.find((e) => e.reel === r).multiplier, 0) || 1;
    if (expect !== l.multiplier) fail(`${where}: line mult ${l.multiplier} expected ${expect}`);
  }
  for (const e of s.expanding) {
    const col = s.panelStart[e.reel];
    if (!col.some((x) => /^W\d_1$/.test(x))) fail(`${where}: expanding reel ${e.reel} without a seed`);
    if (!s.panelFinal[e.reel].every((x) => x === e.symbol)) fail(`${where}: reel ${e.reel} not all ${e.symbol}`);
    if (e.sticky !== prevHeld.has(e.reel)) fail(`${where}: sticky ${e.sticky} vs held ${prevHeld.has(e.reel)}`);
  }
  for (const c of s.extraWilds) if (s.panelFinal[c.reel][c.row] !== 'W' || s.expanding.some((e) => e.reel === c.reel)) fail(`${where}: extra wild ${JSON.stringify(c)}`);
};
const play = async (mode, bet = 1) => {
  const r = await post('/spin', { gameId: 'wild-rose', playerId: 'verify', bet, rig: mode ?? undefined });
  rounds++;
  const price = mode && mode in PRICE ? PRICE[mode] : 1;
  const exp = cents(balance) - cents(price * bet) + cents(r.roundWin);
  if (exp !== cents(r.balance)) fail(`${mode}: balance ${r.balance} expected ${exp / 100}`);
  balance = r.balance;
  const base = r.bocSubSpins?.find((s) => s.kind === 'base');
  const fs = r.bocSubSpins?.find((s) => s.kind === 'freespins');
  if (!base) return fail(`${mode}: no base sub`);
  checkSpin(base.spin, bet, `${mode} base`, new Set());
  if (cents(base.spinWin) !== cents(base.spin.win)) fail(`${mode}: base spinWin`);
  let total = cents(base.spinWin);
  if (fs) {
    if (fs.spinsList.length !== fs.spins) fail(`${mode}: spins ${fs.spins} vs list ${fs.spinsList.length}`);
    if (fs.spinsList.length > 10) fail(`${mode}: ${fs.spinsList.length} free spins`);
    let held = new Set(), sum = 0;
    fs.spinsList.forEach((s, i) => {
      checkSpin(s, bet, `${mode} fs${i + 1}`, held);
      for (const r of held) if (!s.expanding.some((e) => e.reel === r)) fail(`${mode} fs${i + 1}: held reel ${r} lost`);
      held = new Set(s.expanding.map((e) => e.reel));
      sum += cents(s.win);
    });
    if (Math.abs(sum - cents(fs.spinWin)) > fs.spinsList.length) fail(`${mode}: fs sum ${sum} != ${cents(fs.spinWin)}`);
    total += cents(fs.spinWin);
  }
  const capped = Math.min(total, cents(20000 * bet));
  if (Math.abs(capped - cents(r.roundWin)) > 2) fail(`${mode}: roundWin ${r.roundWin} vs base+fs ${capped / 100}`);
  if (mode?.startsWith('buy:FS') && !fs) fail(`${mode}: bought free spins missing`);
  if (mode === 'buy:POWER_SPIN' && !base.spin.expanding.length) fail('POWER_SPIN without an expanding wild');
  return r;
};
for (const rig of Object.keys(init.rigData ?? {})) for (let i = 0; i < 5; i++) await play(rig);
for (const m of ['bet', 'buy:FS_3SC', 'buy:FS_POWER', 'buy:POWER_SPIN']) for (let i = 0; i < 25; i++) await play(m, 0.5);
let fsSeen = 0, expSeen = 0, extraSeen = 0;
for (let i = 0; i < N; i++) { const r = await play(null, 1); const b = r.bocSubSpins[0].spin; if (r.bocSubSpins[1]) fsSeen++; if (b.expanding.length) expSeen++; if (b.extraWilds.length) extraSeen++; }
console.log(`${rounds} rounds, rigs ${Object.keys(init.rigData ?? {}).join(',')}; plain: ${expSeen} expanding, ${extraSeen} extra wilds, ${fsSeen} free spins; ${fails} failures`);
process.exit(fails ? 1 : 0);
