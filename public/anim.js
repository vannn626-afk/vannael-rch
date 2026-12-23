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

/* liquid glass: kilau ikut sentuhan + bias navbar */
(() => {
  let last;
  const move = e => {
    const el = e.target.closest?.('.glass-card,.navbar');
    if (last && last !== el) { last.style.removeProperty('--mx'); last.style.removeProperty('--my'); }
    last = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    el.style.setProperty('--my', (e.clientY - r.top) + 'px');
  };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('pointerdown', move, { passive: true });
  if (window.chrome) {
    document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="lg-bias" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.02" numOctaves="1" seed="7" result="n"/><feGaussianBlur in="n" stdDeviation="2" result="s"/><feDisplacementMap in="SourceGraphic" in2="s" scale="38" xChannelSelector="R" yChannelSelector="G"/></filter></svg>');
    document.documentElement.classList.add('lg-refract');
  }
})();
