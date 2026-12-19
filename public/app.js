(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const WA_LINK_RE = /^https?:\/\/(?:www\.)?whatsapp\.com\/channel\/[A-Za-z0-9_-]+\/\d+\/?$/i;

  let authMode = 'login';
  let me = null;
  let adminUsersCache = [];
  let activeLimitUser = null;

  /* ========================================================================
     API HELPER (100% compatible with existing Vercel serverless endpoints)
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

  /* ========================================================================
     TOAST NOTIFICATIONS
     ======================================================================== */
  function showToast(text, type = 'info') {
    const stack = $('#toastStack');
    if (!stack) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${esc(text)}</span>`;
    stack.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function setAlert(el, text, type = 'error') {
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
     VIEW MANAGEMENT & NAVIGATION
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
    setTimeout(() => $('#authUsername')?.focus(), 160);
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
    $('#adminPanel').classList.toggle('hidden', !isAdmin);

    renderQuota(me.quota);
    loadHistory();
    if (isAdmin) loadAdmin();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ========================================================================
     SCROLL REVEAL, STICKY NAVBAR, FAQ & MOBILE DRAWER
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
        { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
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

  $$('.mobile-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      closeMobileDrawer();
      if (!me && !$('#authView').classList.contains('hidden') && href?.startsWith('#')) {
        e.preventDefault();
        showLanding(href);
      }
    });
  });

  $$('#guestNav .nav-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      const href = link.getAttribute('href');
      $$('#guestNav .nav-link').forEach((n) => n.classList.toggle('active', n === link));
      if (!$('#authView').classList.contains('hidden') && href?.startsWith('#')) {
        e.preventDefault();
        showLanding(href);
      }
    });
  });

  $$('#appNav .nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      $$('#appNav .nav-link').forEach((n) => n.classList.toggle('active', n === link));
    });
  });

  $('#brandLink').addEventListener('click', (e) => {
    e.preventDefault();
    if (me) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      showLanding();
    }
  });

  // Landing CTA triggers
  $('#navStartBtn').onclick = () => showAuth('login');
  $('#mobileStartBtn').onclick = () => showAuth('login');
  $('#heroStartBtn').onclick = () => showAuth('login');
  $('#ctaRegisterBtn').onclick = () => showAuth('register');
  $('#ctaLoginBtn').onclick = () => showAuth('login');
  $('#backToLanding').onclick = () => showLanding();

  // FAQ Accordion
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
     AUTHENTICATION (Login / Register + Password Toggle + Strength Meter)
     ======================================================================== */
  function setAuthMode(mode) {
    authMode = mode;
    const tabsWrap = $('.segmented-tabs');
    tabsWrap.dataset.active = mode;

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
      ? 'Daftar gratis untuk langsung menikmati kuota harian reaction WhatsApp Channel tanpa perlu setup API key.'
      : 'Masuk ke akunmu untuk mengirim reaction WhatsApp Channel, memantau kuota harian, dan melihat riwayat pengiriman.';

    $('#authPassword').setAttribute('autocomplete', isReg ? 'new-password' : 'current-password');
    $('#usernameHint').classList.toggle('hidden', !isReg);
    $('#pwStrength').classList.toggle('hidden', !isReg);

    $('#authSubmit .btn-label').textContent = isReg ? 'Daftar Sekarang' : 'Masuk ke Workspace';
    $('#authSwitchText').textContent = isReg ? 'Sudah punya akun?' : 'Belum punya akun?';
    $('#authSwitchBtn').textContent = isReg ? 'Masuk di sini' : 'Daftar sekarang';
    setAlert($('#authMessage'), '');
    if (isReg) updatePasswordStrength($('#authPassword').value);
  }

  $$('.seg-tab').forEach((tab) => {
    tab.addEventListener('click', () => setAuthMode(tab.dataset.mode));
  });

  $('#authSwitchBtn').addEventListener('click', () => {
    setAuthMode(authMode === 'login' ? 'register' : 'login');
  });

  // Password Visibility Toggle Icon
  $('#pwToggle').addEventListener('click', () => {
    const input = $('#authPassword');
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    const btn = $('#pwToggle');
    btn.setAttribute('aria-pressed', String(!showing));
    btn.setAttribute('aria-label', showing ? 'Tampilkan password' : 'Sembunyikan password');
    btn.setAttribute('title', showing ? 'Tampilkan password' : 'Sembunyikan password');
    btn.querySelector('.eye-open').classList.toggle('hidden', !showing);
    btn.querySelector('.eye-closed').classList.toggle('hidden', showing);
    input.focus();
  });

  // Password Strength Meter (Register mode)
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

  // Auth Form Submit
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

  // Logout
  async function handleLogout() {
    try {
      await api('/api/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    me = null;
    showToast('Kamu telah keluar dari akun.', 'info');
    showLanding();
  }

  $('#logoutBtn').onclick = handleLogout;
  $('#mobileLogoutBtn').onclick = handleLogout;

  /* ========================================================================
     WORKSPACE: QUOTA, URL PASTE/VALIDATE, EMOJI PICKER, SEND REACTION
     ======================================================================== */
  function renderQuota(q) {
    if (!q) return;
    $('#quotaValue').textContent = q.unlimited ? '∞' : `${q.remaining} / ${q.limit}`;
    $('#quotaCaption').textContent = q.unlimited
      ? 'Akses unlimited administrator'
      : `${q.used} terpakai hari ini`;
    const pct = q.unlimited ? 100 : Math.min(100, Math.round((q.used / Math.max(1, q.limit)) * 100));
    $('#quotaMeter').style.width = `${pct}%`;
  }

  // Live URL Validation + Paste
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

  // Emoji Picker Sync
  const emojiButtons = $$('#emojiRow button');
  const reactionInput = $('#reaction');
  const emojiPreview = $('#emojiPreview');

  function selectEmoji(val) {
    reactionInput.value = val;
    emojiPreview.textContent = val || '—';
    emojiButtons.forEach((b) => b.classList.toggle('selected', b.dataset.emoji === val));
  }

  emojiButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectEmoji(btn.dataset.emoji));
  });

  reactionInput.addEventListener('input', () => {
    const val = reactionInput.value.trim();
    emojiPreview.textContent = val || '—';
    emojiButtons.forEach((b) => b.classList.toggle('selected', b.dataset.emoji === val));
  });

  selectEmoji('🔥');

  // Status Card Helper
  function setStatus(state, title, text) {
    const card = $('#statusCard');
    const chip = $('#statusChip');
    const orb = $('#statusIcon');
    card.dataset.state = state;
    $('#statusTitle').textContent = title;
    $('#statusText').textContent = text;

    const icons = {
      idle: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>',
      loading: '<svg class="refresh-ico" style="animation:spin .8s linear infinite" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
      success: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
      error: '<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    };
    const chips = { idle: 'Siap', loading: 'Memproses', success: 'Berhasil', error: 'Gagal' };
    orb.innerHTML = icons[state] || icons.idle;
    chip.textContent = chips[state] || 'Siap';
  }

  // Send Reaction Submit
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
      renderQuota(data.quota);
      loadHistory();
      if (me?.role === 'admin') loadAdmin();
    } catch (err) {
      setAlert($('#reactMessage'), err.message, 'error');
      setStatus('error', 'Permintaan tidak selesai', err.message);
      showToast(err.message, 'error');
      try {
        const fresh = await api('/api/me');
        me = fresh.user;
        renderQuota(me.quota);
      } catch {
        // ignore
      }
    } finally {
      setBtnLoading(btn, false, '', 'Kirim Reaction');
    }
  });

  /* ========================================================================
     HISTORY WITH SHIMMER LOADING SKELETON
     ======================================================================== */
  function renderHistorySkeleton() {
    const list = $('#historyList');
    list.innerHTML = Array.from({ length: 3 })
      .map(
        () => `
        <div class="history-skel-item">
          <div class="skel" style="width:40px;height:40px;border-radius:12px;flex-shrink:0"></div>
          <div style="flex:1;min-width:0">
            <div class="skel" style="width:68%;height:13px;border-radius:6px"></div>
            <div class="skel" style="width:45%;height:10px;border-radius:6px;margin-top:8px"></div>
          </div>
          <div class="skel skel-pill" style="width:54px;height:22px;flex-shrink:0"></div>
        </div>`
      )
      .join('');
  }

  function formatTime(iso) {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  async function loadHistory() {
    const refreshBtn = $('#refreshHistory');
    refreshBtn.classList.add('spinning');
    renderHistorySkeleton();

    try {
      const data = await api('/api/history');
      const list = $('#historyList');

      if (!data.items || !data.items.length) {
        list.innerHTML = `
          <div class="empty-state">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <p>Belum ada aktivitas pengiriman.</p>
          </div>`;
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
     ADMIN PANEL (With Skeletons, Search, Custom Glass Modal)
     ======================================================================== */
  function renderAdminSkeleton() {
    $('#usersTable').innerHTML = Array.from({ length: 4 })
      .map(
        () => `
        <tr>
          <td><div class="skel" style="width:110px;height:14px"></div></td>
          <td><div class="skel skel-pill" style="width:56px;height:20px"></div></td>
          <td><div class="skel" style="width:72px;height:14px"></div></td>
          <td><div class="skel skel-pill" style="width:60px;height:20px"></div></td>
          <td class="td-actions"><div class="skel" style="width:120px;height:26px;margin-left:auto"></div></td>
        </tr>`
      )
      .join('');
  }

  function renderAdminRows(filter = '') {
    const q = filter.trim().toLowerCase();
    const list = q
      ? adminUsersCache.filter((u) => String(u.username || '').toLowerCase().includes(q))
      : adminUsersCache;

    if (!list.length) {
      $('#usersTable').innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--ink-muted);padding:26px">Tidak ada pengguna ditemukan.</td></tr>`;
      return;
    }

    $('#usersTable').innerHTML = list
      .map((u) => {
        const isAdmin = u.role === 'admin';
        const quotaText = isAdmin ? '∞ Unlimited' : `${u.quota.remaining} / ${u.daily_limit}`;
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
                data-disabled="${u.disabled ? 1 : 0}"
                data-limit-val="${safeLimit}">
                Atur Limit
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
          loadAdmin();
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
          disabled: btn.dataset.disabled === '1',
          dailyLimit: Number(btn.dataset.limitVal) || 5,
        });
      });
    });
  }

  async function loadAdmin() {
    const refreshBtn = $('#refreshAdmin');
    refreshBtn.classList.add('spinning');
    renderAdminSkeleton();

    try {
      const data = await api('/api/admin');
      $('#statUsers').textContent = data.stats.users;
      $('#statReactions').textContent = data.stats.reactions;
      $('#statToday').textContent = data.stats.today;
      adminUsersCache = data.usersList || [];
      renderAdminRows($('#adminSearch').value);
    } catch (err) {
      showToast(err.message || 'Gagal memuat data admin.', 'error');
    } finally {
      refreshBtn.classList.remove('spinning');
    }
  }

  $('#refreshAdmin').addEventListener('click', loadAdmin);
  $('#adminSearch').addEventListener('input', (e) => renderAdminRows(e.target.value));

  // Custom Limit Modal
  function openLimitModal(userObj) {
    activeLimitUser = userObj;
    $('#limitModalUser').textContent = `@${userObj.username}`;
    $('#limitInput').value = userObj.dailyLimit;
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
    btn.addEventListener('click', () => {
      $('#limitInput').value = btn.dataset.val;
    });
  });

  $('#limitForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeLimitUser) return;
    const n = Number($('#limitInput').value);
    if (!Number.isInteger(n) || n < 1 || n > 10000) {
      showToast('Masukkan angka bulat antara 1 sampai 10.000.', 'error');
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
          dailyLimit: n,
          disabled: false,
          role: activeLimitUser.role === 'admin' ? 'admin' : 'user',
        }),
      });
      showToast(`Kuota @${activeLimitUser.username} diubah menjadi ${n}/hari.`, 'success');
      closeLimitModal();
      loadAdmin();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Simpan Perubahan';
    }
  });

  /* ========================================================================
     BOOT SEQUENCE (Check active session while showing boot skeleton)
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
