/* ==========================================================================
   İBÜ BSTK — Unreal Engine 5 101 Education Portal
   Zero-dependency Vanilla JavaScript
   - Passcode-Protected Instructor Panel (SHA-256)
   - TRT (+03:00) Auto-Advancing Schedule & 60-Min Live Overtime Grace
   - 40-Min Rapid Zoom Link Switcher & Full Live Polling
   - Single + 3-Part Video Replays, Safe URL/Markdown Parser & Conflict-Checked GitHub Publish
   ========================================================================== */

const STORAGE_DATA_KEY = 'ibu_bstk_ue5_101_data_v5';
const STORAGE_BASE_SHA_KEY = 'ibu_bstk_ue5_101_base_sha_v1';
const STORAGE_BASE_HASH_KEY = 'ibu_bstk_ue5_101_base_hash_v1';
const STORAGE_CHECKS_KEY = 'ibu_bstk_ue5_101_checks_v2';
const ADMIN_SESSION_KEY = 'ibu_bstk_ue5_101_admin_auth_v1';
const GITHUB_TOKEN_KEY = 'ibu_bstk_ue5_101_gh_token_v1';
const GITHUB_REPO = 'mehmet-arch/ibu-bstk-ue5-101';
const DEFAULT_PASSWORD_HASH = '85ea6028ecb00b78c63ecf4a19ba9e2777195dc92e41110bad482dd00d737ea5';
const COURSE_TZ_OFFSET = '+03:00'; // Turkey Time (TRT, permanent UTC+3)
const LIVE_OVERTIME_GRACE_MS = 60 * 60 * 1000; // +60 min grace for manual live mode

const state = {
  data: null,
  baseData: null,
  baseRemoteSha: '',
  baseDataHash: '',
  currentView: 'live',
  selectedLessonId: 'session-1',
  lessonSubTab: 'replay',
  selectedReplayPartBySession: {},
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
  lastZoomSignature: '',
  lastDataSignature: '',
  lastScheduleTickKey: ''
};

/* ==========================================================================
   Passcode Authentication (SHA-256 with Pure-JS Fallback) & Git Blob SHA-1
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

async function computeGitBlobSha(rawText) {
  if (!(window.crypto && window.crypto.subtle) || typeof rawText !== 'string') {
    return '';
  }
  try {
    const bodyBytes = new TextEncoder().encode(rawText);
    const headerBytes = new TextEncoder().encode(`blob ${bodyBytes.length}\0`);
    const combined = new Uint8Array(headerBytes.length + bodyBytes.length);
    combined.set(headerBytes, 0);
    combined.set(bodyBytes, headerBytes.length);
    const hashBuffer = await window.crypto.subtle.digest('SHA-1', combined);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

function decodeBase64Utf8(base64Str) {
  const clean = String(base64Str || '').replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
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
   Initialization & Data Sync
   ========================================================================== */
function maybeOpenPostponementModal() {
  const notice = state.data?.course?.postponementNotice;
  const modal = document.getElementById('postponement-modal');
  if (!notice || !notice.enabled || !modal) return;

  // Automatically stop showing after the postponed session ends (if session-7 exists)
  const targetSession = (state.data?.sessions || []).find((s) => s.id === 'session-7');
  if (targetSession) {
    const { end } = getSessionBounds(targetSession);
    if (!Number.isNaN(end) && Date.now() > end) return;
  }

  const dismissKey = `ibu_ue5_postpone_dismissed_${notice.id || 'default'}`;
  try {
    if (sessionStorage.getItem(dismissKey) === '1') return;
  } catch {
    // Ignore storage access errors
  }

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el && value) el.textContent = value;
  };
  setText('postpone-badge', notice.badge);
  setText('postpone-modal-title', notice.title);
  setText('postpone-session-label', notice.sessionLabel);
  setText('postpone-old-date', notice.oldDateText);
  setText('postpone-new-date', notice.newDateText);
  setText('postpone-message', notice.message);

  modal.classList.add('open');
}

function closePostponementModal() {
  const modal = document.getElementById('postponement-modal');
  if (!modal) return;
  modal.classList.remove('open');
  const notice = state.data?.course?.postponementNotice;
  const dismissKey = `ibu_ue5_postpone_dismissed_${notice?.id || 'default'}`;
  try {
    sessionStorage.setItem(dismissKey, '1');
  } catch {
    // Ignore storage access errors
  }
}

async function init() {
  loadStudentChecks();
  await loadCourseData();
  bindGlobalEvents();
  renderAll();
  maybeOpenPostponementModal();
  startCountdownTicker();
  startAutoZoomPolling();
}

async function loadCourseData(forceFresh = false) {
  try {
    const res = await fetch(`course-data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) {
      const rawText = await res.text();
      state.baseData = JSON.parse(rawText);
      state.baseRemoteSha = await computeGitBlobSha(rawText);
      state.baseDataHash = await sha256Hex(JSON.stringify(state.baseData));
    }
  } catch {
    // Fallback if opened via file://
  }

  const saved = !forceFresh ? storageGet(STORAGE_DATA_KEY) : null;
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

  // Only sync remote JSON on startup if instructor has no unsaved local draft
  if (!saved) {
    await syncRemoteLiveZoom(false, true);
  }

  if (state.data.sessions?.length) {
    const configuredId = state.data.liveConfig?.activeSessionId;
    const validActive =
      configuredId === 'auto' || state.data.sessions.some((s) => s.id === configuredId);
    if (!validActive) {
      state.data.liveConfig.activeSessionId = state.data.sessions[0].id;
    }
    const activeSession = getActiveSession();
    state.selectedLessonId = activeSession ? activeSession.id : state.data.sessions[0].id;
    state.adminSessionId = activeSession ? activeSession.id : state.data.sessions[0].id;
  }

  state.lastZoomSignature = getZoomSignature();
  state.lastDataSignature = getFullDataSignature();
  state.lastScheduleTickKey = getScheduleTickKey();
  updateAdminDraftBadge();
}

function storageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function hasUnsavedLocalDraft() {
  return Boolean(storageGet(STORAGE_DATA_KEY));
}

function clearLocalDraftStorage() {
  try {
    localStorage.removeItem(STORAGE_DATA_KEY);
    localStorage.removeItem(STORAGE_BASE_SHA_KEY);
    localStorage.removeItem(STORAGE_BASE_HASH_KEY);
  } catch {
    // ignore storage errors
  }
}

function mergeCoursePayload(payload) {
  if (!payload || typeof payload !== 'object') return false;
  let touched = false;

  if (payload.course && typeof payload.course === 'object') {
    state.data.course = payload.course;
    touched = true;
  }
  if (payload.adminAuth && typeof payload.adminAuth === 'object') {
    state.data.adminAuth = payload.adminAuth;
    touched = true;
  }
  if (Array.isArray(payload.sessions) && payload.sessions.length) {
    state.data.sessions = payload.sessions;
    touched = true;
  }
  if (Array.isArray(payload.assets)) {
    state.data.assets = payload.assets;
    touched = true;
  }

  const nextLive = payload.liveConfig || (payload.zoomParts ? payload : null);
  if (nextLive) {
    if (!state.data.liveConfig) state.data.liveConfig = {};
    if (Array.isArray(nextLive.zoomParts)) state.data.liveConfig.zoomParts = nextLive.zoomParts;
    if (typeof nextLive.activePartIndex === 'number') state.data.liveConfig.activePartIndex = nextLive.activePartIndex;
    if (nextLive.mode) state.data.liveConfig.mode = nextLive.mode;
    if (nextLive.activeSessionId) state.data.liveConfig.activeSessionId = nextLive.activeSessionId;
    if (typeof nextLive.liveNote === 'string') state.data.liveConfig.liveNote = nextLive.liveNote;
    if (typeof nextLive.autoRefreshSeconds === 'number') {
      state.data.liveConfig.autoRefreshSeconds = nextLive.autoRefreshSeconds;
    }
    if (typeof nextLive.remoteLiveJsonUrl === 'string') {
      state.data.liveConfig.remoteLiveJsonUrl = nextLive.remoteLiveJsonUrl;
    }
    touched = true;
  }
  return touched;
}

async function syncRemoteLiveZoom(notifyIfChanged = true, forceOverwrite = false) {
  // Never clobber an instructor's active local edits during background polling
  if (!forceOverwrite && (isAdminAuthenticated() || hasUnsavedLocalDraft())) {
    return false;
  }

  const prevZoomSig = state.lastZoomSignature;
  const prevFullSig = state.lastDataSignature;
  let fetchedAny = false;

  try {
    // 1. Pull full course-data.json so sessions, replays, notes, assets & liveConfig stay synced
    const baseRes = await fetch(`course-data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (baseRes.ok) {
      const rawText = await baseRes.text();
      const basePayload = JSON.parse(rawText);
      if (mergeCoursePayload(basePayload)) {
        state.baseData = structuredClone(basePayload);
        state.baseRemoteSha = await computeGitBlobSha(rawText);
        state.baseDataHash = await sha256Hex(JSON.stringify(basePayload));
        fetchedAny = true;
      }
    }
  } catch {
    // ignore transient network errors
  }

  // 2. If optional external Gist / remoteLiveJsonUrl is configured, overlay its updates on top
  const remoteUrl = sanitizeHttpUrl(state.data?.liveConfig?.remoteLiveJsonUrl || '');
  if (remoteUrl) {
    const targetUrl = `${remoteUrl}${remoteUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    try {
      const res = await fetch(targetUrl, { cache: 'no-store' });
      if (res.ok) {
        const payload = await res.json();
        if (mergeCoursePayload(payload)) {
          fetchedAny = true;
        }
      }
    } catch {
      // ignore remote Gist fetch errors
    }
  }

  if (!fetchedAny) return false;

  // Keep selectedLessonId valid if sessions changed
  if (state.data.sessions?.length) {
    const exists = state.data.sessions.some((s) => s.id === state.selectedLessonId);
    if (!exists) {
      state.selectedLessonId = getActiveSession()?.id || state.data.sessions[0].id;
    }
  }

  const newZoomSig = getZoomSignature();
  const newFullSig = getFullDataSignature();
  state.lastZoomSignature = newZoomSig;
  state.lastDataSignature = newFullSig;

  const zoomChanged = Boolean(prevZoomSig && prevZoomSig !== newZoomSig);
  const fullChanged = Boolean(prevFullSig && prevFullSig !== newFullSig);

  if (notifyIfChanged && (zoomChanged || fullChanged)) {
    renderAll();
    if (zoomChanged) {
      const activePart = getActiveZoomPart();
      showToast(`Canlı ders bilgisi güncellendi: ${activePart.label} (${activePart.timeRange})`);
    } else {
      showToast('Ders kayıtları ve içerikler güncellendi.');
    }
    return true;
  }
  return false;
}

function getZoomSignature() {
  const lc = state.data?.liveConfig;
  if (!lc) return '';
  return JSON.stringify({
    mode: lc.mode,
    activeSessionId: lc.activeSessionId,
    activePartIndex: lc.activePartIndex,
    parts: (lc.zoomParts || []).map((p) => `${p.url}|${p.meetingId}|${p.passcode}`)
  });
}

function getFullDataSignature() {
  if (!state.data) return '';
  return JSON.stringify({
    course: state.data.course,
    liveConfig: state.data.liveConfig,
    sessions: state.data.sessions,
    assets: state.data.assets
  });
}

function startAutoZoomPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  const sec = Number(state.data?.liveConfig?.autoRefreshSeconds || 20);
  state.pollTimer = setInterval(() => {
    if (state.currentView === 'live' || state.currentView === 'lessons') {
      syncRemoteLiveZoom(true);
    }
  }, Math.max(10, sec) * 1000);
}

function saveCourseData() {
  try {
    if (!localStorage.getItem(STORAGE_BASE_SHA_KEY) && state.baseRemoteSha) {
      localStorage.setItem(STORAGE_BASE_SHA_KEY, state.baseRemoteSha);
    }
    if (!localStorage.getItem(STORAGE_BASE_HASH_KEY) && state.baseDataHash) {
      localStorage.setItem(STORAGE_BASE_HASH_KEY, state.baseDataHash);
    }
    localStorage.setItem(STORAGE_DATA_KEY, JSON.stringify(state.data));
  } catch {
    // ignore storage quota errors
  }
  state.lastZoomSignature = getZoomSignature();
  state.lastDataSignature = getFullDataSignature();
  updateAdminDraftBadge();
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
    const activeSession = getActiveSession();
    if (activeSession) state.selectedLessonId = activeSession.id;
    state.lessonSubTab = 'notes';
    switchView('lessons');
  });

  document.getElementById('refresh-zoom-btn').addEventListener('click', async () => {
    const changed = await syncRemoteLiveZoom(true, true);
    if (!changed) showToast('Canlı ders ve içerikler güncel.');
  });

  document.getElementById('toggle-live-preview-btn').addEventListener('click', () => {
    state.livePreviewOverride = !state.livePreviewOverride;
    renderLiveView();
    state.lastScheduleTickKey = getScheduleTickKey();
    showToast(
      state.livePreviewOverride
        ? 'Canlı Zoom ders ekranı önizleme modu açıldı.'
        : 'Önizleme kapatıldı — takvim görünümüne dönüldü.'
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
  document.getElementById('export-json-quick-btn').addEventListener('click', () => {
    flushActiveAdminForm(true);
    exportCourseDataJson();
  });

  document.getElementById('adm-footer-publish-btn')?.addEventListener('click', async () => {
    flushActiveAdminForm(true);
    await publishCourseDataToGitHub('Update course-data.json from Instructor Panel');
  });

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
      flushActiveAdminForm(true);
      state.adminTab = tabBtn.dataset.adminTab;
      document.querySelectorAll('[data-admin-tab]').forEach((t) =>
        t.classList.toggle('active', t.dataset.adminTab === state.adminTab)
      );
      renderAdminBody();
    });
  });

  // Postponement Notice Modal Events
  document.getElementById('close-postpone-btn')?.addEventListener('click', closePostponementModal);
  document.getElementById('confirm-postpone-btn')?.addEventListener('click', closePostponementModal);
  document.getElementById('postponement-modal')?.addEventListener('click', (e) => {
    if (e.target.id === 'postponement-modal') closePostponementModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closePostponementModal();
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
  updateAdminDraftBadge();
  state.lastScheduleTickKey = getScheduleTickKey();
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
   VIEW 1: LIVE CLASS STUDIO (TRT SCHEDULE + ZOOM 40-MINUTE 3-PART SYSTEM)
   ========================================================================== */
function getSessionBounds(session) {
  if (!session?.date || !session?.startTime || !session?.endTime) {
    return { start: NaN, end: NaN };
  }
  const start = new Date(`${session.date}T${session.startTime}:00${COURSE_TZ_OFFSET}`).getTime();
  const end = new Date(`${session.date}T${session.endTime}:00${COURSE_TZ_OFFSET}`).getTime();
  return { start, end };
}

function getAutoActiveSession(nowMs = Date.now(), graceMs = 0) {
  const sessions = state.data?.sessions || [];
  if (!sessions.length) return null;
  const ordered = [...sessions].sort((a, b) => {
    const sa = getSessionBounds(a).start;
    const sb = getSessionBounds(b).start;
    if (Number.isNaN(sa) && Number.isNaN(sb)) return (a.number || 0) - (b.number || 0);
    if (Number.isNaN(sa)) return 1;
    if (Number.isNaN(sb)) return -1;
    return sa - sb;
  });
  return (
    ordered.find((s) => {
      const { end } = getSessionBounds(s);
      return !Number.isNaN(end) && nowMs <= end + graceMs;
    }) || ordered[ordered.length - 1]
  );
}

function isPinnedLiveWithinOvertime(pinned, nowMs = Date.now()) {
  if (!pinned) return false;
  const { end } = getSessionBounds(pinned);
  if (Number.isNaN(end)) return true;
  return nowMs <= end + LIVE_OVERTIME_GRACE_MS;
}

function getActiveSession(nowMs = Date.now()) {
  const sessions = state.data?.sessions || [];
  if (!sessions.length) return null;
  const lc = state.data?.liveConfig || {};
  const pinned = sessions.find((s) => s.id === lc.activeSessionId) || null;

  // Manual live override stays pinned up to +60 min past endTime (e.g. 21:00 TRT), then auto-falls back
  if (lc.mode === 'live') {
    if (pinned) {
      if (isPinnedLiveWithinOvertime(pinned, nowMs)) return pinned;
      return getAutoActiveSession(nowMs);
    }
    // Unpinned (activeSessionId === 'auto'): keep just-ended session active during +60 min overtime
    return getAutoActiveSession(nowMs, LIVE_OVERTIME_GRACE_MS);
  }

  // Scheduled mode: respect pinned session while it hasn't ended; auto-advance once endTime passes
  if (pinned && lc.activeSessionId !== 'auto') {
    const { end } = getSessionBounds(pinned);
    if (Number.isNaN(end) || nowMs <= end) return pinned;
  }

  return getAutoActiveSession(nowMs);
}

function isSessionLiveNow(nowMs = Date.now()) {
  if (state.livePreviewOverride) return true;
  const lc = state.data?.liveConfig || {};
  const session = getActiveSession(nowMs);
  if (!session) return false;

  const pinned = (state.data?.sessions || []).find((s) => s.id === lc.activeSessionId) || null;
  if (lc.mode === 'live') {
    if (pinned) {
      if (pinned.id === session.id && isPinnedLiveWithinOvertime(pinned, nowMs)) return true;
    } else {
      const { start, end } = getSessionBounds(session);
      if (
        !Number.isNaN(start) &&
        !Number.isNaN(end) &&
        nowMs >= start - LIVE_OVERTIME_GRACE_MS &&
        nowMs <= end + LIVE_OVERTIME_GRACE_MS
      ) {
        return true;
      }
    }
  }

  const { start, end } = getSessionBounds(session);
  return !Number.isNaN(start) && !Number.isNaN(end) && nowMs >= start && nowMs <= end;
}

function getDisplayedPartIndex(nowMs = Date.now()) {
  const lc = state.data?.liveConfig || {};
  const parts = lc.zoomParts || [];
  if (!parts.length) return 0;
  const activeSession = getActiveSession(nowMs);
  const isAutoAdvanced = Boolean(
    lc.activeSessionId &&
      lc.activeSessionId !== 'auto' &&
      activeSession &&
      activeSession.id !== lc.activeSessionId
  );
  if (isAutoAdvanced || !isSessionLiveNow(nowMs)) return 0;
  return Math.min(Math.max(0, Number(lc.activePartIndex) || 0), parts.length - 1);
}

function getActiveZoomPart() {
  const parts = state.data?.liveConfig?.zoomParts || [];
  const idx = getDisplayedPartIndex();
  return parts[idx] || { part: 1, label: '1. Parça', timeRange: '18:00 – 18:40', url: '#', meetingId: '', passcode: '' };
}

function getScheduleTickKey(nowMs = Date.now()) {
  const s = getActiveSession(nowMs);
  const { end } = s ? getSessionBounds(s) : { end: NaN };
  const completed = Boolean(s && !Number.isNaN(end) && nowMs > end);
  return `${s?.id || ''}|${isSessionLiveNow(nowMs) ? 1 : 0}|${getDisplayedPartIndex(nowMs)}|${completed ? 1 : 0}`;
}

function renderLiveView() {
  const nowMs = Date.now();
  const session = getActiveSession(nowMs);
  const { liveConfig, course } = state.data;
  const activePart = getActiveZoomPart();
  const activePartHref = sanitizeHttpUrl(activePart.url) || '#';
  const isLive = isSessionLiveNow(nowMs);
  const authed = isAdminAuthenticated();
  const viewport = document.getElementById('live-stage-viewport');

  document.getElementById('toggle-live-preview-btn').textContent = state.livePreviewOverride
    ? 'Önizlemeyi Kapat'
    : 'Canlı Ders Ekranını Önizle';

  const extBtn = document.getElementById('open-external-room-btn');
  extBtn.href = activePartHref;
  extBtn.textContent = `Zoom ${activePart.label} Katıl ↗`;

  if (!session) return;

  const { end: sessionEndMs } = getSessionBounds(session);
  const isCourseCompleted = !isLive && !Number.isNaN(sessionEndMs) && nowMs > sessionEndMs;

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
          <a href="${escapeAttr(activePartHref)}" target="_blank" rel="noopener noreferrer" class="btn btn-live">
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
          <span class="badge ${isCourseCompleted ? 'badge-muted' : 'badge-upcoming'}">${isCourseCompleted ? 'Eğitim Tamamlandı' : 'Sıradaki Zoom Dersi'}</span>
          <span class="viewport-tag">UE 5.5 · ${formatDateTr(session.date)} · ${session.startTime} – ${session.endTime}</span>
        </div>

        <div class="stage-bottom">
          <div>
            <div class="stage-session-label">Oturum 0${session.number} / 0${state.data.sessions.length} · ${session.durationHours} Saat (${Number(session.durationHours) <= 1 ? '2 Zoom Parçası · 40 dk sınır' : '3 × 40 Dk Zoom Parçası'})</div>
            <h2 class="stage-title">${escapeHtml(session.title)}</h2>
          </div>

          <div class="countdown-row">
            ${
              isCourseCompleted
                ? `<div style="font-size: 13.5px; color: var(--text-secondary); max-width: 440px;">
                    Tüm canlı oturumlar tamamlandı. Ders tekrarları ve yazılı notlara Tekrarlar &amp; Notlar sekmesinden ulaşabilirsiniz.
                  </div>
                  <div class="stage-actions">
                    <button type="button" class="btn btn-primary" id="stage-open-replays-btn">Ders Tekrarlarını Aç</button>
                    <button type="button" class="btn btn-secondary" id="stage-prep-assets-btn">Assetler &amp; Kurulum</button>
                  </div>`
                : `<div class="countdown-grid" id="live-countdown-grid">
                    <div class="cd-unit"><span class="cd-value" id="cd-days">--</span><span class="cd-label">Gün</span></div>
                    <div class="cd-unit"><span class="cd-value" id="cd-hours">--</span><span class="cd-label">Saat</span></div>
                    <div class="cd-unit"><span class="cd-value" id="cd-mins">--</span><span class="cd-label">Dakika</span></div>
                    <div class="cd-unit"><span class="cd-value" id="cd-secs">--</span><span class="cd-label">Saniye</span></div>
                  </div>
                  <div class="stage-actions">
                    <button type="button" class="btn btn-primary" id="stage-join-now-btn">Zoom Ekranını Aç</button>
                    <button type="button" class="btn btn-secondary" id="stage-prep-assets-btn">Ders Öncesi Kurulum</button>
                  </div>`
            }
          </div>
        </div>
      </div>
    `;

    document.getElementById('stage-join-now-btn')?.addEventListener('click', () => {
      state.livePreviewOverride = true;
      renderLiveView();
      state.lastScheduleTickKey = getScheduleTickKey();
    });

    document.getElementById('stage-open-replays-btn')?.addEventListener('click', () => {
      state.selectedLessonId = session.id;
      state.lessonSubTab = 'replay';
      switchView('lessons');
    });

    document.getElementById('stage-prep-assets-btn')?.addEventListener('click', () => switchView('assets'));
    if (!isCourseCompleted) {
      updateCountdownValues();
    }
  }

  // Render 3-Part 40-Min Zoom Strip
  const parts = liveConfig.zoomParts || [];
  const activeIdx = getDisplayedPartIndex(nowMs);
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
          const partHref = sanitizeHttpUrl(p.url) || '#';
          return `
            <div class="zoom-part-card ${isAct ? 'is-active' : ''}">
              <div class="zoom-part-top">
                <strong style="font-size: 13px;">${escapeHtml(p.label)}</strong>
                <span class="badge ${isAct ? 'badge-live' : 'badge-muted'}">${isAct ? 'Aktif' : 'Sıradaki'}</span>
              </div>
              <div class="zoom-part-time">${escapeHtml(p.timeRange)} (${p.durationMin || 40} dk)</div>
              <div class="zoom-part-id">ID: ${escapeHtml(p.meetingId || 'Henüz girilmedi')}</div>
              <div class="zoom-part-actions">
                <a href="${escapeAttr(partHref)}" target="_blank" rel="noopener noreferrer" class="btn ${isAct ? 'btn-primary' : 'btn-secondary'} btn-sm" style="flex: 1;">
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
        .map((a) => {
          const safeHref = sanitizeHttpUrl(a.url) || '#';
          const isPlaceholder = safeHref === '#';
          return `
        <div class="quick-asset-row">
          <div>
            <div class="quick-asset-name">${escapeHtml(a.title)}</div>
            <div class="quick-asset-meta">${escapeHtml(a.version)} · ${escapeHtml(a.size)}</div>
          </div>
          <a href="${escapeAttr(safeHref)}" ${isPlaceholder ? 'data-placeholder-link="true"' : 'target="_blank" rel="noopener noreferrer"'} class="btn btn-secondary btn-sm">İndir</a>
        </div>
      `;
        })
        .join('')
    : '<p style="font-size: 13px; color: var(--text-muted); margin: 0;">Bu oturum için ek dosya yok.</p>';

  document.getElementById('live-quick-assets').querySelectorAll('[data-placeholder-link="true"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('Bu dosya ders öncesinde eğitmenler tarafından paylaşılacaktır.');
    });
  });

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
  state.lastScheduleTickKey = getScheduleTickKey();
  state.countdownTimer = setInterval(() => {
    if (!state.data) return;
    const nextKey = getScheduleTickKey();
    if (nextKey !== state.lastScheduleTickKey) {
      state.lastScheduleTickKey = nextKey;
      renderAll();
      return;
    }
    updateCountdownValues();
  }, 1000);
}

function updateCountdownValues() {
  const daysEl = document.getElementById('cd-days');
  if (!daysEl) return;
  const session = getActiveSession();
  if (!session) return;
  const { start } = getSessionBounds(session);
  const diff = Number.isNaN(start) ? 0 : Math.max(0, start - Date.now());
  daysEl.textContent = String(Math.floor(diff / 86400000)).padStart(2, '0');
  document.getElementById('cd-hours').textContent = String(Math.floor((diff / 3600000) % 24)).padStart(2, '0');
  document.getElementById('cd-mins').textContent = String(Math.floor((diff / 60000) % 60)).padStart(2, '0');
  document.getElementById('cd-secs').textContent = String(Math.floor((diff / 1000) % 60)).padStart(2, '0');
}

/* ==========================================================================
   VIEW 2: CURRICULUM, REPLAYS (3-PART VIDEO FIRST + OPTIONAL MERGED) & NOTES
   ========================================================================== */
const DEFAULT_REPLAY_TIME_RANGES = ['18:00 – 18:40', '18:45 – 19:25', '19:30 – 20:00'];

function getDefaultReplayPartTitle(session, idx) {
  const ch = Array.isArray(session?.chapters) ? session.chapters[idx] : null;
  if (ch?.title) {
    const raw = String(ch.title).trim();
    const prefix = `${idx + 1}. Parça:`;
    if (raw.startsWith(prefix)) return raw.slice(prefix.length).trim();
    return raw;
  }
  return `${idx + 1}. Parça Kaydı`;
}

function getSessionReplayPartSlots(session) {
  const rawParts = Array.isArray(session?.replayParts) ? session.replayParts : [];
  return [0, 1, 2].map((idx) => {
    const src = rawParts[idx] || {};
    return {
      part: idx + 1,
      label: String(src.label || `${idx + 1}. Parça`).trim() || `${idx + 1}. Parça`,
      timeRange: String(src.timeRange || DEFAULT_REPLAY_TIME_RANGES[idx]).trim(),
      title: String(src.title ?? '').trim() || getDefaultReplayPartTitle(session, idx),
      url: String(src.url || '').trim()
    };
  });
}

function getSessionReplayStats(session) {
  const slots = getSessionReplayPartSlots(session);
  const uploadedParts = slots.filter((p) => p.url.length > 0).length;
  const hasMerged = String(session?.replayUrl || '').trim().length > 0;
  return { slots, uploadedParts, totalParts: 3, hasMerged };
}

function getSessionReplaySources(session) {
  const { slots, hasMerged } = getSessionReplayStats(session);
  const sources = slots.map((p) => ({
    key: `part-${p.part}`,
    part: p.part,
    label: p.label,
    timeRange: p.timeRange,
    title: p.title,
    rawUrl: p.url,
    isMerged: false
  }));
  if (hasMerged) {
    sources.push({
      key: 'merged',
      part: 0,
      label: 'Tam Kayıt',
      timeRange: `${session?.startTime || '18:00'} – ${session?.endTime || '20:00'}`,
      title: 'Birleştirilmiş Tek Video Kaydı',
      rawUrl: String(session.replayUrl).trim(),
      isMerged: true
    });
  }
  return sources;
}

function hasSessionReplay(session) {
  const stats = getSessionReplayStats(session);
  return stats.uploadedParts > 0 || stats.hasMerged;
}

function renderLessonsView() {
  const rail = document.getElementById('lesson-selector-rail');
  const detail = document.getElementById('lesson-detail-container');
  const sessions = state.data.sessions;
  if (!sessions.length) return;

  const active = sessions.find((s) => s.id === state.selectedLessonId) || sessions[0];
  state.selectedLessonId = active.id;

  const activeScheduleId = getActiveSession()?.id || '';
  const liveNow = isSessionLiveNow();

  rail.innerHTML = sessions
    .map((s) => {
      const isSelected = s.id === active.id;
      const isLive = s.id === activeScheduleId && liveNow;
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

  const isLive = active.id === activeScheduleId && liveNow;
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

  detail.querySelectorAll('[data-replay-part-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedReplayPartBySession[active.id] = Number(btn.dataset.replayPartIdx) || 0;
      renderLessonsView();
    });
  });

  document.getElementById('download-notes-md-btn')?.addEventListener('click', () => downloadMarkdownNotes(active));
  document.getElementById('open-admin-for-replay-btn')?.addEventListener('click', (e) => {
    const focusPart = e.currentTarget?.dataset?.focusPart || '1';
    state.adminSessionId = active.id;
    requestAdminAccess('sessions');
    setTimeout(() => {
      document.getElementById(`adm-ses-replay-p${focusPart}`)?.focus();
    }, 60);
  });

  detail.querySelectorAll('[data-chapter-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const sec = parseTimeToSeconds(btn.dataset.chapterTime);
      if (sec === null) {
        showToast(`Geçersiz zaman damgası: ${btn.dataset.chapterTime}`);
        return;
      }
      const iframe = document.getElementById('replay-yt-iframe');
      const video = document.getElementById('replay-html5-video');
      if (iframe && iframe.dataset.ytId) {
        iframe.src = `https://www.youtube.com/embed/${iframe.dataset.ytId}?start=${sec}&autoplay=1&rel=0`;
        showToast(`Bölüme atlandı: ${btn.dataset.chapterTime}`);
      } else if (video) {
        video.currentTime = sec;
        video.play().catch(() => {});
        showToast(`Bölüme atlandı: ${btn.dataset.chapterTime}`);
      } else {
        showToast(`Zaman damgası: ${btn.dataset.chapterTime} (oynatıcıda manuel ilerletin)`);
      }
    });
  });

  detail.querySelectorAll('[data-check-asset]').forEach((cb) => {
    cb.addEventListener('change', () => {
      state.checkedAssets[cb.dataset.checkAsset] = cb.checked;
      saveStudentChecks();
      renderPreflightProgress();
      cb.closest('.asset-card')?.classList.toggle('is-done', cb.checked);
    });
  });

  detail.querySelectorAll('[data-placeholder-link="true"]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      showToast('Bu dosya ders öncesinde eğitmenler tarafından paylaşılacaktır.');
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

function resolveReplaySource(rawUrl) {
  const cleanUrl = sanitizeHttpUrl(rawUrl);
  if (!cleanUrl) {
    return { type: 'invalid', openUrl: '', embedUrl: '' };
  }

  let u;
  try {
    u = new URL(cleanUrl);
  } catch {
    return { type: 'invalid', openUrl: '', embedUrl: '' };
  }

  const host = u.hostname.toLowerCase();
  const path = u.pathname;

  // 1. Zoom Cloud Recording (Zoom blocks iframe embedding via X-Frame-Options/CSP)
  if (/(^|\.)zoom\.us$/i.test(host) && /\/rec\//i.test(path)) {
    return {
      type: 'external',
      provider: 'Zoom Bulut Kaydı',
      message: 'Zoom bulut kayıtları güvenlik kısıtlamaları nedeniyle gömülü oynatıcıda açılamaz. Aşağıdaki butonla doğrudan Zoom üzerinde izleyebilirsiniz.',
      openUrl: cleanUrl
    };
  }

  // 2. YouTube (watch?v=, ?si=&v=, ?list=&v=, youtu.be/, /shorts/, /live/, /embed/, studio.youtube.com/video/, /playlist?list=)
  const ytId = extractYouTubeId(cleanUrl);
  if (ytId) {
    return {
      type: 'youtube',
      ytId,
      embedUrl: `https://www.youtube.com/embed/${encodeURIComponent(ytId)}?rel=0`,
      openUrl: cleanUrl
    };
  }

  if (/(^|\.)youtube\.com$/i.test(host)) {
    const listId = u.searchParams.get('list');
    if (listId && (/^\/playlist\/?$/i.test(path) || /^\/embed\/videoseries\/?$/i.test(path))) {
      return {
        type: 'iframe',
        embedUrl: `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0`,
        openUrl: cleanUrl
      };
    }
  }

  // 3. Direct MP4 / WebM (query-param & case safe via pathname)
  if (/\.(mp4|webm)$/i.test(path)) {
    return {
      type: 'video',
      embedUrl: cleanUrl,
      openUrl: cleanUrl
    };
  }

  // 4. Google Drive (/file/d/ID, /file/d/ID?usp=sharing, /open?id=, /uc?id=, folders -> external card)
  if (/(^|\.)drive\.google\.com$/i.test(host)) {
    if (/\/drive\/(?:u\/\d+\/)?folders\//i.test(path)) {
      return {
        type: 'external',
        provider: 'Google Drive Klasörü',
        message: 'Google Drive klasör bağlantısı gömülü video olarak oynatılamaz. Videolara erişmek için klasörü yeni sekmede açın.',
        openUrl: cleanUrl
      };
    }
    const fileMatch = path.match(/\/file\/d\/([^/?#]+)/);
    const idParam = /^\/(?:open|uc)\/?$/i.test(path) ? u.searchParams.get('id') : '';
    const driveId = (fileMatch && fileMatch[1]) || idParam;
    if (driveId) {
      return {
        type: 'iframe',
        embedUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`,
        openUrl: cleanUrl
      };
    }
  }

  // 5. Vimeo (preserves unlisted privacy hash /VIDEO_ID/HASH or ?h=HASH)
  if (/(^|\.)vimeo\.com$/i.test(host)) {
    if (host === 'player.vimeo.com') {
      return { type: 'iframe', embedUrl: cleanUrl, openUrl: cleanUrl };
    }
    const vmMatch = path.match(/\/(?:video\/|manage\/videos\/)?(\d+)(?:\/([a-zA-Z0-9]+))?/);
    if (vmMatch) {
      const videoId = vmMatch[1];
      const hash = vmMatch[2] || u.searchParams.get('h') || '';
      const embedUrl = `https://player.vimeo.com/video/${videoId}${hash ? `?h=${encodeURIComponent(hash)}` : ''}`;
      return { type: 'iframe', embedUrl, openUrl: cleanUrl };
    }
  }

  // 6. Generic valid https?:// embed fallback
  return {
    type: 'iframe',
    embedUrl: cleanUrl,
    openUrl: cleanUrl
  };
}

function buildReplayPlayerHtml(session) {
  const sources = getSessionReplaySources(session);
  const { uploadedParts, hasMerged } = getSessionReplayStats(session);
  const authed = isAdminAuthenticated();

  // Pick saved part, or auto-pick first available uploaded video (default 0 -> 1. Parça)
  let activeIdx = state.selectedReplayPartBySession[session.id];
  if (typeof activeIdx !== 'number' || activeIdx < 0 || activeIdx >= sources.length) {
    const firstReadyIdx = sources.findIndex((s) => s.rawUrl.length > 0);
    activeIdx = firstReadyIdx !== -1 ? firstReadyIdx : 0;
  }
  state.selectedReplayPartBySession[session.id] = activeIdx;
  const activeSource = sources[activeIdx];

  const headerBadgeText = hasMerged && uploadedParts === 0
    ? 'Tek Birleştirilmiş Kayıt Hazır'
    : `${uploadedParts} / 3 Video Parçası Yayında`;

  const partCards = sources.filter((s) => !s.isMerged);
  const mergedSourceIdx = sources.findIndex((s) => s.isMerged);

  const partsSectionHtml = `
    <div class="replay-parts-header">
      <span class="replay-parts-header-title">Ders Kaydı Parçaları (3 × 40 Dk)</span>
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span class="badge ${uploadedParts === 3 || hasMerged ? 'badge-recorded' : uploadedParts > 0 ? 'badge-upcoming' : 'badge-muted'}">
          ${headerBadgeText}
        </span>
        ${
          mergedSourceIdx !== -1
            ? `<button type="button" class="replay-part-btn ${activeIdx === mergedSourceIdx ? 'is-active' : ''}" data-replay-part-idx="${mergedSourceIdx}">Tam Kayıt (Tek Video)</button>`
            : ''
        }
      </div>
    </div>
    <div class="replay-parts-cards" role="tablist" aria-label="Ders kaydı 3 parça seçimi">
      ${partCards
        .map((src, idx) => {
          const isReady = src.rawUrl.length > 0;
          const isActive = idx === activeIdx;
          return `
            <button type="button" class="replay-part-card ${isActive ? 'is-active' : ''} ${isReady ? '' : 'is-empty'}" data-replay-part-idx="${idx}" role="tab" aria-selected="${isActive}">
              <div class="replay-part-card-top">
                <span class="replay-part-card-label">${escapeHtml(src.label)}</span>
                <span class="badge ${isReady ? 'badge-recorded' : 'badge-muted'}">${isReady ? 'Hazır' : 'Bekleniyor'}</span>
              </div>
              <span class="replay-part-card-time">${escapeHtml(src.timeRange)}</span>
              <span class="replay-part-card-title">${escapeHtml(src.title)}</span>
            </button>
          `;
        })
        .join('')}
    </div>
  `;

  const prevIdx = activeIdx > 0 ? activeIdx - 1 : -1;
  const nextIdx = activeIdx < sources.length - 1 ? activeIdx + 1 : -1;
  const partNavHtml = `
    <div class="replay-part-nav">
      <span style="font-size: 12.5px; color: var(--text-secondary);">
        Şu an seçili: <strong style="color: var(--text-primary);">${escapeHtml(activeSource.label)}</strong> · ${escapeHtml(activeSource.title)}
      </span>
      <div class="replay-part-nav-btns">
        ${prevIdx !== -1 ? `<button type="button" class="btn btn-ghost btn-sm" data-replay-part-idx="${prevIdx}">← ${escapeHtml(sources[prevIdx].label)}</button>` : ''}
        ${nextIdx !== -1 ? `<button type="button" class="btn btn-secondary btn-sm" data-replay-part-idx="${nextIdx}">${escapeHtml(sources[nextIdx].label)} →</button>` : ''}
      </div>
    </div>
  `;

  if (!activeSource.rawUrl) {
    const { end } = getSessionBounds(session);
    const isPast = !Number.isNaN(end) && Date.now() > end;
    const targetPartNum = activeSource.part || 1;
    return `
      ${partsSectionHtml}
      <div class="replay-player">
        <div class="replay-empty">
          <span class="badge ${isPast ? 'badge-muted' : 'badge-upcoming'}" style="margin-bottom: 12px;">
            ${escapeHtml(activeSource.label)} · ${isPast ? 'Yüklenmeyi Bekliyor' : 'Planlandı'}
          </span>
          <h4>${escapeHtml(activeSource.label)} Kaydı Henüz Eklenmedi</h4>
          <p>${formatDateTr(session.date)} (${escapeHtml(activeSource.timeRange)}) bölümünün video kaydı yüklendiğinde doğrudan burada izlenebilir olacak.</p>
          ${authed ? `<button type="button" class="btn btn-primary btn-sm" id="open-admin-for-replay-btn" data-focus-part="${targetPartNum}">Eğitmen: ${escapeHtml(activeSource.label)} Videosunu Ekle</button>` : ''}
        </div>
      </div>
      ${partNavHtml}
    `;
  }

  const resolved = resolveReplaySource(activeSource.rawUrl);

  if (resolved.type === 'invalid') {
    const targetPartNum = activeSource.part || 1;
    return `
      ${partsSectionHtml}
      <div class="replay-player">
        <div class="replay-external-card">
          <span class="badge badge-muted">Geçersiz Video Bağlantısı</span>
          <h4>${escapeHtml(activeSource.label)} için geçerli bir https:// bağlantısı bulunamadı</h4>
          <p>Eğitmen panelinden geçerli bir YouTube, Google Drive, Vimeo veya MP4 bağlantısı (https://...) girin.</p>
          ${authed ? `<button type="button" class="btn btn-secondary btn-sm" id="open-admin-for-replay-btn" data-focus-part="${targetPartNum}">Eğitmen: Bağlantıyı Düzenle</button>` : ''}
        </div>
      </div>
      ${partNavHtml}
    `;
  }

  if (resolved.type === 'external') {
    return `
      ${partsSectionHtml}
      <div class="replay-player">
        <div class="replay-external-card">
          <span class="badge badge-cyan">${escapeHtml(resolved.provider)}</span>
          <h4>${escapeHtml(session.title)} — ${escapeHtml(activeSource.label)}</h4>
          <p>${escapeHtml(resolved.message)}</p>
          <a href="${escapeAttr(resolved.openUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary">
            ${escapeHtml(activeSource.label)} Videosunu Yeni Sekmede Aç ↗
          </a>
        </div>
      </div>
      ${partNavHtml}
    `;
  }

  let mediaHtml = '';
  if (resolved.type === 'youtube') {
    mediaHtml = `
      <div class="replay-player">
        <iframe id="replay-yt-iframe" data-yt-id="${escapeAttr(resolved.ytId)}"
          src="${escapeAttr(resolved.embedUrl)}"
          title="${escapeAttr(session.title)} — ${escapeAttr(activeSource.label)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen></iframe>
      </div>
    `;
  } else if (resolved.type === 'video') {
    mediaHtml = `
      <div class="replay-player">
        <video id="replay-html5-video" controls preload="metadata" src="${escapeAttr(resolved.embedUrl)}"></video>
      </div>
    `;
  } else {
    mediaHtml = `
      <div class="replay-player">
        <iframe src="${escapeAttr(resolved.embedUrl)}"
          title="${escapeAttr(session.title)} — ${escapeAttr(activeSource.label)}"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          referrerpolicy="strict-origin-when-cross-origin"
          allowfullscreen></iframe>
      </div>
    `;
  }

  const fallbackBarHtml = `
    <div class="replay-fallback-bar">
      <span>Oynatıcı açılmazsa veya doğrudan platformda izlemek isterseniz:</span>
      <a href="${escapeAttr(resolved.openUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary btn-sm replay-open-ext-btn">
        ${escapeHtml(activeSource.label)} Yeni Sekmede Aç ↗
      </a>
    </div>
  `;

  return `${partsSectionHtml}${mediaHtml}${partNavHtml}${fallbackBarHtml}`;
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
  const safeHref = sanitizeHttpUrl(a.url) || '#';
  const isPlaceholder = !a.url || String(a.url).startsWith('#') || safeHref === '#';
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
        <a href="${escapeAttr(isPlaceholder ? '#' : safeHref)}" ${isPlaceholder ? 'data-placeholder-link="true"' : 'target="_blank" rel="noopener noreferrer"'}
          class="btn ${a.required ? 'btn-primary' : 'btn-secondary'} btn-sm">
          ${escapeHtml(a.buttonLabel || 'İndir')} ↗
        </a>
      </div>
    </div>
  `;
}

/* ==========================================================================
   INSTRUCTOR ADMIN PANEL (PASSCODE-GATED + CONFLICT-SAFE GITHUB PUBLISH)
   ========================================================================== */
function updateAdminDraftBadge() {
  const badge = document.getElementById('adm-draft-badge');
  const hasDraft = hasUnsavedLocalDraft();
  if (badge) {
    badge.classList.remove('has-draft', 'is-synced');
    badge.classList.add(hasDraft ? 'has-draft' : 'is-synced');
    badge.textContent = hasDraft ? '● Yayınlanmamış Yerel Taslak' : '✓ Canlı Siteyle Senkron';
  }
  const footerPubBtn = document.getElementById('adm-footer-publish-btn');
  if (footerPubBtn) {
    const hasToken = Boolean(getSavedGitHubToken());
    footerPubBtn.textContent = hasToken ? "GitHub'a Canlı Yayınla" : 'GitHub Yayınını Ayarla';
  }
}

function openAdminModal() {
  if (!isAdminAuthenticated()) {
    requestAdminAccess(state.adminTab || 'zoom');
    return;
  }
  document.getElementById('admin-modal').classList.add('open');
  document.querySelectorAll('[data-admin-tab]').forEach((t) =>
    t.classList.toggle('active', t.dataset.adminTab === state.adminTab)
  );
  updateAdminDraftBadge();
  renderAdminBody();
}

function closeAdminModal() {
  const modal = document.getElementById('admin-modal');
  if (modal.classList.contains('open')) {
    flushActiveAdminForm(true);
  }
  modal.classList.remove('open');
}

function describeReplayUrlStatus(rawUrl) {
  const val = String(rawUrl || '').trim();
  if (!val) return { text: 'Bekleniyor', cls: 'badge-muted' };
  const resolved = resolveReplaySource(val);
  if (resolved.type === 'invalid') return { text: 'Geçersiz Link ✕', cls: 'badge-live' };
  if (resolved.type === 'youtube') return { text: 'YouTube ✓', cls: 'badge-recorded' };
  if (resolved.type === 'video') return { text: 'MP4 / WebM ✓', cls: 'badge-recorded' };
  if (resolved.type === 'external') return { text: `${resolved.provider} ↗`, cls: 'badge-cyan' };
  if (/drive\.google\.com/i.test(resolved.embedUrl)) return { text: 'Google Drive ✓', cls: 'badge-recorded' };
  if (/vimeo\.com/i.test(resolved.embedUrl)) return { text: 'Vimeo ✓', cls: 'badge-recorded' };
  return { text: 'Video Linki ✓', cls: 'badge-recorded' };
}

function buildReplayPartsFromAdminInputs(session) {
  const existing = getSessionReplayPartSlots(session);
  return [0, 1, 2].map((idx) => {
    const titleEl = document.getElementById(`adm-ses-replay-t${idx + 1}`);
    const urlEl = document.getElementById(`adm-ses-replay-p${idx + 1}`);
    return {
      part: idx + 1,
      label: existing[idx].label,
      timeRange: existing[idx].timeRange,
      title: (titleEl ? titleEl.value.trim() : existing[idx].title) || existing[idx].title,
      url: urlEl ? urlEl.value.trim() : existing[idx].url
    };
  });
}

function flushActiveAdminForm(silent = true) {
  if (!state.data) return false;
  const modal = document.getElementById('admin-modal');
  if (!modal || !modal.classList.contains('open')) return false;

  if (state.adminTab === 'zoom') {
    const partSel = document.getElementById('qz-part');
    const modeSel = document.getElementById('qz-mode');
    const sessSel = document.getElementById('adm-active-session');
    const remoteInput = document.getElementById('adm-remote-json');
    const annInput = document.getElementById('adm-announcement');
    const urlInput = document.getElementById('qz-url');
    const idInput = document.getElementById('qz-id');
    const pwdInput = document.getElementById('qz-pwd');
    if (!partSel || !modeSel || !sessSel || !urlInput) return false;

    const lc = state.data.liveConfig;
    const parts = lc.zoomParts || [];
    const idx = Number(partSel.value);
    const nextMode = modeSel.value;
    const nextSessId = sessSel.value;
    const nextRemote = remoteInput ? remoteInput.value.trim() : lc.remoteLiveJsonUrl || '';
    const nextAnn = annInput ? annInput.value.trim() : state.data.course.announcement || '';
    const nextUrl = urlInput.value.trim();
    const nextId = idInput ? idInput.value.trim() : '';
    const nextPwd = pwdInput ? pwdInput.value.trim() : '';
    const curPart = parts[idx];

    const changed =
      lc.activePartIndex !== idx ||
      lc.mode !== nextMode ||
      lc.activeSessionId !== nextSessId ||
      (lc.remoteLiveJsonUrl || '') !== nextRemote ||
      (state.data.course.announcement || '') !== nextAnn ||
      (curPart &&
        ((curPart.url || '') !== nextUrl ||
          (curPart.meetingId || '') !== nextId ||
          (curPart.passcode || '') !== nextPwd));

    if (!changed) return false;

    lc.activePartIndex = idx;
    lc.mode = nextMode;
    lc.activeSessionId = nextSessId;
    lc.remoteLiveJsonUrl = nextRemote;
    state.data.course.announcement = nextAnn;
    if (curPart) {
      curPart.url = nextUrl;
      curPart.meetingId = nextId;
      curPart.passcode = nextPwd;
    }
    saveCourseData();
    renderAll();
    if (!silent) showToast('Zoom ayarları taslağa kaydedildi.');
    return true;
  }

  if (state.adminTab === 'sessions') {
    const titleEl = document.getElementById('adm-sess-title');
    if (!titleEl) return false;
    const current = state.data.sessions.find((s) => s.id === state.adminSessionId);
    if (!current) return false;

    const nextTitle = titleEl.value.trim() || current.title;
    const nextSummary = document.getElementById('adm-sess-summary')?.value.trim() ?? current.summary;
    const nextDate = document.getElementById('adm-sess-date')?.value || current.date;
    const nextHours = Number(document.getElementById('adm-sess-hours')?.value) || 2;
    const nextStart = document.getElementById('adm-sess-start')?.value || current.startTime;
    const nextEnd = document.getElementById('adm-sess-end')?.value || current.endTime;
    const nextAgenda = parseTextToPairs(document.getElementById('adm-sess-agenda')?.value, 'time', 'topic');
    const nextChapters = parseTextToPairs(document.getElementById('adm-sess-chapters')?.value, 'time', 'title');
    const nextShortcuts = parseTextToPairs(document.getElementById('adm-sess-shortcuts')?.value, 'keys', 'desc');
    const nextReplay = document.getElementById('adm-sess-replay')?.value.trim() ?? '';
    const nextReplayParts = buildReplayPartsFromAdminInputs(current);
    const nextNotes = document.getElementById('adm-sess-notes')?.value ?? current.notes;

    const curReplayPartsNorm = getSessionReplayPartSlots(current);

    const changed =
      current.title !== nextTitle ||
      (current.summary || '') !== nextSummary ||
      current.date !== nextDate ||
      Number(current.durationHours || 2) !== nextHours ||
      current.startTime !== nextStart ||
      current.endTime !== nextEnd ||
      (current.replayUrl || '') !== nextReplay ||
      JSON.stringify(curReplayPartsNorm) !== JSON.stringify(nextReplayParts) ||
      JSON.stringify(current.agenda || []) !== JSON.stringify(nextAgenda) ||
      JSON.stringify(current.chapters || []) !== JSON.stringify(nextChapters) ||
      JSON.stringify(current.shortcuts || []) !== JSON.stringify(nextShortcuts) ||
      (current.notes || '') !== nextNotes;

    if (!changed) return false;

    current.title = nextTitle;
    current.summary = nextSummary;
    current.date = nextDate;
    current.durationHours = nextHours;
    current.startTime = nextStart;
    current.endTime = nextEnd;
    current.agenda = nextAgenda;
    current.chapters = nextChapters;
    current.shortcuts = nextShortcuts;
    current.replayUrl = nextReplay;
    current.replayParts = nextReplayParts;
    current.status = hasSessionReplay(current) ? 'recorded' : 'upcoming';
    current.notes = nextNotes;

    saveCourseData();
    renderAll();
    if (!silent) showToast(`Oturum 0${current.number} taslağa kaydedildi.`);
    return true;
  }

  if (state.adminTab === 'publish') {
    const tokenEl = document.getElementById('adm-gh-token');
    if (tokenEl) {
      const t = tokenEl.value.trim();
      if (t && t !== getSavedGitHubToken()) {
        localStorage.setItem(GITHUB_TOKEN_KEY, t);
        updateAdminDraftBadge();
      }
    }
  }

  return false;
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
  flushActiveAdminForm(true);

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

    // SHA / content conflict check against the version this local draft started from
    let remoteDataHash = '';
    if (currentFile.content) {
      try {
        const remoteText = decodeBase64Utf8(currentFile.content);
        remoteDataHash = await sha256Hex(JSON.stringify(JSON.parse(remoteText)));
      } catch {
        // fallback to raw SHA comparison below
      }
    }

    const expectedSha = storageGet(STORAGE_BASE_SHA_KEY) || state.baseRemoteSha || '';
    const expectedHash = storageGet(STORAGE_BASE_HASH_KEY) || state.baseDataHash || '';
    const hashChanged = Boolean(expectedHash && remoteDataHash && expectedHash !== remoteDataHash);
    const shaChangedFallback = Boolean(!remoteDataHash && expectedSha && currentFile.sha && expectedSha !== currentFile.sha);

    if (hashChanged || shaChangedFallback) {
      const proceed = window.confirm(
        'Uyarı: GitHub üzerindeki course-data.json dosyası, siz düzenlemeye başladıktan sonra başka bir cihazdan veya GitHub üzerinden değiştirilmiş.\n\n' +
          'Devam ederseniz uzaktaki değişikliklerin üzerine yazılacaktır. Yine de yayınlamak istiyor musunuz?'
      );
      if (!proceed) {
        showToast('Yayınlama iptal edildi — uzaktaki değişiklikler korundu.');
        return false;
      }
    }

    const jsonText = JSON.stringify(state.data, null, 2) + '\n';
    const utf8Bytes = new TextEncoder().encode(jsonText);
    let binary = '';
    utf8Bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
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

    const putBody = await putRes.json().catch(() => ({}));
    clearLocalDraftStorage();
    state.baseData = structuredClone(state.data);
    state.baseRemoteSha = putBody.content?.sha || (await computeGitBlobSha(jsonText));
    state.baseDataHash = await sha256Hex(JSON.stringify(state.data));
    state.lastZoomSignature = getZoomSignature();
    state.lastDataSignature = getFullDataSignature();
    updateAdminDraftBadge();
    renderAll();
    showToast("GitHub'a yayınlandı! Canlı site ~30-60 saniye içinde tüm öğrencilerde güncellenecek.");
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
  updateAdminDraftBadge();

  if (state.adminTab === 'zoom') {
    const { liveConfig, sessions, course } = state.data;
    const parts = liveConfig.zoomParts || [];
    const activeIdx = liveConfig.activePartIndex || 0;
    const hasToken = Boolean(getSavedGitHubToken());

    body.innerHTML = `
      <div class="help-note">
        <strong>40 Dakika Hızlı Geçiş Modu:</strong> Yeni bir Zoom linki yapıştırdığınızda Toplantı ID otomatik ayrıştırılır. Değişiklikleri kaydettikten sonra alttaki <strong>GitHub'a Canlı Yayınla</strong> butonuyla tek tıkla tüm öğrencilere açabilirsiniz.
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
              <option value="live" ${liveConfig.mode === 'live' ? 'selected' : ''}>Canlı Yayında (Zoom Ekranını Göster — +60 dk uzatma)</option>
              <option value="scheduled" ${liveConfig.mode === 'scheduled' ? 'selected' : ''}>Planlandı (Otomatik Takvim &amp; Geri Sayım)</option>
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
            ${hasToken ? "GitHub'a Canlı Yayınla" : 'GitHub Direkt Yayın Ayarla'}
          </button>
        </div>
      </div>

      <div class="form-grid">
        <div class="form-field">
          <label for="adm-active-session">Aktif / Sıradaki Oturum</label>
          <select class="input-control" id="adm-active-session">
            <option value="auto" ${liveConfig.activeSessionId === 'auto' ? 'selected' : ''}>Otomatik (Tarihe Göre Sıradaki)</option>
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
      showToast(`${parts[Number(partSel.value)].label} taslağa kaydedildi (Canlıya almak için GitHub'a Canlı Yayınla butonuna basın).`);
    });

    document.getElementById('qz-apply-all-btn').addEventListener('click', () => {
      saveZoomFields(true);
      showToast('Zoom bağlantısı 1., 2. ve 3. parçanın tamamına uygulandı.');
    });

    document.getElementById('qz-next-part-btn').addEventListener('click', () => {
      if (!parts.length) return;
      saveZoomFields(false);
      if (state.data.liveConfig.activeSessionId !== 'auto') {
        const activeNow = getActiveSession();
        if (activeNow) state.data.liveConfig.activeSessionId = activeNow.id;
      }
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
    const replaySlots = getSessionReplayPartSlots(current);
    const uploadedCount = replaySlots.filter((p) => p.url.length > 0).length;
    const hasMergedReplay = String(current.replayUrl || '').trim().length > 0;

    body.innerHTML = `
      <div style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between;">
        <select class="input-control" id="adm-pick-session" style="flex: 1; min-width: 240px;">
          ${sessions
            .map((s) => {
              const st = getSessionReplayStats(s);
              const suffix = st.uploadedParts > 0 ? ` (${st.uploadedParts}/3 Video)` : st.hasMerged ? ' (Tek Kayıt)' : '';
              return `<option value="${escapeAttr(s.id)}" ${s.id === current.id ? 'selected' : ''}>Oturum 0${s.number} — ${escapeHtml(s.title)}${suffix}</option>`;
            })
            .join('')}
        </select>
        <div style="display: flex; gap: 8px;">
          <button type="button" class="btn btn-secondary btn-sm" id="adm-add-session-btn">+ Yeni Ders Ekle</button>
          ${sessions.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" id="adm-del-session-btn">Oturumu Sil</button>` : ''}
        </div>
      </div>

      <!-- 3-PART VIDEO RECORDING UPLOAD PANEL (FRONT & CENTER) -->
      <div class="adm-replay-panel">
        <div class="adm-replay-panel-head">
          <div>
            <div class="adm-replay-panel-title">Ders Kayıtları — 3 Parça Video Yükle (YouTube / Google Drive / Vimeo / MP4)</div>
            <div style="font-size: 12px; color: var(--text-secondary); margin-top: 2px;">
              Her 40 dakikalık Zoom kaydının linkini ilgili parçaya yapıştırıp alttan <strong>GitHub'a Canlı Yayınla</strong> butonuna basmanız yeterlidir.
            </div>
          </div>
          <span class="badge ${uploadedCount === 3 ? 'badge-recorded' : uploadedCount > 0 ? 'badge-upcoming' : 'badge-muted'}" id="adm-replay-count-badge">
            ${uploadedCount} / 3 Video Hazır
          </span>
        </div>

        <div class="adm-replay-rows">
          ${replaySlots
            .map((slot, idx) => {
              const n = idx + 1;
              const status = describeReplayUrlStatus(slot.url);
              return `
                <div class="adm-replay-row">
                  <div class="adm-replay-row-head">
                    <div class="adm-replay-row-meta">
                      <span>${escapeHtml(slot.label)}</span>
                      <span class="adm-replay-row-time">${escapeHtml(slot.timeRange)}</span>
                    </div>
                    <span class="badge ${status.cls}" id="adm-replay-status-${n}">${escapeHtml(status.text)}</span>
                  </div>
                  <div class="adm-replay-row-fields">
                    <input class="input-control" id="adm-ses-replay-t${n}" value="${escapeAttr(slot.title)}" placeholder="${n}. Parça konu başlığı" aria-label="${n}. Parça başlığı" />
                    <input class="input-control" id="adm-ses-replay-p${n}" value="${escapeAttr(slot.url)}" placeholder="https://youtu.be/... veya Google Drive / Vimeo / MP4 linki" aria-label="${n}. Parça video linki" />
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;">
          <button type="button" class="btn btn-primary btn-sm" id="adm-save-replays-fast-btn">3 Video Kaydını Taslağa Kaydet</button>
          <span style="font-size: 11.5px; color: var(--text-muted);">Google Drive linklerinde paylaşım ayarının "Bağlantıya sahip herkes → Görüntüleyen" olmasına dikkat edin.</span>
        </div>

        <details class="adm-replay-optional" ${hasMergedReplay ? 'open' : ''}>
          <summary>Opsiyonel: 3 parçayı tek videoda birleştirdiyseniz (Tam Kayıt linki ekle)</summary>
          <div class="form-field" style="margin-top: 8px;">
            <label for="adm-sess-replay">Tek Birleştirilmiş Video Linki (Opsiyonel)</label>
            <input class="input-control" id="adm-sess-replay" value="${escapeAttr(current.replayUrl || '')}" placeholder="https://youtu.be/... (Opsiyonel)" />
          </div>
        </details>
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
        <div class="form-field">
          <label for="adm-sess-chapters">Video Zaman Damgaları (Her satır: 00:00 | Bölüm Başlığı)</label>
          <textarea class="input-control" id="adm-sess-chapters" style="min-height: 95px;">${escapeHtml(formatPairsToText(current.chapters, 'time', 'title'))}</textarea>
        </div>
        <div class="form-field">
          <label for="adm-sess-shortcuts">UE5 Kısayollar (Her satır: TUŞ | Açıklama)</label>
          <textarea class="input-control" id="adm-sess-shortcuts" style="min-height: 95px;">${escapeHtml(formatPairsToText(current.shortcuts, 'keys', 'desc'))}</textarea>
        </div>
        <div class="form-field full">
          <label for="adm-sess-notes">Ders Notları (Markdown: ##, ###, **kalın**, \`kod\`, [link](https://...) destekli)</label>
          <textarea class="input-control" id="adm-sess-notes">${escapeHtml(current.notes || '')}</textarea>
        </div>
      </div>
      <div style="display: flex; gap: 8px; flex-wrap: wrap;">
        <button type="button" class="btn btn-primary" id="adm-save-session-btn">Tüm Oturum Bilgilerini Kaydet</button>
      </div>
    `;

    // Live URL provider badge updates as instructor pastes any of the 3 links
    [1, 2, 3].forEach((n) => {
      const inp = document.getElementById(`adm-ses-replay-p${n}`);
      const badge = document.getElementById(`adm-replay-status-${n}`);
      inp?.addEventListener('input', () => {
        const st = describeReplayUrlStatus(inp.value);
        if (badge) {
          badge.className = `badge ${st.cls}`;
          badge.textContent = st.text;
        }
        const filled = [1, 2, 3].filter((k) => (document.getElementById(`adm-ses-replay-p${k}`)?.value || '').trim().length > 0).length;
        const cntBadge = document.getElementById('adm-replay-count-badge');
        if (cntBadge) {
          cntBadge.className = `badge ${filled === 3 ? 'badge-recorded' : filled > 0 ? 'badge-upcoming' : 'badge-muted'}`;
          cntBadge.textContent = `${filled} / 3 Video Hazır`;
        }
      });
    });

    document.getElementById('adm-save-replays-fast-btn').addEventListener('click', () => {
      const saved = flushActiveAdminForm(true);
      renderAdminBody();
      const cnt = getSessionReplayStats(current).uploadedParts;
      showToast(
        saved
          ? `Oturum 0${current.number} video kayıtları kaydedildi (${cnt}/3 video). Canlıya almak için GitHub'a Canlı Yayınla butonuna basın.`
          : `Oturum 0${current.number} video kayıtları zaten güncel (${cnt}/3 video).`
      );
    });

    document.getElementById('adm-pick-session').addEventListener('change', (e) => {
      flushActiveAdminForm(true);
      state.adminSessionId = e.target.value;
      renderAdminBody();
    });

    document.getElementById('adm-add-session-btn').addEventListener('click', () => {
      flushActiveAdminForm(true);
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
        replayParts: [
          { part: 1, label: '1. Parça', timeRange: '18:00 – 18:40', title: 'Konu Girişi', url: '' },
          { part: 2, label: '2. Parça', timeRange: '18:45 – 19:25', title: 'Uygulama', url: '' },
          { part: 3, label: '3. Parça', timeRange: '19:30 – 20:00', title: 'Soru-Cevap', url: '' }
        ],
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
      const ok = window.confirm(
        `Oturum 0${current.number} — "${current.title}" kalıcı olarak silinsin mi?`
      );
      if (!ok) return;
      state.data.sessions = sessions.filter((s) => s.id !== current.id);
      state.data.sessions.forEach((s, idx) => {
        s.number = idx + 1;
      });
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
      const saved = flushActiveAdminForm(true);
      renderAdminBody();
      showToast(
        saved
          ? `Oturum 0${current.number} taslağa kaydedildi (Canlıya almak için GitHub'a Canlı Yayınla butonuna basın).`
          : `Oturum 0${current.number} zaten güncel.`
      );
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
      const rawUrl = document.getElementById('adm-asset-url').value.trim();
      const safeUrl = rawUrl ? sanitizeHttpUrl(rawUrl) : '';
      if (rawUrl && !safeUrl) {
        return showToast('Lütfen https:// ile başlayan geçerli bir indirme linki girin.');
      }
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
        url: safeUrl || '#egitmen-link-ekle',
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
        Tek Tıkla GitHub'a Canlı Yayınla (git pull / push Gerekmeden Direkt Güncelleme)
      </div>
      <p style="margin: 0 0 12px; font-size: 12.5px; color: var(--text-secondary);">
        Bu site GitHub Pages üzerinde çalıştığı için yaptığınız değişikliklerin <strong>tüm öğrencilerde</strong> görünmesi için <code>course-data.json</code> dosyasının GitHub'a kaydedilmesi gerekir. Aşağıya sadece <code>${GITHUB_REPO}</code> reposuna <em>Contents: Read &amp; Write</em> yetkili bir <strong>GitHub Fine-Grained Token</strong> eklerseniz (sadece bu tarayıcıda saklanır, JSON'a yazılmaz) herhangi bir sekmeden tek tıkla canlı yayınlayabilirsiniz.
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
    updateAdminDraftBadge();
  });

  document.getElementById('adm-publish-now-btn').addEventListener('click', async () => {
    const t = document.getElementById('adm-gh-token').value.trim();
    if (t) localStorage.setItem(GITHUB_TOKEN_KEY, t);
    updateAdminDraftBadge();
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
    showToast("Eğitmen parolası güncellendi! Yayınlamak için GitHub'a Canlı Yayınla butonuna basın.");
  });

  document.getElementById('adm-export-json-btn').addEventListener('click', () => {
    flushActiveAdminForm(true);
    exportCourseDataJson();
  });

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

  document.getElementById('adm-reset-btn').addEventListener('click', async () => {
    clearLocalDraftStorage();
    await loadCourseData(true);
    renderAll();
    renderAdminBody();
    showToast('Canlı GitHub verisine sıfırlandı.');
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
  triggerDownload(
    new Blob([header + (session.notes || '') + shortcuts], { type: 'text/markdown;charset=utf-8' }),
    `IBU-BSTK-UE5-Ders-0${session.number}.md`
  );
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
    `DTSTART;TZID=Europe/Istanbul:${dtStart}`,
    `DTEND;TZID=Europe/Istanbul:${dtEnd}`,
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

function sanitizeHttpUrl(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return '';
  } catch {
    return '';
  }
}

function renderSimpleMarkdown(md) {
  const lines = String(md || '').split('\n');
  let html = '';
  let inUl = false;
  let inOl = false;
  const closeLists = () => {
    if (inUl) {
      html += '</ul>';
      inUl = false;
    }
    if (inOl) {
      html += '</ol>';
      inOl = false;
    }
  };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeLists();
      continue;
    }
    if (line.startsWith('### ')) {
      closeLists();
      html += `<h3>${formatInlineMd(line.slice(4))}</h3>`;
    } else if (line.startsWith('## ')) {
      closeLists();
      html += `<h2>${formatInlineMd(line.slice(3))}</h2>`;
    } else if (line.startsWith('> ')) {
      closeLists();
      html += `<blockquote>${formatInlineMd(line.slice(2))}</blockquote>`;
    } else if (line.startsWith('- ')) {
      if (inOl) {
        html += '</ol>';
        inOl = false;
      }
      if (!inUl) {
        html += '<ul>';
        inUl = true;
      }
      html += `<li>${formatInlineMd(line.slice(2))}</li>`;
    } else if (/^\d+\.\s/.test(line)) {
      if (inUl) {
        html += '</ul>';
        inUl = false;
      }
      if (!inOl) {
        html += '<ol>';
        inOl = true;
      }
      html += `<li>${formatInlineMd(line.replace(/^\d+\.\s/, ''))}</li>`;
    } else {
      closeLists();
      html += `<p>${formatInlineMd(line)}</p>`;
    }
  }
  closeLists();
  return html;
}

function formatInlineMd(text) {
  const tokens = [];
  const stash = (htmlSnippet) => {
    const key = `\u0000MDTOK${tokens.length}\u0000`;
    tokens.push(htmlSnippet);
    return key;
  };
  const restore = (str) => {
    let prev = str;
    for (let pass = 0; pass < 4; pass++) {
      const next = prev.replace(/\u0000MDTOK(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] || '');
      if (next === prev) break;
      prev = next;
    }
    return prev;
  };

  // Strip NUL bytes from untrusted input so placeholders cannot be forged
  const sanitizedInput = String(text || '').replace(/\u0000/g, '');

  // 1. Stash inline code spans first so URLs/markup inside backticks stay literal
  let out = sanitizedInput.replace(/`([^`]+)`/g, (_, code) => stash(`<code>${escapeHtml(code)}</code>`));

  // 2. Stash Markdown links [label](https://...) with strict http(s) validation
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (full, label, rawUrl) => {
    const cleanUrl = sanitizeHttpUrl(rawUrl);
    if (!cleanUrl) return full;
    const safeLabel = restore(escapeHtml(label).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'));
    return stash(`<a href="${escapeAttr(cleanUrl)}" target="_blank" rel="noopener noreferrer">${safeLabel}</a>`);
  });

  // 3. Stash bare https?:// URLs (preserving trailing punctuation outside the link)
  out = out.replace(/https?:\/\/[^\s<>"'\u0000]+/g, (rawMatch) => {
    const trimmed = rawMatch.replace(/[.,;:!?)]+$/, '');
    const trailing = rawMatch.slice(trimmed.length);
    const cleanUrl = sanitizeHttpUrl(trimmed);
    if (!cleanUrl) return rawMatch;
    return stash(`<a href="${escapeAttr(cleanUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(trimmed)}</a>`) + trailing;
  });

  // 4. Escape all remaining text & apply bold formatting
  out = escapeHtml(out).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  // 5. Restore stashed safe HTML tokens
  return restore(out);
}

function getSessionBadge(session, isLive) {
  if (isLive) return '<span class="badge badge-live">● Canlı</span>';
  const stats = getSessionReplayStats(session);
  if (stats.uploadedParts === 3) {
    return '<span class="badge badge-recorded">Kayıt Yayında (3/3)</span>';
  }
  if (stats.uploadedParts > 0) {
    return `<span class="badge badge-recorded">Kayıt (${stats.uploadedParts}/3)</span>`;
  }
  if (stats.hasMerged || session.status === 'recorded') {
    return '<span class="badge badge-recorded">Kayıt Yayında</span>';
  }
  const { end } = getSessionBounds(session);
  if (!Number.isNaN(end) && Date.now() > end) {
    return '<span class="badge badge-muted">Tamamlandı</span>';
  }
  return '<span class="badge badge-upcoming">Planlandı</span>';
}

function formatDateTr(isoDate) {
  if (!isoDate) return '';
  const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const parts = String(isoDate).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${days[d.getUTCDay()]}`;
}

function extractYouTubeId(url) {
  const cleanUrl = sanitizeHttpUrl(url);
  if (!cleanUrl) return null;
  let u;
  try {
    u = new URL(cleanUrl);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const path = u.pathname;
  let candidate = '';

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = path.replace(/^\/+/, '').split('/')[0];
  } else if (/(^|\.)youtube\.com$/i.test(host) || /(^|\.)youtube-nocookie\.com$/i.test(host)) {
    if (host === 'studio.youtube.com') {
      const m = path.match(/^\/video\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
      candidate = m ? m[1] : '';
    } else if (/^\/watch\/?$/i.test(path)) {
      candidate = u.searchParams.get('v') || '';
    } else {
      const m = path.match(/^\/(?:embed|live|shorts|v)\/([a-zA-Z0-9_-]{11})(?:\/|$)/i);
      candidate = m ? m[1] : '';
    }
  }

  return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

function parseTimeToSeconds(str) {
  const raw = String(str || '').trim();
  if (!raw) return null;
  const rawParts = raw.split(':').map((p) => p.trim());
  if (rawParts.length < 2 || rawParts.length > 3 || rawParts.some((p) => !/^\d+$/.test(p))) {
    return null;
  }
  const parts = rawParts.map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return parts[0] * 60 + parts[1];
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
