(() => {
  const S = window.STORE;
  /* Product images live in img/ as <id>-<colour index>-<view>.webp */
  const src = (p, c = 0, view) => `img/${p.id.replaceAll('_', '-')}-${c}-${view || (p.cat === 'phones' ? 'pair' : 'one')}.webp`;
  const art = (p, c = 0, view, alt = '') => `<img class="shot" src="${src(p, c, view)}" alt="${alt}" width="900" height="900" loading="lazy" decoding="async">`;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const main = $('#main'), cartEl = $('#cart');
  const byId = id => S.products.find(p => p.id === id);
  const npr = n => 'Rs\u00a0' + Math.round(n).toLocaleString('en-US');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  const wa = text => `https://wa.me/${S.phone}?text=${encodeURIComponent(text)}`;

  const hasEmi = p => p.price >= S.emi.min;
  const monthly = (amount, months) => Math.ceil(amount / months);
  const longest = Math.max(...S.emi.months);
  const PRICES = [['Under Rs 5K', '0-5000'], ['Rs 5K – 25K', '5000-25000'], ['Rs 25K – 50K', '25000-50000'], ['Rs 50K – 1 lakh', '50000-100000'], ['Rs 1 – 1.5 lakh', '100000-150000'], ['Above Rs 1.5 lakh', '150000-']];

  /* ---------- saved state ---------- */
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem('brk.' + k)) ?? d; } catch { return d; } };
  const save = (k, v) => { try { localStorage.setItem('brk.' + k, JSON.stringify(v)); } catch { /* private mode: keep going in memory */ } };
  let cart = load('cart', []).filter(l => byId(l.id));
  let coupon = load('coupon', null), trade = load('trade', null);
  const records = load('records', {});
  const persist = () => { save('cart', cart); save('coupon', coupon); save('trade', trade); };

  function totals(method) {
    const subtotal = cart.reduce((s, l) => s + byId(l.id).price * l.qty, 0);
    const discount = coupon && S.coupons[coupon] ? Math.round(subtotal * S.coupons[coupon].percent / 100) : 0;
    // Trade-in only counts towards phones, never accessories
    const phones = cart.reduce((s, l) => s + (byId(l.id).cat === 'phones' ? byId(l.id).price * l.qty : 0), 0);
    const credit = trade ? Math.min(trade.value, phones, subtotal - discount) : 0;
    const fee = method ? S.delivery[method].fee : 0;
    return { subtotal, discount, credit, fee, total: subtotal - discount - credit + fee };
  }

  /* ---------- store hours, in Nepal time ---------- */
  function openStatus() {
    const t = new Date(Date.now() + 345 * 60000), day = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes();
    const [o, c, os, cs] = day === 0 ? [660, 1080, '11:00 AM', '6:00 PM'] : [570, 1230, '9:30 AM', '8:30 PM'];
    if (m >= o && m < c) return { open: true, text: `Open now until ${cs}` };
    if (m < o) return { open: false, text: `Closed. Opens today at ${os}` };
    return { open: false, text: `Closed. Opens tomorrow at ${day === 6 ? '11:00 AM' : '9:30 AM'}` };
  }

  /* ---------- shared pieces ---------- */
  let toastTimer;
  function toast(msg, link) {
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span>${link ? '<button type="button" data-action="open-cart">View cart</button>' : ''}`; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 4500);
  }
  const swatches = (p, sel = 0) => p.colors.length < 2 ? '' :
    `<div class="swatches" role="group" aria-label="${esc(p.name)} colour">${p.colors.map((c, i) =>
      `<button type="button" data-action="swatch" data-i="${i}" aria-pressed="${i === sel}" aria-label="${c[0]}" title="${c[0]}"><i style="background:${c[1]}"></i></button>`).join('')}</div>`;
  const priceHtml = p => `<p class="price"><b>${npr(p.price)}</b>${p.was ? ` <s><span class="sr">Was </span>${npr(p.was)}</s>` : ''}</p>`;
  const card = p => `
    <li class="card" data-id="${p.id}" data-color="0">
      <a class="media" href="#/p/${p.id}" tabindex="-1" aria-hidden="true"><span class="art-slot">${art(p)}</span></a>
      ${p.was ? `<span class="save">${Math.round((p.was - p.price) / p.was * 100)}% off</span>` : ''}
      <div class="card-body">
        <div class="card-top"><span class="brand">${p.brand}</span>${swatches(p)}</div>
        <h3><a href="#/p/${p.id}">${p.name}</a></h3>
        <p class="muted">${p.summary}</p>
        ${priceHtml(p)}
        ${hasEmi(p) ? `<p class="emi-line"><b>EMI</b><span><i>From </i>${npr(monthly(p.price, longest))}/mo<i>nth</i></span></p>` : ''}
        <p class="stock ${p.stock < 6 ? 'low' : 'ok'}">${p.stock < 6 ? `Only ${p.stock} left` : 'In stock'}</p>
        <button class="btn btn-soft" type="button" data-action="add">${icon('bag')}Add to cart<span class="sr">: ${p.name}</span></button>
      </div>
    </li>`;
  const grid = list => `<ul class="grid">${list.map(card).join('')}</ul>`;
  const opts = (list, sel) => list.map(o => `<option${o === sel ? ' selected' : ''}>${o}</option>`).join('');
  const segs = (name, list, sel) => `<div class="segs">${list.map(o => `<label><input type="radio" name="${name}" value="${o}"${o === sel ? ' checked' : ''}><span>${o}</span></label>`).join('')}</div>`;
  const sumRow = (a, b, cls = '') => `<div class="${cls}"><dt>${a}</dt><dd>${b}</dd></div>`;

  /* ---------- search ---------- */
  const haystack = p => `${p.brand} ${p.name} ${p.summary} ${S.categories[p.cat]} ${{ phones: 'phone smartphone mobile', audio: 'earbuds earphones headphones', power: 'charger charging adapter powerbank', protection: 'cover screen protector', watches: 'smartwatch' }[p.cat]}`.toLowerCase();
  function search(text, list = S.products) {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return { list: [...list], exact: true };
    const scored = list.map(p => { const t = haystack(p); return [p, words.filter(w => t.includes(w)).length]; });
    const all = scored.filter(([, n]) => n === words.length);
    // Nothing has every word: offer whatever matches the most of them
    const best = all.length ? all : scored.filter(([, n]) => n).sort((x, y) => y[1] - x[1]);
    return { list: best.map(([p]) => p), exact: all.length > 0 };
  }

  /* Swap a product image only once the new one is ready, so it never flashes blank */
  function setShot(slot, html) {
    const t = document.createElement('template'); t.innerHTML = html;
    const img = t.content.firstElementChild; img.loading = 'eager';
    slot.pending = img;
    img.decode().catch(() => {}).then(() => { if (slot.pending === img) slot.replaceChildren(img); });
  }

  /* ---------- pages ---------- */
  function home() {
    const phones = S.products.filter(p => p.cat === 'phones');
    const tiles = [['phones', 'prod_s24ultra', 0], ['audio', 'prod_airpodspro2', 0], ['watches', 'redmi-watch-4', 0], ['power', 'anker-20k', 1], ['protection', 'clear-case', 0]];
    const photo = (id, alt) => `<img src="https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&h=520&q=75" alt="${alt}" width="900" height="520" loading="lazy">`;
    main.innerHTML = `
      <section class="wrap banners">
        <div class="banner hero">
          <div class="hero-copy">
            <h1 tabindex="-1">New phones with warranty, delivered across Nepal</h1>
            <p>Order online, or collect free from our shop in Bhurigaun.</p>
            <div class="row"><a class="btn btn-white" href="#/shop?cat=phones">Shop phones</a><a class="btn btn-line" href="#/trade-in">Exchange yours</a></div>
          </div>
          <img class="hero-img" src="img/hero.webp" alt="Pixel 8 Pro, OnePlus 12, iPhone 18 Pro Max and Galaxy S24 Ultra side by side" width="1600" height="1000" fetchpriority="high">
        </div>
        <a class="banner promo promo-emi" href="#/emi"><span><b>0% EMI</b><span>Phones from ${npr(Math.min(...phones.filter(hasEmi).map(p => monthly(p.price, longest))))} a month</span><u>Work out your EMI</u></span>${art(byId('prod_s24ultra'), 2)}</a>
        <a class="banner promo promo-swap" href="#/trade-in"><span><b lang="ne">पुरानो दिनुस्, <br>नयाँ लिनुस्</b><span>Exchange your old phone and pay the difference</span><u>Check its value</u></span>${art(byId('prod_oneplus12'), 1)}</a>
      </section>

      <section class="wrap trust-top" aria-label="Why buy from us"><ul class="trust">
        <li>${icon('shield')}<div><b>Warranty on every phone</b><span>One year, stated on each product</span></div></li>
        <li>${icon('truck')}<div><b>Delivery across Nepal</b><span>Or free pickup in Bhurigaun</span></div></li>
        <li>${icon('card')}<div><b>Cash on delivery</b><span>Or pay when you collect</span></div></li>
        <li>${icon('tool')}<div><b>90-day repair warranty</b><span>Free diagnosis at the shop</span></div></li>
      </ul></section>

      <section class="wrap section"><h2>Shop by category</h2>
        <ul class="cats">${tiles.map(([k, id, c]) => `<li><a href="#/shop?cat=${k}">${art(byId(id), c)}<b>${S.categories[k]}</b></a></li>`).join('')}
          <li><a href="#/trade-in"><span class="cat-icon">${icon('swap')}</span><b>Exchange</b></a></li><li><a href="#/repair"><span class="cat-icon">${icon('tool')}</span><b>Repair</b></a></li></ul></section>

      <section class="wrap section flush">
        <div class="section-head"><h2>Mobile phones</h2><a href="#/shop?cat=phones">View all phones</a></div>
        ${grid(phones)}
      </section>

      <section class="wrap finder">
        <div><h2>Shop by price</h2><ul class="chips">${PRICES.slice(1).map(([l, v], i) => `<li><a href="#/shop?cat=phones&price=${v}">${i ? l : 'Under Rs 25K'}</a></li>`).join('')}</ul></div>
        <div><h2>Shop by brand</h2><ul class="chips brands">${[...new Set(S.products.map(p => p.brand))].filter(b => b !== 'BRK').map(b => `<li><a href="#/shop?brand=${b}">${b}</a></li>`).join('')}</ul></div>
      </section>

      <section class="services"><div class="wrap services-in">
        <article class="panel">${photo('1566728595333-75a1d7cae961', 'A customer handing over an old phone at a shop counter')}
          <div class="panel-body"><h2>What is your old phone worth?</h2>
            <label for="quickModel">Your phone</label>
            <select id="quickModel">${Object.entries(S.tradeIn.models).map(([b, m]) => `<optgroup label="${b}">${Object.keys(m).map(k => `<option value="${b}|${k}">${k}</option>`).join('')}</optgroup>`).join('')}</select>
            <p class="quick-value">Up to <output id="quickValue" for="quickModel"></output></p>
            <p class="muted">For a 128GB phone in good condition, including the ${npr(S.tradeIn.bonus)} upgrade bonus.</p>
            <a class="btn btn-primary" id="quickGo" href="#/trade-in">Get my exact estimate</a></div></article>
        <article class="panel">${photo('1639776738932-956082f0b704', 'A technician in gloves repairing a phone screen')}
          <div class="panel-body repair-list"><h2>Repairs, usually while you wait</h2>
            <ul>${S.repairs.slice(0, 4).map(r => `<li><a href="#/repair?issue=${r.id}"><span>${r.name}</span><span class="muted">${timeText(...r.mins)}</span><b>from ${npr(r.from)}</b></a></li>`).join('')}</ul>
            <p class="muted">If we can’t fix it, you don’t pay.</p>
            <a class="btn btn-primary" href="#/repair">Book a repair</a></div></article>
      </div></section>

      <section class="wrap section">
        <div class="section-head"><h2>Audio, charging and protection</h2><a href="#/shop">See all products</a></div>
        ${grid(['prod_airpodspro2', 'redmi-watch-4', 'samsung-45w', 'clear-case'].map(byId))}
      </section>`;
    const quick = () => {
      const [b, m] = $('#quickModel').value.split('|');
      $('#quickValue').textContent = npr(S.tradeIn.models[b][m] + S.tradeIn.bonus);
      $('#quickGo').href = `#/trade-in?brand=${b}&model=${encodeURIComponent(m)}`;
    };
    $('#quickModel').onchange = quick; quick();
    return '';
  }
  function timeText(a, b) { return b >= 120 ? `${a / 60} to ${b / 60} hours` : a === b ? `${a} min` : `${a} to ${b} min`; }

  function shop(q) {
    const f = { cat: S.categories[q.get('cat')] ? q.get('cat') : '', brand: q.get('brand') || '', price: PRICES.some(([, v]) => v === q.get('price')) ? q.get('price') : '', emi: q.get('emi') ? '1' : '', sort: q.get('sort') || '', q: q.get('q') || '' };
    const brands = [...new Set(S.products.map(p => p.brand))].sort();
    f.brand = f.brand.split(',').filter(b => brands.includes(b)).join(',');
    const pick = (type, name, list) => list.map(([l, v]) => `<label class="check"><input type="${type}" name="${name}" value="${v}"${f[name].split(',').includes(v) ? ' checked' : ''}><span>${l}</span></label>`).join('');
    main.innerHTML = `
      <div class="wrap page">
        <div class="list-head"><h1 tabindex="-1" id="shopTitle"></h1><p id="resultCount" role="status"></p>
          <label>Sort by<select id="sort"><option value="">Featured</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label></div>
        <div class="listing">
          <details class="filters"${matchMedia('(min-width: 961px)').matches ? ' open' : ''}><summary>Filters</summary>
            <form id="filters">
              <a href="#/shop" id="clearFilters" hidden>Clear all</a>
              <fieldset><legend>Category</legend>${pick('radio', 'cat', [['All products', ''], ...Object.entries(S.categories).map(([k, v]) => [v, k])])}</fieldset>
              <fieldset><legend>Price</legend>${pick('radio', 'price', [['Any price', ''], ...PRICES])}</fieldset>
              <fieldset><legend>Brand</legend>${pick('checkbox', 'brand', brands.map(b => [b, b]))}</fieldset>
              <fieldset><legend>Payment</legend>${pick('checkbox', 'emi', [['EMI available', '1']])}</fieldset>
            </form></details>
          <div id="results"></div>
        </div>
      </div>`;
    const form = $('#filters'), sort = $('#sort');
    sort.value = f.sort; if (sort.selectedIndex < 0) sort.value = f.sort = '';
    $('#q').value = f.q;
    const draw = () => {
      const [lo, hi] = f.price.split('-'), names = f.brand ? f.brand.split(',') : [];
      const pool = S.products.filter(p => (!f.cat || p.cat === f.cat) && (!names.length || names.includes(p.brand)) && (!f.price || (p.price >= +lo && p.price < (+hi || Infinity))) && (!f.emi || hasEmi(p)));
      const { list, exact } = search(f.q, pool), filtered = f.cat || f.brand || f.price || f.emi;
      if (f.sort) list.sort((a, b) => f.sort === 'low' ? a.price - b.price : b.price - a.price);
      $('#shopTitle').textContent = f.q ? `Results for “${f.q}”` : S.categories[f.cat] || (names.length === 1 ? names[0] : 'All products');
      $('#resultCount').textContent = `${list.length} ${list.length === 1 ? 'product' : 'products'}`;
      $('#clearFilters').hidden = !filtered && !f.q;
      $('#results').innerHTML = list.length ? (exact ? '' : `<p class="notice near">No product matches all of “${esc(f.q)}”. These are the closest.</p>`) + grid(list) : `<div class="empty"><h2>${filtered ? 'Nothing matches those filters' : `We don’t list “${esc(f.q)}” yet`}</h2><p>${filtered ? 'Try another price range or brand, or ask us if we can order it in.' : 'Check the spelling, or ask us if we can order it in.'}</p><div class="row"><a class="btn btn-primary" href="#/shop">See all products</a><a class="btn btn-line" href="${esc(wa('Hello, do you have ' + (f.q || 'this phone') + '?'))}" target="_blank" rel="noopener">Ask on WhatsApp</a></div></div>`;
    };
    const sync = () => {
      const u = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
      history.replaceState(history.state, '', '#/shop' + (u.size ? '?' + u : ''));
      draw(); markNav();
    };
    form.onchange = () => { const v = new FormData(form); f.cat = v.get('cat') || ''; f.price = v.get('price') || ''; f.brand = v.getAll('brand').join(','); f.emi = v.get('emi') || ''; sync(); };
    form.onsubmit = e => e.preventDefault();
    sort.onchange = () => { f.sort = sort.value; sync(); };
    liveSearch = v => { f.q = v.trim(); sync(); };
    draw();
    return $('#shopTitle').textContent;
  }

  function product(id, q) {
    const p = byId(id);
    if (!p) return notFound();
    const c = Math.min(Math.max(+q.get('color') || 0, 0), p.colors.length - 1);
    const like = S.products.filter(x => x.id !== id && x.cat === p.cat).sort((a, b) => Math.abs(a.price - p.price) - Math.abs(b.price - p.price));
    const isPhone = p.cat === 'phones';
    const extras = ['clear-case', 'tempered-glass', 'samsung-45w', 'galaxy-buds-fe'].map(byId);
    const more = isPhone ? extras : [...like, ...extras.filter(x => x.id !== id && !like.includes(x))].slice(0, 4);
    const after = isPhone && trade ? Math.max(0, p.price - trade.value) : null;
    main.innerHTML = `
      <div class="wrap page">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="#/shop">Shop</a> / <a href="#/shop?cat=${p.cat}">${S.categories[p.cat]}</a> / <span aria-current="page">${p.name}</span></nav>
        <article class="pdp" data-id="${p.id}" data-color="${c}">
          <div class="gallery"><div class="stage"><span class="art-slot">${stageArt(p, c)}</span></div><div class="thumbs" data-v="0">${thumbs(p, c)}</div></div>
          <div class="buy">
            <p class="muted">${p.brand}</p>
            <h1 tabindex="-1">${p.name}</h1>
            <p>${p.about}</p>
            ${priceHtml(p)}
            ${p.was ? `<p class="saving">You save ${npr(p.was - p.price)}</p>` : ''}
            ${after !== null ? `<p class="with-trade"><b>${npr(after)}</b> after exchanging your ${esc(trade.model)}. <a href="#/trade-in?for=${p.id}">Change</a></p>` : ''}
            <dl class="picks"><div><dt>Colour</dt><dd><span data-color-name>${p.colors[c][0]}</span>${swatches(p, c)}</dd></div>
              <div><dt>${p.cat === 'phones' ? 'Memory' : 'Details'}</dt><dd>${p.summary}</dd></div>
              <div><dt>Availability</dt><dd class="${p.stock < 6 ? 'low' : 'ok'}">${p.stock < 6 ? `Only ${p.stock} left` : 'In stock'}</dd></div></dl>
            <div class="row"><button class="btn btn-primary" type="button" data-action="add">Add to cart</button><button class="btn btn-line" type="button" data-action="buy">Buy now</button></div>
            ${isPhone ? `<h2 class="hl-title">Highlights</h2><ul class="highlights">${[['Camera', 'camera'], ['Processor', 'chip'], ['Battery', 'battery'], ['Display', 'screen']].filter(([k]) => p.specs[k]).map(([k, i]) => `<li>${icon(i)}<div><span>${k}</span><b>${p.specs[k]}</b></div></li>`).join('')}</ul>` : ''}
            <ul class="promises">
              <li>${icon('card')}<span>Cash on delivery available</span></li>
              ${p.specs.Warranty ? `<li>${icon('shield')}<span>${p.specs.Warranty}</span></li>` : ''}
              <li>${icon('chat')}<span>Questions? <a href="${wa(`Hello, I have a question about the ${p.name}.`)}" target="_blank" rel="noopener">Ask on WhatsApp</a></span></li>
            </ul>
          </div>
          <aside class="side" aria-label="Exchange, EMI and delivery">
            ${isPhone ? `<section><h2>${icon('swap')}Exchange</h2><p>Take the value of your old phone off this price.</p><a class="btn btn-soft" href="#/trade-in?for=${p.id}">${trade ? 'Change my old phone' : 'Check my phone’s value'}</a></section>` : ''}
            ${hasEmi(p) ? `<section><h2>${icon('card')}0% EMI</h2><ul class="plans">${[...S.emi.months].reverse().map(m => `<li><a href="#/emi?p=${p.id}&m=${m}"><span>${m} months</span><b>${npr(monthly(p.price, m))}<small>/month</small></b></a></li>`).join('')}</ul></section>` : ''}
            <section><h2>${icon('truck')}Delivery</h2><dl>${Object.values(S.delivery).map(x => `<div><dt>${x.label}<small>${x.note}</small></dt><dd>${x.fee ? npr(x.fee) : 'Free'}</dd></div>`).join('')}</dl></section>
          </aside>
        </article>
        ${isPhone ? `<section class="section compare"><div class="section-head"><h2>Specifications, side by side</h2><label>Compare with<select id="versus">${like.map(x => `<option value="${x.id}">${x.name}</option>`).join('')}</select></label></div><div id="versusOut"></div></section>`
        : `<section class="section specs"><h2>Specifications</h2><dl>${Object.entries(p.specs).map(([k, v]) => sumRow(k, v)).join('')}</dl></section>`}
        <section class="section last"><h2>${isPhone ? 'Add to your new phone' : 'You may also need'}</h2>${grid(more)}</section>
      </div>
      <div class="buy-bar" data-id="${p.id}" data-color="${c}"><p>${p.name}<b>${npr(p.price)}</b></p><button class="btn btn-primary" type="button" data-action="add">Add to cart</button></div>`;
    if (isPhone) {
      const draw = () => {
        const o = byId($('#versus').value), pair = [p, o], cell = v => `<td>${v ?? 'Not listed'}</td>`;
        const rows = [['Price', x => npr(x.price)], ['Memory', x => x.summary], ['Size', x => `${x.art.h} × ${x.art.w} mm`], ...[...new Set(pair.flatMap(x => Object.keys(x.specs)))].map(k => [k, x => x.specs[k]])];
        $('#versusOut').innerHTML = `<table><caption class="sr">${p.name} and ${o.name} compared</caption><thead><tr><td></td>${pair.map((x, i) => `<th scope="col"><span>${art(x, i ? 0 : +$('.pdp').dataset.color)}</span>${i ? `<a href="#/p/${x.id}">${x.name}</a>` : x.name}</th>`).join('')}</tr></thead>
          <tbody>${rows.map(([k, f]) => `<tr><th scope="row">${k}</th>${pair.map(x => cell(f(x))).join('')}</tr>`).join('')}</tbody></table>`;
      };
      $('#versus').onchange = draw; onSwatch = draw; draw();
    }
    // On small screens, keep "Add to cart" in reach once the main button scrolls away
    const seen = new IntersectionObserver(([e]) => $('.buy-bar')?.classList.toggle('show', !e.isIntersecting),
      { root: document, rootMargin: '0px 0px 99999px 0px' }); // anything below the fold still counts as visible
    seen.observe($('.buy [data-action=add]'));
    return p.name;
  }

  function emi(q) {
    const list = S.products.filter(hasEmi), sel = list.find(p => p.id === q.get('p')) || byId('prod_s24ultra');
    const month = S.emi.months.includes(+q.get('m')) ? +q.get('m') : longest;
    const radios = (name, items, on) => `<div class="segs">${items.map(([l, v]) => `<label><input type="radio" name="${name}" value="${v}"${v === on ? ' checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
    main.innerHTML = `
      <div class="wrap page">
        <div class="page-intro"><h1 tabindex="-1">EMI calculator</h1><p>See what a phone costs each month at 0% interest. Your bank makes the final decision.</p></div>
        <form class="split" id="emiForm">
          <div class="form-body">
            <fieldset><legend>Product</legend><label>What are you buying?<select name="p">${list.map(p => `<option value="${p.id}"${p === sel ? ' selected' : ''}>${p.name}, ${npr(p.price)}</option>`).join('')}</select></label></fieldset>
            <fieldset><legend>Down payment</legend>${radios('down', S.emi.down.map(n => [n ? n + '%' : 'No down payment', n]), S.emi.down[0])}</fieldset>
            <fieldset><legend>Pay over</legend>${radios('m', S.emi.months.map(n => [n + ' months', n]), month)}</fieldset>
          </div>
          <aside class="summary" aria-live="polite"><div id="emiOut"></div><a class="btn btn-primary" id="emiSend" target="_blank" rel="noopener">Ask for this plan on WhatsApp</a><a class="btn btn-line" id="emiView">View this product</a></aside>
        </form>
        <section class="how"><h2>How EMI works</h2><ol><li><b>Choose a plan</b>Pick your phone, down payment and months here.</li><li><b>Send it to us</b>We check which banks can offer it.</li><li><b>Bring your documents</b>Usually your citizenship certificate, a photo, and proof of income or a bank statement.</li><li><b>Get your phone</b>Collect it or have it delivered once the bank approves.</li></ol></section>
      </div>`;
    const form = $('#emiForm');
    const draw = () => {
      const p = byId(form.p.value), down = Math.round(p.price * form.down.value / 100), m = +form.m.value, each = monthly(p.price - down, m);
      $('#emiOut').innerHTML = `<div class="emi-item">${art(p)}<b>${p.name}</b></div><p>Each month</p><p class="big">${npr(each)}</p><dl>${sumRow('Price', npr(p.price))}${sumRow('Down payment', npr(down))}${sumRow('Interest', '0%')}${sumRow('Paid over', m + ' months')}</dl>`;
      $('#emiSend').href = wa(`Hello BRK Mobile Hub, I'd like EMI for the ${p.name} (${npr(p.price)}).\nDown payment: ${npr(down)}\n${m} months, about ${npr(each)} a month`);
      $('#emiView').href = '#/p/' + p.id;
    };
    form.onchange = draw; form.onsubmit = e => e.preventDefault(); draw();
    return 'EMI calculator';
  }

  const views = p => p.cat === 'phones' ? [['pair', 'Front and back'], ['front', 'Screen'], ['cam', 'Cameras']] : [['one', 'Product']];
  const stageArt = (p, c, v = 0) => `${art(p, c, views(p)[v][0], `${p.name} in ${p.colors[c][0]}: ${views(p)[v][1].toLowerCase()}`)}`;
  const thumbs = (p, c, v = 0) => views(p).length < 2 ? '' : views(p).map(([k, l], i) => `<button type="button" data-action="view" data-v="${i}" aria-pressed="${i === v}" aria-label="${l}">${art(p, c, k)}</button>`).join('');

  function estimate(v) {
    const T = S.tradeIn;
    const base = T.models[v.brand][v.model] * T.storage[v.storage] * T.screen[v.screen] * T.body[v.body] * (v.cameras ? 1 : .85) * (v.unlock ? 1 : .88);
    const phone = Math.round(base / 100) * 100;
    return { phone, box: v.box ? T.box : 0, bonus: T.bonus, total: phone + (v.box ? T.box : 0) + T.bonus };
  }

  function tradeIn(q) {
    const T = S.tradeIn, brand = T.models[q.get('brand')] ? q.get('brand') : 'Apple';
    const model = q.get('model') in T.models[brand] ? q.get('model') : Object.keys(T.models[brand])[0];
    const phones = S.products.filter(p => p.cat === 'phones');
    const target = phones.some(p => p.id === q.get('for')) ? q.get('for') : 'prod_s24ultra';
    main.innerHTML = `
      <div class="wrap page">
        <div class="page-intro"><h1 tabindex="-1">Exchange your old phone</h1><p>Describe your phone to see an estimate. We confirm the final value when we check it at the shop.</p></div>
        <form class="split" id="tradeForm">
          <div class="form-body">
            <fieldset><legend>Your old phone</legend>
              <div class="two"><label>Brand<select name="brand">${opts(Object.keys(T.models), brand)}</select></label><label>Model<select name="model">${opts(Object.keys(T.models[brand]), model)}</select></label></div>
              <p class="lbl">Storage</p>${segs('storage', Object.keys(T.storage), '128GB')}</fieldset>
            <fieldset><legend>Condition</legend>
              <p class="lbl">Screen</p>${segs('screen', Object.keys(T.screen), 'No scratches')}
              <p class="lbl">Back and sides</p>${segs('body', Object.keys(T.body), 'Like new')}
              <label class="check"><input type="checkbox" name="cameras" checked><span>Cameras and flash work</span></label>
              <label class="check"><input type="checkbox" name="unlock" checked><span>Face or fingerprint unlock works</span></label>
              <label class="check"><input type="checkbox" name="box"><span>I have the original box and bill (adds ${npr(T.box)})</span></label></fieldset>
            <fieldset><legend>Your new phone</legend><label>Upgrade to<select name="target">${phones.map(p => `<option value="${p.id}"${p.id === target ? ' selected' : ''}>${p.name}, ${npr(p.price)}</option>`).join('')}</select></label></fieldset>
          </div>
          <aside class="summary" aria-live="polite"><div id="tradeOut"></div><button class="btn btn-primary">Add new phone with exchange</button><p class="muted">Bring your old phone and an ID when you collect, or hand it over on delivery.</p></aside>
        </form>
      </div>`;
    const form = $('#tradeForm');
    const read = () => ({ brand: form.brand.value, model: form.model.value, storage: form.storage.value, screen: form.screen.value, body: form.body.value, cameras: form.cameras.checked, unlock: form.unlock.checked, box: form.box.checked });
    const draw = () => {
      const v = read(), e = estimate(v), p = byId(form.target.value);
      $('#tradeOut').innerHTML = `<p>Estimated value of your ${v.model}</p><p class="big">${npr(e.total)}</p><dl>${sumRow('Phone', npr(e.phone))}${e.box ? sumRow('Box and bill', npr(e.box)) : ''}${sumRow('Upgrade bonus', npr(e.bonus))}${sumRow(p.name, npr(p.price), 'gap')}${sumRow('You pay', npr(Math.max(0, p.price - e.total)), 'total')}</dl>`;
    };
    form.onchange = e => { if (e.target.name === 'brand') form.model.innerHTML = opts(Object.keys(T.models[form.brand.value])); draw(); };
    form.onsubmit = e => {
      e.preventDefault();
      const v = read();
      trade = { model: v.model, value: estimate(v).total };
      if (!cart.some(l => l.id === form.target.value)) addToCart(form.target.value, 0, true);
      persist(); refresh(); openCart();
    };
    draw();
    return 'Exchange your old phone';
  }

  const phoneField = `<label>Mobile number<input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" required pattern="9[678][0-9]{8}" maxlength="10" placeholder="98XXXXXXXX" data-msg="Enter a 10-digit mobile number starting with 96, 97 or 98."></label>`;
  const nameField = `<label>Full name<input name="name" autocomplete="name" required maxlength="80" data-msg="Enter your full name."></label>`;

  function repair(q) {
    const tomorrow = new Date(Date.now() + (345 + 1440) * 60000).toISOString().slice(0, 10);
    const pre = S.repairs.some(r => r.id === q.get('issue')) ? q.get('issue') : 'screen';
    main.innerHTML = `
      <div class="wrap page">
        <div class="page-intro"><h1 tabindex="-1">Book a repair</h1><p>Pick what’s wrong to see a starting price. Diagnosis is free, and if we can’t fix it you don’t pay.</p></div>
        <form class="split" id="repairForm" novalidate>
          <div class="form-body">
            <fieldset><legend>Your phone</legend><div class="two"><label>Brand<select name="brand">${opts(['Apple', 'Samsung', 'Google', 'OnePlus', 'Xiaomi', 'Realme', 'Other'])}</select></label><label>Model<input name="model" required maxlength="60" placeholder="Such as iPhone 13" data-msg="Enter your phone’s model."></label></div></fieldset>
            <fieldset><legend>What needs fixing</legend><div class="issues">${S.repairs.map(r => `<label class="check"><input type="checkbox" name="issue" value="${r.id}"${r.id === pre ? ' checked' : ''}><span>${r.name}</span><b>from ${npr(r.from)}</b></label>`).join('')}</div><p class="err" id="issueErr" hidden>Choose at least one problem. If you’re not sure, choose the closest one.</p></fieldset>
            <fieldset><legend>Appointment</legend>
              <p class="lbl">How will we get the phone?</p><div class="segs"><label><input type="radio" name="mode" value="shop" checked><span>I’ll bring it in</span></label><label><input type="radio" name="mode" value="pickup"><span>Collect it from me (${npr(S.repairPickupFee)})</span></label></div>
              <label data-pickup hidden>Pickup address<input name="address" autocomplete="street-address" maxlength="160" data-msg="Enter the address where we should collect the phone."></label>
              <div class="two"><label>Date<input name="date" type="date" min="${tomorrow}" value="${tomorrow}" required data-msg="Choose tomorrow or a later date."></label><label>Time<select name="slot">${opts(['11:00 AM – 1:00 PM', '1:00 PM – 3:30 PM', '3:30 PM – 6:00 PM'])}</select></label></div>
              <div class="two">${nameField}${phoneField}</div></fieldset>
          </div>
          <aside class="summary" aria-live="polite"><div id="repairOut"></div><button class="btn btn-primary">Book repair</button><p class="muted">We confirm the exact price before starting any work.</p></aside>
        </form>
      </div>`;
    const form = $('#repairForm');
    const picked = () => S.repairs.filter(r => form.querySelector(`[value="${r.id}"]`).checked);
    const total = () => picked().reduce((s, r) => s + r.from, 0) + (form.mode.value === 'pickup' ? S.repairPickupFee : 0);
    const draw = () => {
      const list = picked(), pick = form.mode.value === 'pickup';
      $('[data-pickup]').hidden = !pick; form.address.required = pick;
      if (list.length) $('#issueErr').hidden = true;
      $('#repairOut').innerHTML = `<p>Estimated cost, starting from</p><p class="big">${npr(total())}</p><dl>${list.map(r => sumRow(r.name, npr(r.from))).join('')}${pick ? sumRow('Collection', npr(S.repairPickupFee)) : ''}${list.length ? sumRow('Time at the shop', timeText(...worktime(list)), 'gap') : ''}</dl>`;
    };
    form.onchange = draw;
    form.onsubmit = e => {
      e.preventDefault();
      const ok = validate(form), list = picked();
      if (!list.length) { $('#issueErr').hidden = false; if (ok) form.querySelector('[name=issue]').focus(); return; }
      if (!ok) return;
      const d = Object.fromEntries(new FormData(form));
      const rec = { kind: 'repair', id: newId('R'), at: Date.now(), name: d.name, phone: d.phone, device: `${d.brand} ${d.model}`, items: list.map(r => ({ name: r.name, price: r.from })), mode: d.mode, address: d.mode === 'pickup' ? d.address : '', when: `${d.date}, ${d.slot}`, total: total() };
      records[rec.id] = rec; save('records', records); location.hash = '#/done/' + rec.id;
    };
    draw();
    return 'Book a repair';
  }
  // Add up the times, switching to whole hours once the total is long
  const worktime = l => { const a = l.reduce((s, r) => s + r.mins[0], 0), b = l.reduce((s, r) => s + r.mins[1], 0); return b >= 120 ? [Math.ceil(a / 60) * 60, Math.max(Math.ceil(b / 60), Math.ceil(a / 60) + 1) * 60] : [a, b]; };

  function newId(prefix) { let id; do id = `${prefix}-${Math.floor(10000 + Math.random() * 90000)}`; while (records[id]); return id; }

  /* Show our own message beside each invalid field */
  function validate(form) {
    $$('.err[data-for]', form).forEach(e => e.remove());
    let first;
    $$('input[required]', form).forEach(el => {
      el.value = el.type === 'tel' ? el.value.replace(/[\s-]/g, '') : el.type === 'date' ? el.value : el.value.trim();
      const bad = !el.checkValidity();
      el.toggleAttribute('aria-invalid', bad); el.removeAttribute('aria-describedby');
      if (bad) {
        el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', 'err-' + el.name);
        el.closest('label').insertAdjacentHTML('beforeend', `<span class="err" data-for id="err-${el.name}">${el.dataset.msg}</span>`);
        first ??= el;
      }
    });
    first?.focus();
    return !first;
  }

  function checkout() {
    if (!cart.length) {
      main.innerHTML = `<div class="wrap page"><div class="empty"><h1 tabindex="-1">Your cart is empty</h1><p>Add a phone or accessory and come back here to order it.</p><a class="btn btn-primary" href="#/shop">Browse products</a></div></div>`;
      return 'Checkout';
    }
    main.innerHTML = `
      <div class="wrap page">
        <div class="page-intro"><h1 tabindex="-1">Checkout</h1></div>
        <form class="split" id="checkoutForm" novalidate>
          <div class="form-body">
            <fieldset><legend>Your details</legend><div class="two">${nameField}${phoneField}</div></fieldset>
            <fieldset><legend>Delivery</legend><div class="issues">${Object.entries(S.delivery).map(([k, d], i) => `<label class="check"><input type="radio" name="method" value="${k}"${i ? '' : ' checked'}><span>${d.label}<small>${d.note}</small></span><b>${d.fee ? npr(d.fee) : 'Free'}</b></label>`).join('')}</div>
              <label data-address>Delivery address<input name="address" required autocomplete="street-address" maxlength="160" placeholder="Tole, ward, municipality, district" data-msg="Enter the address where we should deliver."></label>
              <label>Note for the shop (optional)<input name="note" maxlength="200" placeholder="Such as the phone model for a case"></label></fieldset>
            <fieldset><legend>Payment</legend><div class="issues">
              <label class="check"><input type="radio" name="pay" value="Cash" checked><span data-cash>Cash on delivery</span></label>
              <label class="check"><input type="radio" name="pay" value="eSewa"><span>eSewa</span></label>
              <label class="check"><input type="radio" name="pay" value="Khalti"><span>Khalti</span></label>
              <label class="check" data-emi><input type="radio" name="pay" value="EMI"><span>EMI through your bank</span></label></div>
              <p class="notice" data-wallet hidden></p></fieldset>
          </div>
          <aside class="summary"><h2>Your order</h2><div id="checkOut"></div><button class="btn btn-primary">Place order</button></aside>
        </form>
      </div>`;
    const form = $('#checkoutForm');
    const draw = () => {
      const m = form.method.value, pick = m === 'pickup';
      $('[data-address]').hidden = pick; form.address.required = !pick;
      $('[data-cash]').textContent = pick ? 'Pay at the shop' : 'Cash on delivery';
      const canEmi = cart.some(l => hasEmi(byId(l.id)));
      $('[data-emi]').hidden = !canEmi; if (!canEmi && form.pay.value === 'EMI') form.pay.value = 'Cash';
      $('[data-wallet]').hidden = form.pay.value === 'Cash';
      $('[data-wallet]').textContent = form.pay.value === 'EMI' ? 'We’ll call you to set up the plan with your bank. You won’t be charged now.' : 'Online payment isn’t connected yet. Placing this order won’t charge you; we’ll send payment details after confirming it.';
      $('#checkOut').innerHTML = `<ul class="mini">${cart.map(l => { const p = byId(l.id); return `<li>${art(p, l.color)}<span>${p.name}<small>${p.colors[l.color][0]}, quantity ${l.qty}</small></span><b>${npr(p.price * l.qty)}</b></li>`; }).join('')}</ul>${totalsHtml(m)}`;
    };
    form.onchange = draw; onCartChange = () => cart.length ? draw() : render();
    form.onsubmit = e => {
      e.preventDefault();
      if (!validate(form)) return;
      const d = Object.fromEntries(new FormData(form)), t = totals(d.method);
      const rec = { kind: 'order', id: newId('BRK'), at: Date.now(), name: d.name, phone: d.phone, method: d.method, address: d.method === 'pickup' ? '' : d.address, note: d.note, pay: d.pay === 'Cash' ? $('[data-cash]').textContent : d.pay,
        items: cart.map(l => { const p = byId(l.id); return { name: `${p.name}, ${p.colors[l.color][0]}`, qty: l.qty, price: p.price * l.qty }; }), trade: t.credit ? trade.model : '', ...t };
      records[rec.id] = rec; save('records', records);
      cart = []; coupon = null; trade = null; persist(); onCartChange = null; refresh();
      location.hash = '#/done/' + rec.id;
    };
    draw();
    return 'Checkout';
  }
  const totalsHtml = method => {
    const t = totals(method);
    return `<dl>${sumRow('Subtotal', npr(t.subtotal))}${t.discount ? sumRow(`Code ${coupon}`, '−' + npr(t.discount), 'good') : ''}${t.credit ? sumRow(`Exchange, ${esc(trade.model)}`, '−' + npr(t.credit), 'good') : ''}${method ? sumRow('Delivery', t.fee ? npr(t.fee) : 'Free') : ''}${sumRow('Total', npr(t.total), 'total')}</dl>`;
  };

  function recordHtml(r) {
    const order = r.kind === 'order';
    const text = order
      ? `Hello BRK Mobile Hub, I'd like to confirm order ${r.id}.\n${r.items.map(i => `${i.qty} x ${i.name}`).join('\n')}${r.trade ? `\nExchange: ${r.trade}` : ''}\nTotal: ${npr(r.total)}\n${S.delivery[r.method].label}${r.address ? ': ' + r.address : ''}\nPayment: ${r.pay}${r.note ? `\nNote: ${r.note}` : ''}\n${r.name}, ${r.phone}`
      : `Hello BRK Mobile Hub, I'd like to confirm repair ${r.id}.\n${r.device}: ${r.items.map(i => i.name).join(', ')}\n${r.when}\n${r.mode === 'pickup' ? 'Collect from: ' + r.address : 'I will bring it in'}\n${r.name}, ${r.phone}`;
    const steps = order ? ['Received', 'Confirmed by phone', r.method === 'pickup' ? 'Ready to collect' : 'On the way', r.method === 'pickup' ? 'Collected' : 'Delivered'] : ['Booked', 'Phone checked', 'Repairing', 'Ready'];
    return `
      <ol class="steps">${steps.map((s, i) => `<li${i ? '' : ' class="on" aria-current="step"'}>${s}</li>`).join('')}</ol>
      <a class="btn btn-primary" href="${esc(wa(text))}" target="_blank" rel="noopener">Send to the shop on WhatsApp</a>
      <div class="summary flat"><h2>${order ? 'Order' : 'Repair'} ${r.id}</h2><dl>
        ${order ? '' : sumRow('Phone', esc(r.device))}
        ${r.items.map(i => sumRow(esc(i.name) + (i.qty > 1 ? ` × ${i.qty}` : ''), npr(i.price))).join('')}
        ${order && r.discount ? sumRow('Discount', '−' + npr(r.discount), 'good') : ''}${order && r.credit ? sumRow(`Exchange, ${esc(r.trade)}`, '−' + npr(r.credit), 'good') : ''}
        ${order ? sumRow(S.delivery[r.method].label, r.fee ? npr(r.fee) : 'Free') + sumRow('Payment', esc(r.pay)) : sumRow('Appointment', esc(r.when)) + (r.mode === 'pickup' ? sumRow('Collection', npr(S.repairPickupFee)) : '')}
        ${r.address ? sumRow('Address', esc(r.address)) : ''}${sumRow(order ? 'Total' : 'Estimate, from', npr(r.total), 'total')}</dl></div>`;
  }
  function done(id) {
    const r = records[id];
    if (!r) return track(new URLSearchParams({ id }));
    main.innerHTML = `<div class="wrap page narrow"><h1 tabindex="-1">${r.kind === 'order' ? 'Order saved' : 'Repair request saved'}. One last step.</h1>
      <p>Your number is <b>${r.id}</b>. Send it to us on WhatsApp so we can confirm it with you on ${esc(r.phone)}.</p>${recordHtml(r)}</div>`;
    return r.id;
  }
  function track(q) {
    const id = (q.get('id') || '').trim().toUpperCase(), r = records[id];
    const mine = Object.values(records).sort((a, b) => b.at - a.at);
    main.innerHTML = `<div class="wrap page narrow"><h1 tabindex="-1">Track an order or repair</h1>
      <form class="track" id="trackForm"><label for="trackId">Order or repair number</label><div class="row"><input id="trackId" value="${esc(id)}" placeholder="BRK-12345 or R-12345" required><button class="btn btn-primary">Track</button></div></form>
      ${id && !r ? `<p class="notice">We can’t find ${esc(id)} on this device. Check the number, or <a href="${wa('Hello, can you check ' + id + '?')}" target="_blank" rel="noopener">ask us on WhatsApp</a>.</p>` : ''}
      ${r ? recordHtml(r) : mine.length ? `<h2>On this device</h2><ul class="records">${mine.map(m => `<li><a href="#/track?id=${m.id}"><b>${m.id}</b><span>${esc(m.kind === 'order' ? m.items.map(i => i.name).join(', ') : m.device + ' repair')}</span><span>${npr(m.total)}</span></a></li>`).join('')}</ul>` : `<p class="muted">You’ll find the number on the page shown after you order or book. Orders appear here on the device you used to place them.</p><p>Lost your number? <a href="${wa('Hello, I lost my order number. Can you help?')}" target="_blank" rel="noopener">Ask us on WhatsApp</a> with the mobile number you ordered with.</p>`}</div>`;
    $('#trackForm').onsubmit = e => { e.preventDefault(); location.hash = '#/track?id=' + encodeURIComponent($('#trackId').value.trim().toUpperCase()); };
    return 'Track an order or repair';
  }
  function notFound() {
    main.innerHTML = `<div class="wrap page"><div class="empty"><h1 tabindex="-1">We don’t have that page</h1><p>The product may have sold out or the link may be old.</p><a class="btn btn-primary" href="#/shop">Browse products</a></div></div>`;
    return 'Page not found';
  }

  /* ---------- cart ---------- */
  let onCartChange = null, liveSearch = null, onSwatch = null;
  function addToCart(id, color, quiet) {
    const p = byId(id), line = cart.find(l => l.id === id && l.color === color);
    const have = cart.filter(l => l.id === id).reduce((s, l) => s + l.qty, 0);
    if (have >= p.stock) { toast(`That’s all ${p.stock} we have in stock`); return false; }
    line ? line.qty++ : cart.push({ id, color, qty: 1 });
    persist(); refresh();
    if (!quiet) toast(`Added to cart: ${p.name}`, true);
    return true;
  }
  function refresh() {
    const n = cart.reduce((s, l) => s + l.qty, 0), c = $('#cartCount');
    c.hidden = !n; c.innerHTML = `${n}<span class="sr"> items</span>`;
    drawCart(); onCartChange?.();
  }
  function drawCart(couponErr = '') {
    cartEl.innerHTML = `
      <div class="drawer-head"><h2 id="cartTitle">Cart</h2><button class="icon-btn" type="button" data-action="close-cart" aria-label="Close cart">${icon('x')}</button></div>
      ${!cart.length ? `<div class="drawer-body empty"><p>Your cart is empty.</p><a class="btn btn-primary" href="#/shop">Browse products</a></div>` : `
      <ul class="drawer-body lines">${cart.map((l, i) => { const p = byId(l.id); return `
        <li data-line="${i}"><a class="thumb" href="#/p/${p.id}?color=${l.color}" tabindex="-1" aria-hidden="true">${art(p, l.color)}</a>
          <div><a href="#/p/${p.id}?color=${l.color}">${p.name}</a><small>${p.colors[l.color][0]}</small>
          <div class="qty"><button type="button" data-action="qty" data-d="-1" aria-label="${l.qty === 1 ? 'Remove' : 'One fewer'} ${p.name}">−</button><span>${l.qty}</span><button type="button" data-action="qty" data-d="1" aria-label="One more ${p.name}">+</button><button class="link" type="button" data-action="remove" aria-label="Remove ${p.name}">Remove</button></div></div>
          <b>${npr(p.price * l.qty)}</b></li>`; }).join('')}</ul>
      <div class="drawer-foot">
        ${trade ? `<p class="applied"><span>Exchange: ${esc(trade.model)}${totals().credit ? '' : '<small>Add a phone to use this value</small>'}</span> <button class="link" type="button" data-action="drop-trade">Remove</button></p>` : ''}
        ${coupon ? `<p class="applied">Code ${coupon}, ${S.coupons[coupon].label} <button class="link" type="button" data-action="drop-coupon">Remove</button></p>` : `
        <form id="couponForm"><label for="code">Discount code</label><div class="row"><input id="code" autocomplete="off" placeholder="WELCOME10"${couponErr ? ' aria-invalid="true" aria-describedby="codeErr"' : ''}><button class="btn btn-line">Apply</button></div>${couponErr ? `<p class="err" id="codeErr" role="alert">${couponErr}</p>` : ''}</form>`}
        ${totalsHtml()}
        <a class="btn btn-primary" href="#/checkout">Checkout</a>
      </div>`}`;
  }
  const openCart = () => { $('#toast').classList.remove('show'); drawCart(); if (!cartEl.open) cartEl.showModal(); };

  /* ---------- events ---------- */
  document.addEventListener('click', e => {
    if (e.target === cartEl) return cartEl.close();
    if (cartEl.open && e.target.closest('#cart a')) cartEl.close();
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const host = b.closest('[data-id]'), i = +b.closest('[data-line]')?.dataset.line;
    const actions = {
      menu() { toggleMenu(b); }, 'shop-menu'() { toggleMenu(b); },
      skip() { e.preventDefault(); main.focus(); },
      'open-cart': openCart,
      'close-cart': () => cartEl.close(),
      add: () => addToCart(host.dataset.id, +host.dataset.color),
      buy() { const id = host.dataset.id, c = +host.dataset.color; if (cart.some(l => l.id === id && l.color === c) || addToCart(id, c, true)) location.hash = '#/checkout'; },
      swatch() {
        const p = byId(host.dataset.id), c = +b.dataset.i;
        host.dataset.color = c; const pdp = host.matches('.pdp'), v = pdp ? +$('.thumbs').dataset.v : 0;
        setShot($('.art-slot', host), pdp ? stageArt(p, c, v) : art(p, c));
        if (pdp) $('.thumbs').innerHTML = thumbs(p, c, v);
        $$('.swatches button', host).forEach((x, k) => x.setAttribute('aria-pressed', k === c));
        const nm = $('[data-color-name]', host); if (nm) nm.textContent = p.colors[c][0];
        if (host.matches('.pdp')) { $('.buy-bar').dataset.color = c; onSwatch?.(); }
        $$('a[href^="#/p/"]', host).forEach(a => a.href = `#/p/${p.id}?color=${c}`);
      },
      view() {
        const p = byId(host.dataset.id), v = +b.dataset.v;
        $('.thumbs').dataset.v = v; setShot($('.art-slot', host), stageArt(p, +host.dataset.color, v));
        $$('.thumbs button').forEach((x, k) => x.setAttribute('aria-pressed', k === v));
      },
      qty() {
        const l = cart[i], d = +b.dataset.d;
        if (d > 0) addToCart(l.id, l.color, true); else { l.qty--; if (!l.qty) cart.splice(i, 1); persist(); refresh(); }
        ($(`[data-line="${i}"] [data-d="${d}"]`) || $('[data-action="close-cart"]')).focus();
      },
      remove() { cart.splice(i, 1); persist(); refresh(); $('[data-action="close-cart"]').focus(); },
      'drop-trade'() { trade = null; persist(); refresh(); $('[data-action="close-cart"]').focus(); },
      'drop-coupon'() { coupon = null; persist(); refresh(); $('#code')?.focus(); }
    };
    actions[b.dataset.action]?.();
  });
  // Fetch the other colour as soon as someone points at it
  document.addEventListener('pointerover', e => {
    const b = e.target.closest?.('[data-action="swatch"]'), id = b?.closest('[data-id]')?.dataset.id;
    if (id) new Image().src = src(byId(id), +b.dataset.i);
  });
  document.addEventListener('submit', e => {
    if (e.target.id === 'couponForm') {
      e.preventDefault();
      const code = $('#code').value.trim().toUpperCase();
      if (Object.hasOwn(S.coupons, code)) { coupon = code; persist(); refresh(); $('[data-action="drop-coupon"]').focus(); }
      else { drawCart(code ? `${esc(code)} isn’t a valid code.` : 'Enter a code first.'); $('#code').focus(); }
    }
    if (e.target.id === 'searchForm') {
      e.preventDefault();
      const v = $('#q').value.trim(); closeBox();
      if (liveSearch) liveSearch(v); else location.hash = '#/shop' + (v ? '?q=' + encodeURIComponent(v) : '');
    }
  });
  const box = $('#suggest'), closeBox = () => { box.hidden = true; };
  $('#q').addEventListener('input', e => {
    const v = e.target.value.trim();
    if (liveSearch) return liveSearch(v);
    const { list } = search(v);
    if (!v || !list.length) return closeBox();
    box.innerHTML = `<ul>${list.slice(0, 5).map(p => `<li><a href="#/p/${p.id}">${art(p)}<span>${p.name}<small>${p.summary}</small></span><b>${npr(p.price)}</b></a></li>`).join('')}</ul><a class="all" href="#/shop?q=${encodeURIComponent(v)}">See all results for “${esc(v)}”</a>`;
    box.hidden = false;
  });
  // Arrow keys move through suggestions; Escape returns to the box
  $('#searchForm').addEventListener('keydown', e => {
    if (e.key === 'Escape' && !box.hidden) { closeBox(); $('#q').focus(); return e.preventDefault(); }
    if (box.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const stops = [$('#q'), ...$$('a', box)], at = stops.indexOf(document.activeElement);
    stops[(at + (e.key === 'ArrowDown' ? 1 : -1) + stops.length) % stops.length].focus();
  });
  $('#searchForm').addEventListener('focusout', e => { if (!$('#searchForm').contains(e.relatedTarget)) setTimeout(() => { if (!$('#searchForm').contains(document.activeElement)) closeBox(); }, 150); });

  /* ---------- menus ---------- */
  $('#shopTiles').innerHTML = Object.entries(S.categories).map(([k, name]) => `<a href="#/shop?cat=${k}">${art(S.products.find(p => p.cat === k), 0)}${name}</a>`).join('');
  const menuBtns = $$('.menu-btn, .nav-toggle');
  function closeMenus() { menuBtns.forEach(b => b.setAttribute('aria-expanded', 'false')); }
  function toggleMenu(b) { const open = b.getAttribute('aria-expanded') === 'true'; closeMenus(); b.setAttribute('aria-expanded', String(!open)); }
  // A tap elsewhere, a chosen link or Escape closes the menu
  addEventListener('click', e => { if (!e.target.closest('.menu-btn, .nav-toggle') && (e.target.closest('#mainNav a') || !e.target.closest('#mainNav'))) closeMenus(); });
  addEventListener('keydown', e => {
    const open = e.key === 'Escape' && menuBtns.find(b => b.getAttribute('aria-expanded') === 'true');
    if (open) { closeMenus(); open.focus(); }
  });
  $('.nav-shop').addEventListener('focusout', e => { if (e.relatedTarget && !$('.nav-shop').contains(e.relatedTarget)) $('.nav-toggle').setAttribute('aria-expanded', 'false'); });

  /* ---------- routing ---------- */
  function markNav() {
    $$('#mainNav a, .tabbar a[href^="#"]').forEach(a => {
      const [path, qs = ''] = a.getAttribute('href').split('?'), [cur, cq = ''] = (location.hash || '#/').split('?');
      const on = path === cur && (a.closest('.tabbar') || (new URLSearchParams(cq).get('cat') || '') === qs.slice(4));
      on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
    });
  }
  // The header and the phone bottom bar match what is behind them: dark over the banners and footer, white over the page
  const darkAt = y => $$('.banners, .site-footer').some(e => { const r = e.getBoundingClientRect(); return r.top <= y && r.bottom >= y; });
  const tabbar = $('.tabbar');
  function tintBar() {
    const b = tabbar.getBoundingClientRect(), y = b.top + b.height / 2;
    if (b.height) tabbar.classList.toggle('on-dark', scrollY < 8 || darkAt(y));
  }
  // On phones the search row hides on the way down and returns on the way up
  const header = $('.site-header');
  let lastY = 0;
  function slimHeader() {
    const y = Math.max(0, scrollY), d = y - lastY;
    if (y > 140 && Math.abs(d) < 5) return;
    lastY = y;
    if ($('#searchForm').contains(document.activeElement) || $('.menu-btn').getAttribute('aria-expanded') === 'true') return;
    header.classList.toggle('slim', y > 140 && d > 0);
  }
  function glassHeader() {
    const on = scrollY > $('.topbar').offsetHeight + 4;
    header.classList.toggle('glass', on);
    header.classList.toggle('light', on && !darkAt(34));
  }
  addEventListener('scroll', () => { tintBar(); slimHeader(); glassHeader(); }, { passive: true });
  addEventListener('resize', tintBar);
  // Each history entry gets a key, so Back returns to where the shopper was
  history.scrollRestoration = 'manual';
  const spots = (() => { try { return JSON.parse(sessionStorage.getItem('brk.spots')) || {}; } catch { return {}; } })();
  let spot;
  addEventListener('scroll', () => { if (spot) spots[spot] = scrollY; }, { passive: true });
  addEventListener('pagehide', () => { try { sessionStorage.setItem('brk.spots', JSON.stringify(spots)); } catch { /* not essential */ } });
  let first = true;
  function render() {
    const known = history.state?.spot;
    spot = null; // ignore scroll events while the page is swapped
    const [path, qs = ''] = (location.hash.slice(1) || '/').split('?'), q = new URLSearchParams(qs), [, page, id] = path.split('/');
    liveSearch = onCartChange = onSwatch = null;
    if (page !== 'shop') $('#q').value = '';
    const pages = { '': home, shop: () => shop(q), p: () => product(id, q), 'trade-in': () => tradeIn(q), emi: () => emi(q), repair: () => repair(q), checkout, done: () => done(id), track: () => track(q) };
    const title = (Object.hasOwn(pages, page || '') ? pages[page || ''] : notFound)();
    document.title = title ? `${title} | BRK Mobile Hub` : 'BRK Mobile Hub | Phones, repair and exchange in Bhurigaun';
    markNav();
    const next = known || Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    if (!known) history.replaceState({ spot: next }, '');
    scrollTo(0, spots[next] || 0); spot = next; tintBar(); lastY = scrollY; header.classList.remove('slim'); glassHeader();
    if (!first) $('h1', main)?.focus({ preventScroll: true });
    first = false;
  }
  addEventListener('hashchange', () => { closeBox(); closeMenus(); if (cartEl.open) cartEl.close(); render(); });
  const st = openStatus();
  $$('[data-open-status]').forEach(el => {
    el.textContent = st.text.replace(/(\d) ([AP]M)/, '$1\u00a0$2'); el.classList.toggle('is-open', st.open);
  });
  refresh(); render();
})();
