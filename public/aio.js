(() => {
  const $ = s => document.querySelector(s);
  const form = $('#aioForm');
  if (!form) return;
  const PLATFORMS = ['Auto','TikTok','Douyin','PineDrama','Kuaishou','SnackVideo','RedNote','YouTube','Instagram','X','Facebook','Threads','Bluesky','Reddit','CapCut','Snapchat','Twitch','Bilibili','Dailymotion','Lahelu','Spotify','SoundCloud','Apple Music','Pinterest','DeviantArt','Pixiv','MangaDex','Imgur'];
  const input = $('#aioUrl'), chips = $('#aioChips'), out = $('#aioResult'), btn = $('#aioSubmit');
  let query = {}, platform = 'Auto', items = [], filter = 'Semua';
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

  const CATS = {
    Semua: PLATFORMS,
    Video: ['Auto','TikTok','Douyin','PineDrama','Kuaishou','SnackVideo','YouTube','CapCut','Twitch','Bilibili','Dailymotion'],
    Sosmed: ['Auto','Instagram','X','Facebook','Threads','Bluesky','Reddit','Snapchat','RedNote','Lahelu'],
    Musik: ['Auto','Spotify','SoundCloud','Apple Music'],
    Gambar: ['Auto','Pinterest','DeviantArt','Pixiv','MangaDex','Imgur']
  };
  const HOSTS = { 'youtu.be':'YouTube', 'x.com':'X', 'fb.watch':'Facebook', 'pin.it':'Pinterest', 'b23.tv':'Bilibili', 'redd.it':'Reddit', 'xhslink':'RedNote', 'spoti.fi':'Spotify', 'music.apple':'Apple Music', 'shortdrama.tiktok':'PineDrama' };
  function detect() {
    let name = '';
    try {
      const host = new URL(input.value.trim()).hostname.replace(/^www\./, '');
      const key = Object.keys(HOSTS).find(k => k === 'x.com' ? host === k : host.includes(k));
      name = key ? HOSTS[key] : PLATFORMS.slice(1).find(p => p !== 'X' && host.includes(p.toLowerCase())) || '';
    } catch {}
    $('#aioDetect').textContent = platform !== 'Auto' ? 'Dipilih: ' + platform : name ? 'Terdeteksi: ' + name : input.value ? 'Platform dideteksi otomatis' : 'Tempel link untuk mulai';
    $('.aio-detect').classList.toggle('on', !!name);
  }
  function icon(name) {
    const box = el('i'), NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
    const real = window.AIO_ICONS?.[name];
    svg.setAttribute('viewBox', '0 0 24 24');
    path.setAttribute('d', real || (name === 'Auto' ? 'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4z' : 'M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zm4 5v8l7-4z'));
    path.setAttribute('fill', 'currentColor');
    if (!real) path.setAttribute('fill-rule', 'evenodd');
    svg.append(path);
    box.append(svg);
    return box;
  }
  function grid(cat) {
    chips.textContent = '';
    CATS[cat].forEach(p => {
      const b = el('button', 'aio-app' + (p === platform ? ' on' : ''));
      b.type = 'button';
      b.append(icon(p), el('span', '', p));
      b.onclick = () => { platform = p; chips.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); detect(); };
      chips.append(b);
    });
  }
  Object.keys(CATS).forEach(c => {
    const b = el('button', 'aio-chip' + (c === 'Semua' ? ' on' : ''), c);
    b.type = 'button';
    b.onclick = () => { $('#aioCats').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); grid(c); };
    $('#aioCats').append(b);
  });
  grid('Semua');
  input.addEventListener('input', detect);

  const readHist = () => { try { return JSON.parse(localStorage.getItem('aioHist')) || []; } catch { return []; } };
  function drawHist() {
    const list = readHist(), box = $('#aioHistList');
    $('#aioHist').classList.toggle('hidden', !list.length);
    box.textContent = '';
    list.forEach(h => {
      const b = el('button', 'aio-past');
      b.type = 'button';
      b.append(el('strong', '', h.title || h.platform), el('span', '', h.url));
      b.onclick = () => { input.value = h.url; detect(); form.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
      box.append(b);
    });
  }
  function saveHist(item) {
    try { localStorage.setItem('aioHist', JSON.stringify([item, ...readHist().filter(x => x.url !== item.url)].slice(0, 5))); } catch {}
    drawHist();
  }
  drawHist();

  const page = $('#pageAio'), redeem = $('#pageRedeem');
  let asked = false;
  function sync() {
    const open = !page.classList.contains('hidden');
    $('#appView').classList.toggle('solo', open || !redeem.classList.contains('hidden'));
    if (!open || asked) return;
    asked = true;
    fetch('/api/aio').then(r => r.json()).then(j => {
      const n = j.stats?.totalDownloads;
      if (typeof n !== 'number') return;
      $('#aioTotal').textContent = n.toLocaleString('id-ID');
      $('#aioStat').classList.remove('hidden');
    }).catch(() => {});
  }
  [page, redeem].forEach(n => new MutationObserver(sync).observe(n, { attributes: true, attributeFilter: ['class'] }));
  sync();

  $('#aioPaste').onclick = async () => {
    try { input.value = (await navigator.clipboard.readText()).trim(); detect(); } catch { input.focus(); }
  };

  function kind(hint, url) {
    const s = hint.toLowerCase(), u = url.split('?')[0].toLowerCase();
    if (/\.(mp3|m4a|aac|ogg|wav|flac)$/.test(u) || /audio|music|mp3/.test(s)) return 'Audio';
    if (/\.(mp4|webm|mov|m3u8)$/.test(u) || /video|mp4|1080|720|480|360|watermark|\bhd\b/.test(s)) return 'Video';
    if (/\.(jpe?g|png|webp|gif)$/.test(u) || /image|photo|picture|slide|jpe?g|png/.test(s)) return 'Gambar';
    return 'File';
  }
  function collect(data, source) {
    const found = new Map(), meta = { title: '', thumb: '', author: '' };
    (function walk(v, path, parent) {
      if (typeof v === 'string') {
        const key = path[path.length - 1] || '';
        if (/^https?:\/\//i.test(v)) {
          if (/thumb|cover|poster|preview/i.test(key)) { meta.thumb ||= v; }
          if (/avatar|profile|source|original_?url|webpage/i.test(path.join(' ')) || v === source || found.has(v)) return;
          const info = ['label','quality','resolution','format','ext','extension','type','mime','size','filesize']
            .map(k => parent?.[k]).filter(x => typeof x === 'string' || typeof x === 'number');
          const name = [...new Set(info.map(String))].join(' · ') || path.filter(p => isNaN(p)).slice(-2).join(' ') || 'Media';
          found.set(v, { url: v, path: path.join('.'), name, kind: kind(name + ' ' + path.join(' '), v), thumb: /thumb|cover|poster|preview/i.test(key) });
        } else if (/^(title|caption|description)$/i.test(key)) meta.title ||= v;
        else if (/^(author|username|uploader|nickname|artist)$/i.test(key)) meta.author ||= v;
      } else if (v && typeof v === 'object') {
        for (const [k, x] of Object.entries(v)) walk(x, [...path, k], Array.isArray(v) ? parent : v);
      }
    })(data, [], null);
    let list = [...found.values()];
    if (list.some(i => !i.thumb)) list = list.filter(i => !i.thumb);
    return { list, meta };
  }

  async function grab(a) {
    if (a.dataset.busy) return;
    a.dataset.busy = '1';
    const card = a.closest('.aio-card');
    card.querySelector('.aio-err')?.remove();
    a.textContent = '...';
    try {
      const r = await fetch(a.href);
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Server error ' + r.status);
      const total = +r.headers.get('content-length'), reader = r.body.getReader(), parts = [];
      let got = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        got += value.length;
        a.textContent = total ? Math.round(got / total * 100) + '%' : (got / 1048576).toFixed(1) + ' MB';
      }
      const file = el('a');
      file.href = URL.createObjectURL(new Blob(parts, { type: r.headers.get('content-type') }));
      file.download = r.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || 'VannaelAIO';
      file.click();
      setTimeout(() => URL.revokeObjectURL(file.href), 60000);
      a.textContent = 'Selesai';
    } catch (err) {
      a.textContent = 'Ulangi';
      const box = el('div', 'aio-err'), alt = el('a', 'aio-mini', 'Unduh lewat omdown.site');
      alt.href = 'https://www.omdown.site/id';
      alt.target = '_blank';
      alt.rel = 'noopener noreferrer';
      alt.onclick = () => navigator.clipboard?.writeText(query.url).catch(() => {});
      box.append(el('p', 'aio-sub', err.message), alt, el('p', 'aio-sub', 'Link kamu otomatis disalin, tinggal tempel di sana.'));
      card.append(box);
    }
    delete a.dataset.busy;
  }
  function drawList(box) {
    box.textContent = '';
    items.filter(i => filter === 'Semua' || i.kind === filter).forEach((i, n) => {
      const row = el('div', 'aio-row'), info = el('div', 'aio-info');
      row.style.animationDelay = n * 60 + 'ms';
      info.append(el('strong', '', i.kind), el('span', '', i.name));
      const copy = el('button', 'aio-mini', 'Salin');
      copy.type = 'button';
      copy.onclick = async () => { try { await navigator.clipboard.writeText(i.url); copy.textContent = 'Tersalin'; } catch { copy.textContent = 'Gagal'; } };
      const get = el('a', 'aio-mini solid', 'Unduh');
      const locked = i.url.startsWith('https://www.omdown.site/api/media/stream');
      get.href = locked ? '/api/aio?' + new URLSearchParams({ src: query.url, platform: query.platform, path: i.path }) : i.url;
      get.target = '_blank';
      if (locked) get.onclick = e => { e.preventDefault(); grab(get); }; get.rel = 'noopener noreferrer'; get.download = '';
      row.append(info, ...(locked ? [get] : [copy, get]));
      box.append(row);
    });
  }
  function render(res) {
    const { list, meta } = collect(res.data, input.value.trim());
    items = list; filter = 'Semua';
    query = { url: input.value.trim(), platform: res.platform };
    out.textContent = '';
    const card = el('section', 'glass-card aio-card');
    if (meta.thumb) { const img = el('img', 'aio-thumb'); img.src = meta.thumb; img.alt = ''; img.referrerPolicy = 'no-referrer'; img.onerror = () => img.remove(); card.append(img); }
    card.append(el('h3', '', meta.title.slice(0, 140) || 'Media ditemukan'), el('p', 'aio-sub', [res.platform, meta.author, items.length + ' pilihan', res.time].filter(Boolean).join(' · ')));
    if (!items.length) { card.append(el('p', 'aio-sub', 'Tidak ada link unduhan di hasil ini.')); return out.append(card); }
    const tabs = el('div', 'aio-tabs'), box = el('div');
    ['Semua', ...new Set(items.map(i => i.kind))].forEach(k => {
      const b = el('button', 'aio-chip' + (k === 'Semua' ? ' on' : ''), k);
      b.type = 'button';
      b.onclick = () => { filter = k; tabs.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); drawList(box); };
      tabs.append(b);
    });
    card.append(tabs, box);
    drawList(box);
    out.append(card);
    card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  form.onsubmit = async e => {
    e.preventDefault();
    out.textContent = '';
    btn.disabled = true; btn.textContent = 'Mencari media…';
    try {
      const r = await fetch('/api/aio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: input.value.trim(), platform }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Server error ' + r.status);
      render(j);
      saveHist({ url: input.value.trim(), platform: j.platform, title: String(j.data?.title || '').slice(0, 80) });
    } catch (err) {
      out.append(el('p', 'glass-card aio-card', err.message));
    }
    btn.disabled = false; btn.textContent = 'Ambil Media';
  };
})();
