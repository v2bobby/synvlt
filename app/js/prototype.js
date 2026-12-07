/* SynthVault prototype: differentially private synthesis of an invented example table, in the browser.
   Method: noisy counts of each column with its parent columns (Laplace mechanism, budget split
   evenly across the counts), then new rows are sampled from those counts. No source row is copied. */
(function () {
  'use strict';

  var root = document.querySelector('[data-proto]');
  if (!root) return;

  var SV = window.SynthVault || { riseNumber: function () {} };
  var SOURCE_ROWS = 2000;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  /* ---------- Random numbers ---------- */
  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(rng) {
    var u = 0;
    while (u === 0) u = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  }
  function laplace(rng, scale) {
    var u = rng() - 0.5;
    return -scale * Math.sign(u) * Math.log(Math.max(1e-12, 1 - 2 * Math.abs(u)));
  }
  function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }
  function pick(rng, values, weights) {
    var total = weights.reduce(function (s, w) { return s + w; }, 0);
    var r = rng() * total;
    for (var i = 0; i < values.length; i++) {
      r -= weights[i];
      if (r <= 0) return values[i];
    }
    return values[values.length - 1];
  }
  function flag(rng, p) { return rng() < p ? 'yes' : 'no'; }

  /* ---------- Invented example tables ---------- */
  var DATASETS = {
    bank: {
      file: 'bank_customers',
      seed: 101,
      columns: [
        { key: 'age', edges: [18, 25, 32, 40, 48, 56, 64, 72, 86], step: 1 },
        { key: 'region', values: ['North', 'South', 'East', 'West', 'Central'] },
        { key: 'income', edges: [8000, 20000, 30000, 40000, 52000, 66000, 85000, 110000, 150000, 250001], step: 10, money: true },
        { key: 'tenure_years', edges: [0, 1, 2, 4, 6, 9, 13, 18, 31], step: 1 },
        { key: 'churned', values: ['no', 'yes'] }
      ],
      parents: { age: [], region: [], income: ['age'], tenure_years: ['age'], churned: ['tenure_years', 'income'] },
      make: function (rng) {
        var age = Math.round(clamp(44 + normal(rng) * 14, 18, 85));
        var region = pick(rng, ['North', 'South', 'East', 'West', 'Central'], [24, 22, 20, 22, 12]);
        var mu = Math.log(14900) + 0.0286 * Math.min(age, 54) - 0.018 * Math.max(0, age - 62);
        var income = Math.round(clamp(Math.exp(mu + normal(rng) * 0.42), 8000, 250000) / 10) * 10;
        var tenure = Math.round(clamp(-Math.log(1 - rng()) * (1.5 + (age - 18) * 0.16), 0, Math.min(30, age - 18)));
        var p = clamp(0.34 - 0.022 * Math.min(tenure, 12) + (income < 30000 ? 0.1 : 0), 0.03, 0.7);
        return { age: age, region: region, income: income, tenure_years: tenure, churned: flag(rng, p) };
      },
      relation: {
        title: 'Churn rate by tenure',
        target: function (r) { return r.churned === 'yes'; },
        groups: [
          ['Under 2 years', function (r) { return r.tenure_years < 2; }],
          ['9 years or more', function (r) { return r.tenure_years >= 9; }]
        ]
      }
    },
    patients: {
      file: 'patient_visits',
      seed: 202,
      columns: [
        { key: 'age', edges: [0, 18, 30, 40, 50, 60, 70, 80, 96], step: 1 },
        { key: 'diagnosis', values: ['Cardiac', 'Respiratory', 'Orthopedic', 'Other'] },
        { key: 'stay_days', edges: [1, 2, 3, 4, 6, 8, 11, 15, 31], step: 1 },
        { key: 'readmitted', values: ['no', 'yes'] }
      ],
      parents: { age: [], diagnosis: ['age'], stay_days: ['diagnosis', 'age'], readmitted: ['stay_days'] },
      make: function (rng) {
        var age = Math.round(clamp(54 + normal(rng) * 19, 0, 95));
        var diagnosis = pick(rng, ['Cardiac', 'Respiratory', 'Orthopedic', 'Other'], [0.06 + 0.005 * age, 0.26, 0.2, 0.3]);
        var base = { Cardiac: 4.6, Respiratory: 3.8, Orthopedic: 3.2, Other: 2.2 }[diagnosis];
        var stay = Math.round(clamp(base * (0.75 + age / 160) * Math.exp(normal(rng) * 0.5), 1, 30));
        var p = clamp(0.05 + 0.014 * Math.min(stay, 20) + (age > 70 ? 0.05 : 0), 0.02, 0.6);
        return { age: age, diagnosis: diagnosis, stay_days: stay, readmitted: flag(rng, p) };
      },
      relation: {
        title: 'Readmission rate by length of stay',
        target: function (r) { return r.readmitted === 'yes'; },
        groups: [
          ['Stays of 1 to 2 days', function (r) { return r.stay_days <= 2; }],
          ['Stays of 8 days or more', function (r) { return r.stay_days >= 8; }]
        ]
      }
    },
    claims: {
      file: 'insurance_claims',
      seed: 303,
      columns: [
        { key: 'claim_type', values: ['Auto', 'Home', 'Health', 'Travel'] },
        { key: 'severity', values: ['Low', 'Medium', 'High'] },
        { key: 'amount', edges: [50, 500, 1000, 2000, 3500, 6000, 10000, 20000, 40000, 80000, 200001], step: 1, money: true },
        { key: 'fraud_flag', values: ['no', 'yes'] }
      ],
      parents: { claim_type: [], severity: ['claim_type'], amount: ['claim_type', 'severity'], fraud_flag: ['amount'] },
      make: function (rng) {
        var type = pick(rng, ['Auto', 'Home', 'Health', 'Travel'], [40, 25, 25, 10]);
        var severity = pick(rng, ['Low', 'Medium', 'High'], { Auto: [50, 35, 15], Home: [45, 35, 20], Health: [55, 33, 12], Travel: [70, 25, 5] }[type]);
        var median = { Auto: 3500, Home: 8000, Health: 2500, Travel: 900 }[type] * { Low: 0.4, Medium: 1, High: 3.2 }[severity];
        var amount = Math.round(clamp(median * Math.exp(normal(rng) * 0.55), 50, 200000));
        var p = clamp(0.012 + (amount >= 20000 ? 0.07 : 0) + (type === 'Travel' ? 0.02 : 0), 0, 0.5);
        return { claim_type: type, severity: severity, amount: amount, fraud_flag: flag(rng, p) };
      },
      relation: {
        title: 'Fraud rate by claim amount',
        target: function (r) { return r.fraud_flag === 'yes'; },
        groups: [
          ['Under $6,000', function (r) { return r.amount < 6000; }],
          ['$20,000 or more', function (r) { return r.amount >= 20000; }]
        ]
      }
    }
  };

  function cardinality(col) { return col.values ? col.values.length : col.edges.length - 1; }
  function binOf(col, v) {
    if (col.values) return col.values.indexOf(v);
    for (var i = col.edges.length - 2; i >= 0; i--) if (v >= col.edges[i]) return i;
    return 0;
  }

  var sourceCache = {};
  function source(key) {
    if (sourceCache[key]) return sourceCache[key];
    var ds = DATASETS[key];
    var rng = mulberry32(ds.seed);
    var rows = [];
    for (var i = 0; i < SOURCE_ROWS; i++) rows.push(ds.make(rng));
    var codes = rows.map(function (r) { return ds.columns.map(function (c) { return binOf(c, r[c.key]); }); });
    sourceCache[key] = { rows: rows, codes: codes };
    return sourceCache[key];
  }

  /* ---------- Fit, sample, validate ---------- */
  function fit(ds, codes, eps, rng) {
    var cols = ds.columns;
    var index = {};
    cols.forEach(function (c, i) { index[c.key] = i; });
    var scale = cols.length / eps; // one count table per column, budget split evenly, sensitivity 1
    var tables = cols.map(function (c, ci) {
      var ps = ds.parents[c.key].map(function (k) { return index[k]; });
      var dims = ps.map(function (p) { return cardinality(cols[p]); });
      var k = cardinality(c);
      var configs = dims.reduce(function (a, d) { return a * d; }, 1);
      var counts = new Float64Array(configs * k);
      codes.forEach(function (row) {
        var pi = 0;
        for (var j = 0; j < ps.length; j++) pi = pi * dims[j] + row[ps[j]];
        counts[pi * k + row[ci]] += 1;
      });
      for (var n = 0; n < counts.length; n++) counts[n] = Math.max(0, counts[n] + laplace(rng, scale));
      var cond = new Float64Array(counts.length);
      for (var p = 0; p < configs; p++) {
        var sum = 0, v;
        for (v = 0; v < k; v++) sum += counts[p * k + v];
        for (v = 0; v < k; v++) cond[p * k + v] = sum > 0 ? counts[p * k + v] / sum : 1 / k;
      }
      return { ps: ps, dims: dims, k: k, cond: cond };
    });
    return { tables: tables, scale: scale };
  }

  function sample(ds, model, n, rng) {
    var cols = ds.columns;
    var rows = [];
    var codes = [];
    for (var r = 0; r < n; r++) {
      var code = new Array(cols.length);
      var rec = {};
      for (var i = 0; i < cols.length; i++) {
        var c = cols[i];
        var t = model.tables[i];
        var pi = 0;
        for (var j = 0; j < t.ps.length; j++) pi = pi * t.dims[j] + code[t.ps[j]];
        var u = rng();
        var v = 0;
        for (; v < t.k - 1; v++) {
          u -= t.cond[pi * t.k + v];
          if (u <= 0) break;
        }
        code[i] = v;
        rec[c.key] = c.values
          ? c.values[v]
          : c.edges[v] + Math.floor((rng() * (c.edges[v + 1] - c.edges[v])) / c.step) * c.step;
      }
      rows.push(rec);
      codes.push(code);
    }
    return { rows: rows, codes: codes };
  }

  function histogram(codes, i, k) {
    var h = new Float64Array(k);
    codes.forEach(function (c) { h[c[i]] += 1; });
    for (var b = 0; b < k; b++) h[b] /= codes.length;
    return h;
  }
  function joint(codes, i, j, kj, size) {
    var h = new Float64Array(size);
    codes.forEach(function (c) { h[c[i] * kj + c[j]] += 1; });
    for (var b = 0; b < size; b++) h[b] /= codes.length;
    return h;
  }
  function match(p, q) {
    var d = 0;
    for (var i = 0; i < p.length; i++) d += Math.abs(p[i] - q[i]);
    return 1 - d / 2;
  }
  function rate(rows, test, target) {
    var n = 0, hits = 0;
    rows.forEach(function (r) {
      if (!test(r)) return;
      n += 1;
      if (target(r)) hits += 1;
    });
    return n ? hits / n : null;
  }

  function evaluate(ds, src, syn) {
    var cols = ds.columns;
    var index = {};
    cols.forEach(function (c, i) { index[c.key] = i; });
    var perColumn = cols.map(function (c, i) {
      var k = cardinality(c);
      var a = histogram(src.codes, i, k);
      var b = histogram(syn.codes, i, k);
      return { src: a, syn: b, match: match(a, b) };
    });
    var pairs = [];
    cols.forEach(function (c, i) {
      ds.parents[c.key].forEach(function (pk) {
        var p = index[pk];
        var kj = cardinality(c);
        var size = cardinality(cols[p]) * kj;
        pairs.push(match(joint(src.codes, p, i, kj, size), joint(syn.codes, p, i, kj, size)));
      });
    });
    var rel = ds.relation.groups.map(function (g) {
      return { label: g[0], src: rate(src.rows, g[1], ds.relation.target), syn: rate(syn.rows, g[1], ds.relation.target) };
    });
    var mean = function (xs) { return xs.reduce(function (s, x) { return s + x; }, 0) / xs.length; };
    return {
      perColumn: perColumn,
      columnMatch: mean(perColumn.map(function (c) { return c.match; })),
      pairMatch: mean(pairs),
      relation: rel
    };
  }

  /* ---------- Formatting ---------- */
  var fmtInt = new Intl.NumberFormat('en-US');
  var fmtUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function pct(x) { return x == null ? 'No rows' : (x * 100).toFixed(1) + '%'; }
  function epsFromSlider(v) { return Math.pow(10, (Number(v) - 50) / 50); }
  function fmtEps(e) { return e >= 9.95 ? '10' : e >= 1 ? e.toFixed(1) : e.toFixed(2); }
  function fmtScale(s) { return s >= 10 ? s.toFixed(0) : s.toFixed(1); }
  function fmtValue(col, v) { return col.values ? v : col.money ? fmtUsd.format(v) : fmtInt.format(v); }

  /* ---------- DOM ---------- */
  var form = root.querySelector('[data-proto-form]');
  var epsInput = root.querySelector('[data-eps]');
  var epsOut = root.querySelector('[data-eps-out]');
  var statusEl = root.querySelector('[data-proto-status]');
  var colsBody = root.querySelector('[data-proto-cols]');
  var relTitle = root.querySelector('[data-rel-title]');
  var relBody = root.querySelector('[data-rel-body]');
  var preview = root.querySelector('[data-proto-preview]');
  var downloadBtn = root.querySelector('[data-proto-download]');
  var metricEls = {};
  root.querySelectorAll('[data-m]').forEach(function (el) { metricEls[el.dataset.m] = el; });
  if (!form || !epsInput || !colsBody || !preview) return;

  var state = { ds: 'bank', eps: epsFromSlider(epsInput.value), rows: 1000, ran: false, result: null, bars: [] };

  function svg(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  function cell(tag, text, cls) {
    var el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function buildTables() {
    var ds = DATASETS[state.ds];
    var src = source(state.ds);
    colsBody.textContent = '';
    state.bars = ds.columns.map(function (c, i) {
      var k = cardinality(c);
      var h = histogram(src.codes, i, k);
      var tr = document.createElement('tr');
      var th = cell('th', c.key);
      th.scope = 'row';
      var td = cell('td', null, 'hist-cell');
      var chart = svg('svg', {
        class: 'hist',
        viewBox: '0 0 ' + Math.max(k, 9) * 10 + ' 34',
        preserveAspectRatio: 'none',
        role: 'img',
        'aria-label': c.key + ': source and synthetic distributions across ' + k + ' groups'
      });
      var srcBars = [], synBars = [];
      var max = Math.max.apply(null, h) || 1;
      for (var b = 0; b < k; b++) {
        var s = svg('rect', { class: 'hist__src', x: b * 10 + 1, y: 0, width: 3.8, height: 34 });
        var y = svg('rect', { class: 'hist__syn', x: b * 10 + 5.2, y: 0, width: 3.8, height: 34 });
        s.style.transform = 'scaleY(' + h[b] / max + ')';
        y.style.transform = 'scaleY(0)';
        chart.appendChild(s);
        chart.appendChild(y);
        srcBars.push(s);
        synBars.push(y);
      }
      td.appendChild(chart);
      var num = cell('td', '', 'num');
      tr.appendChild(th);
      tr.appendChild(td);
      tr.appendChild(num);
      colsBody.appendChild(tr);
      return { src: srcBars, syn: synBars, num: num, srcHist: h };
    });

    relTitle.textContent = ds.relation.title;
    relBody.textContent = '';
    ds.relation.groups.forEach(function (g) {
      var tr = document.createElement('tr');
      tr.appendChild(cell('th', g[0])).scope = 'row';
      tr.appendChild(cell('td', pct(rate(src.rows, g[1], ds.relation.target)), 'num'));
      tr.appendChild(cell('td', '', 'num'));
      relBody.appendChild(tr);
    });

    preview.textContent = '';
    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    ds.columns.forEach(function (c) { hr.appendChild(cell('th', c.key)).scope = 'col'; });
    thead.appendChild(hr);
    var tbody = document.createElement('tbody');
    for (var r = 0; r < 5; r++) {
      var tr = document.createElement('tr');
      ds.columns.forEach(function () { tr.appendChild(cell('td', ' ')); });
      tbody.appendChild(tr);
    }
    preview.appendChild(thead);
    preview.appendChild(tbody);
  }

  function setMetric(name, text, animate) {
    var el = metricEls[name];
    if (!el || el.textContent === text) return;
    el.textContent = text;
    if (animate) SV.riseNumber(el);
  }

  function render(report, syn, scale, ms, animate) {
    var ds = DATASETS[state.ds];
    report.perColumn.forEach(function (col, i) {
      var bars = state.bars[i];
      var max = Math.max(Math.max.apply(null, col.src), Math.max.apply(null, col.syn)) || 1;
      for (var b = 0; b < bars.src.length; b++) {
        bars.src[b].style.transform = 'scaleY(' + col.src[b] / max + ')';
        bars.syn[b].style.transform = 'scaleY(' + col.syn[b] / max + ')';
      }
      bars.num.textContent = (col.match * 100).toFixed(1) + '%';
    });

    setMetric('match', (report.columnMatch * 100).toFixed(1) + '%', animate);
    setMetric('pair', (report.pairMatch * 100).toFixed(1) + '%', animate);
    setMetric('eps', fmtEps(state.eps), animate);
    setMetric('noise', fmtScale(scale), animate);
    setMetric('time', ms < 1 ? 'under 1 ms' : Math.round(ms) + ' ms', false);

    Array.prototype.forEach.call(relBody.rows, function (tr, i) {
      tr.cells[2].textContent = pct(report.relation[i].syn);
    });

    var tbody = preview.tBodies[0];
    Array.prototype.forEach.call(tbody.rows, function (tr, r) {
      ds.columns.forEach(function (c, ci) {
        tr.cells[ci].textContent = fmtValue(c, syn.rows[r][c.key]);
      });
    });
  }

  function run(opts) {
    var ds = DATASETS[state.ds];
    var src = source(state.ds);
    var seed = (Math.random() * 4294967296) >>> 0;
    var rng = mulberry32(seed);
    var t0 = performance.now();
    var model = fit(ds, src.codes, state.eps, rng);
    var syn = sample(ds, model, state.rows, rng);
    var ms = performance.now() - t0;
    var report = evaluate(ds, src, syn);
    state.ran = true;
    state.result = syn;
    render(report, syn, model.scale, ms, opts.animate);
    if (downloadBtn) downloadBtn.disabled = false;
    if (opts.announce && statusEl) {
      statusEl.textContent = fmtInt.format(state.rows) + ' synthetic rows from ' + fmtInt.format(SOURCE_ROWS) +
        ' invented source rows, privacy budget ε ' + fmtEps(state.eps) +
        '. Distribution match ' + (report.columnMatch * 100).toFixed(1) + '%.';
    }
  }

  var pending = 0;
  function runSoon() {
    if (pending) return;
    pending = requestAnimationFrame(function () {
      pending = 0;
      run({ animate: false, announce: false });
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    run({ animate: true, announce: true });
  });

  form.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'dataset') {
      state.ds = t.value;
      buildTables();
      run({ animate: true, announce: true });
    } else if (t.name === 'rows') {
      state.rows = Number(t.value);
      run({ animate: true, announce: true });
    } else if (t === epsInput) {
      run({ animate: false, announce: true });
    }
  });

  epsInput.addEventListener('input', function () {
    state.eps = epsFromSlider(epsInput.value);
    if (epsOut) epsOut.textContent = fmtEps(state.eps);
    epsInput.setAttribute('aria-valuetext', 'ε ' + fmtEps(state.eps));
    if (state.ran) runSoon();
  });

  if (downloadBtn) {
    downloadBtn.addEventListener('click', function () {
      if (!state.result) return;
      var ds = DATASETS[state.ds];
      var lines = [ds.columns.map(function (c) { return c.key; }).join(',')];
      state.result.rows.forEach(function (r) {
        lines.push(ds.columns.map(function (c) { return r[c.key]; }).join(','));
      });
      var url = URL.createObjectURL(new Blob([lines.join('\n') + '\n'], { type: 'text/csv' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = 'synthetic_' + ds.file + '_eps' + fmtEps(state.eps) + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  /* ---------- Start ---------- */
  var checked = form.querySelector('input[name="dataset"]:checked');
  if (checked) state.ds = checked.value;
  var rowsChecked = form.querySelector('input[name="rows"]:checked');
  if (rowsChecked) state.rows = Number(rowsChecked.value);
  if (epsOut) epsOut.textContent = fmtEps(state.eps);
  epsInput.setAttribute('aria-valuetext', 'ε ' + fmtEps(state.eps));
  buildTables();

  // The first run happens when the prototype comes into view, so the bars visibly arrive.
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      io.disconnect();
      requestAnimationFrame(function () { run({ animate: true, announce: true }); });
    }, { threshold: 0.25 });
    io.observe(root);
  } else {
    run({ animate: false, announce: true });
  }
})();
