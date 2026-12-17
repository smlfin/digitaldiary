let M, LAST, state = {}, tables = [];
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const inr = n => Math.round(n).toLocaleString('en-IN');
const ym = m => new Date(Math.floor(m/100), m%100 - 1).toLocaleString('en-IN', {month:'short', year:'numeric'});
const shift = (m, k) => { const d = new Date(Math.floor(m/100), m%100 - 1 + k); return d.getFullYear()*100 + d.getMonth() + 1; };
const pct = (a,b) => b ? (a/b*100).toFixed(1) + '%' : '–';
const uniq = a => [...new Set(a)].sort();
const group = (rows, f) => rows.reduce((m,r) => { const k = f(r); (m.get(k) || m.set(k, []).get(k)).push(r); return m; }, new Map());
const total = rows => rows.reduce((t,r) => (t.inflow += r.inflow, t.outflow += r.outflow, t.net += r.net, t), {inflow:0, outflow:0, net:0});
const money = t => [t.inflow, t.outflow, t.net], MH = ['Inflow','Outflow','Net'];
const h2 = s => `<h2>${esc(s)}</h2>`;
const kpis = list => `<div class="kpis">${list.map(([k,v]) => `<div class="kpi"><small>${esc(k)}</small><div>${esc(typeof v === 'number' ? inr(v) : v)}</div></div>`).join('')}</div>`;
// cell: number, string, or {t:text, go:{state changes}}
const cell = (c, k) => `<td class="${k} ${typeof c === 'number' && c < 0 ? 'dn' : ''}">${c?.go ? `<a class="l" data-go="${esc(JSON.stringify(c.go))}">${esc(c.t)}</a>` : esc(typeof c === 'number' ? inr(c) : c)}</td>`;
const isNum = c => typeof c === 'number' || typeof c === 'string' && /^(-?[\d,.]+%?|–|\d+ \(.*\)|)$/.test(c);
function table(title, heads, rows, foot) {
  tables.push({title, heads, rows: foot ? [...rows, foot] : rows});
  const cls = heads.map((h,i) => /^(Rank|EMP ID|Sheet row)$/.test(h) ? 'c' : rows.length && rows.every(r => isNum(r[i])) ? 'n' : '').map((k,i) => heads[i] === 'Customer' ? k + ' cust' : k);
  const tr = r => `<tr>${r.map((c,i) => cell(c, cls[i])).join('')}</tr>`;
  return `<section class="${heads[0] === 'Customer' ? 'cust' : ''}">${h2(title)}` + (rows.length ? `<div class="tw"><table><thead><tr>${heads.map((h,i) => `<th class="${cls[i]}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(tr).join('')}</tbody>${foot ? `<tfoot>${tr(foot)}</tfoot>` : ''}</table></div>` : '<p class="note">No data for these filters.</p>') + '</section>';
}
const summary = (title, label, rows, f, link) => table(title, [label, ...MH],
  [...group(rows, f)].sort().map(([k,v]) => [link ? {t:k, go:link(k)} : k, ...money(total(v))]), ['Total', ...money(total(rows))]);
const monthly = (rows, title = 'Monthly breakup') => table(title, ['Month', ...MH], [...group(rows, r => r.month)].sort((a,b) => a[0]-b[0]).map(([m,v]) => [ym(m), ...money(total(v))]), ['Total', ...money(total(rows))]);
const products = (rows, by) => { const m = new Map();
  rows.forEach(r => r.parts.forEach(p => { const t = m.get(p[by]) || m.set(p[by], {inflow:0, outflow:0, net:0}).get(p[by]); t[p.out ? 'outflow' : 'inflow'] += p.v; t.net += p.out ? -p.v : p.v; }));
  return table(by === 'product' ? 'Product breakdown' : 'Product company breakdown', [by === 'product' ? 'Product' : 'Company', ...MH], [...m].sort().map(([k,t]) => [k, ...money(t)])); };
const CODES = [[/^SML/,'SML'],[/^VANCHINAD/,'VFL'],[/^SANGEETH NIDHI/,'SNL']];
const code = c => CODES.find(([re]) => re.test(c))?.[1] ?? c;
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const dated = () => state.page === 'movers' || state.page === 'staff' && state.ranged;
const d1 = () => state.d1 || iso(new Date(Math.floor(state.from/100), state.from%100 - 1, 1));
const d2 = () => state.d2 || iso(new Date(Math.floor(state.to/100), state.to%100, 0));
const inPeriod = r => dated() ? iso(r.date) >= d1() && iso(r.date) <= d2() : r.month >= +state.from && r.month <= +state.to;
function filtered(ignore = {}) {
  return M.rows.filter(r => (ignore.period || inPeriod(r)) && (ignore.company || !state.company || r.company === state.company) && (ignore.branch || !state.branch || r.branch === state.branch));
}
const staffSummary = rows => [...group(rows, r => r.key)].map(([key,v]) => ({key, p: M.people[key], rows: v, ...total(v)}));
const person = s => ({t: s.p.label, go: {page:'staff', staff: s.key}});
const prevNet = () => new Map([...group(M.rows.filter(r => r.month === shift(+state.to,-1) && (!state.company || r.company === state.company)), r => r.branch)].map(([k,v]) => [k, total(v).net]));
const FRESH = ['FRESH CUSTOMER','FRESH CUSTOMER/STAFF','FRESH STAFF'];
const isFresh = r => FRESH.includes(r.type);
const bucket = r => isFresh(r) ? 'Fresh' : r.type.startsWith('FRESH') ? 'Fresh (not qualified)' : r.type.startsWith('OLD') ? 'Old' : 'Unmarked';
const select = (key, label, opts) => `<label>${label}<select data-k="${key}">${opts.map(([v,t]) => `<option value="${esc(v)}" ${String(state[key] ?? '') === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;

const PAGES = {
  overview: ['Overview', () => { const rows = filtered(), t = total(rows);
    const span = (Math.floor(state.to/100) - Math.floor(state.from/100))*12 + state.to%100 - state.from%100 + 1;
    const prev = total(M.rows.filter(r => r.month >= shift(+state.from,-span) && r.month <= shift(+state.to,-span) && (!state.company || r.company === state.company) && (!state.branch || r.branch === state.branch)));
    const br = [...group(rows, r => r.branch)].map(([k,v]) => [{t:k, go:{page:'branches', branch:k}}, ...money(total(v))]).sort((a,b) => b[3]-a[3]);
    return kpis([['Inflow', t.inflow], ['Outflow', t.outflow], ['Net', t.net], ['Net, previous equal period', prev.net], ['Staff with entries', uniq(rows.map(r => r.key)).length], ['Customers', uniq(rows.map(r => r.customer)).length]])
 + summary('By company', 'Company', rows, r => r.company) + table('Top 5 branches', ['Branch',...MH], br.slice(0,5)) + table('Bottom 5 branches', ['Branch',...MH], br.slice(-5).reverse()); }],
  company: ['Company inflow / outflow', () => { const rows = filtered(), net = total(rows).net;
    const prev = M.rows.filter(r => r.month >= shift(+state.from,-1) && r.month <= shift(+state.to,-1) && (!state.company || r.company === state.company) && (!state.branch || r.branch === state.branch)
      && !(+state.to === M.thisMonth && r.month === shift(M.thisMonth,-1) && r.date.getDate() > new Date().getDate()));
    const p = group(prev, r => r.company);
    return table('Company summary (previous = range shifted one month back)', ['Company',...MH,'Share of net','Previous inflow','Previous net'],
      [...group(rows, r => r.company)].sort().map(([k,v]) => { const t = total(v), q = total(p.get(k) || []); return [k, ...money(t), pct(t.net, net), q.inflow, q.net]; }),
      ['Total', ...money(total(rows)), '', total(prev).inflow, total(prev).net]) + monthly(rows); }],
  branches: ['Branch performance', () => { const rows = filtered();
    let out = summary('Branch summary', 'Branch', rows, r => r.branch, k => ({branch:k}));
    if (state.branch) { const months = uniq(rows.map(r => r.month));
      out += table('Staff net by month: ' + state.branch, ['Staff', ...months.map(ym), 'Total'], staffSummary(rows).sort((a,b) => b.net-a.net).map(s => [person(s), ...months.map(m => total(s.rows.filter(r => r.month === m)).net), s.net])); }
    return out; }],
  ranker: ['Branch ranker', () => { const single = state.from === state.to, prev = prevNet();
    let list = [...group(filtered({branch:true}), r => r.branch)].map(([b,v]) => ({b, ...total(v), change: single && prev.has(b) ? total(v).net - prev.get(b) : null}));
    const mode = state.rank || 'all';
    if (mode === 'up' || mode === 'down') list = list.filter(x => x.change !== null && (mode === 'up' ? x.change > 0 : x.change < 0)).sort((a,b) => mode === 'up' ? b.change-a.change : a.change-b.change);
    else list.sort((a,b) => mode === 'bottom' ? a.net-b.net : b.net-a.net);
    if (mode === 'top' || mode === 'bottom') list = list.slice(0,5);
    return select('rank','Ranking',[['all','All branches'],['top','Top 5'],['bottom','Bottom 5'],['up','Improved on previous month'],['down','Declined from previous month']]) + (single ? '' : '<p class="note">Month-on-month change needs From and To set to the same month.</p>')
      + table('Ranking', ['Rank','Branch',...MH,'Change'], list.map((x,i) => [String(i+1), x.b, ...money(x), x.change ?? '–'])); }],
  target: ['Target vs achievement', () => { const cos = Object.keys(CONFIG.targets).filter(c => !state.company || c === state.company);
    const rows = filtered({branch:true}).filter(r => cos.includes(r.company)), per = cos.reduce((a,c) => a + CONFIG.targets[c], 0);
    const months = []; for (let m = +state.from; m <= +state.to; m = shift(m,1)) months.push(m);
    const net = total(rows).net, tgt = per*months.length;
    return kpis([['Target', tgt], ['Achieved (net)', net], ['Deviation', net - tgt], ['Achievement', pct(net, tgt)]])
      + table('Month-wise', ['Month','Target','Achieved','Deviation','Achievement'], months.map(m => { const a = total(rows.filter(r => r.month === m)).net; return [ym(m), per, a, a - per, pct(a, per)]; }))
      + table('Company-wise', ['Company','Target','Achieved','Deviation','Achievement'], cos.map(c => { const a = total(rows.filter(r => r.company === c)).net, t = CONFIG.targets[c]*months.length; return [c, t, a, a - t, pct(a, t)]; }))
      + '<p class="note">Targets are company-level, so the branch filter is not applied. Edit them in core.js.</p>'; }],
  lastfy: ['Last financial year', () => { if (!LAST) return '<p>Last-year sheet could not be loaded. Use Refresh to retry.</p>';
    const rows = LAST.filter(r => !state.company || r.company === state.company), t = total(rows);
    return kpis([['Inflow', t.inflow], ['Outflow', t.outflow], ['Net', t.net]]) + table('Month and company', ['Month','Company',...MH], rows.map(r => [r.month, r.company, ...money(r)])) + '<p class="note">From the last-year summary sheet. Only the company filter applies.</p>'; }],
  staff: ['Staff 360', () => { const scope = filtered(), list = staffSummary(scope).sort((a,b) => a.p.label.localeCompare(b.p.label));
    const pick = select('staff','Staff (name [EMP ID])', [['','Select staff'], ...list.map(s => [s.key, s.p.label])]);
    const s = list.find(x => x.key === state.staff); if (!s) return pick;
    const cust = [...group(s.rows.filter(r => r.customer), r => r.customer)].map(([c,v]) => ({c, n:v.length, ...total(v)}));
    const fresh = [...group(s.rows.filter(r => isFresh(r) && r.customer), r => r.customer)].map(([c,v]) => [c, total(v).inflow]);
    const also = Object.keys(s.p.names).filter(n => n !== s.p.name);
    return pick + (also.length ? `<p class="note">Also recorded as: ${esc(also.join(', '))}</p>` : '')
      + kpis([['Inflow', s.inflow], ['Outflow', s.outflow], ['Net', s.net], ['Churn (customers with negative net)', pct(cust.filter(c => c.net < 0).length, cust.length)]])
 + monthly(s.rows) + summary('By company', 'Company', s.rows, r => r.company) + products(s.rows, 'product')
      + table('Fresh customers', ['Customer','Inflow'], fresh) + table('Repeat customers', ['Customer','Entries','Net'], cust.filter(c => c.n > 1).sort((a,b) => b.net-a.net).map(c => [c.c, String(c.n), c.net])); }],
  movers: ['Gainers and losers', () => { const mode = state.group || '';
    const all = staffSummary(filtered().filter(r => mode ? r.status === mode : !['RESIGNED','DIRECT'].includes(r.status))).filter(s => s.p.name !== 'DIRECT' || mode === 'DIRECT');
    const list = (title, a) => table(title, ['Rank','Staff','Company','Branch','Net'], a.map((s,i) => [String(i+1), {t:s.p.label, go:{page:'staff', staff:s.key, ranged:true}}, uniq(s.rows.map(r => code(r.company))).join(', '), s.p.branch, s.net]));
    const up = all.filter(s => s.net > 0).sort((a,b) => b.net-a.net), dn = all.filter(s => s.net < 0).sort((a,b) => a.net-b.net);
    return select('group','Staff group',[['','Live / others'],['RESIGNED','Resigned'],['DIRECT','Direct']]) + list('Top 10', up.slice(0,10)) + list('Bottom 10', dn.slice(0,10)) + list('All with net growth', up) + list('All with de-growth', dn); }],
  performers: ['Performer product study', () => { const min = +(state.min ?? 2000000), top = staffSummary(filtered()).filter(s => s.net >= min && s.p.name !== 'DIRECT').sort((a,b) => b.net-a.net), rows = top.flatMap(s => s.rows);
    return `<label>Minimum net growth<input type="number" step="100000" data-k="min" value="${min}"></label>` + kpis([['Performers', top.length], ['Their inflow', total(rows).inflow], ['Their net', total(rows).net]])
      + table('Performers (open a name for behaviour detail)', ['Staff','Branch',...MH,'Customers','Fresh rate','Top product'], top.map(s => { const c = uniq(s.rows.map(r => r.customer)).length, pm = {};
          s.rows.forEach(r => r.parts.forEach(p => pm[p.product] = (pm[p.product] || 0) + (p.out ? -p.v : p.v)));
          return [person(s), s.p.branch, ...money(s), String(c), pct(uniq(s.rows.filter(isFresh).map(r => r.customer)).length, c), Object.entries(pm).sort((a,b) => b[1]-a[1])[0]?.[0] ?? '–']; }))
      + products(rows, 'product') + products(rows, 'company'); }],
  participation: ['Employee participation', () => { const rows = filtered().filter(r => r.inflow >= CONFIG.participationMinInflow && r.name && r.name !== 'DIRECT');
    const months = new Map([...group(rows, r => r.company + '|' + r.key)].map(([k,v]) => [k, new Set(v.map(r => r.month)).size]));
    const out = [...group(rows, r => r.month + '|' + r.company)].sort().map(([k,v]) => { const [m,co] = k.split('|'), ids = uniq(v.map(r => r.key)), rep = ids.filter(i => months.get(co + '|' + i) > 1).length;
      return [{t: ym(+m), go:{pick:k}}, co, String(ids.length), `${rep} (${pct(rep, ids.length)})`, `${ids.length-rep} (${pct(ids.length-rep, ids.length)})`, ...money(total(v))]; });
    const sel = rows.filter(r => r.month + '|' + r.company === state.pick);
    return `<p class="note">Counts entries with inflow of at least ₹${inr(CONFIG.participationMinInflow)}. Open a month to list its staff.</p>` + kpis([['Participating staff', uniq(rows.map(r => r.key)).length]])
      + table('Month and company', ['Month','Company','Staff','Repeating','New',...MH], out)
      + (sel.length ? table(`Staff: ${ym(sel[0].month)}, ${sel[0].company}`, ['Staff','Type',...MH], staffSummary(sel).map(s => [person(s), months.get(sel[0].company + '|' + s.key) > 1 ? 'Repeating' : 'New', ...money(s)])) : ''); }],
  resigned: ['Resigned staff', () => { const rows = filtered().filter(r => r.status === 'RESIGNED');
    return kpis([['Inflow', total(rows).inflow], ['Outflow', total(rows).outflow], ['Net', total(rows).net], ['Resigned staff', uniq(rows.map(r => r.key)).length]])
      + summary('By company', 'Company', rows, r => r.company) + table('By staff', ['Staff','Branch',...MH], staffSummary(rows).sort((a,b) => a.net-b.net).map(s => [person(s), s.p.branch, ...money(s)])) + monthly(rows); }],
  fresh: ['Fresh / old customers', () => { const rows = filtered();
    const G = ['Fresh','Fresh (not qualified)','Old','Unmarked'], by = g => rows.filter(r => bucket(r) === g), custs = v => uniq(v.map(r => r.customer).filter(Boolean)).length;
    const f = by('Fresh'), staffType = r => r.type === 'FRESH CUSTOMER/STAFF' || r.type === 'FRESH STAFF';
    const q = f.filter(r => staffType(r) && r.net >= CONFIG.freshStaffMinNet);
    const split = (title, label, keyf, name, field) => { const line = (k,v) => [k, ...G.map(g => total(v.filter(r => bucket(r) === g))[field]), total(v)[field]];
      return table(title, [label, ...G, 'Total'], [...group(rows, keyf)].sort().map(([k,v]) => line(name(k), v)), line('Total', rows)); };
    const counts = [...group(rows, r => r.month)].sort().map(([m,v]) => { const x = v.filter(r => bucket(r) === 'Fresh'); return [ym(m), custs(x), custs(x.filter(staffType))]; });
    const sel = f.filter(r => r.key === state.fstaff);
    return kpis(G.flatMap(g => [[g + ' inflow', total(by(g)).inflow], [g + ' net', total(by(g)).net]])) + kpis([['Fresh customers', custs(f)], ['Old customers', custs(by('Old'))], ['Fresh staff participation', uniq(q.map(r => r.key)).length]])
      + split('Monthly inflow','Month', r => r.month, ym, 'inflow') + split('Monthly net','Month', r => r.month, ym, 'net')
      + table('Monthly fresh customer count', ['Month','Fresh customers','Fresh staff customers'], counts)
      + split('Company-wise inflow','Company', r => r.company, k => k, 'inflow') + split('Company-wise net','Company', r => r.company, k => k, 'net')
      + table('Fresh customers by staff (open a name for customers)', ['Staff','Customers','Net'], staffSummary(f).sort((a,b) => b.net-a.net).map(s => [{t:s.p.label, go:{fstaff:s.key}}, custs(s.rows), s.net]))
      + (sel.length ? table('Customers of ' + sel[0].staff, ['Customer','Inflow','Net'], [...group(sel, r => r.customer)].sort().map(([c,v]) => [c, total(v).inflow, total(v).net])) : '')
      + table('Fresh staff participation', ['Staff','Company','Customer','Net'], q.sort((a,b) => b.net-a.net).map(r => [r.staff, r.company, r.customer, r.net]))
      + `<p class="note">Fresh: FRESH CUSTOMER, FRESH CUSTOMER/STAFF, FRESH STAFF. Not qualified: other FRESH tags (minimum amount nil, duplicate). Unmarked: blank or other. Staff participation needs net of at least ₹${inr(CONFIG.freshStaffMinNet)}.</p>`; }],
  quality: ['Data quality', () => { const ppl = Object.values(M.people), noId = ppl.filter(p => !p.id && p.name !== 'DIRECT').sort((a,b) => b.rows-a.rows);
    const withId = ppl.filter(p => p.id), words = n => n.split(/[ .]+/).filter(w => w.length > 1);
    const hint = p => withId.filter(x => Object.keys(x.names).some(n => words(n)[0] === words(p.name)[0])).slice(0,3).map(x => x.label).join('; ');
    return kpis([['Rows loaded', M.rows.length], ['Rows with EMP ID (incl. filled)', pct(M.rows.filter(r => r.empId).length, M.rows.length)], ['Staff without EMP ID', noId.length], ['Row issues', M.issues.length]])
      + table('Staff without EMP ID (add the ID in the sheet)', ['Name','Rows','Latest branch','Possible matches, not merged'], noId.map(p => [p.name, String(p.rows), p.branch, hint(p)]))
      + table('One EMP ID, several spellings (verify it is one person)', ['EMP ID','Shown as','All spellings'], withId.filter(p => Object.keys(p.names).length > 1).map(p => [p.id, p.name, Object.keys(p.names).join(' | ')]))
      + table('Row issues', ['Sheet row','Issue','Staff','Detail'], M.issues.map(i => [String(i.line), i.type, i.staff, i.detail])); }]
};

function render() {
  const page = PAGES[state.page] ? state.page : 'overview'; tables = [];
  $('#title').textContent = PAGES[page][0];
  $('#nav').innerHTML = Object.entries(PAGES).map(([k,[t]]) => `<a data-go='{"page":"${k}"}' class="${k === page ? 'on' : ''}">${t}</a>`).join('');
  const months = []; for (let m = M.first; m <= M.last; m = shift(m,1)) months.push([m, ym(m)]);
  const fys = uniq(months.map(([m]) => Math.floor(shift(m,-3)/100)));
  const day = (k, label, v) => `<label>${label}<input type="date" data-k="${k}" value="${v}"></label>`;
  $('#filters').innerHTML = (dated() ? day('d1','From date',d1()) + day('d2','To date',d2()) : select('fy','Financial year',[['','Custom / all'], ...fys.map(y => [y, `FY ${y}-${String(y+1).slice(2)}`])]) + select('from','From',months) + select('to','To',months))
    + select('company','Company',[['','All'], ...uniq(M.rows.map(r => r.company)).map(c => [c,c])]) + select('branch','Branch',[['','All'], ...uniq(M.rows.map(r => r.branch)).map(c => [c,c])]);
  $('#view').innerHTML = PAGES[page][1]();
  $('#back').disabled = !history.state?.n;
}
function setFY(y) { state.fy = y; if (y) { state.from = Math.max(M.first, y*100+4); state.to = Math.min(M.last, (+y+1)*100+3); } }
function remember() { history.pushState({s:{...state}, n:(history.state?.n || 0) + 1}, '', '#' + (state.page || 'overview')); }
function go(patch) { Object.assign(state, patch); if (patch.page) state.ranged = !!patch.ranged; remember(); render(); scrollTo(0,0); }
function change(k, v) { if (k === 'fy') setFY(v); else { state[k] = v; if (k === 'd1' && v > d2()) state.d2 = v; if (k === 'd2' && v && v < d1()) state.d1 = v; if (k === 'from' || k === 'to') { state.fy = ''; if (+state.from > +state.to) state[k === 'from' ? 'to' : 'from'] = v; } } remember(); render(); }

async function get(url) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try { const r = await fetch(url, {signal: c.signal, cache: 'no-store'}); const s = await r.text(); if (!r.ok || s.trim().startsWith('<')) throw new Error('Sheet not reachable (' + r.status + ')'); return s; }
  finally { clearTimeout(t); }
}
function parseLast(text) {
  const [head, ...body] = parseCSV(text), H = head.map(h => h.replace(/\s/g,'').toUpperCase()), at = (r,h) => r[H.indexOf(h)] ?? '';
  const M3 = ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'], m = new Map();
  body.forEach(r => { const d = at(r,'DATE').toUpperCase(), full = parseDate(d); let i = full ? full.getMonth() : M3.findIndex(x => d.includes(x)); if (i < 0) return;
    const y = full ? full.getFullYear() : +(d.match(/\d{4}/)?.[0] ?? (i <= 2 ? 2025 : 2024)), company = clean(at(r,'COMPANYNAME')) || 'N/A', k = y*100+i + '|' + company;
    const t = m.get(k) || m.set(k, {sort: y*100+i+1, month: ym(y*100+i+1), company, inflow:0, outflow:0, net:0}).get(k);
    t.inflow += amount(at(r,'TOTALINFLOW')) || 0; t.outflow += amount(at(r,'TOTALOUTFLOW')) || 0; t.net += amount(at(r,'NET')) || 0; });
  return [...m.values()].sort((a,b) => a.sort - b.sort || a.company.localeCompare(b.company));
}
function start(text) {
  M = buildModel(text);
  if (!M.rows.length) throw new Error('No dated rows found.');
  const now = new Date(); M.thisMonth = now.getFullYear()*100 + now.getMonth() + 1;
  const ms = M.rows.map(r => r.month); M.first = Math.min(...ms); M.last = Math.min(Math.max(...ms), M.thisMonth);
  if (!state.from) setFY(String(Math.floor(shift(M.last,-3)/100)));
  $('#stamp').textContent = `${inr(M.rows.length)} entries · loaded ${now.toLocaleString('en-IN')}`;
  history.replaceState({s:{...state}, n:history.state?.n || 0}, '', '#' + (state.page || 'overview'));
  render();
}
async function load() {
  $('#view').textContent = 'Loading data…';
  get(CONFIG.lastFY).then(t => { LAST = parseLast(t); if (M) render(); }).catch(() => {});
  let error;
  for (const url of CONFIG.sources) { try { return start(await get(url)); } catch (e) { error = e; } }
  $('#view').innerHTML = `<p class="dn">Could not load data: ${esc(error.message)}</p><p>Retry with Refresh, or open a CSV export of the sheet: <input type="file" id="file" accept=".csv"></p>`;
}
document.addEventListener('change', async e => {
  if (e.target.id === 'file') { try { start(await e.target.files[0].text()); } catch (x) { $('#view').textContent = x.message; } return; }
  if (e.target.dataset.k) change(e.target.dataset.k, e.target.value);
});
document.addEventListener('click', e => {
  const a = e.target.closest('[data-go]');
  if (a) return go(JSON.parse(a.dataset.go));
  const th = e.target.closest('th'); if (!th) return;
  const body = th.closest('table').tBodies[0], i = th.cellIndex, dir = th.dataset.dir = th.dataset.dir === '1' ? -1 : 1;
  const val = r => r.cells[i].textContent.replace(/,/g,'');
  body.append(...[...body.rows].sort((a,b) => dir * val(a).localeCompare(val(b), 'en', {numeric: true})));
});
$('#csv').onclick = () => {
  const q = v => { let s = String(v?.t ?? v); if (typeof v === 'string' && /^[=+@-]/.test(s)) s = "'" + s; return `"${s.replace(/"/g,'""')}"`; };
  // Customer names never leave the app: customer lists are skipped, Customer columns dropped.
  const safe = tables.filter(t => t.heads[0] !== 'Customer').map(t => ({title: t.title, lines: [t.heads, ...t.rows].map(r => r.filter((_,i) => t.heads[i] !== 'Customer'))}));
  const text = safe.map(t => [[t.title], ...t.lines].map(r => r.map(q).join(',')).join('\n')).join('\n\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + text], {type:'text/csv'})); a.download = `MIS_${state.page || 'overview'}.csv`; a.click();
};
$('#reload').onclick = load;
window.onpopstate = e => { if (!M || !e.state) return; state = {...e.state.s}; render(); };
$('#back').onclick = () => history.back();
$('#reset').onclick = () => { state = {page: state.page}; setFY(String(Math.floor(shift(M.last,-3)/100))); remember(); render(); };
state.page = location.hash.slice(1);
load();
