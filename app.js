/* Shared browser code. Plain script, no dependencies, no modules, so it also runs from file://. */
(function () {
  'use strict';
  var doc = document;
  var CFG = window.SITE || {};
  function $(s, r) { return (r || doc).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }
  function el(tag, attrs, kids) {
    var n = doc.createElement(tag), k;
    for (k in attrs || {}) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c != null) n.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c); });
    return n;
  }
  function money(n) { return '$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function store(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function download(name, text, type) {
    var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type || 'text/plain' })), download: name });
    doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* menu */
  var mb = $('.menu-btn');
  if (mb) mb.addEventListener('click', function () {
    var open = $('nav.main').classList.toggle('open');
    mb.setAttribute('aria-expanded', String(open));
  });

  /* ---- gap check: five yes/no questions with a fix for every "no" ---- */
  function gapCheck(root) {
    var checks = JSON.parse($('script[type="application/json"]', root).textContent);
    var out = el('div', { 'class': 'result', role: 'status', 'aria-live': 'polite' });
    var answers = [];
    function update() {
      var done = answers.filter(function (a) { return a !== undefined; }).length;
      var yes = answers.filter(function (a) { return a === true; }).length;
      var no = answers.filter(function (a) { return a === false; }).length;
      clear(out);
      out.className = 'result' + (done < checks.length ? '' : no === 0 ? ' good' : no > 2 ? ' bad' : ' warn');
      out.appendChild(el('span', { 'class': 'big', text: yes + ' of ' + checks.length + ' in place' }));
      out.appendChild(doc.createTextNode(done < checks.length
        ? 'Answer all ' + checks.length + ' to see your gap list.'
        : no === 0 ? 'No gaps on these questions. Test it with a real order before relying on it.'
          : no + ' gap' + (no > 1 ? 's' : '') + ' to close. The fixes are listed under each question.'));
    }
    checks.forEach(function (c, i) {
      var fix = el('p', { 'class': 'fix', hidden: '' }, ['Next step: ' + c.fix]);
      var y = el('button', { type: 'button', 'class': 'btn alt', 'aria-pressed': 'false', text: 'Yes' });
      var n = el('button', { type: 'button', 'class': 'btn alt', 'aria-pressed': 'false', text: 'No / not sure' });
      function set(v) {
        answers[i] = v; y.setAttribute('aria-pressed', String(v)); n.setAttribute('aria-pressed', String(!v));
        if (v) fix.setAttribute('hidden', ''); else fix.removeAttribute('hidden');
        update();
      }
      y.addEventListener('click', function () { set(true); });
      n.addEventListener('click', function () { set(false); });
      root.appendChild(el('div', { 'class': 'check' }, [el('p', { text: (i + 1) + '. ' + c.q }), el('div', { 'class': 'row' }, [y, n]), fix]));
    });
    root.appendChild(out); update();
  }

  /* ---- shared order rules used by the simulators ---- */
  var RULES = [
    ['budget', 'Spend cap', function (i, o) { return o.total <= i.cap; }, 'Order total is above what the shopper approved.'],
    ['merchant', 'Merchant scope', function (i, o) { return o.merchant === i.merchant; }, 'This store is not the one the shopper approved.'],
    ['expiry', 'Approval still valid', function (i, o) { return !o.expired; }, 'The approval has expired.'],
    ['recurring', 'No surprise subscription', function (i, o) { return !o.recurring || i.recurring; }, 'The item renews, and the shopper did not approve recurring charges.'],
    ['policy', 'Current return terms', function (i, o) { return !o.stale; }, 'The agent saw an old version of the return terms.']
  ];
  var SCENARIOS = [
    ['In bounds', {}],
    ['Over budget', { total: 160 }],
    ['Wrong store', { merchant: 'other-store' }],
    ['Expired approval', { expired: true }],
    ['Hidden subscription', { recurring: true }],
    ['Terms changed', { stale: true }]
  ];
  function evaluate(intent, order, on) {
    return RULES.filter(function (r) { return on[r[0]] && !r[2](intent, order); });
  }

  var engines = {};
  engines.guardrail = function (root) {
    var on = {}, current = 0, out = el('div', { role: 'status', 'aria-live': 'polite' });
    var intent = { cap: 100, merchant: 'juniper-pine', recurring: false };
    function run() {
      var order = { total: 80, merchant: 'juniper-pine' }, s = SCENARIOS[current][1], k;
      for (k in s) order[k] = s[k];
      var caught = evaluate(intent, order, on);
      var wrong = RULES.filter(function (r) { return !r[2](intent, order); });
      clear(out);
      var cls = caught.length ? 'result good' : wrong.length ? 'result bad' : 'result';
      var head = caught.length ? 'Stopped before payment' : wrong.length ? 'Order goes through with a problem' : 'Order goes through';
      var why = (caught.length ? caught : wrong).map(function (r) { return r[3]; }).join(' ') || 'Every approved limit is respected.';
      out.appendChild(el('div', { 'class': cls }, [el('span', { 'class': 'big', text: head }), why]));
      $$('button[data-s]', root).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-s') === current)); });
    }
    root.appendChild(el('p', { text: 'Illustrative shopper approval: up to $100 at Juniper & Pine, one-time only. Pick what the agent tries, then switch checks off to see what slips through.' }));
    root.appendChild(el('div', { 'class': 'row' }, SCENARIOS.map(function (s, i) {
      return el('button', { type: 'button', 'class': 'btn alt', 'data-s': i, text: s[0], onclick: function () { current = i; run(); } });
    })));
    root.appendChild(el('div', {}, RULES.map(function (r) {
      on[r[0]] = true;
      var c = el('input', { type: 'checkbox' }); c.checked = true;
      c.addEventListener('change', function () { on[r[0]] = c.checked; run(); });
      return el('label', {}, [c, r[1]]);
    })));
    root.appendChild(out); current = 1; run();
  };

  function slider(label, min, max, step, val, fmt, onchange) {
    var v = el('span', { text: fmt(val) });
    var i = el('input', { type: 'range', min: min, max: max, step: step, 'aria-label': label });
    i.value = val;
    i.addEventListener('input', function () { v.textContent = fmt(+i.value); onchange(+i.value); });
    return el('div', {}, [el('label', {}, [label + ': ', v]), i]);
  }

  engines.exposure = function (root) {
    var m = { orders: 2000, aov: 85, share: 2, blocked: 25, dispute: 1, fee: 20 };
    var out = el('div', { 'class': 'result warn', role: 'status', 'aria-live': 'polite' });
    function run() {
      var agent = m.orders * m.share / 100;
      var missed = agent * (m.blocked / 100) * m.aov;
      var disputed = agent * (1 - m.blocked / 100) * (m.dispute / 100) * (m.aov + m.fee);
      clear(out);
      out.appendChild(el('span', { 'class': 'big', text: money(missed + disputed) + ' a month in this scenario' }));
      out.appendChild(doc.createTextNode(money(missed) + ' in order value turned away, ' + money(disputed) + ' in disputed orders and fees. These are your inputs multiplied out, not a measurement of your store.'));
    }
    function add(label, k, min, max, step, fmt) { root.appendChild(slider(label, min, max, step, m[k], fmt, function (v) { m[k] = v; run(); })); }
    var pct = function (v) { return v + '%'; };
    add('Orders per month', 'orders', 100, 50000, 100, String);
    add('Average order value', 'aov', 10, 1000, 5, money);
    add('Share of orders from AI agents (assumption)', 'share', 0, 25, 0.5, pct);
    add('Share of agent visits your store turns away (assumption)', 'blocked', 0, 100, 5, pct);
    add('Share of agent orders disputed (assumption)', 'dispute', 0, 10, 0.25, pct);
    add('Fee per dispute (check your processor)', 'fee', 0, 100, 5, money);
    root.appendChild(out); run();
  };

  engines.xray = function (root) {
    var views = [
      ['What a person sees', 'Walnut Recipe Box\n$64 - In stock\n[ red banner image: FINAL SALE on engraved items ]\nShips in 6 business days\n[ Add to cart ]', 'warn', 'A person can see the banner. The banner is a picture, so its words are not in the page text.'],
      ['What a text-only reader gets', 'Walnut Recipe Box\n$64\nAdd to cart\nYou may also like...\nSubscribe to our newsletter', 'bad', 'Stock, shipping time and the final-sale rule are missing.'],
      ['With structured data', '{\n  "sku": "JP-RB-01",\n  "price_cents": 6400,\n  "in_stock": true,\n  "ships_within_business_days": 6,\n  "final_sale_if_personalized": true,\n  "return_policy_version": "2026-11-v3",\n  "recurring": false\n}', 'good', 'Every term is a named field that software can check and record.']
    ];
    var pre = el('pre'), out = el('div', { role: 'status' });
    function show(i) {
      pre.textContent = views[i][1]; clear(out);
      out.appendChild(el('div', { 'class': 'result ' + views[i][2], text: views[i][3] }));
      $$('button', root).forEach(function (b, j) { b.setAttribute('aria-pressed', String(i === j)); });
    }
    root.appendChild(el('p', { text: 'Illustrative example: a fictional product page seen three ways. Real agents differ in what they can read.' }));
    root.appendChild(el('div', { 'class': 'row' }, views.map(function (v, i) { return el('button', { type: 'button', 'class': 'btn alt', text: v[0], onclick: function () { show(i); } }); })));
    root.appendChild(pre); root.appendChild(out); show(0);
  };

  engines.race = function (root) {
    var out = el('div', { role: 'status', 'aria-live': 'polite' });
    function run(locked) {
      var cap = 100, spent = 0, lines = [], a = 80, b = 80;
      if (locked) {
        lines.push('Agent A locks the approval row, sees $100 left, spends $80, saves.');
        spent = a;
        lines.push('Agent B waits for the lock, then sees $20 left. Its $80 order is refused.');
      } else {
        lines.push('Agent A reads $100 left.'); lines.push('Agent B reads $100 left at the same moment.');
        lines.push('Both pass the check and both charge $80.'); spent = a + b;
      }
      clear(out);
      out.appendChild(el('ol', {}, lines.map(function (l) { return el('li', { text: l }); })));
      out.appendChild(el('div', { 'class': 'result ' + (spent > cap ? 'bad' : 'good') }, [el('span', { 'class': 'big', text: money(spent) + ' charged against a ' + money(cap) + ' cap' })]));
      $$('button', root).forEach(function (btn, j) { btn.setAttribute('aria-pressed', String(j === (locked ? 1 : 0))); });
    }
    root.appendChild(el('p', { text: 'Two agents send an $80 order at the same time against one $100 approval.' }));
    root.appendChild(el('div', { 'class': 'row' }, [
      el('button', { type: 'button', 'class': 'btn alt', text: 'Check, then charge', onclick: function () { run(false); } }),
      el('button', { type: 'button', 'class': 'btn alt', text: 'Lock the row first', onclick: function () { run(true); } })]));
    root.appendChild(out); run(false);
  };

  engines.matrix = function (root) {
    var protocols = ['ACE (American Express)', 'ACP (OpenAI and Stripe)', 'AP2 (introduced by Google)', 'x402'];
    var needs = {
      'Direct-to-consumer products': ['Clear cart details and current terms', 'Product feed and checkout an agent can call', 'A record of what was approved', 'Usually not needed for physical goods'],
      'Subscriptions': ['Recurring flag shown before approval', 'Renewal terms as data', 'Approval that says whether renewal is allowed', 'Only if you bill per use'],
      'B2B or wholesale': ['Who approved, up to what amount', 'Contract pricing per buyer', 'Spend limits and approval chain', 'Possible for machine-paid services'],
      'APIs and digital services': ['Card flows for larger purchases', 'Only if you sell through that channel', 'A record of what was approved', 'Worth a test: pay per request']
    };
    var sel = el('select', { 'aria-label': 'Business model' }, Object.keys(needs).map(function (k) { return el('option', { text: k }); }));
    var out = el('div', { 'class': 'scroll' });
    function run() {
      clear(out);
      out.appendChild(el('table', {}, [el('thead', {}, [el('tr', {}, [el('th', { text: 'Protocol or program' }), el('th', { text: 'What we suggest you prepare' })])]),
        el('tbody', {}, protocols.map(function (p, i) { return el('tr', {}, [el('td', { text: p }), el('td', { text: needs[sel.value][i] })]); }))]));
    }
    sel.addEventListener('change', run);
    root.appendChild(el('label', {}, ['Your business model'])); root.appendChild(sel); root.appendChild(out);
    root.appendChild(el('p', { 'class': 'fix', text: 'Our planning view, not a specification or compliance check. Read each program\'s current documents.' }));
    run();
  };

  /* ---- order rule lab with an audit log ---- */
  function sha256(text) {
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (b) {
        return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
      });
    }
    return Promise.resolve('unavailable (open over https to compute SHA-256)');
  }
  function lab(root) {
    var f = $('form', root), out = $('[data-out]', root), log = $('[data-log]', root);
    var saved = store('mr-lab-log'), entries = Array.isArray(saved) ? saved : [];
    function draw() {
      clear(log);
      if (!entries.length) { log.appendChild(el('p', { text: 'No decisions recorded yet.' })); return; }
      log.appendChild(el('div', { 'class': 'scroll' }, [el('table', {}, [
        el('thead', {}, [el('tr', {}, ['Time', 'Decision', 'Total', 'Reasons', 'Record hash'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody', {}, entries.slice().reverse().map(function (e) {
          return el('tr', {}, [e.time, e.decision, money(e.total), e.reasons.join(' ') || '-', String(e.hash).slice(0, 16)].map(function (v) { return el('td', { text: v }); }));
        }))])]));
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var e = f.elements;
      var intent = { cap: +e.cap.value, merchant: 'juniper-pine', recurring: e.allowRecurring.checked };
      var order = { total: +e.total.value, merchant: e.merchant.value, expired: e.expired.checked, recurring: e.recurring.checked, stale: e.terms.value !== e.seen.value };
      if (!(intent.cap > 0) || !(order.total > 0)) { clear(out); out.appendChild(el('div', { 'class': 'result bad', text: 'Enter a cap and a total above zero.' })); return; }
      var all = {}; RULES.forEach(function (r) { all[r[0]] = true; });
      var failed = evaluate(intent, order, all);
      sha256(e.terms.value).then(function (policyHash) {
        var rec = { time: new Date().toISOString(), decision: failed.length ? 'Blocked' : 'Allowed', total: order.total, reasons: failed.map(function (r) { return r[3]; }), policyHash: policyHash, previous: entries.length ? entries[entries.length - 1].hash : 'start' };
        return sha256(JSON.stringify(rec)).then(function (h) {
          rec.hash = h; entries.push(rec); store('mr-lab-log', entries); draw();
          clear(out);
          out.appendChild(el('div', { 'class': 'result ' + (failed.length ? 'bad' : 'good') }, [el('span', { 'class': 'big', text: rec.decision }), rec.reasons.join(' ') || 'All five checks passed.']));
          out.appendChild(el('pre', { text: JSON.stringify(rec, null, 2) }));
        });
      });
    });
    $('[data-export]', root).addEventListener('click', function () { download('decision-log.json', JSON.stringify(entries, null, 2), 'application/json'); });
    $('[data-reset]', root).addEventListener('click', function () { entries = []; store('mr-lab-log', entries); draw(); clear(out); });
    draw();
  }

  /* ---- readiness self-audit ---- */
  function audit(root) {
    var boxes = $$('input[type=checkbox]', root), out = $('[data-score]', root);
    var saved = store('mr-audit') || [];
    boxes.forEach(function (b, i) { b.checked = !!saved[i]; b.addEventListener('change', run); });
    function run() {
      var n = boxes.filter(function (b) { return b.checked; }).length, pct = Math.round(n / boxes.length * 100);
      store('mr-audit', boxes.map(function (b) { return b.checked; }));
      $('.big', out).textContent = pct + ' / 100';
      $('.bar i', out).style.width = pct + '%';
      var gaps = $('[data-gaps]', root); clear(gaps);
      boxes.filter(function (b) { return !b.checked; }).forEach(function (b) { gaps.appendChild(el('li', { text: b.getAttribute('data-fix') })); });
    }
    $('[data-print]', root).addEventListener('click', function () { window.print(); });
    run();
  }

  /* ---- your own benchmark sheet ---- */
  function benchmark(root) {
    var f = $('form', root), body = $('tbody', root);
    var saved = store('mr-bench'), rows = Array.isArray(saved) ? saved : [];
    function draw() {
      clear(body);
      rows.forEach(function (r, i) {
        var tr = el('tr', {}, r.map(function (v) { return el('td', { text: v }); }));
        tr.appendChild(el('td', {}, [el('button', { type: 'button', 'class': 'btn alt', text: 'Remove', onclick: function () { rows.splice(i, 1); store('mr-bench', rows); draw(); } })]));
        body.appendChild(tr);
      });
    }
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var e = f.elements, keys = ['access', 'catalog', 'terms', 'subs', 'checkout'];
      var score = keys.reduce(function (s, k) { return s + (e[k].checked ? 20 : 0); }, 0);
      rows.push([e.store.value].concat(keys.map(function (k) { return e[k].checked ? 'Pass' : 'Fail'; }), [String(score)]));
      store('mr-bench', rows); f.reset(); draw();
    });
    $('[data-csv]', root).addEventListener('click', function () {
      var head = [['Store', 'Agent access', 'Catalog data', 'Return terms', 'Subscription clarity', 'Agent checkout', 'Score']];
      var csv = head.concat(rows).map(function (r) {
        return r.map(function (v) { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }).join(',');
      }).join('\r\n');
      download('readiness-benchmark.csv', csv, 'text/csv');
    });
    draw();
  }

  /* ---- four-question funnel quiz ---- */
  function quiz(root) {
    var steps = $$('fieldset', root), out = $('[data-result]', root), at = 0, picks = [];
    function show() { steps.forEach(function (s, i) { s.hidden = i !== at; }); }
    steps.forEach(function (s) {
      $$('button', s).forEach(function (b) {
        b.addEventListener('click', function () {
          picks[at] = b.value; at++; show();
          if (at === steps.length) {
            var tracks = { disputes: ['Start with approval records and return terms', 'articles/index.html#p1'], blocked: ['Start with agent access and catalog data', 'articles/index.html#p2'], subscriptions: ['Start with recurring-charge clarity', 'articles/index.html#p2'], build: ['Start with the data layers and tests', 'articles/index.html#p4'] };
            var t = tracks[picks[1]] || tracks.disputes;
            out.hidden = false;
            $('[data-track]', out).textContent = t[0];
            $('[data-read]', out).setAttribute('href', '../' + t[1]);
          }
        });
      });
    });
    $('[data-again]', root).addEventListener('click', function () { at = 0; picks = []; out.hidden = true; show(); });
    show();
  }

  /* ---- email capture: never reports success it did not get ---- */
  function signup(f) {
    var msg = $('[data-msg]', f);
    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = f.elements.email.value;
      if (CFG.formEndpoint) {
        msg.textContent = 'Sending...';
        fetch(CFG.formEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ email: email, list: f.getAttribute('data-signup'), page: location.pathname }) })
          .then(function (r) { if (!r.ok) throw new Error(); msg.textContent = 'Received. Thank you.'; f.reset(); })
          .catch(function () { msg.textContent = 'That did not send. Please try again later.'; });
      } else if (CFG.contactEmail) {
        location.href = 'mailto:' + CFG.contactEmail + '?subject=' + encodeURIComponent(f.getAttribute('data-signup')) + '&body=' + encodeURIComponent('Please add ' + email);
        msg.textContent = 'Your email app should open. Send the message to finish.';
      } else msg.textContent = 'Sign-ups are not open yet. Nothing was saved or sent.';
    });
  }

  $$('[data-gapcheck]').forEach(gapCheck);
  $$('[data-engine]').forEach(function (n) { if (engines[n.getAttribute('data-engine')]) engines[n.getAttribute('data-engine')](n); });
  $$('[data-lab]').forEach(lab);
  $$('[data-audit]').forEach(audit);
  $$('[data-bench]').forEach(benchmark);
  $$('[data-quiz]').forEach(quiz);
  $$('form[data-signup]').forEach(signup);

  var search = $('[data-search]');
  if (search) search.addEventListener('input', function () {
    var q = search.value.toLowerCase(), shown = 0;
    $$('[data-pillar]').forEach(function (sec) {
      var any = 0;
      $$('a.card', sec).forEach(function (c) { var hit = c.textContent.toLowerCase().indexOf(q) > -1; c.hidden = !hit; if (hit) { any++; shown++; } });
      sec.hidden = !any;
    });
    $('[data-count]').textContent = shown + ' article' + (shown === 1 ? '' : 's');
  });
})();
