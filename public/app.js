(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const WA_LINK_RE = /^https?:\/\/(?:www\.)?whatsapp\.com\/channel\/[A-Za-z0-9_-]+\/\d+\/?$/i;
  const ADMIN_WA_NUMBER = '6283818597706';

  const DEFAULT_PACKAGES = [
    { id: 'starter', name: 'Starter Pack', tokens: 50, price: 3000, badge: 'Paling Laris', desc: 'Cocok buat coba-coba & boost postingan harian.' },
    { id: 'boost', name: 'Boost Pack', tokens: 120, price: 6000, badge: 'Hemat 17%', desc: 'Lebih lega buat kamu yang aktif update channel.' },
    { id: 'pro', name: 'Pro Pack', tokens: 300, price: 12000, badge: 'Hemat 33%', desc: 'Pilihan favorit kreator channel berkembang.' },
    { id: 'sultan', name: 'Sultan Pack', tokens: 750, price: 25000, badge: 'Hemat 44%', desc: 'Stok token melimpah tanpa khawatir cepat habis.' },
    { id: 'vip', name: 'VIP Pack', tokens: 2000, price: 55000, badge: 'Super Hemat', desc: 'Paket terbesar dengan harga per token termurah.' }
  ];

  let authMode = 'login';
  let me = null;
  let activePage = 'workspace';
  let activeAdminTab = 'users';
  let adminUsersCache = [];
  let shopPackages = DEFAULT_PACKAGES;
  let activeLimitUser = null;
  let selectedPackage = null;

  /* ========================================================================
     HELPERS
     ======================================================================== */
  async function api(path, options = {}) {
    const res = await fetch(path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({ error: 'Respons server tidak valid.' }));
    if (!res.ok) throw new Error(data.error || 'Permintaan gagal diproses.');
    return data;
  }

  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[c]));
  }

  function formatRp(n) {
    return 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  }

  function formatDateTime(iso) {
    if (!iso) return 'Tanpa batas';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
      });
    } catch {
      return '';
    }
  }

  function formatTime(iso) {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function buildWaOrderUrl(ord) {
    const lines = [
      'Halo Admin Vannael RCH!',
      'Saya ingin konfirmasi pesanan Token Limit:',
      '',
      `• ID Pesanan: ${ord.order_code}`,
      `• Username Akun: @${ord.username}`,
      `• Nama Pembeli: ${ord.buyer_name}`,
      `• Paket: ${ord.package_name} (${ord.tokens} Token)`,
      `• Total Harga: ${formatRp(ord.price)}`,
      `• Metode Bayar: ${ord.payment_method || 'QRIS'}`,
    ];
    if (ord.note) lines.push(`• Catatan: ${ord.note}`);
    lines.push('', 'Mohon diproses ya min, terima kasih!');
    return `https://wa.me/${ADMIN_WA_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
  }

  function showToast(text, type = 'info') {
    const stack = $('#toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${esc(text)}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 240);
    }, 3400);
  }

  function setAlert(el, text, type = 'error') {
    if (!el) return;
    if (!text) {
      el.textContent = '';
      el.className = 'alert-box hidden';
      return;
    }
    el.textContent = text;
    el.className = `alert-box ${type}`;
  }

  function setBtnLoading(btn, loading, loadingLabel, defaultLabel) {
    btn.disabled = loading;
    const label = btn.querySelector('.btn-label');
    const spinner = btn.querySelector('.btn-spinner');
    const arrow = btn.querySelector('.btn-arrow');
    if (label) label.textContent = loading ? loadingLabel : defaultLabel;
    if (spinner) spinner.classList.toggle('hidden', !loading);
    if (arrow) arrow.classList.toggle('hidden', loading);
  }

  /* ========================================================================
     VIEW & SUB-PAGE NAVIGATION
     ======================================================================== */
  function closeMobileDrawer() {
    const drawer = $('#mobileDrawer');
    const toggle = $('#mobileToggle');
    if (!drawer || !toggle) return;
    drawer.classList.add('hidden');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.querySelector('.icon-menu').classList.remove('hidden');
    toggle.querySelector('.icon-close').classList.add('hidden');
  }

  function setNavForState(state) {
    const isAuth = state === 'app';
    $('#guestNav').classList.toggle('hidden', isAuth);
    $('#appNav').classList.toggle('hidden', !isAuth);
    $('#navStartBtn').classList.toggle('hidden', isAuth);
    $('#userMenu').classList.toggle('hidden', !isAuth);
    $('#mobileGuestLinks').classList.toggle('hidden', isAuth);
    $('#mobileAppLinks').classList.toggle('hidden', !isAuth);
  }

  function showLanding(scrollTarget = null) {
    closeMobileDrawer();
    $('#bootSkeleton').classList.add('hidden');
    $('#authView').classList.add('hidden');
    $('#appView').classList.add('hidden');
    $('#landingView').classList.remove('hidden');
    setNavForState('guest');
    initRevealObserver();

    if (scrollTarget) {
      const target = document.querySelector(scrollTarget);
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function showAuth(mode = 'login') {
    closeMobileDrawer();
    setAuthMode(mode);
    $('#bootSkeleton').classList.add('hidden');
    $('#landingView').classList.add('hidden');
    $('#appView').classList.add('hidden');
    $('#authView').classList.remove('hidden');
    setNavForState('guest');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => $('#authUsername')?.focus(), 140);
  }

  function switchAppPage(page) {
    if (page === 'admin' && me?.role !== 'admin') page = 'workspace';
    activePage = page;
    closeMobileDrawer();

    $('#pageWorkspace').classList.toggle('hidden', page !== 'workspace');
    $('#pageRedeem').classList.toggle('hidden', page !== 'redeem');
    $('#pageShop').classList.toggle('hidden', page !== 'shop');
    $('#pageAdmin').classList.toggle('hidden', page !== 'admin');

    $$('[data-page]').forEach((el) => {
      el.classList.toggle('active', el.dataset.page === page);
    });

    if (page === 'workspace') {
      loadHistory();
    } else if (page === 'redeem') {
      loadRedeemHistory();
    } else if (page === 'shop') {
      renderShopPackages();
      loadUserOrders();
    } else if (page === 'admin') {
      loadAdminAll();
    }
  }

  function showApp() {
    closeMobileDrawer();
    $('#bootSkeleton').classList.add('hidden');
    $('#landingView').classList.add('hidden');
    $('#authView').classList.add('hidden');
    $('#appView').classList.remove('hidden');
    setNavForState('app');

    const initial = (me.username || 'U')[0].toUpperCase();
    const isAdmin = me.role === 'admin';

    $('#username').textContent = me.username;
    $('#navUsername').textContent = me.username;
    $('#navAvatar').textContent = initial;
    $('#mobileUsername').textContent = me.username;
    $('#mobileAvatar').textContent = initial;
    $('#mobileRole').textContent = isAdmin ? 'Administrator' : 'Member';

    const roleBadge = $('#userRoleBadge');
    roleBadge.textContent = isAdmin ? 'ADMIN' : 'MEMBER';
    roleBadge.classList.toggle('admin', isAdmin);

    $('#navAdminLink').classList.toggle('hidden', !isAdmin);
    $('#mobileAdminLink').classList.toggle('hidden', !isAdmin);
    $('#quickAdminPill').classList.toggle('hidden', !isAdmin);

    renderQuota(me.quota);
    switchAppPage('workspace');
    if (isAdmin) loadAdminStatsBadge();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ========================================================================
     SCROLL REVEAL, NAVBAR, MOBILE DRAWER & FAQ
     ======================================================================== */
  let revealObserver = null;
  function initRevealObserver() {
    const items = $$('.reveal:not(.in-view)');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('in-view'));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('in-view');
              revealObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: '0px 0px -20px 0px' }
      );
    }
    items.forEach((el) => revealObserver.observe(el));
  }

  window.addEventListener('scroll', () => {
    $('#navbar')?.classList.toggle('scrolled', window.scrollY > 18);
  }, { passive: true });

  $('#mobileToggle').onclick = () => {
    const drawer = $('#mobileDrawer');
    const toggle = $('#mobileToggle');
    const willOpen = drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !willOpen);
    toggle.setAttribute('aria-expanded', String(willOpen));
    toggle.querySelector('.icon-menu').classList.toggle('hidden', willOpen);
    toggle.querySelector('.icon-close').classList.toggle('hidden', !willOpen);
  };

  $$('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => switchAppPage(btn.dataset.page));
  });

  $$('#guestNav .nav-link[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      $$('#guestNav .nav-link').forEach((n) => n.classList.toggle('active', n === link));
      if (!$('#authView').classList.contains('hidden') && href?.startsWith('#')) {
        e.preventDefault();
        showLanding(href);
      }
    });
  });

  $$('.mobile-link[href^="#"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      closeMobileDrawer();
      if (!me && !$('#authView').classList.contains('hidden') && href?.startsWith('#')) {
        e.preventDefault();
        showLanding(href);
      }
    });
  });

  $('#brandLink').addEventListener('click', (e) => {
    e.preventDefault();
    if (me) {
      switchAppPage('workspace');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      showLanding();
    }
  });

  $('#navStartBtn').onclick = () => showAuth('login');
  $('#mobileStartBtn').onclick = () => showAuth('login');
  $('#heroStartBtn').onclick = () => showAuth('login');
  $('#ctaRegisterBtn').onclick = () => showAuth('register');
  $('#backToLanding').onclick = () => showLanding();

  $$('.faq-trigger').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = btn.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      $$('.faq-item.open').forEach((other) => {
        other.classList.remove('open');
        other.querySelector('.faq-trigger')?.setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });

  /* ========================================================================
     AUTHENTICATION
     ======================================================================== */
  function setAuthMode(mode) {
    authMode = mode;
    $('.segmented-tabs').dataset.active = mode;

    $$('.seg-tab').forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    const isReg = mode === 'register';
    $('#authHeading').innerHTML = isReg
      ? 'Buat akun baru<br><em class="hero-muted">dalam sekejap.</em>'
      : 'Selamat datang<br><em class="hero-muted">kembali.</em>';
    $('#authSubheading').textContent = isReg
      ? 'Daftar gratis untuk langsung menikmati kuota harian reaction WhatsApp Channel, kode redeem, dan shop token.'
      : 'Masuk ke akunmu untuk mengirim reaction WhatsApp Channel, tukar kode redeem, dan pesan token limit.';

    $('#authPassword').setAttribute('autocomplete', isReg ? 'new-password' : 'current-password');
    $('#usernameHint').classList.toggle('hidden', !isReg);
    $('#pwStrength').classList.toggle('hidden', !isReg);

    $('#authSubmit .btn-label').textContent = isReg ? 'Daftar Sekarang' : 'Masuk ke Workspace';
    $('#authSwitchText').textContent = isReg ? 'Sudah punya akun?' : 'Belum punya akun?';
    $('#authSwitchBtn').textContent = isReg ? 'Masuk di sini' : 'Daftar sekarang';
    setAlert($('#authMessage'), '');
    if (isReg) updatePasswordStrength($('#authPassword').value);
  }

  $$('.seg-tab').forEach((tab) => tab.addEventListener('click', () => setAuthMode(tab.dataset.mode)));
  $('#authSwitchBtn').addEventListener('click', () => setAuthMode(authMode === 'login' ? 'register' : 'login'));

  $('#pwToggle').addEventListener('click', () => {
    const input = $('#authPassword');
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    const btn = $('#pwToggle');
    btn.setAttribute('aria-pressed', String(!showing));
    btn.setAttribute('aria-label', showing ? 'Tampilkan password' : 'Sembunyikan password');
    btn.querySelector('.eye-open').classList.toggle('hidden', !showing);
    btn.querySelector('.eye-closed').classList.toggle('hidden', showing);
    input.focus();
  });

  function updatePasswordStrength(val) {
    const box = $('#pwStrength');
    const label = $('#pwStrengthLabel');
    if (!val) {
      box.dataset.level = '0';
      label.textContent = 'Minimal 8 karakter';
      return;
    }
    let score = 0;
    if (val.length >= 8) score++;
    if (/[A-Z]/.test(val) && /[a-z]/.test(val)) score++;
    if (/\d/.test(val)) score++;
    if (/[^A-Za-z0-9]/.test(val) || val.length >= 12) score++;
    score = Math.max(1, Math.min(4, score));
    box.dataset.level = String(score);
    const labels = ['', 'Password lemah', 'Password cukup', 'Password baik', 'Password kuat'];
    label.textContent = val.length < 8 ? `Kurang ${8 - val.length} karakter lagi` : labels[score];
  }

  $('#authPassword').addEventListener('input', (e) => {
    if (authMode === 'register') updatePasswordStrength(e.target.value);
  });

  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const username = String(form.get('username') || '').trim();
    const password = String(form.get('password') || '');

    if (!username || username.length < 3) {
      setAlert($('#authMessage'), 'Username minimal 3 karakter.');
      return;
    }
    if (!password || password.length < 8) {
      setAlert($('#authMessage'), 'Password minimal 8 karakter.');
      return;
    }

    const btn = $('#authSubmit');
    const isReg = authMode === 'register';
    const defaultLabel = isReg ? 'Daftar Sekarang' : 'Masuk ke Workspace';
    setAlert($('#authMessage'), '');
    setBtnLoading(btn, true, isReg ? 'Mendaftarkan…' : 'Memverifikasi…', defaultLabel);

    try {
      const data = await api('/api/' + (isReg ? 'register' : 'login'), {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      me = data.user;
      e.target.reset();
      showToast(isReg ? `Akun @${me.username} berhasil dibuat!` : `Selamat datang kembali, @${me.username}!`, 'success');
      showApp();
    } catch (err) {
      setAlert($('#authMessage'), err.message, 'error');
    } finally {
      setBtnLoading(btn, false, '', defaultLabel);
    }
  });

  async function handleLogout() {
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    me = null;
    showToast('Kamu telah keluar dari akun.', 'info');
    showLanding();
  }

  $('#logoutBtn').onclick = handleLogout;
  $('#mobileLogoutBtn').onclick = handleLogout;

  /* ========================================================================
     QUOTA & WORKSPACE COMPOSER
     ======================================================================== */
  function renderQuota(q) {
    if (!q) return;
    if (q.unlimited) {
      $('#quotaValue').textContent = '∞';
      $('#quotaCaption').textContent = 'Unlimited Admin';
      $('#quotaBreakdown').textContent = 'Akses penuh tanpa batas harian';
      $('#quotaMeter').style.width = '100%';
      return;
    }
    const dailyRem = q.dailyRemaining ?? Math.max(0, q.limit - q.used);
    const bonus = q.bonus ?? 0;
    $('#quotaValue').textContent = `${q.remaining}`;
    $('#quotaCaption').textContent = 'Token siap pakai';
    $('#quotaBreakdown').textContent = `Harian: ${dailyRem}/${q.limit} · Bonus: +${bonus}`;
    const totalPool = Math.max(1, q.limit + bonus);
    const pct = Math.min(100, Math.round((q.remaining / totalPool) * 100));
    $('#quotaMeter').style.width = `${pct}%`;
  }

  const postUrlInput = $('#postUrl');
  const urlStatus = $('#urlStatus');

  function checkUrlFormat() {
    const val = postUrlInput.value.trim();
    if (!val) {
      urlStatus.className = 'url-status hidden';
      return;
    }
    if (WA_LINK_RE.test(val)) {
      urlStatus.textContent = 'Format tautan valid';
      urlStatus.className = 'url-status valid';
    } else {
      urlStatus.textContent = 'Pastikan ada ID angka di akhir link';
      urlStatus.className = 'url-status invalid';
    }
  }

  postUrlInput.addEventListener('input', checkUrlFormat);

  $('#pasteUrlBtn').addEventListener('click', async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        postUrlInput.value = text.trim();
        checkUrlFormat();
        postUrlInput.focus();
        showToast('Tautan ditempel dari clipboard.', 'info');
      }
    } catch {
      showToast('Izin clipboard tidak tersedia, tempel manual ya.', 'error');
      postUrlInput.focus();
    }
  });

  const emojiButtons = $$('#emojiRow button');
  const reactionInput = $('#reaction');
  const emojiPreview = $('#emojiPreview');

  function selectEmoji(val) {
    reactionInput.value = val;
    emojiPreview.textContent = val || '—';
    emojiButtons.forEach((b) => b.classList.toggle('selected', b.dataset.emoji === val));
  }

  emojiButtons.forEach((btn) => btn.addEventListener('click', () => selectEmoji(btn.dataset.emoji)));
  reactionInput.addEventListener('input', () => {
    const val = reactionInput.value.trim();
    emojiPreview.textContent = val || '—';
    emojiButtons.forEach((b) => b.classList.toggle('selected', b.dataset.emoji === val));
  });
  selectEmoji('🔥');

  function setStatus(state, title, text) {
    const card = $('#statusCard');
    card.dataset.state = state;
    $('#statusTitle').textContent = title;
    $('#statusText').textContent = text;
    const icons = {
      idle: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>',
      loading: '<svg style="animation:spin .8s linear infinite" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
      success: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      error: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    };
    const chips = { idle: 'Siap', loading: 'Memproses', success: 'Berhasil', error: 'Gagal' };
    $('#statusIcon').innerHTML = icons[state] || icons.idle;
    $('#statusChip').textContent = chips[state] || 'Siap';
  }

  $('#reactForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    const url = String(form.get('url') || '').trim();
    const reaction = String(form.get('reaction') || '').trim();

    if (!WA_LINK_RE.test(url)) {
      setAlert($('#reactMessage'), 'Link postingan WhatsApp Channel tidak valid. Contoh: https://whatsapp.com/channel/.../123');
      return;
    }
    if (!reaction) {
      setAlert($('#reactMessage'), 'Pilih atau masukkan emoji reaction terlebih dahulu.');
      return;
    }

    const btn = $('#reactSubmit');
    setAlert($('#reactMessage'), '');
    setBtnLoading(btn, true, 'Mengirim reaction…', 'Kirim Reaction');
    setStatus('loading', 'Mengirim reaction…', 'Menghubungkan ke layanan reaction, mohon tunggu sebentar.');

    try {
      const data = await api('/api/react', {
        method: 'POST',
        body: JSON.stringify({ url, reaction }),
      });
      setAlert($('#reactMessage'), data.message, 'success');
      setStatus('success', 'Reaction terkirim!', data.message);
      showToast(`Reaction ${reaction} berhasil dikirim!`, 'success');
      me.quota = data.quota;
      renderQuota(data.quota);
      loadHistory();
    } catch (err) {
      setAlert($('#reactMessage'), err.message, 'error');
      setStatus('error', 'Permintaan tidak selesai', err.message);
      showToast(err.message, 'error');
      try {
        const fresh = await api('/api/me');
        me = fresh.user;
        renderQuota(me.quota);
      } catch {}
    } finally {
      setBtnLoading(btn, false, '', 'Kirim Reaction');
    }
  });

  function renderListSkeleton(container, count = 3) {
    container.innerHTML = Array.from({ length: count })
      .map(() => `
        <div class="history-skel-item">
          <div class="skel" style="width:38px;height:38px;border-radius:11px;flex-shrink:0"></div>
          <div style="flex:1;min-width:0">
            <div class="skel" style="width:65%;height:13px;border-radius:6px"></div>
            <div class="skel" style="width:45%;height:10px;border-radius:6px;margin-top:8px"></div>
          </div>
          <div class="skel skel-pill" style="width:54px;height:22px;flex-shrink:0"></div>
        </div>`)
      .join('');
  }

  async function loadHistory() {
    const refreshBtn = $('#refreshHistory');
    refreshBtn.classList.add('spinning');
    renderListSkeleton($('#historyList'), 3);

    try {
      const data = await api('/api/history');
      const list = $('#historyList');
      if (!data.items || !data.items.length) {
        list.innerHTML = '<div class="empty-state"><p>Belum ada aktivitas pengiriman.</p></div>';
        return;
      }
      list.innerHTML = data.items
        .map((item) => {
          const ok = item.status === 'success';
          return `
            <div class="history-item">
              <span class="history-emoji">${esc(item.emoji)}</span>
              <div class="history-detail">
                <strong>${esc(item.api_message || 'Reaction')}</strong>
                <div class="history-meta">
                  <span class="history-url" title="${esc(item.url)}">${esc(item.url)}</span>
                  <span class="history-time">${esc(formatTime(item.created_at))}</span>
                </div>
              </div>
              <div class="history-right">
                <button class="copy-mini" type="button" data-copy="${esc(item.url)}" title="Salin URL">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                </button>
                <span class="pill ${ok ? '' : 'failed'}">${ok ? 'Sukses' : 'Gagal'}</span>
              </div>
            </div>`;
        })
        .join('');

      $$('#historyList .copy-mini').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(btn.dataset.copy);
            showToast('URL disalin ke clipboard.', 'info');
          } catch {
            showToast('Gagal menyalin URL.', 'error');
          }
        });
      });
    } catch {
      $('#historyList').innerHTML = '<div class="empty-state"><p>Gagal memuat riwayat.</p></div>';
    } finally {
      refreshBtn.classList.remove('spinning');
    }
  }

  $('#refreshHistory').addEventListener('click', loadHistory);

  /* ========================================================================
     REDEEM PAGE (USER)
     ======================================================================== */
  async function loadRedeemHistory() {
    const btn = $('#refreshRedeemHistory');
    btn.classList.add('spinning');
    renderListSkeleton($('#redeemHistoryList'), 3);
    try {
      const data = await api('/api/redeem');
      const list = $('#redeemHistoryList');
      if (!data.claims || !data.claims.length) {
        list.innerHTML = '<div class="empty-state"><p>Belum ada kode redeem yang diklaim.</p></div>';
        return;
      }
      list.innerHTML = data.claims
        .map((c) => `
          <div class="history-item">
            <span class="history-emoji" style="color:var(--accent)">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
            </span>
            <div class="history-detail">
              <strong>${esc(c.code_text)}</strong>
              <div class="history-meta">
                <span class="history-url">Diklaim ${esc(formatDateTime(c.claimed_at))}</span>
              </div>
            </div>
            <span class="pill">+${esc(c.tokens)} Token</span>
          </div>`)
        .join('');
    } catch {
      $('#redeemHistoryList').innerHTML = '<div class="empty-state"><p>Gagal memuat riwayat redeem.</p></div>';
    } finally {
      btn.classList.remove('spinning');
    }
  }

  $('#refreshRedeemHistory').addEventListener('click', loadRedeemHistory);

  $('#redeemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = String($('#redeemCodeInput').value || '').trim().toUpperCase();
    if (!code || code.length < 3) {
      setAlert($('#redeemMessage'), 'Masukkan kode redeem yang valid.');
      return;
    }
    const btn = $('#redeemSubmit');
    setAlert($('#redeemMessage'), '');
    setBtnLoading(btn, true, 'Memeriksa kode…', 'Klaim Token Sekarang');
    try {
      const data = await api('/api/redeem', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setAlert($('#redeemMessage'), data.message, 'success');
      showToast(data.message, 'success');
      $('#redeemCodeInput').value = '';
      if (data.quota) {
        me.quota = data.quota;
        renderQuota(data.quota);
      }
      loadRedeemHistory();
    } catch (err) {
      setAlert($('#redeemMessage'), err.message, 'error');
      showToast(err.message, 'error');
    } finally {
      setBtnLoading(btn, false, '', 'Klaim Token Sekarang');
    }
  });

  /* ========================================================================
     SHOP PAGE (USER)
     ======================================================================== */
  function renderShopPackages() {
    const grid = $('#shopPackagesGrid');
    grid.innerHTML = shopPackages
      .map((pkg, idx) => `
        <article class="glass-card pkg-card ${idx === 0 ? 'featured' : ''}">
          <div>
            <div class="pkg-top">
              <span class="pkg-name">${esc(pkg.name)}</span>
              <span class="pkg-badge">${esc(pkg.badge)}</span>
            </div>
            <div class="pkg-tokens">
              <strong>${esc(pkg.tokens)}</strong>
              <span>Token Limit</span>
            </div>
            <div class="pkg-price">${esc(formatRp(pkg.price))}</div>
            <p class="pkg-desc">${esc(pkg.desc)}</p>
          </div>
          <button type="button" class="btn-pill ${idx === 0 ? 'btn-dark' : 'btn-outline'} wide" data-buy-pkg="${esc(pkg.id)}">
            <span>Pesan Paket Ini</span>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
          </button>
        </article>`)
      .join('');

    $$('[data-buy-pkg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pkg = shopPackages.find((p) => p.id === btn.dataset.buyPkg);
        if (pkg) openShopModal(pkg);
      });
    });
  }

  function openShopModal(pkg) {
    selectedPackage = pkg;
    $('#shopModalEyebrow').textContent = 'PESAN TOKEN LIMIT';
    $('#shopModalTitle').textContent = 'Isi Format Pesanan';
    $('#checkoutPkgName').textContent = pkg.name;
    $('#checkoutPkgTokens').textContent = `${pkg.tokens} Token Limit Permanen`;
    $('#checkoutPkgPrice').textContent = formatRp(pkg.price);
    $('#orderUsernameDisplay').value = `@${me.username}`;
    $('#orderBuyerName').value = '';
    $('#orderNote').value = '';
    setAlert($('#shopOrderAlert'), '');
    $('#shopStepForm').classList.remove('hidden');
    $('#shopStepSuccess').classList.add('hidden');
    $('#shopModal').classList.remove('hidden');
    setTimeout(() => $('#orderBuyerName').focus(), 100);
  }

  function closeShopModal() {
    $('#shopModal').classList.add('hidden');
    selectedPackage = null;
  }

  $('#shopModalClose').onclick = closeShopModal;
  $('#shopCancelBtn').onclick = closeShopModal;
  $('#shopDoneBtn').onclick = closeShopModal;
  $('#shopModal').addEventListener('click', (e) => {
    if (e.target === $('#shopModal')) closeShopModal();
  });

  $('#shopOrderForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!selectedPackage) return;
    const buyerName = String($('#orderBuyerName').value || '').trim();
    const paymentMethod = String($('#orderPaymentMethod').value || 'QRIS');
    const note = String($('#orderNote').value || '').trim();

    if (buyerName.length < 2) {
      setAlert($('#shopOrderAlert'), 'Masukkan nama pembeli minimal 2 karakter.');
      return;
    }

    const btn = $('#shopSubmitBtn');
    setAlert($('#shopOrderAlert'), '');
    setBtnLoading(btn, true, 'Membuat ID…', 'Buat ID Pesanan');
    try {
      const data = await api('/api/shop', {
        method: 'POST',
        body: JSON.stringify({
          packageId: selectedPackage.id,
          buyerName,
          paymentMethod,
          note,
        }),
      });
      const ord = data.order;
      $('#shopModalEyebrow').textContent = 'PESANAN DIBUAT';
      $('#shopModalTitle').textContent = 'Lanjutkan ke WhatsApp';
      $('#createdOrderCode').textContent = ord.order_code;
      $('#waCheckoutLink').href = buildWaOrderUrl(ord);
      $('#shopStepForm').classList.add('hidden');
      $('#shopStepSuccess').classList.remove('hidden');
      showToast(`Pesanan ${ord.order_code} berhasil dibuat!`, 'success');
      loadUserOrders();
    } catch (err) {
      setAlert($('#shopOrderAlert'), err.message, 'error');
    } finally {
      setBtnLoading(btn, false, '', 'Buat ID Pesanan');
    }
  });

  async function loadUserOrders() {
    const btn = $('#refreshUserOrders');
    btn.classList.add('spinning');
    renderListSkeleton($('#userOrdersList'), 2);
    try {
      const data = await api('/api/shop');
      if (data.packages && data.packages.length) {
        shopPackages = data.packages;
        renderShopPackages();
      }
      const list = $('#userOrdersList');
      if (!data.orders || !data.orders.length) {
        list.innerHTML = '<div class="empty-state"><p>Belum ada pesanan token. Pilih paket di atas untuk mulai!</p></div>';
        return;
      }
      list.innerHTML = data.orders
        .map((ord) => {
          const stClass = ord.status === 'completed' ? '' : ord.status === 'rejected' ? 'failed' : 'pending';
          const stText = ord.status === 'completed' ? 'Selesai' : ord.status === 'rejected' ? 'Ditolak' : 'Menunggu';
          const waBtn = ord.status === 'pending'
            ? `<a class="btn-ghost-sm" href="${esc(buildWaOrderUrl(ord))}" target="_blank" rel="noopener noreferrer" style="color:#15803d">Kirim WA</a>`
            : '';
          return `
            <div class="history-item">
              <span class="history-emoji" style="color:var(--ink)">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
              </span>
              <div class="history-detail">
                <strong>${esc(ord.order_code)} · ${esc(ord.package_name)} (+${esc(ord.tokens)} Token)</strong>
                <div class="history-meta">
                  <span class="history-url">${esc(formatRp(ord.price))} · ${esc(ord.buyer_name)} · ${esc(formatDateTime(ord.created_at))}</span>
                </div>
              </div>
              <div class="history-right">
                ${waBtn}
                <span class="pill ${stClass}">${stText}</span>
              </div>
            </div>`;
        })
        .join('');
    } catch {
      $('#userOrdersList').innerHTML = '<div class="empty-state"><p>Gagal memuat riwayat pesanan.</p></div>';
    } finally {
      btn.classList.remove('spinning');
    }
  }

  $('#refreshUserOrders').addEventListener('click', loadUserOrders);

  /* ========================================================================
     ADMIN CONTROL ROOM (USERS + REDEEM CODES + SHOP ORDERS)
     ======================================================================== */
  function switchAdminTab(tab) {
    activeAdminTab = tab;
    $$('.admin-tab').forEach((b) => b.classList.toggle('active', b.dataset.admintab === tab));
    $('#adminTabUsers').classList.toggle('hidden', tab !== 'users');
    $('#adminTabRedeem').classList.toggle('hidden', tab !== 'redeem');
    $('#adminTabOrders').classList.toggle('hidden', tab !== 'orders');

    if (tab === 'users') loadAdminUsers();
    if (tab === 'redeem') loadAdminRedeemCodes();
    if (tab === 'orders') loadAdminOrders();
  }

  $$('.admin-tab').forEach((btn) => btn.addEventListener('click', () => switchAdminTab(btn.dataset.admintab)));

  function updatePendingBadges(count) {
    const n = Number(count || 0);
    $('#statPendingOrders').textContent = n;
    const navBadge = $('#navPendingBadge');
    const tabBadge = $('#adminOrdersBadge');
    navBadge.textContent = n;
    tabBadge.textContent = n;
    navBadge.classList.toggle('hidden', n <= 0);
    tabBadge.classList.toggle('hidden', n <= 0);
  }

  async function loadAdminStatsBadge() {
    try {
      const data = await api('/api/admin');
      updatePendingBadges(data.stats?.pendingOrders || 0);
    } catch {}
  }

  function loadAdminAll() {
    loadAdminUsers();
    if (activeAdminTab === 'redeem') loadAdminRedeemCodes();
    if (activeAdminTab === 'orders') loadAdminOrders();
  }

  function renderTableSkeleton(tbody, cols = 5) {
    tbody.innerHTML = Array.from({ length: 4 })
      .map(() => `<tr>${Array.from({ length: cols }).map(() => '<td><div class="skel" style="width:85%;height:15px"></div></td>').join('')}</tr>`)
      .join('');
  }

  /* --- ADMIN TAB 1: USERS --- */
  function renderAdminUsersRows(filter = '') {
    const q = filter.trim().toLowerCase();
    const list = q
      ? adminUsersCache.filter((u) => String(u.username || '').toLowerCase().includes(q))
      : adminUsersCache;

    if (!list.length) {
      $('#usersTable').innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--ink-muted);padding:24px">Tidak ada pengguna ditemukan.</td></tr>';
      return;
    }

    $('#usersTable').innerHTML = list
      .map((u) => {
        const isAdmin = u.role === 'admin';
        const bonus = Number(u.bonus_tokens || 0);
        const quotaText = isAdmin ? '∞ Unlimited' : `${u.quota.dailyRemaining}/${u.daily_limit} · +${bonus} bonus`;
        const safeLimit = Math.max(1, Number(u.daily_limit) || 5);
        return `
          <tr>
            <td><strong>${esc(u.username)}</strong></td>
            <td><span class="role-badge ${isAdmin ? 'admin' : ''}">${esc(u.role)}</span></td>
            <td>${esc(quotaText)}</td>
            <td><span class="pill ${u.disabled ? 'failed' : ''}">${u.disabled ? 'Nonaktif' : 'Aktif'}</span></td>
            <td class="td-actions">
              <button class="tbl-btn ${u.disabled ? '' : 'danger'}" type="button"
                data-toggle-id="${u.id}"
                data-next-disabled="${u.disabled ? 0 : 1}"
                data-role="${esc(u.role)}"
                data-limit-val="${safeLimit}">
                ${u.disabled ? 'Aktifkan' : 'Nonaktifkan'}
              </button>
              <button class="tbl-btn" type="button"
                data-edit-limit="${u.id}"
                data-username="${esc(u.username)}"
                data-role="${esc(u.role)}"
                data-limit-val="${safeLimit}"
                data-bonus-val="${bonus}">
                Atur Token
              </button>
            </td>
          </tr>`;
      })
      .join('');

    $$('#usersTable [data-toggle-id]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        try {
          await api('/api/admin', {
            method: 'PATCH',
            body: JSON.stringify({
              id: Number(btn.dataset.toggleId),
              dailyLimit: Number(btn.dataset.limitVal) || 5,
              disabled: btn.dataset.nextDisabled === '1',
              role: btn.dataset.role === 'admin' ? 'admin' : 'user',
            }),
          });
          showToast('Status pengguna diperbarui.', 'success');
          loadAdminUsers();
        } catch (err) {
          showToast(err.message, 'error');
          btn.disabled = false;
        }
      });
    });

    $$('#usersTable [data-edit-limit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openLimitModal({
          id: Number(btn.dataset.editLimit),
          username: btn.dataset.username,
          role: btn.dataset.role,
          dailyLimit: Number(btn.dataset.limitVal) || 5,
          bonusTokens: Number(btn.dataset.bonusVal) || 0,
        });
      });
    });
  }

  async function loadAdminUsers() {
    const refreshBtn = $('#refreshAdmin');
    refreshBtn.classList.add('spinning');
    renderTableSkeleton($('#usersTable'), 5);
    try {
      const data = await api('/api/admin');
      $('#statUsers').textContent = data.stats.users;
      $('#statReactions').textContent = data.stats.reactions;
      $('#statToday').textContent = data.stats.today;
      updatePendingBadges(data.stats.pendingOrders || 0);
      adminUsersCache = data.usersList || [];
      renderAdminUsersRows($('#adminSearch').value);
    } catch (err) {
      showToast(err.message || 'Gagal memuat data admin.', 'error');
    } finally {
      refreshBtn.classList.remove('spinning');
    }
  }

  $('#refreshAdmin').addEventListener('click', () => {
    loadAdminUsers();
    if (activeAdminTab === 'redeem') loadAdminRedeemCodes();
    if (activeAdminTab === 'orders') loadAdminOrders();
  });
  $('#adminSearch').addEventListener('input', (e) => renderAdminUsersRows(e.target.value));

  // Limit & Bonus Token Modal
  function openLimitModal(userObj) {
    activeLimitUser = userObj;
    $('#limitModalUser').textContent = `@${userObj.username}`;
    $('#limitInput').value = userObj.dailyLimit;
    $('#bonusInput').value = userObj.bonusTokens;
    $('#limitModal').classList.remove('hidden');
    setTimeout(() => $('#limitInput').focus(), 100);
  }

  function closeLimitModal() {
    $('#limitModal').classList.add('hidden');
    activeLimitUser = null;
  }

  $('#limitModalClose').onclick = closeLimitModal;
  $('#limitCancel').onclick = closeLimitModal;
  $('#limitModal').addEventListener('click', (e) => {
    if (e.target === $('#limitModal')) closeLimitModal();
  });

  $$('#limitPresets button').forEach((btn) => {
    btn.addEventListener('click', () => { $('#limitInput').value = btn.dataset.val; });
  });

  $('#limitForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeLimitUser) return;
    const dailyLimit = Number($('#limitInput').value);
    const bonusTokens = Number($('#bonusInput').value);
    if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 10000) {
      showToast('Kuota harian harus 1–10.000.', 'error');
      return;
    }
    if (!Number.isInteger(bonusTokens) || bonusTokens < 0 || bonusTokens > 1000000) {
      showToast('Token bonus harus 0–1.000.000.', 'error');
      return;
    }
    const saveBtn = $('#limitSave');
    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan…';
    try {
      await api('/api/admin', {
        method: 'PATCH',
        body: JSON.stringify({
          id: activeLimitUser.id,
          dailyLimit,
          bonusTokens,
          disabled: false,
          role: activeLimitUser.role === 'admin' ? 'admin' : 'user',
        }),
      });
      showToast(`Akses @${activeLimitUser.username} berhasil diperbarui.`, 'success');
      closeLimitModal();
      loadAdminUsers();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Simpan Perubahan';
    }
  });

  /* --- ADMIN TAB 2: REDEEM CODES MANAGER --- */
  $('#genCodeBtn').addEventListener('click', () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'VRCH-';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    $('#newCodeInput').value = out;
  });

  $$('.expiry-presets button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hrs = Number(btn.dataset.hours);
      if (!hrs) {
        $('#newCodeExpires').value = '';
        return;
      }
      const dt = new Date(Date.now() + hrs * 3600 * 1000);
      const local = new Date(dt.getTime() - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      $('#newCodeExpires').value = local;
    });
  });

  $('#createRedeemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = String($('#newCodeInput').value || '').trim().toUpperCase();
    const tokens = Number($('#newCodeTokens').value);
    const maxUses = Number($('#newCodeMaxUses').value);
    const expVal = $('#newCodeExpires').value;
    const expiresAt = expVal ? new Date(expVal).toISOString() : null;

    const btn = $('#createRedeemBtn');
    setBtnLoading(btn, true, 'Menyimpan…', 'Buat Kode Redeem');
    try {
      await api('/api/redeem', {
        method: 'PUT',
        body: JSON.stringify({ code, tokens, maxUses, expiresAt }),
      });
      showToast(`Kode ${code} (+${tokens} token) berhasil dibuat!`, 'success');
      $('#newCodeInput').value = '';
      loadAdminRedeemCodes();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBtnLoading(btn, false, '', 'Buat Kode Redeem');
    }
  });

  async function loadAdminRedeemCodes() {
    renderTableSkeleton($('#adminRedeemTable'), 6);
    try {
      const data = await api('/api/redeem?scope=admin');
      const tbody = $('#adminRedeemTable');
      if (!data.codes || !data.codes.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--ink-muted);padding:24px">Belum ada kode redeem. Buat kode pertamamu di atas!</td></tr>';
        return;
      }
      const now = new Date();
      tbody.innerHTML = data.codes
        .map((c) => {
          const expired = c.expires_at && new Date(c.expires_at) <= now;
          const full = Number(c.used_count) >= Number(c.max_uses);
          const rem = Math.max(0, Number(c.max_uses) - Number(c.used_count));
          let statusText = 'Aktif';
          let statusClass = '';
          if (!c.active) { statusText = 'Nonaktif'; statusClass = 'failed'; }
          else if (expired) { statusText = 'Kadaluarsa'; statusClass = 'failed'; }
          else if (full) { statusText = 'Habis'; statusClass = 'pending'; }

          return `
            <tr>
              <td><span class="code-badge">${esc(c.code)}</span></td>
              <td><strong>+${esc(c.tokens)}</strong></td>
              <td><strong>${esc(c.used_count)} / ${esc(c.max_uses)}</strong> <small style="color:var(--ink-muted)">(sisa ${rem})</small></td>
              <td>${esc(formatDateTime(c.expires_at))}</td>
              <td><span class="pill ${statusClass}">${statusText}</span></td>
              <td class="td-actions">
                <button class="tbl-btn" type="button" data-copy-code="${esc(c.code)}">Salin</button>
                <button class="tbl-btn" type="button" data-toggle-code="${c.id}" data-next-active="${c.active ? 0 : 1}">${c.active ? 'Matikan' : 'Aktifkan'}</button>
                <button class="tbl-btn danger" type="button" data-del-code="${c.id}">Hapus</button>
              </td>
            </tr>`;
        })
        .join('');

      $$('[data-copy-code]').forEach((b) => {
        b.onclick = async () => {
          try {
            await navigator.clipboard.writeText(b.dataset.copyCode);
            showToast(`Kode ${b.dataset.copyCode} disalin!`, 'info');
          } catch {}
        };
      });

      $$('[data-toggle-code]').forEach((b) => {
        b.onclick = async () => {
          try {
            await api('/api/redeem', {
              method: 'PATCH',
              body: JSON.stringify({ id: Number(b.dataset.toggleCode), active: b.dataset.nextActive === '1' }),
            });
            showToast('Status kode diperbarui.', 'success');
            loadAdminRedeemCodes();
          } catch (err) {
            showToast(err.message, 'error');
          }
        };
      });

      $$('[data-del-code]').forEach((b) => {
        b.onclick = async () => {
          try {
            await api('/api/redeem', {
              method: 'DELETE',
              body: JSON.stringify({ id: Number(b.dataset.delCode) }),
            });
            showToast('Kode redeem dihapus.', 'info');
            loadAdminRedeemCodes();
          } catch (err) {
            showToast(err.message, 'error');
          }
        };
      });
    } catch (err) {
      showToast(err.message || 'Gagal memuat kode redeem.', 'error');
    }
  }

  /* --- ADMIN TAB 3: SHOP ORDERS MANAGER --- */
  async function loadAdminOrders() {
    renderTableSkeleton($('#adminOrdersTable'), 6);
    try {
      const data = await api('/api/shop?scope=admin');
      const tbody = $('#adminOrdersTable');
      const pendingCount = (data.orders || []).filter((o) => o.status === 'pending').length;
      updatePendingBadges(pendingCount);

      if (!data.orders || !data.orders.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--ink-muted);padding:24px">Belum ada pesanan masuk dari Shop.</td></tr>';
        return;
      }

      tbody.innerHTML = data.orders
        .map((ord) => {
          const stClass = ord.status === 'completed' ? '' : ord.status === 'rejected' ? 'failed' : 'pending';
          const stText = ord.status === 'completed' ? 'Selesai' : ord.status === 'rejected' ? 'Ditolak' : 'Pending';
          const actions = ord.status === 'pending'
            ? `<button class="tbl-btn approve" type="button" data-ord-action="approve" data-ord-id="${ord.id}">Proses (+${esc(ord.tokens)})</button>
               <button class="tbl-btn danger" type="button" data-ord-action="reject" data-ord-id="${ord.id}">Tolak</button>`
            : `<span style="font-size:11.5px;color:var(--ink-muted)">${esc(formatDateTime(ord.processed_at || ord.created_at))}</span>`;

          return `
            <tr>
              <td><span class="code-badge">${esc(ord.order_code)}</span></td>
              <td><strong>@${esc(ord.username)}</strong><br><small style="color:var(--ink-muted)">${esc(ord.buyer_name)} · ${esc(ord.payment_method)}</small></td>
              <td>${esc(ord.package_name)}<br><small style="color:var(--ink-muted)">+${esc(ord.tokens)} Token</small></td>
              <td><strong>${esc(formatRp(ord.price))}</strong></td>
              <td><span class="pill ${stClass}">${stText}</span></td>
              <td class="td-actions">${actions}</td>
            </tr>`;
        })
        .join('');

      $$('[data-ord-action]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          btn.disabled = true;
          try {
            const res = await api('/api/shop', {
              method: 'PATCH',
              body: JSON.stringify({ id: Number(btn.dataset.ordId), action: btn.dataset.ordAction }),
            });
            showToast(res.message || 'Pesanan diperbarui.', 'success');
            loadAdminOrders();
            loadAdminUsers();
          } catch (err) {
            showToast(err.message, 'error');
            btn.disabled = false;
          }
        });
      });
    } catch (err) {
      showToast(err.message || 'Gagal memuat daftar pesanan.', 'error');
    }
  }

  /* ========================================================================
     BOOT SEQUENCE
     ======================================================================== */
  (async function boot() {
    try {
      const data = await api('/api/me');
      me = data.user;
      showApp();
    } catch {
      showLanding();
    }
  })();
})();
