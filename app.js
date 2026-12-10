/* ==========================================================================
   İBÜ BSTK — Unreal Engine 5 101 Education Portal
   Zero-dependency Vanilla JavaScript
   - Passcode-Protected Instructor Panel (SHA-256)
   - 40-Min Rapid Zoom Link Switcher
   - Full Curriculum (Titles, Topics, Agenda, Chapters, Shortcuts, Notes) Editor
   ========================================================================== */

const STORAGE_DATA_KEY = 'ibu_bstk_ue5_101_data_v5';
const STORAGE_CHECKS_KEY = 'ibu_bstk_ue5_101_checks_v2';
const ADMIN_SESSION_KEY = 'ibu_bstk_ue5_101_admin_auth_v1';
const GITHUB_TOKEN_KEY = 'ibu_bstk_ue5_101_gh_token_v1';
const GITHUB_REPO = 'mehmet-arch/ibu-bstk-ue5-101';
const DEFAULT_PASSWORD_HASH = '85ea6028ecb00b78c63ecf4a19ba9e2777195dc92e41110bad482dd00d737ea5';

const state = {
  data: null,
  baseData: null,
  currentView: 'live',
  selectedLessonId: 'session-1',
  lessonSubTab: 'replay',
  assetCategory: 'Tümü',
  assetSessionFilter: 'ALL',
  assetSearch: '',
  checkedAssets: {},
  livePreviewOverride: false,
  adminTab: 'zoom',
  adminSessionId: 'session-1',
  pendingAdminTab: 'zoom',
  countdownTimer: null,
  pollTimer: null,
  lastZoomSignature: ''
};

/* ==========================================================================
   Passcode Authentication (SHA-256 with Pure-JS Fallback)
   ========================================================================== */
function getExpectedPasswordHash() {
  return state.data?.adminAuth?.passwordHash || DEFAULT_PASSWORD_HASH;
}

function isAdminAuthenticated() {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === getExpectedPasswordHash();
  } catch {
    return false;
  }
}

function setAdminAuthenticated(hash) {
  try {
    sessionStorage.setItem(ADMIN_SESSION_KEY, hash);
  } catch {
    // ignore storage errors
  }
}

function logoutAdmin() {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {
    // ignore
  }
  closeAdminModal();
  renderAll();
  showToast('Eğitmen oturumu kilitlendi.');
}

async function sha256Hex(message) {
  if (window.crypto && window.crypto.subtle) {
    const data = new TextEncoder().encode(message);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return sha256Fallback(message);
}

// Pure-JS SHA-256 fallback for non-HTTPS local file:// environments
function sha256Fallback(ascii) {
  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }
  const maxWord = Math.pow(2, 32);
  let result = '';
  const words = [];
  const utf8 = unescape(encodeURIComponent(ascii));
  const asciiBitLength = utf8.length * 8;
  const hash = (sha256Fallback.h = sha256Fallback.h || []);
  const k = (sha256Fallback.k = sha256Fallback.k || []);
  let primeCounter = k.length;
  const isComposite = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
      hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
    }
  }
  const h = hash.slice(0, 8);
  const msg = utf8 + '\x80';
  let padded = msg;
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = h.slice(0);
    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const a = h[0];
      const e = h[4];
      const temp1 =
        h[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & h[5]) ^ (~e & h[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
      h.unshift((temp1 + temp2) | 0);
      h[4] = (h[4] + temp1) | 0;
      h.pop();
    }
    for (let i = 0; i < 8; i++) h[i] = (h[i] + oldHash[i]) | 0;
  }
  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (h[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

function requestAdminAccess(targetTab = 'zoom') {
  state.pendingAdminTab = targetTab;
  if (isAdminAuthenticated()) {
    state.adminTab = targetTab;
    openAdminModal();
    return;
  }
  const authModal = document.getElementById('admin-auth-modal');
  const input = document.getElementById('admin-passcode-input');
  const err = document.getElementById('admin-auth-error');
  err.style.display = 'none';
  input.value = '';
  authModal.classList.add('open');
  setTimeout(() => input.focus(), 50);
}

function closeAuthModal() {
  document.getElementById('admin-auth-modal').classList.remove('open');
}

/* ==========================================================================
   Initialization
   ========================================================================== */
async function init() {
  loadStudentChecks();
  await loadCourseData();
  bindGlobalEvents();
  renderAll();
  startCountdownTicker();
  startAutoZoomPolling();
}

async function loadCourseData(forceFresh = false) {
  try {
    const res = await fetch(`course-data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      state.baseData = await res.json();
    }
  } catch {
    // Fallback if opened via file://
  }

  const saved = !forceFresh ? localStorage.getItem(STORAGE_DATA_KEY) : null;
  if (saved) {
    try {
      state.data = JSON.parse(saved);
    } catch {
      state.data = structuredClone(state.baseData);
    }
  } else if (state.baseData) {
    state.data = structuredClone(state.baseData);
  }

  if (!state.data) return;

  if (!state.data.adminAuth) {
    state.data.adminAuth = { passwordHash: DEFAULT_PASSWORD_HASH };
  }

  // Only sync remote Zoom on startup if instructor has no unsaved local draft
  if (!saved) {
    await syncRemoteLiveZoom(false, true);
  }

  if (state.data.sessions?.length) {
    const validActive = state.data.sessions.some((s) => s.id === state.data.liveConfig.activeSessionId);
    if (!validActive) state.data.liveConfig.activeSessionId = state.data.sessions[0].id;
    state.selectedLessonId = state.data.liveConfig.activeSessionId;
    state.adminSessionId = state.data.sessions[0].id;
  }

  state.lastZoomSignature = getZoomSignature();
}

async function syncRemoteLiveZoom(notifyIfChanged = true, forceOverwrite = false) {
  // Never clobber an instructor's active local edits during background polling
  if (!forceOverwrite && (isAdminAuthenticated() || localStorage.getItem(STORAGE_DATA_KEY))) {
    return false;
  }

  const remoteUrl = state.data?.liveConfig?.remoteLiveJsonUrl?.trim();
  const targetUrl = remoteUrl
    ? `${remoteUrl}${remoteUrl.includes('?') ? '&' : '?'}t=${Date.now()}`
    : `course-data.json?t=${Date.now()}`;

  try {
    const res = await fetch(targetUrl, { cache: 'no-store' });
    if (!res.ok) return false;
    const payload = await res.json();
    const nextLive = payload.liveConfig || (payload.zoomParts ? payload : null);
    if (!nextLive) return false;

    const prevSig = state.lastZoomSignature;
    if (Array.isArray(nextLive.zoomParts)) state.data.liveConfig.zoomParts = nextLive.zoomParts;
    if (typeof nextLive.activePartIndex === 'number') state.data.liveConfig.activePartIndex = nextLive.activePartIndex;
    if (nextLive.mode) state.data.liveConfig.mode = nextLive.mode;
    if (nextLive.activeSessionId) state.data.liveConfig.activeSessionId = nextLive.activeSessionId;

    const newSig = getZoomSignature();
    state.lastZoomSignature = newSig;

    if (notifyIfChanged && prevSig && prevSig !== newSig) {
      renderAll();
      const activePart = getActiveZoomPart();
      showToast(`Yeni Zoom bağlantısı yayınlandı: ${activePart.label} (${activePart.timeRange})`);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getZoomSignature() {
  const lc = state.data?.liveConfig;
  if (!lc) return '';
  return JSON.stringify({
    mode: lc.mode,
    activePartIndex: lc.activePartIndex,
    parts: (lc.zoomParts || []).map((p) => `${p.url}|${p.meetingId}|${p.passcode}`)
  });
}

function startAutoZoomPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  const sec = Number(state.data?.liveConfig?.autoRefreshSeconds || 20);
  state.pollTimer = setInterval(() => {
    if (state.currentView === 'live') {
      syncRemoteLiveZoom(true);
    }
  }, Math.max(10, sec) * 1000);
}

function saveCourseData() {
  localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(state.data));
  state.lastZoomSignature = getZoomSignature();
}

function loadStudentChecks() {
  try {
    const saved = localStorage.getItem(STORAGE_CHECKS_KEY);
    state.checkedAssets = saved ? JSON.parse(saved) : {};
  } catch {
    state.checkedAssets = {};
  }
}

function saveStudentChecks() {
  localStorage.setItem(STORAGE_CHECKS_KEY, JSON.stringify(state.checkedAssets));
}

/* ==========================================================================
   Global Event Bindings
   ========================================================================== */
function bindGlobalEvents() {
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('brand-home-link').addEventListener('click', (e) => {
    e.preventDefault();
    switchView('live');
  });

  document.getElementById('goto-setup-shortcut').addEventListener('click', () => switchView('assets'));
  document.getElementById('side-all-assets-btn').addEventListener('click', () => switchView('assets'));

  document.getElementById('open-active-notes-btn').addEventListener('click', () => {
    state.selectedLessonId = state.data.liveConfig.activeSessionId;
    state.lessonSubTab = 'notes';
    switchView('lessons');
  });

  document.getElementById('refresh-zoom-btn').addEventListener('click', async () => {
    const changed = await syncRemoteLiveZoom(true, true);
    if (!changed) showToast('Zoom bağlantıları güncel.');
  });

  document.getElementById('toggle-live-preview-btn').addEventListener('click', () => {
    state.livePreviewOverride = !state.livePreviewOverride;
    renderLiveView();
    showToast(
      state.livePreviewOverride
        ? 'Canlı Zoom ders ekranı önizleme modu açıldı.'
        : 'Önizleme kapatıldı — geri sayım görünümüne dönüldü.'
    );
  });

  document.getElementById('download-ics-btn').addEventListener('click', () => {
    const session = getActiveSession();
    if (session) downloadIcsCalendar(session);
  });

  document.getElementById('asset-session-filter').addEventListener('change', (e) => {
    state.assetSessionFilter = e.target.value;
    renderAssetsGrid();
  });

  document.getElementById('asset-search-input').addEventListener('input', (e) => {
    state.assetSearch = e.target.value.trim().toLowerCase();
    renderAssetsGrid();
  });

  // Protected Instructor Entry Points
  document.getElementById('quick-zoom-btn').addEventListener('click', () => requestAdminAccess('zoom'));
  document.getElementById('open-admin-btn').addEventListener('click', () => requestAdminAccess(state.adminTab || 'zoom'));
  document.getElementById('admin-logout-btn').addEventListener('click', logoutAdmin);
  document.getElementById('close-admin-btn').addEventListener('click', closeAdminModal);
  document.getElementById('admin-done-btn').addEventListener('click', closeAdminModal);
  document.getElementById('export-json-quick-btn').addEventListener('click', exportCourseDataJson);

  // Passcode Gate Modal Events
  document.getElementById('close-auth-btn').addEventListener('click', closeAuthModal);
  document.getElementById('cancel-auth-btn').addEventListener('click', closeAuthModal);
  document.getElementById('admin-auth-modal').addEventListener('click', (e) => {
    if (e.target.id === 'admin-auth-modal') closeAuthModal();
  });

  document.getElementById('admin-auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const raw = document.getElementById('admin-passcode-input').value;
    const hashed = await sha256Hex(raw);
    const expected = getExpectedPasswordHash();
    if (hashed === expected) {
      setAdminAuthenticated(expected);
      closeAuthModal();
      state.adminTab = state.pendingAdminTab || 'zoom';
      renderAll();
      openAdminModal();
      showToast('Eğitmen girişi başarılı.');
    } else {
      const err = document.getElementById('admin-auth-error');
      err.style.display = 'block';
      document.getElementById('admin-passcode-input').select();
    }
  });

  document.getElementById('admin-modal').addEventListener('click', (e) => {
    if (e.target.id === 'admin-modal') closeAdminModal();
  });

  document.querySelectorAll('[data-admin-tab]').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      state.adminTab = tabBtn.dataset.adminTab;
      document.querySelectorAll('[data-admin-tab]').forEach((t) =>
        t.classList.toggle('active', t.dataset.adminTab === state.adminTab)
      );
      renderAdminBody();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAuthModal();
      closeAdminModal();
    }
  });
}

function switchView(viewName) {
  state.currentView = viewName;
  document.querySelectorAll('.nav-tab').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.view === viewName)
  );
  document.querySelectorAll('.view-section').forEach((sec) =>
    sec.classList.toggle('active', sec.id === `view-${viewName}`)
  );
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderAll();
}

/* ==========================================================================
   Rendering Orchestration
   ========================================================================== */
function renderAll() {
  if (!state.data) return;
  renderChrome();
  renderLiveView();
  renderLessonsView();
  renderAssetsView();
}

function renderChrome() {
  const { course } = state.data;
  const authed = isAdminAuthenticated();
  const totalHours = state.data.sessions.reduce((sum, s) => sum + Number(s.durationHours || 0), 0);

  document.getElementById('header-club-name').textContent = course.clubName || 'İBÜ · Bilişim Sistemleri ve Teknolojileri Kulübü';
  document.getElementById('header-course-title').textContent = course.title;
  document.getElementById('header-course-meta').textContent =
    `${state.data.sessions.length} Oturum · ${totalHours} Saat (18:00–20:00) · Başlangıç: ${formatDateTr(course.startDate)}`;
  document.getElementById('course-subtitle-text').textContent = course.subtitle;

  document.getElementById('quick-zoom-btn').style.display = authed ? '' : 'none';
  document.getElementById('open-admin-btn').textContent = authed ? 'Eğitmen Paneli' : 'Eğitmen Girişi';

  const annBar = document.getElementById('announcement-bar');
  if (course.announcement && course.announcement.trim()) {
    annBar.style.display = '';
    document.getElementById('announcement-content').textContent = course.announcement;
  } else {
    annBar.style.display = 'none';
  }

  document.getElementById('live-nav-dot').classList.toggle('visible', isSessionLiveNow());
}

/* ==========================================================================
   VIEW 1: LIVE CLASS STUDIO (ZOOM 40-MINUTE 3-PART SYSTEM)
   ========================================================================== */
function getActiveSession() {
  return (
    state.data.sessions.find((s) => s.id === state.data.liveConfig.activeSessionId) ||
    state.data.sessions[0] ||
    null
  );
}

function getActiveZoomPart() {
  const parts = state.data.liveConfig.zoomParts || [];
  const idx = Math.min(Math.max(0, state.data.liveConfig.activePartIndex || 0), Math.max(0, parts.length - 1));
  return parts[idx] || { part: 1, label: '1. Parça', timeRange: '18:00 – 18:40', url: '#', meetingId: '', passcode: '' };
}

function isSessionLiveNow() {
  if (state.livePreviewOverride) return true;
  if (state.data.liveConfig.mode === 'live') return true;
  const session = getActiveSession();
  if (!session) return false;
  const now = new Date();
  const start = new Date(`${session.date}T${session.startTime}:00`);
  const end = new Date(`${session.date}T${session.endTime}:00`);
  return now >= start && now <= end;
}

function renderLiveView() {
  const session = getActiveSession();
  const { liveConfig, course } = state.data;
  const activePart = getActiveZoomPart();
  const isLive = isSessionLiveNow();
  const authed = isAdminAuthenticated();
  const viewport = document.getElementById('live-stage-viewport');

  document.getElementById('toggle-live-preview-btn').textContent = state.livePreviewOverride
    ? 'Önizlemeyi Kapat'
    : 'Canlı Ders Ekranını Önizle';

  const extBtn = document.getElementById('open-external-room-btn');
  extBtn.href = activePart.url || '#';
  extBtn.textContent = `Zoom ${activePart.label} Katıl ↗`;

  if (!session) return;

  if (isLive) {
    viewport.innerHTML = `
      <img src="assets/hero-ue5.jpg" alt="Unreal Engine 5 sahne önizlemesi" class="stage-hero-img" />
      <div class="external-live-panel">
        <div style="display: flex; align-items: center; gap: 8px; margin-bottom: 12px; flex-wrap: wrap; justify-content: center;">
          <span class="badge badge-live">● CANLI ZOOM OTURUMU</span>
          <span class="badge badge-upcoming">${escapeHtml(activePart.label)} · ${escapeHtml(activePart.timeRange)}</span>
        </div>
        <h2 class="stage-title" style="max-width: 600px;">Ders 0${session.number}: ${escapeHtml(session.title)}</h2>
        <p style="color: var(--text-secondary); max-width: 500px; margin: 10px 0 0; font-size: 13.5px;">
          ${escapeHtml(liveConfig.liveNote)}
        </p>
        <div class="meeting-creds">
          ${activePart.meetingId ? `<span class="cred-chip">Toplantı ID: <strong>${escapeHtml(activePart.meetingId)}</strong> <button type="button" data-copy="${escapeAttr(activePart.meetingId)}">Kopyala</button></span>` : ''}
          ${activePart.passcode ? `<span class="cred-chip">Parola: <strong>${escapeHtml(activePart.passcode)}</strong> <button type="button" data-copy="${escapeAttr(activePart.passcode)}">Kopyala</button></span>` : ''}
        </div>
        <div style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center;">
          <a href="${escapeAttr(activePart.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-live">
            Zoom ile Canlı Derse Katıl (${escapeHtml(activePart.label)}) ↗
          </a>
          ${authed ? `<button type="button" class="btn btn-secondary" id="stage-quick-swap-btn">Eğitmen: Linki Değiştir</button>` : ''}
        </div>
      </div>
    `;

    viewport.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(btn.dataset.copy);
        showToast('Panoya kopyalandı: ' + btn.dataset.copy);
      });
    });

    document.getElementById('stage-quick-swap-btn')?.addEventListener('click', () => requestAdminAccess('zoom'));
  } else {
    viewport.innerHTML = `
      <img src="assets/hero-ue5.jpg" alt="Unreal Engine 5 Lumen sahne önizlemesi" class="stage-hero-img" />
      <div class="stage-scrim">
        <div class="stage-top-meta">
          <span class="badge badge-upcoming">Sıradaki Zoom Dersi</span>
          <span class="viewport-tag">UE 5.5 · ${formatDateTr(session.date)} · ${session.startTime} – ${session.endTime}</span>
        </div>

        <div class="stage-bottom">
          <div>
            <div class="stage-session-label">Oturum 0${session.number} / 0${state.data.sessions.length} · ${session.durationHours} Saat (3 × 40 Dk Zoom Parçası)</div>
            <h2 class="stage-title">${escapeHtml(session.title)}</h2>
          </div>

          <div class="countdown-row">
            <div class="countdown-grid" id="live-countdown-grid">
              <div class="cd-unit"><span class="cd-value" id="cd-days">--</span><span class="cd-label">Gün</span></div>
              <div class="cd-unit"><span class="cd-value" id="cd-hours">--</span><span class="cd-label">Saat</span></div>
              <div class="cd-unit"><span class="cd-value" id="cd-mins">--</span><span class="cd-label">Dakika</span></div>
              <div class="cd-unit"><span class="cd-value" id="cd-secs">--</span><span class="cd-label">Saniye</span></div>
            </div>
            <div class="stage-actions">
              <button type="button" class="btn btn-primary" id="stage-join-now-btn">Zoom Ekranını Aç</button>
              <button type="button" class="btn btn-secondary" id="stage-prep-assets-btn">Ders Öncesi Kurulum</button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('stage-join-now-btn')?.addEventListener('click', () => {
      state.livePreviewOverride = true;
      renderLiveView();
    });

    document.getElementById('stage-prep-assets-btn')?.addEventListener('click', () => switchView('assets'));
    updateCountdownValues();
  }

  // Render 3-Part 40-Min Zoom Strip
  const parts = liveConfig.zoomParts || [];
  const activeIdx = liveConfig.activePartIndex || 0;
  const partsBar = document.getElementById('zoom-parts-bar');
  partsBar.innerHTML = `
    <div class="zoom-parts-head">
      <div>
        <span class="zoom-parts-title">Zoom 40 Dakika Parça Bağlantıları (18:00 – 20:00)</span>
        <span class="zoom-parts-sub" style="margin-left: 8px;">· 20 sn'de bir otomatik kontrol edilir</span>
      </div>
      ${authed ? `<button type="button" class="btn btn-ghost btn-sm" id="bar-edit-zoom-btn">Linkleri Düzenle</button>` : ''}
    </div>
    <div class="zoom-parts-grid">
      ${parts
        .map((p, idx) => {
          const isAct = idx === activeIdx;
          return `
            <div class="zoom-part-card ${isAct ? 'is-active' : ''}">
              <div class="zoom-part-top">
                <strong style="font-size: 13px;">${escapeHtml(p.label)}</strong>
                <span class="badge ${isAct ? 'badge-live' : 'badge-muted'}">${isAct ? 'Aktif' : 'Sıradaki'}</span>
              </div>
              <div class="zoom-part-time">${escapeHtml(p.timeRange)} (${p.durationMin || 40} dk)</div>
              <div class="zoom-part-id">ID: ${escapeHtml(p.meetingId || 'Henüz girilmedi')}</div>
              <div class="zoom-part-actions">
                <a href="${escapeAttr(p.url || '#')}" target="_blank" rel="noopener noreferrer" class="btn ${isAct ? 'btn-primary' : 'btn-secondary'} btn-sm" style="flex: 1;">
                  Katıl ↗
                </a>
                ${p.meetingId ? `<button type="button" class="btn btn-ghost btn-sm" data-copy-id="${escapeAttr(p.meetingId)}">ID</button>` : ''}
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;

  document.getElementById('bar-edit-zoom-btn')?.addEventListener('click', () => requestAdminAccess('zoom'));

  partsBar.querySelectorAll('[data-copy-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigator.clipboard?.writeText(btn.dataset.copyId);
      showToast('Zoom Toplantı ID kopyalandı: ' + btn.dataset.copyId);
    });
  });

  // Footer meta
  document.getElementById('stage-footer-info').innerHTML = `
    <span>Aktif Parça: <strong>${escapeHtml(activePart.label)} (${escapeHtml(activePart.timeRange)})</strong></span>
    <span>Tarih: <strong>${formatDateTr(session.date)} · ${session.startTime} – ${session.endTime}</strong></span>
  `;

  // Instructors card
  document.getElementById('live-instructors-list').innerHTML = (course.instructors || [])
    .map(
      (inst) => `
      <div class="instructor-row">
        <div>
          <div class="instructor-name">${escapeHtml(inst.name)}</div>
          <div class="instructor-role">${escapeHtml(inst.role)}</div>
        </div>
        <span class="badge badge-cyan">${escapeHtml(inst.tag)}</span>
      </div>
    `
    )
    .join('');

  // Agenda
  document.getElementById('side-session-hours').textContent = `${session.durationHours} Saat`;
  document.getElementById('live-agenda-list').innerHTML = (session.agenda || [])
    .map(
      (item) => `
      <li class="agenda-item">
        <span class="agenda-time">${escapeHtml(item.time)}</span>
        <span>${escapeHtml(item.topic)}</span>
      </li>
    `
    )
    .join('');

  // Quick required assets
  const sessionAssets = state.data.assets.filter((a) => (session.assetIds || []).includes(a.id));
  document.getElementById('live-quick-assets').innerHTML = sessionAssets.length
    ? sessionAssets
        .map(
          (a) => `
        <div class="quick-asset-row">
          <div>
            <div class="quick-asset-name">${escapeHtml(a.title)}</div>
            <div class="quick-asset-meta">${escapeHtml(a.version)} · ${escapeHtml(a.size)}</div>
          </div>
          <a href="${escapeAttr(a.url)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm">İndir</a>
        </div>
      `
        )
        .join('')
    : '<p style="font-size: 13px; color: var(--text-muted); margin: 0;">Bu oturum için ek dosya yok.</p>';

  // Schedule Strip
  const totalHrs = state.data.sessions.reduce((sum, s) => sum + Number(s.durationHours || 0), 0);
  document.getElementById('schedule-summary-meta').textContent =
    `${state.data.sessions.length} Oturum · 18:00 – 20:00 · Toplam ${totalHrs} Saat`;
  const stripEl = document.getElementById('schedule-session-strip');
  stripEl.innerHTML = state.data.sessions
    .map((s) => {
      const isActive = s.id === session.id;
      return `
        <button type="button" class="session-mini ${isActive ? 'is-active' : ''}" data-open-lesson="${escapeAttr(s.id)}">
          <div class="session-mini-top">
            <span class="session-num">OTURUM 0${s.number} · ${s.durationHours} SAAT</span>
            ${getSessionBadge(s, isActive && isLive)}
          </div>
          <div class="session-mini-title">${escapeHtml(s.title)}</div>
          <div class="session-mini-date">${formatDateTr(s.date)} · ${s.startTime} – ${s.endTime}</div>
        </button>
      `;
    })
    .join('');

  stripEl.querySelectorAll('[data-open-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedLessonId = btn.dataset.openLesson;
      switchView('lessons');
    });
  });
}

function startCountdownTicker() {
  if (state.countdownTimer) clearInterval(state.countdownTimer);
  state.countdownTimer = setInterval(updateCountdownValues, 1000);
}

function updateCountdownValues() {
  const daysEl = document.getElementById('cd-days');
  if (!daysEl) return;
  const session = getActiveSession();
  if (!session) return;
  const target = new Date(`${session.date}T${session.startTime}:00`).getTime();
  const diff = Math.max(0, target - Date.now());
  daysEl.textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
  document.getElementById('cd-hours').textContent = String(Math.floor((diff / 3600000) % 24)).padStart(2, '0');
  document.getElementById('cd-mins').textContent = String(Math.floor((diff / 60000) % 60)).padStart(2, '0');
  document.getElementById('cd-secs').textContent = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');
}

/* ==========================================================================
   VIEW 2: CURRICULUM, REPLAYS & LECTURE NOTES
   ========================================================================== */
function renderLessonsView() {
  const rail = document.getElementById('lesson-selector-rail');
  const detail = document.getElementById('lesson-detail-container');
  const sessions = state.data.sessions;
  if (!sessions.length) return;

  const active = sessions.find((s) => s.id === state.selectedLessonId) || sessions[0];
  state.selectedLessonId = active.id;

  rail.innerHTML = sessions
    .map((s) => {
      const isSelected = s.id === active.id;
      const isLive = s.id === state.data.liveConfig.activeSessionId && isSessionLiveNow();
      return `
        <button type="button" class="lesson-selector ${isSelected ? 'active' : ''}" data-select-lesson="${escapeAttr(s.id)}">
          <div class="session-mini-top">
            <span class="session-num">DERS 0${s.number} · ${s.durationHours} SAAT</span>
            ${getSessionBadge(s, isLive)}
          </div>
          <span class="lesson-selector-title">${escapeHtml(s.title)}</span>
          <span class="session-mini-date">${formatDateTr(s.date)} · ${s.startTime}–${s.endTime}</span>
        </button>
      `;
    })
    .join('');

  rail.querySelectorAll('[data-select-lesson]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedLessonId = btn.dataset.selectLesson;
      renderLessonsView();
    });
  });

  const isLive = active.id === state.data.liveConfig.activeSessionId && isSessionLiveNow();
  const linkedAssets = state.data.assets.filter((a) => (active.assetIds || []).includes(a.id));

  detail.innerHTML = `
    <div class="lesson-detail-head">
      <div class="lesson-detail-meta">
        <span class="badge badge-cyan">Oturum 0${active.number} · ${active.durationHours} Saat</span>
        ${getSessionBadge(active, isLive)}
        <span style="font-family: var(--font-mono); font-size: 12px; color: var(--text-muted);">
          ${formatDateTr(active.date)} · ${active.startTime} – ${active.endTime}
        </span>
      </div>
      <h2>${escapeHtml(active.title)}</h2>
      <p>${escapeHtml(active.summary)}</p>
    </div>

    <div class="sub-tabs" role="tablist">
      <button type="button" class="sub-tab ${state.lessonSubTab === 'replay' ? 'active' : ''}" data-lesson-subtab="replay">
        Ders Tekrarı (Video)
      </button>
      <button type="button" class="sub-tab ${state.lessonSubTab === 'notes' ? 'active' : ''}" data-lesson-subtab="notes">
        Ders Notları &amp; Kısayollar
      </button>
      <button type="button" class="sub-tab ${state.lessonSubTab === 'files' ? 'active' : ''}" data-lesson-subtab="files">
        Ders Dosyaları (${linkedAssets.length})
      </button>
    </div>

    <div class="lesson-body">
      ${renderLessonSubtabContent(active, linkedAssets)}
    </div>
  `;

  detail.querySelectorAll('[data-lesson-subtab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lessonSubTab = btn.dataset.lessonSubtab;
      renderLessonsView();
    });
  });

  document.getElementById('download-notes-md-btn')?.addEventListener('click', () => downloadMarkdownNotes(active));
  document.getElementById('open-admin-for-replay-btn')?.addEventListener('click', () => {
    state.adminSessionId = active.id;
    requestAdminAccess('sessions');
  });

  detail.querySelectorAll('[data-chapter-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = parseTimeToSeconds(btn.dataset.chapterTime);
      const iframe = document.getElementById('replay-yt-iframe');
      const video = document.getElementById('replay-html5-video');
      if (iframe && iframe.dataset.ytId) {
        iframe.src = `https://www.youtube.com/embed/${iframe.dataset.ytId}?start=${sec}&autoplay=1&rel=0`;
        showToast(`Bölüme atlandı: ${btn.dataset.chapterTime}`);
      } else if (video) {
        video.currentTime = sec;
        video.play();
      } else {
        showToast(`Zaman damgası: ${btn.dataset.chapterTime}`);
      }
    });
  });
}

function renderLessonSubtabContent(session, linkedAssets) {
  if (state.lessonSubTab === 'replay') {
    const playerHtml = buildReplayPlayerHtml(session);
    const chaptersHtml = (session.chapters || []).length
      ? `
        <div class="section-heading" style="margin-top: 8px;">
          <h3>Bölüm Zaman Damgaları</h3>
          <span>Süre: ${escapeHtml(session.replayDuration || '02:00:00')}</span>
        </div>
        <div class="chapters-grid">
          ${session.chapters
            .map(
              (ch) => `
            <button type="button" class="chapter-btn" data-chapter-time="${escapeAttr(ch.time)}">
              <span class="chapter-time">${escapeHtml(ch.time)}</span>
              <span class="chapter-title">${escapeHtml(ch.title)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      `
      : '';
    return `${playerHtml}${chaptersHtml}`;
  }

  if (state.lessonSubTab === 'notes') {
    const shortcutsHtml = (session.shortcuts || []).length
      ? `
        <div class="shortcuts-section">
          <div class="section-heading">
            <h3>Bu Derste Kullanılan UE5 Kısayolları</h3>
            <span>Editör Hızlandırıcıları</span>
          </div>
          <div class="shortcuts-grid">
            ${session.shortcuts
              .map(
                (sc) => `
              <div class="shortcut-item">
                <span>${escapeHtml(sc.desc)}</span>
                <kbd class="kbd">${escapeHtml(sc.keys)}</kbd>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <div class="notes-toolbar">
        <span style="font-size: 13px; color: var(--text-secondary);">
          Oturum 0${session.number} yazılı ders özeti ve adım adım rehber
        </span>
        <button type="button" class="btn btn-secondary btn-sm" id="download-notes-md-btn">
          Notları İndir (.md)
        </button>
      </div>
      <div class="notes-prose">
        ${renderSimpleMarkdown(session.notes || 'Bu oturum için henüz ders notu eklenmedi.')}
      </div>
      ${shortcutsHtml}
    `;
  }

  if (!linkedAssets.length) {
    return '<p style="color: var(--text-secondary);">Bu ders için tanımlı özel dosya bulunmuyor.</p>';
  }
  return `<div class="assets-grid">${linkedAssets.map((a) => renderAssetCardHtml(a)).join('')}</div>`;
}

function buildReplayPlayerHtml(session) {
  const url = (session.replayUrl || '').trim();
  const authed = isAdminAuthenticated();
  if (!url) {
    return `
      <div class="replay-player">
        <div class="replay-empty">
          <span class="badge badge-upcoming" style="margin-bottom: 12px;">Kayıt Planlandı</span>
          <h4>Ders Tekrarı Yayınlanmayı Bekliyor</h4>
          <p>${formatDateTr(session.date)} (${session.startTime}–${session.endTime}) canlı Zoom dersi tamamlandıktan sonra ders kaydı burada izlenebilir olacak.</p>
          ${authed ? `<button type="button" class="btn btn-secondary btn-sm" id="open-admin-for-replay-btn">Eğitmen: Video Kayıt Linki Ekle</button>` : ''}
        </div>
      </div>
    `;
  }

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return `
      <div class="replay-player">
        <iframe id="replay-yt-iframe" data-yt-id="${escapeAttr(ytId)}"
          src="https://www.youtube.com/embed/${escapeAttr(ytId)}?rel=0"
          title="${escapeAttr(session.title)}" allowfullscreen></iframe>
      </div>
    `;
  }

  if (url.endsWith('.mp4') || url.endsWith('.webm')) {
    return `<div class="replay-player"><video id="replay-html5-video" controls preload="metadata" src="${escapeAttr(url)}"></video></div>`;
  }

  let embedUrl = url;
  if (url.includes('drive.google.com/file/d/')) {
    const m = url.match(/\/file\/d\/([^/]+)/);
    if (m) embedUrl = `https://drive.google.com/file/d/${m[1]}/preview`;
  } else if (url.includes('vimeo.com/') && !url.includes('player.vimeo.com')) {
    const m = url.match(/vimeo\.com\/(\d+)/);
    if (m) embedUrl = `https://player.vimeo.com/video/${m[1]}`;
  }
  return `<div class="replay-player"><iframe src="${escapeAttr(embedUrl)}" title="${escapeAttr(session.title)}" allowfullscreen></iframe></div>`;
}

/* ==========================================================================
   VIEW 3: ASSETS & SETUP HUB
   ========================================================================== */
function renderAssetsView() {
  renderAssetCategoryPills();
  renderPreflightProgress();
  renderAssetsGrid();
}

function renderAssetCategoryPills() {
  const categories = ['Tümü', ...new Set(state.data.assets.map((a) => a.category))];
  const wrap = document.getElementById('asset-category-pills');
  wrap.innerHTML = categories
    .map(
      (cat) => `
      <button type="button" class="filter-pill ${state.assetCategory === cat ? 'active' : ''}" data-asset-cat="${escapeAttr(cat)}">
        ${escapeHtml(cat)}
      </button>
    `
    )
    .join('');

  wrap.querySelectorAll('[data-asset-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.assetCategory = btn.dataset.assetCat;
      renderAssetsView();
    });
  });
}

function renderPreflightProgress() {
  const requiredAssets = state.data.assets.filter((a) => a.required);
  const total = requiredAssets.length;
  const done = requiredAssets.filter((a) => state.checkedAssets[a.id]).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  document.getElementById('preflight-count-label').textContent = `${done} / ${total} Zorunlu Dosya Hazır`;
  document.getElementById('preflight-percent-label').textContent = `%${pct}`;
  document.getElementById('preflight-progress-fill').style.width = `${pct}%`;
  document.getElementById('preflight-summary-text').textContent =
    pct === 100
      ? 'Harika! Tüm zorunlu yazılım ve ders dosyaların hazır — Zoom dersine katılabilirsin.'
      : 'Zorunlu uygulamaları ve assetleri indirdikçe işaretleyebilirsin (tarayıcında saklanır).';
}

function renderAssetsGrid() {
  const grid = document.getElementById('assets-grid');
  const filtered = state.data.assets.filter((a) => {
    if (state.assetCategory !== 'Tümü' && a.category !== state.assetCategory) return false;
    if (state.assetSessionFilter !== 'ALL' && a.sessionScope !== state.assetSessionFilter) return false;
    if (state.assetSearch) {
      const hay = `${a.title} ${a.description} ${a.category} ${a.sessionScope} ${a.version}`.toLowerCase();
      if (!hay.includes(state.assetSearch)) return false;
    }
    return true;
  });

  if (!filtered.length) {
    grid.innerHTML =
      '<div class="panel-card" style="grid-column: 1 / -1; text-align: center; color: var(--text-secondary);">Seçili filtrelere uygun asset veya uygulama bulunamadı.</div>';
    return;
  }

  grid.innerHTML = filtered.map((a) => renderAssetCardHtml(a)).join('');

  grid.querySelectorAll('[data-check-asset]').forEach((cb) => {
    cb.addEventListener('change', () => {
      state.checkedAssets[cb.dataset.checkAsset] = cb.checked;
      saveStudentChecks();
      renderPreflightProgress();
      cb.closest('.asset-card')?.classList.toggle('is-done', cb.checked);
    });
  });

  grid.querySelectorAll('[data-placeholder-link="true"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('Bu dosya ders öncesinde eğitmenler tarafından paylaşılacaktır.');
    });
  });
}

function renderAssetCardHtml(a) {
  const isDone = Boolean(state.checkedAssets[a.id]);
  const isPlaceholder = !a.url || a.url.startsWith('#');
  return `
    <div class="asset-card ${isDone ? 'is-done' : ''}">
      <div class="asset-card-top">
        <div class="asset-check-wrap">
          <input type="checkbox" class="asset-checkbox" data-check-asset="${escapeAttr(a.id)}" ${isDone ? 'checked' : ''} />
          <div><h3 class="asset-title">${escapeHtml(a.title)}</h3></div>
        </div>
        <span class="badge ${a.required ? 'badge-upcoming' : 'badge-muted'}">${a.required ? 'Zorunlu' : 'Opsiyonel'}</span>
      </div>
      <p class="asset-desc">${escapeHtml(a.description)}</p>
      <div class="asset-specs">
        <span>${escapeHtml(a.sessionScope)}</span>
        <span>${escapeHtml(a.category)}</span>
        <span>${escapeHtml(a.version)}</span>
        <span>${escapeHtml(a.size)}</span>
      </div>
      <div class="asset-footer">
        <span style="font-size: 12px; color: var(--text-muted);">${escapeHtml(a.platform)}</span>
        <a href="${escapeAttr(a.url || '#')}" ${isPlaceholder ? 'data-placeholder-link="true"' : 'target="_blank" rel="noopener noreferrer"'}
          class="btn ${a.required ? 'btn-primary' : 'btn-secondary'} btn-sm">
          ${escapeHtml(a.buttonLabel || 'İndir')} ↗
        </a>
      </div>
    </div>
  `;
}

/* ==========================================================================
   INSTRUCTOR ADMIN PANEL (PASSCODE-GATED)
   ========================================================================== */
function openAdminModal() {
  if (!isAdminAuthenticated()) {
    requestAdminAccess(state.adminTab || 'zoom');
    return;
  }
  document.getElementById('admin-modal').classList.add('open');
  document.querySelectorAll('[data-admin-tab]').forEach((t) =>
    t.classList.toggle('active', t.dataset.adminTab === state.adminTab)
  );
  renderAdminBody();
}

function closeAdminModal() {
  document.getElementById('admin-modal').classList.remove('open');
}

function parseZoomUrl(url) {
  const result = { meetingId: '', passcode: '' };
  const idMatch = url.match(/\/j\/(\d{9,11})/);
  if (idMatch) {
    const raw = idMatch[1];
    if (raw.length === 10) {
      result.meetingId = raw.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3');
    } else if (raw.length === 11) {
      result.meetingId = raw.replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3');
    } else {
      result.meetingId = raw.replace(/(\d{3})(\d{3})(\d+)/, '$1 $2 $3');
    }
  }
  const pwdMatch = url.match(/[?&]pwd=([^&]+)/);
  if (pwdMatch) {
    const decoded = decodeURIComponent(pwdMatch[1]);
    // Only auto-fill short human passcodes; long encrypted Zoom URL tokens work automatically via link
    if (decoded.length <= 12) result.passcode = decoded;
  }
  return result;
}

function getSavedGitHubToken() {
  try {
    return localStorage.getItem(GITHUB_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

async function publishCourseDataToGitHub(commitMsg = 'Update course-data.json from Instructor Panel') {
  const token = getSavedGitHubToken().trim();
  if (!token) {
    state.adminTab = 'publish';
    document.querySelectorAll('[data-admin-tab]').forEach((t) =>
      t.classList.toggle('active', t.dataset.adminTab === 'publish')
    );
    renderAdminBody();
    showToast('Direkt yayınlama için önce Parola & Yayınla sekmesinden GitHub Token girin.');
    return false;
  }

  try {
    showToast('GitHub üzerine yayınlanıyor...');
    const apiUrl = `https://api.github.com/repos/${GITHUB_REPO}/contents/course-data.json`;
    const headers = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json'
    };

    const getRes = await fetch(`${apiUrl}?t=${Date.now()}`, { headers, cache: 'no-store' });
    if (!getRes.ok) {
      throw new Error(`GitHub okuma hatası (${getRes.status}) — token yetkisini kontrol edin.`);
    }
    const currentFile = await getRes.json();

    const jsonText = JSON.stringify(state.data, null, 2) + '\n';
    const utf8Bytes = new TextEncoder().encode(jsonText);
    let binary = '';
    utf8Bytes.forEach((b) => { binary += String.fromCharCode(b); });
    const base64Content = btoa(binary);

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        message: commitMsg,
        content: base64Content,
        sha: currentFile.sha,
        branch: 'main'
      })
    });

    if (!putRes.ok) {
      const errBody = await putRes.json().catch(() => ({}));
      throw new Error(errBody.message || `GitHub yazma hatası (${putRes.status})`);
    }

    localStorage.removeItem(STORAGE_DATA_KEY);
    state.baseData = structuredClone(state.data);
    showToast('GitHub\'a yayınlandı! Canlı site ~30-60 saniye içinde tüm öğrencilerde güncellenecek.');
    return true;
  } catch (err) {
    showToast(`Yayınlama hatası: ${err.message}`);
    return false;
  }
}

function formatPairsToText(list, keyA, keyB) {
  return (list || []).map((item) => `${item[keyA] || ''} | ${item[keyB] || ''}`).join('\n');
}

function parseTextToPairs(text, keyA, keyB) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf('|');
      if (idx === -1) return { [keyA]: '', [keyB]: line };
      return { [keyA]: line.slice(0, idx).trim(), [keyB]: line.slice(idx + 1).trim() };
    });
}

function renderAdminBody() {
  const body = document.getElementById('admin-modal-body');

  if (state.adminTab === 'zoom') {
    const { liveConfig, sessions, course } = state.data;
    const parts = liveConfig.zoomParts || [];
    const activeIdx = liveConfig.activePartIndex || 0;
    const hasToken = Boolean(getSavedGitHubToken());

    body.innerHTML = `
      <div class="help-note">
        <strong>40 Dakika Hızlı Geçiş Modu:</strong> Yeni bir Zoom linki yapıştırdığınızda Toplantı ID otomatik ayrıştırılır. Kişisel Zoom linki kullanıyorsanız <strong>Tüm Parçalara (1, 2, 3) Uygula</strong> butonuna basıp <strong>GitHub'a Direkt Yayınla</strong> (veya JSON indir) ile tüm öğrencilere anında açabilirsiniz.
      </div>

      <div class="panel-card" style="padding: 16px; background: var(--bg-elevated);">
        <div style="font-weight: 700; font-size: 13.5px; margin-bottom: 10px; color: var(--accent-amber);">
          ⚡ 3 Saniyede Aktif Zoom Linkini Değiştir
        </div>
        <div class="form-grid">
          <div class="form-field">
            <label for="qz-part">Hangi Parçaya Geçiliyor?</label>
            <select class="input-control" id="qz-part">
              ${parts.map((p, i) => `<option value="${i}" ${i === activeIdx ? 'selected' : ''}>${escapeHtml(p.label)} (${escapeHtml(p.timeRange)})</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label for="qz-mode">Canlı Yayın Durumu</label>
            <select class="input-control" id="qz-mode">
              <option value="live" ${liveConfig.mode === 'live' ? 'selected' : ''}>Canlı Yayında (Zoom Ekranını Göster)</option>
              <option value="scheduled" ${liveConfig.mode === 'scheduled' ? 'selected' : ''}>Planlandı (Geri Sayım Göster)</option>
            </select>
          </div>
          <div class="form-field full">
            <label for="qz-url">Yeni Zoom Linkini Yapıştırın (Toplantı ID otomatik çıkar)</label>
            <input class="input-control" id="qz-url" value="${escapeAttr(parts[activeIdx]?.url || '')}" placeholder="https://us04web.zoom.us/j/9592985781?pwd=..." />
          </div>
          <div class="form-field">
            <label for="qz-id">Toplantı ID</label>
            <input class="input-control" id="qz-id" value="${escapeAttr(parts[activeIdx]?.meetingId || '')}" />
          </div>
          <div class="form-field">
            <label for="qz-pwd">Parola (Opsiyonel — linkte gömülüyse boş bırakabilirsiniz)</label>
            <input class="input-control" id="qz-pwd" value="${escapeAttr(parts[activeIdx]?.passcode || '')}" placeholder="Link ile şifresiz giriş" />
          </div>
        </div>
        <div style="margin-top: 12px; display: flex; gap: 8px; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary" id="qz-apply-btn">Aktif Parçayı Kaydet</button>
          <button type="button" class="btn btn-secondary" id="qz-apply-all-btn">Tüm Parçalara (1, 2, 3) Uygula</button>
          <button type="button" class="btn btn-secondary" id="qz-next-part-btn">Sonraki 40 Dk Parçaya Geç →</button>
          <button type="button" class="btn ${hasToken ? 'btn-live' : 'btn-ghost'}" id="qz-publish-gh-btn">
            ${hasToken ? 'GitHub\'a Canlı Yayınla' : 'GitHub Direkt Yayın Ayarla'}
          </button>
        </div>
      </div>

      <div class="form-grid">
        <div class="form-field">
          <label for="adm-active-session">Aktif / Sıradaki Oturum</label>
          <select class="input-control" id="adm-active-session">
            ${sessions.map((s) => `<option value="${escapeAttr(s.id)}" ${liveConfig.activeSessionId === s.id ? 'selected' : ''}>Ders 0${s.number}: ${escapeHtml(s.title)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label for="adm-remote-json">Uzak Canlı Zoom JSON URL (Opsiyonel — GitHub Gist)</label>
          <input class="input-control" id="adm-remote-json" value="${escapeAttr(liveConfig.remoteLiveJsonUrl || '')}" placeholder="https://gist.githubusercontent.com/.../raw/zoom.json" />
        </div>
        <div class="form-field full">
          <label for="adm-announcement">Kulüp Duyuru Bandı</label>
          <input class="input-control" id="adm-announcement" value="${escapeAttr(course.announcement || '')}" />
        </div>
      </div>
    `;

    const partSel = document.getElementById('qz-part');
    const urlInput = document.getElementById('qz-url');
    const idInput = document.getElementById('qz-id');
    const pwdInput = document.getElementById('qz-pwd');

    const saveZoomFields = (applyToAll = false) => {
      const idx = Number(partSel.value);
      state.data.liveConfig.activePartIndex = idx;
      state.data.liveConfig.mode = document.getElementById('qz-mode').value;
      state.data.liveConfig.activeSessionId = document.getElementById('adm-active-session').value;
      state.data.liveConfig.remoteLiveJsonUrl = document.getElementById('adm-remote-json').value.trim();
      state.data.course.announcement = document.getElementById('adm-announcement').value.trim();
      const newUrl = urlInput.value.trim();
      const newId = idInput.value.trim();
      const newPwd = pwdInput.value.trim();
      if (applyToAll) {
        parts.forEach((p) => {
          p.url = newUrl;
          p.meetingId = newId;
          p.passcode = newPwd;
        });
      } else if (parts[idx]) {
        parts[idx].url = newUrl;
        parts[idx].meetingId = newId;
        parts[idx].passcode = newPwd;
      }
      saveCourseData();
      renderAll();
    };

    partSel.addEventListener('change', () => {
      const idx = Number(partSel.value);
      urlInput.value = parts[idx]?.url || '';
      idInput.value = parts[idx]?.meetingId || '';
      pwdInput.value = parts[idx]?.passcode || '';
    });

    urlInput.addEventListener('input', () => {
      const parsed = parseZoomUrl(urlInput.value.trim());
      if (parsed.meetingId) idInput.value = parsed.meetingId;
      if (parsed.passcode) pwdInput.value = parsed.passcode;
    });

    document.getElementById('qz-apply-btn').addEventListener('click', () => {
      saveZoomFields(false);
      showToast(`${parts[Number(partSel.value)].label} güncellendi (Canlıya almak için GitHub'a Yayınla veya JSON indir).`);
    });

    document.getElementById('qz-apply-all-btn').addEventListener('click', () => {
      saveZoomFields(true);
      showToast('Zoom bağlantısı 1., 2. ve 3. parçanın tamamına uygulandı.');
    });

    document.getElementById('qz-next-part-btn').addEventListener('click', () => {
      const nextIdx = (Number(partSel.value) + 1) % parts.length;
      state.data.liveConfig.activePartIndex = nextIdx;
      state.data.liveConfig.mode = 'live';
      saveCourseData();
      renderAll();
      renderAdminBody();
      showToast(`Aktif oturum ${parts[nextIdx].label} (${parts[nextIdx].timeRange}) olarak değiştirildi.`);
    });

    document.getElementById('qz-publish-gh-btn').addEventListener('click', async () => {
      saveZoomFields(false);
      await publishCourseDataToGitHub('Update Zoom link from Instructor Panel');
    });
    return;
  }

  if (state.adminTab === 'sessions') {
    const sessions = state.data.sessions;
    const current = sessions.find((s) => s.id === state.adminSessionId) || sessions[0];
    state.adminSessionId = current.id;

    body.innerHTML = `
      <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
        <select class="input-control" id="adm-pick-session" style="flex: 1; min-width: 240px;">
          ${sessions.map((s) => `<option value="${escapeAttr(s.id)}" ${s.id === current.id ? 'selected' : ''}>Oturum 0${s.number} — ${escapeHtml(s.title)}</option>`).join('')}
        </select>
        <div style="display: flex; gap: 8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="adm-add-session-btn">+ Yeni Ders Ekle</button>
          ${sessions.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" id="adm-del-session-btn">Oturumu Sil</button>` : ''}
        </div>
      </div>

      <div class="form-grid">
        <div class="form-field full">
          <label for="adm-sess-title">Ders Başlığı</label>
          <input class="input-control" id="adm-sess-title" value="${escapeAttr(current.title)}" />
        </div>
        <div class="form-field full">
          <label for="adm-sess-summary">Ders Konu Özeti / Açıklaması</label>
          <input class="input-control" id="adm-sess-summary" value="${escapeAttr(current.summary || '')}" />
        </div>
        <div class="form-field">
          <label for="adm-sess-date">Tarih (YYYY-AA-GG)</label>
          <input type="date" class="input-control" id="adm-sess-date" value="${escapeAttr(current.date)}" />
        </div>
        <div class="form-field">
          <label for="adm-sess-hours">Süre (Saat)</label>
          <input type="number" min="1" max="12" step="0.5" class="input-control" id="adm-sess-hours" value="${escapeAttr(current.durationHours || 2)}" />
        </div>
        <div class="form-field">
          <label for="adm-sess-start">Başlangıç Saati</label>
          <input type="time" class="input-control" id="adm-sess-start" value="${escapeAttr(current.startTime)}" />
        </div>
        <div class="form-field">
          <label for="adm-sess-end">Bitiş Saati</label>
          <input type="time" class="input-control" id="adm-sess-end" value="${escapeAttr(current.endTime)}" />
        </div>
        <div class="form-field full">
          <label for="adm-sess-agenda">Ders Konuları / Oturum Akışı (Her satır: SAAT | KONU)</label>
          <textarea class="input-control" id="adm-sess-agenda" style="min-height: 115px;">${escapeHtml(formatPairsToText(current.agenda, 'time', 'topic'))}</textarea>
        </div>
        <div class="form-field full">
          <label for="adm-sess-replay">Ders Tekrarı Video Linki (YouTube, Vimeo, Google Drive veya MP4)</label>
          <input class="input-control" id="adm-sess-replay" value="${escapeAttr(current.replayUrl || '')}" placeholder="https://www.youtube.com/watch?v=..." />
        </div>
        <div class="form-field">
          <label for="adm-sess-chapters">Video Zaman Damgaları (Her satır: 00:00 | Bölüm Başlığı)</label>
          <textarea class="input-control" id="adm-sess-chapters" style="min-height: 95px;">${escapeHtml(formatPairsToText(current.chapters, 'time', 'title'))}</textarea>
        </div>
        <div class="form-field">
          <label for="adm-sess-shortcuts">UE5 Kısayollar (Her satır: TUŞ | Açıklama)</label>
          <textarea class="input-control" id="adm-sess-shortcuts" style="min-height: 95px;">${escapeHtml(formatPairsToText(current.shortcuts, 'keys', 'desc'))}</textarea>
        </div>
        <div class="form-field full">
          <label for="adm-sess-notes">Ders Notları (Markdown destekli)</label>
          <textarea class="input-control" id="adm-sess-notes">${escapeHtml(current.notes || '')}</textarea>
        </div>
      </div>
      <div>
        <button type="button" class="btn btn-primary" id="adm-save-session-btn">Ders Başlığı, Konular &amp; Notları Kaydet</button>
      </div>
    `;

    document.getElementById('adm-pick-session').addEventListener('change', (e) => {
      state.adminSessionId = e.target.value;
      renderAdminBody();
    });

    document.getElementById('adm-add-session-btn').addEventListener('click', () => {
      const nextNum = sessions.length + 1;
      const newSession = {
        id: `session-${Date.now()}`,
        number: nextNum,
        title: `Yeni Ders ${nextNum} — Konu Başlığı`,
        date: '2026-12-25',
        startTime: '18:00',
        endTime: '20:00',
        durationHours: 2,
        status: 'upcoming',
        summary: 'Bu oturumun konu özetini buradan düzenleyebilirsiniz.',
        agenda: [
          { time: '18:00', topic: '1. Parça (40 dk): Konu girişi' },
          { time: '18:45', topic: '2. Parça (40 dk): Uygulama' },
          { time: '19:30', topic: '3. Parça (30 dk): Soru-Cevap' }
        ],
        replayUrl: '',
        replayDuration: '02:00:00',
        chapters: [{ time: '00:00', title: '1. Parça: Giriş' }],
        shortcuts: [],
        notes: `## ${nextNum}. Oturum Ders Notları\n\nDers notlarını buraya ekleyin.`,
        assetIds: []
      };
      sessions.push(newSession);
      state.adminSessionId = newSession.id;
      saveCourseData();
      renderAll();
      renderAdminBody();
      showToast(`Oturum 0${nextNum} eklendi.`);
    });

    document.getElementById('adm-del-session-btn')?.addEventListener('click', () => {
      if (sessions.length <= 1) return;
      state.data.sessions = sessions.filter((s) => s.id !== current.id);
      state.data.sessions.forEach((s, idx) => { s.number = idx + 1; });
      state.adminSessionId = state.data.sessions[0].id;
      state.selectedLessonId = state.data.sessions[0].id;
      if (state.data.liveConfig.activeSessionId === current.id) {
        state.data.liveConfig.activeSessionId = state.data.sessions[0].id;
      }
      saveCourseData();
      renderAll();
      renderAdminBody();
      showToast('Oturum silindi.');
    });

    document.getElementById('adm-save-session-btn').addEventListener('click', () => {
      current.title = document.getElementById('adm-sess-title').value.trim() || current.title;
      current.summary = document.getElementById('adm-sess-summary').value.trim();
      current.date = document.getElementById('adm-sess-date').value || current.date;
      current.durationHours = Number(document.getElementById('adm-sess-hours').value) || 2;
      current.startTime = document.getElementById('adm-sess-start').value || current.startTime;
      current.endTime = document.getElementById('adm-sess-end').value || current.endTime;
      current.agenda = parseTextToPairs(document.getElementById('adm-sess-agenda').value, 'time', 'topic');
      current.chapters = parseTextToPairs(document.getElementById('adm-sess-chapters').value, 'time', 'title');
      current.shortcuts = parseTextToPairs(document.getElementById('adm-sess-shortcuts').value, 'keys', 'desc');
      current.replayUrl = document.getElementById('adm-sess-replay').value.trim();
      current.status = current.replayUrl ? 'recorded' : 'upcoming';
      current.notes = document.getElementById('adm-sess-notes').value;
      saveCourseData();
      renderAll();
      renderAdminBody();
      showToast(`Oturum 0${current.number} başarıyla güncellendi.`);
    });
    return;
  }

  if (state.adminTab === 'assets') {
    body.innerHTML = `
      <div class="form-grid">
        <div class="form-field">
          <label for="adm-asset-title">Asset / Uygulama Adı</label>
          <input class="input-control" id="adm-asset-title" placeholder="Örn: Mimari Sahne Proje Dosyası" />
        </div>
        <div class="form-field">
          <label for="adm-asset-cat">Kategori</label>
          <select class="input-control" id="adm-asset-cat">
            <option value="Uygulamalar">Uygulamalar</option>
            <option value="3D Asset Paketleri">3D Asset Paketleri</option>
            <option value="Proje Dosyaları">Proje Dosyaları</option>
            <option value="Materyal & Doku">Materyal &amp; Doku</option>
          </select>
        </div>
        <div class="form-field">
          <label for="adm-asset-scope">Hangi Ders İçin?</label>
          <select class="input-control" id="adm-asset-scope">
            <option value="Ders Öncesi Zorunlu">Ders Öncesi Zorunlu</option>
            <option value="Ders 01">Ders 01</option>
            <option value="Ders 02">Ders 02</option>
            <option value="Ders 03">Ders 03</option>
            <option value="Ders 04">Ders 04</option>
            <option value="Ders 05">Ders 05</option>
            <option value="Ders 06">Ders 06</option>
            <option value="Opsiyonel">Opsiyonel</option>
          </select>
        </div>
        <div class="form-field">
          <label for="adm-asset-required">Öncelik</label>
          <select class="input-control" id="adm-asset-required">
            <option value="true">Zorunlu</option>
            <option value="false">Opsiyonel</option>
          </select>
        </div>
        <div class="form-field">
          <label for="adm-asset-version">Sürüm / Format</label>
          <input class="input-control" id="adm-asset-version" placeholder="Örn: UE 5.5 · .zip" />
        </div>
        <div class="form-field">
          <label for="adm-asset-size">Boyut</label>
          <input class="input-control" id="adm-asset-size" placeholder="Örn: 450 MB" />
        </div>
        <div class="form-field full">
          <label for="adm-asset-url">İndirme Linki (Google Drive, Mega, GitHub vb.)</label>
          <input class="input-control" id="adm-asset-url" placeholder="https://..." />
        </div>
        <div class="form-field full">
          <label for="adm-asset-desc">Kısa Açıklama</label>
          <input class="input-control" id="adm-asset-desc" placeholder="Öğrencilerin bilmesi gereken kısa not..." />
        </div>
      </div>
      <div>
        <button type="button" class="btn btn-primary" id="adm-add-asset-btn">+ Yeni Asset / Uygulama Ekle</button>
      </div>

      <div style="margin-top: 8px; display: flex; flex-direction: column; gap: 8px;">
        <strong style="font-size: 13px; color: var(--text-secondary);">Mevcut Kaynaklar (${state.data.assets.length})</strong>
        ${state.data.assets
          .map(
            (a) => `
          <div class="admin-list-item">
            <div>
              <strong>${escapeHtml(a.title)}</strong>
              <span style="color: var(--text-muted); font-size: 12px; margin-left: 8px;">${escapeHtml(a.sessionScope)} · ${escapeHtml(a.size)}</span>
            </div>
            <button type="button" class="btn btn-ghost btn-sm" data-del-asset="${escapeAttr(a.id)}">Sil</button>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    document.getElementById('adm-add-asset-btn').addEventListener('click', () => {
      const title = document.getElementById('adm-asset-title').value.trim();
      if (!title) return showToast('Lütfen bir asset/uygulama adı girin.');
      state.data.assets.unshift({
        id: `asset-${Date.now()}`,
        title,
        category: document.getElementById('adm-asset-cat').value,
        sessionScope: document.getElementById('adm-asset-scope').value,
        required: document.getElementById('adm-asset-required').value === 'true',
        version: document.getElementById('adm-asset-version').value.trim() || 'UE 5.5',
        size: document.getElementById('adm-asset-size').value.trim() || 'Bağlantı',
        platform: 'Tüm Sistemler',
        description: document.getElementById('adm-asset-desc').value.trim() || 'Eğitmen tarafından paylaşılan ders kaynağı.',
        url: document.getElementById('adm-asset-url').value.trim() || '#egitmen-link-ekle',
        buttonLabel: 'İndir / Aç'
      });
      saveCourseData();
      renderAll();
      renderAdminBody();
      showToast('Yeni kaynak eklendi: ' + title);
    });

    body.querySelectorAll('[data-del-asset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.data.assets = state.data.assets.filter((a) => a.id !== btn.dataset.delAsset);
        saveCourseData();
        renderAll();
        renderAdminBody();
      });
    });
    return;
  }

  // Parola & Publish tab
  const savedToken = getSavedGitHubToken();
  body.innerHTML = `
    <div class="panel-card" style="padding: 16px; background: var(--bg-elevated);">
      <div style="font-weight: 700; font-size: 13.5px; margin-bottom: 8px; color: var(--accent-amber);">
        Tek Tıkla GitHub'a Canlı Yayınla (Site Üzerinden Direkt Güncelleme)
      </div>
      <p style="margin: 0 0 12px; font-size: 12.5px; color: var(--text-secondary);">
        Bu site GitHub Pages üzerinde çalıştığı için yaptığınız değişikliklerin <strong>tüm öğrencilerde</strong> görünmesi için <code>course-data.json</code> dosyasının GitHub'a kaydedilmesi gerekir. Aşağıya sadece <code>${GITHUB_REPO}</code> reposuna <em>Contents: Read &amp; Write</em> yetkili bir <strong>GitHub Fine-Grained Token</strong> eklerseniz (sadece bu tarayıcıda saklanır, JSON'a yazılmaz) tek tıkla doğrudan siteden yayınlayabilirsiniz.
      </p>
      <div class="form-grid">
        <div class="form-field full">
          <label for="adm-gh-token">GitHub Personal Access Token (Sadece kendi tarayıcınızda saklanır)</label>
          <input type="password" class="input-control" id="adm-gh-token" value="${escapeAttr(savedToken)}" placeholder="github_pat_... (Opsiyonel)" />
        </div>
      </div>
      <div style="margin-top: 10px; display: flex; flex-wrap: wrap; gap: 8px;">
        <button type="button" class="btn btn-secondary btn-sm" id="adm-save-gh-token-btn">Token'ı Bu Tarayıcıya Kaydet</button>
        <button type="button" class="btn btn-primary btn-sm" id="adm-publish-now-btn">Değişiklikleri GitHub'a Canlı Yayınla</button>
        <a href="https://github.com/${GITHUB_REPO}/edit/main/course-data.json" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-sm">GitHub'da Manuel Düzenle ↗</a>
      </div>
    </div>

    <div class="panel-card" style="padding: 16px; background: var(--bg-elevated);">
      <div style="font-weight: 700; font-size: 13.5px; margin-bottom: 10px;">Eğitmen Parolasını Değiştir</div>
      <p style="margin: 0 0 12px; font-size: 12.5px; color: var(--text-secondary);">
        Parola <code>course-data.json</code> içinde düz metin değil <strong>SHA-256 özeti (hash)</strong> olarak saklanır.
      </p>
      <div class="form-grid">
        <div class="form-field">
          <label for="adm-new-pass1">Yeni Eğitmen Parolası</label>
          <input type="password" class="input-control" id="adm-new-pass1" placeholder="En az 6 karakter" />
        </div>
        <div class="form-field">
          <label for="adm-new-pass2">Yeni Parola (Tekrar)</label>
          <input type="password" class="input-control" id="adm-new-pass2" placeholder="Parolayı doğrulayın" />
        </div>
      </div>
      <div style="margin-top: 12px;">
        <button type="button" class="btn btn-primary btn-sm" id="adm-change-pass-btn">Parolayı Güncelle</button>
      </div>
    </div>

    <div style="display: flex; flex-wrap: wrap; gap: 10px;">
      <button type="button" class="btn btn-primary" id="adm-export-json-btn">Tam course-data.json İndir</button>
      <button type="button" class="btn btn-secondary" id="adm-copy-live-json-btn">Sadece Zoom JSON Kopyala (Gist İçin)</button>
      <label class="btn btn-secondary" for="adm-import-json-input" style="cursor: pointer;">
        JSON İçe Aktar
        <input type="file" id="adm-import-json-input" accept=".json" style="display: none;" />
      </label>
      <button type="button" class="btn btn-ghost" id="adm-reset-btn">Varsayılana Sıfırla</button>
    </div>
  `;

  document.getElementById('adm-save-gh-token-btn').addEventListener('click', () => {
    const t = document.getElementById('adm-gh-token').value.trim();
    if (t) {
      localStorage.setItem(GITHUB_TOKEN_KEY, t);
      showToast('GitHub Token sadece bu tarayıcıya kaydedildi — artık tek tıkla canlı yayınlayabilirsiniz.');
    } else {
      localStorage.removeItem(GITHUB_TOKEN_KEY);
      showToast('GitHub Token bu tarayıcıdan silindi.');
    }
  });

  document.getElementById('adm-publish-now-btn').addEventListener('click', async () => {
    const t = document.getElementById('adm-gh-token').value.trim();
    if (t) localStorage.setItem(GITHUB_TOKEN_KEY, t);
    await publishCourseDataToGitHub('Update course-data.json from Instructor Panel');
  });

  document.getElementById('adm-change-pass-btn').addEventListener('click', async () => {
    const p1 = document.getElementById('adm-new-pass1').value;
    const p2 = document.getElementById('adm-new-pass2').value;
    if (p1.length < 6) return showToast('Parola en az 6 karakter olmalıdır.');
    if (p1 !== p2) return showToast('Girilen parolalar eşleşmiyor.');
    const newHash = await sha256Hex(p1);
    state.data.adminAuth = { passwordHash: newHash };
    saveCourseData();
    setAdminAuthenticated(newHash);
    document.getElementById('adm-new-pass1').value = '';
    document.getElementById('adm-new-pass2').value = '';
    showToast('Eğitmen parolası güncellendi! Yayınlamak için course-data.json dosyasını indirip GitHub\'a yükleyin.');
  });

  document.getElementById('adm-export-json-btn').addEventListener('click', exportCourseDataJson);
  document.getElementById('adm-copy-live-json-btn').addEventListener('click', () => {
    const snippet = JSON.stringify({ liveConfig: state.data.liveConfig }, null, 2);
    navigator.clipboard?.writeText(snippet);
    showToast('Sadece Zoom liveConfig JSON panoya kopyalandı.');
  });

  document.getElementById('adm-import-json-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!parsed.course || !Array.isArray(parsed.sessions)) throw new Error('Geçersiz format');
        state.data = parsed;
        saveCourseData();
        renderAll();
        showToast('course-data.json başarıyla içe aktarıldı.');
      } catch {
        showToast('JSON dosyası okunamadı.');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('adm-reset-btn').addEventListener('click', () => {
    localStorage.removeItem(STORAGE_DATA_KEY);
    state.data = structuredClone(state.baseData);
    renderAll();
    showToast('Varsayılan verilere dönüldü.');
  });
}

/* ==========================================================================
   Utilities
   ========================================================================== */
function exportCourseDataJson() {
  triggerDownload(new Blob([JSON.stringify(state.data, null, 2)], { type: 'application/json' }), 'course-data.json');
  showToast('course-data.json indirildi.');
}

function downloadMarkdownNotes(session) {
  const header = `# ${state.data.course.clubName}\n## ${state.data.course.title} — Oturum 0${session.number}\n**${session.title}**\nTarih: ${formatDateTr(session.date)} (${session.startTime} – ${session.endTime})\n\n---\n\n`;
  const shortcuts = (session.shortcuts || []).length
    ? `\n\n## UE5 Kısayollar\n` + session.shortcuts.map((s) => `- \`${s.keys}\`: ${s.desc}`).join('\n')
    : '';
  triggerDownload(new Blob([header + (session.notes || '') + shortcuts], { type: 'text/markdown;charset=utf-8' }), `IBU-BSTK-UE5-Ders-0${session.number}.md`);
  showToast('Ders notları (.md) indirildi.');
}

function downloadIcsCalendar(session) {
  const dtStart = session.date.replace(/-/g, '') + 'T' + session.startTime.replace(':', '') + '00';
  const dtEnd = session.date.replace(/-/g, '') + 'T' + session.endTime.replace(':', '') + '00';
  const activePart = getActiveZoomPart();
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//IBU-BSTK//UE5-101//TR',
    'BEGIN:VEVENT',
    `SUMMARY:İBÜ BSTK UE5 101 - Ders 0${session.number}: ${session.title}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `DESCRIPTION:${session.summary} | Eğitmenler: Tuncay Sevindik & Mehmet Çağlar | Zoom: ${activePart.url}`,
    `LOCATION:${activePart.url}`,
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');
  triggerDownload(new Blob([ics], { type: 'text/calendar;charset=utf-8' }), `IBU-UE5-101-Ders-0${session.number}.ics`);
  showToast('Takvim daveti (.ics) indirildi.');
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderSimpleMarkdown(md) {
  const lines = md.split('\n');
  let html = '';
  let inUl = false;
  let inOl = false;
  const closeLists = () => {
    if (inUl) { html += '</ul>'; inUl = false; }
    if (inOl) { html += '</ol>'; inOl = false; }
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) { closeLists(); continue; }
    if (line.startsWith('### ')) { closeLists(); html += `<h3>${formatInlineMd(line.slice(4))}</h3>`; }
    else if (line.startsWith('## ')) { closeLists(); html += `<h2>${formatInlineMd(line.slice(3))}</h2>`; }
    else if (line.startsWith('> ')) { closeLists(); html += `<blockquote>${formatInlineMd(line.slice(2))}</blockquote>`; }
    else if (line.startsWith('- ')) {
      if (inOl) { html += '</ol>'; inOl = false; }
      if (!inUl) { html += '<ul>'; inUl = true; }
      html += `<li>${formatInlineMd(line.slice(2))}</li>`;
    } else if (/^\d+\.\s/.test(line)) {
      if (inUl) { html += '</ul>'; inUl = false; }
      if (!inOl) { html += '<ol>'; inOl = true; }
      html += `<li>${formatInlineMd(line.replace(/^\d+\.\s/, ''))}</li>`;
    } else { closeLists(); html += `<p>${formatInlineMd(line)}</p>`; }
  }
  closeLists();
  return html;
}

function formatInlineMd(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
}

function getSessionBadge(session, isLive) {
  if (isLive) return '<span class="badge badge-live">● Canlı</span>';
  if (session.replayUrl || session.status === 'recorded') return '<span class="badge badge-recorded">Kayıt Yayında</span>';
  return '<span class="badge badge-upcoming">Planlandı</span>';
}

function formatDateTr(isoDate) {
  if (!isoDate) return '';
  const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${d.getDate()} ${months[d.getMonth()]} ${days[d.getDay()]}`;
}

function extractYouTubeId(url) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

function parseTimeToSeconds(str) {
  const parts = str.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/'/g, '&#39;');
}

let toastTimeout;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.remove('show'), 3200);
}

document.addEventListener('DOMContentLoaded', init);
