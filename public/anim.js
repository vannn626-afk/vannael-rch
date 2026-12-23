(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
  const CARDS = '.reveal,.glass-card:not(.modal-card):not(.skel-hero-card),.stat-tile,.history-item';
  const TITLES = 'h1, h2:not(.modal-card h2)';
  const seen = new WeakSet(), typed = new WeakSet();

  const cardIO = new IntersectionObserver(es => {
    let n = 0;
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      cardIO.unobserve(el);
      el.style.setProperty('--fx-d', (n++ * 110) + 'ms');
      el.classList.replace('fx-wait', 'fx-in');
      el.addEventListener('animationend', function done(ev) {
        if (ev.target !== el) return;
        el.classList.remove('fx-in');
        el.removeEventListener('animationend', done);
      });
    });
  }, { threshold: 0.06 });

  function split(node, chars) {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 1) return split(child, chars);
      if (child.nodeType !== 3 || !child.textContent.trim()) return;
      const frag = document.createDocumentFragment();
      child.textContent.split(/(\s+)/).forEach(part => {
        if (!part.trim()) return frag.append(part);
        const word = document.createElement('span');
        word.className = 'tw-w';
        [...part].forEach(c => {
          const s = document.createElement('span');
          s.className = 'tw-c';
          s.textContent = c;
          word.append(s);
          chars.push(s);
        });
        frag.append(word);
      });
      child.replaceWith(frag);
    });
  }

  const titleIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    titleIO.unobserve(e.target);
    const chars = e.target._chars;
    let i = 0;
    const t = setInterval(() => {
      chars[i - 1]?.classList.remove('caret');
      if (i >= chars.length) return clearInterval(t);
      chars[i++].classList.add('on', 'caret');
    }, 55);
  }), { threshold: 0.4 });

  function scan() {
    document.querySelectorAll(CARDS).forEach(el => {
      if (seen.has(el)) return;
      seen.add(el);
      el.classList.add('fx-wait');
      cardIO.observe(el);
    });
    document.querySelectorAll(TITLES).forEach(h => {
      if (typed.has(h)) return;
      typed.add(h);
      h.setAttribute('aria-label', h.innerText.replace(/\s+/g, ' ') || h.textContent.trim());
      h._chars = [];
      split(h, h._chars);
      titleIO.observe(h);
    });
  }
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
})();

/* dock bawah ala iOS */
(() => {
  const dock = document.getElementById('quickNavPills');
  const app = document.getElementById('appView');
  if (!dock || !app) return;
  const blob = document.createElement('span');
  blob.className = 'q-blob';
  dock.classList.add('q-dock');
  dock.prepend(blob);
  document.body.append(dock);
  function sync() {
    const off = app.classList.contains('hidden');
    dock.classList.toggle('hidden', off);
    document.body.classList.toggle('has-dock', !off);
    const on = dock.querySelector('.q-pill.active');
    if (off || !on) return;
    blob.style.width = on.offsetWidth + 'px';
    blob.style.translate = on.offsetLeft + 'px 0';
  }
  new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['class'] });
  dock.querySelectorAll('.q-pill').forEach(b => {
    new MutationObserver(sync).observe(b, { attributes: true, attributeFilter: ['class'] });
    b.addEventListener('click', () => scrollTo({ top: 0, behavior: 'smooth' }));
  });
  addEventListener('resize', sync);
  sync();
})();


/* dock: tahan lalu geser gelembungnya */
(() => {
  const dock = document.getElementById('quickNavPills');
  const blob = dock?.querySelector('.q-blob');
  if (!blob) return;
  let target = null, down = false;
  const pills = () => [...dock.querySelectorAll('.q-pill:not(.hidden)')];
  function follow(e) {
    const r = dock.getBoundingClientRect(), k = r.width / dock.offsetWidth;
    const x = (e.clientX - r.left) / k, list = pills();
    target = list.reduce((a, b) => Math.abs(b.offsetLeft + b.offsetWidth / 2 - x) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - x) ? b : a);
    const max = list.at(-1).offsetLeft, min = list[0].offsetLeft;
    blob.style.translate = Math.min(max, Math.max(min, x - blob.offsetWidth / 2)) + 'px 0';
    list.forEach(p => p.classList.toggle('hover', p === target));
  }
  function end(commit) {
    if (!down) return;
    down = false;
    dock.classList.remove('drag');
    pills().forEach(p => p.classList.remove('hover'));
    const to = commit ? target : dock.querySelector('.q-pill.active');
    if (!to) return;
    blob.style.width = to.offsetWidth + 'px';
    blob.style.translate = to.offsetLeft + 'px 0';
    if (commit) { to.click(); navigator.vibrate?.(8); }
  }
  dock.addEventListener('pointerdown', e => {
    if (e.button) return;
    down = true;
    dock.setPointerCapture(e.pointerId);
    dock.classList.add('drag');
    follow(e);
  });
  dock.addEventListener('pointermove', e => down && follow(e));
  dock.addEventListener('pointerup', () => end(true));
  dock.addEventListener('pointercancel', () => end(false));
  dock.addEventListener('contextmenu', e => e.preventDefault());
})();
