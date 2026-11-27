/* ==========================================================================
   İBÜ BSTK — Unreal Engine 5 101 Education Portal
   Zero-dependency Vanilla JavaScript with 40-Min Rapid Zoom Link Switcher
   ========================================================================== */

const STORAGE_DATA_KEY = 'ibu_bstk_ue5_101_data_v2';
const STORAGE_CHECKS_KEY = 'ibu_bstk_ue5_101_checks_v2';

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
  countdownTimer: null,
  pollTimer: null,
  lastZoomSignature: ''
};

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

  // Optional remote live Zoom JSON override (e.g. GitHub Gist raw URL)
  await syncRemoteLiveZoom(false);

  if (state.data.sessions?.length) {
    const validActive = state.data.sessions.some((s) => s.id === state.data.liveConfig.activeSessionId);
    if (!validActive) state.data.liveConfig.activeSessionId = state.data.sessions[0].id;
    state.selectedLessonId = state.data.liveConfig.activeSessionId;
    state.adminSessionId = state.data.sessions[0].id;
  }

  state.lastZoomSignature = getZoomSignature();
}

async function syncRemoteLiveZoom(notifyIfChanged = true) {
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
    const changed = await syncRemoteLiveZoom(true);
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

  document.getElementById('quick-zoom-btn').addEventListener('click', () => {
    state.adminTab = 'zoom';
    openAdminModal();
  });

  document.getElementById('open-admin-btn').addEventListener('click', openAdminModal);
  document.getElementById('close-admin-btn').addEventListener('click', closeAdminModal);
  document.getElementById('admin-done-btn').addEventListener('click', closeAdminModal);
  document.getElementById('export-json-quick-btn').addEventListener('click', exportCourseDataJson);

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
    if (e.key === 'Escape') closeAdminModal();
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
  document.getElementById('header-club-name').textContent = course.clubName || 'İBÜ · Bilişim Sistemleri ve Teknolojileri Kulübü';
  document.getElementById('header-course-title').textContent = course.title;
  document.getElementById('header-course-meta').textContent =
    `${state.data.sessions.length} Oturum × 2 Saat (18:00–20:00) · Başlangıç: ${formatDateTr(course.startDate)}`;
  document.getElementById('course-subtitle-text').textContent = course.subtitle;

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
          <button type="button" class="btn btn-secondary" id="stage-quick-swap-btn">
            Eğitmen: Linki Değiştir
          </button>
        </div>
      </div>
    `;

    viewport.querySelectorAll('[data-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(btn.dataset.copy);
        showToast('Panoya kopyalandı: ' + btn.dataset.copy);
      });
    });

    document.getElementById('stage-quick-swap-btn')?.addEventListener('click', () => {
      state.adminTab = 'zoom';
      openAdminModal();
    });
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
            <div class="stage-session-label">Oturum 0${session.number} / 0${state.data.sessions.length} · 2 Saat (3 × 40 Dk Zoom Parçası)</div>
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
      <button type="button" class="btn btn-ghost btn-sm" id="bar-edit-zoom-btn">Linkleri Düzenle</button>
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

  document.getElementById('bar-edit-zoom-btn')?.addEventListener('click', () => {
    state.adminTab = 'zoom';
    openAdminModal();
  });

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
  const instEl = document.getElementById('live-instructors-list');
  instEl.innerHTML = (course.instructors || [])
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

  // 6-Session Schedule Strip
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
    state.adminTab = 'sessions';
    openAdminModal();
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
  if (!url) {
    return `
      <div class="replay-player">
        <div class="replay-empty">
          <span class="badge badge-upcoming" style="margin-bottom: 12px;">Kayıt Planlandı</span>
          <h4>Ders Tekrarı Yayınlanmayı Bekliyor</h4>
          <p>${formatDateTr(session.date)} (18:00–20:00) canlı Zoom dersi tamamlandıktan sonra ders kaydı burada izlenebilir olacak.</p>
          <button type="button" class="btn btn-secondary btn-sm" id="open-admin-for-replay-btn">
            Eğitmen: Video Kayıt Linki Ekle
          </button>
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
      showToast('Bu dosya için Eğitmen Panelinden Google Drive / Mega linkinizi ekleyebilirsiniz.');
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
   INSTRUCTOR ADMIN PANEL (RAPID 40-MIN ZOOM SWITCHER)
   ========================================================================== */
function openAdminModal() {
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
    result.meetingId = raw.replace(/(\d{3})(\d{4})(\d+)/, '$1 $2 $3');
  }
  const pwdMatch = url.match(/[?&]pwd=([^&]+)/);
  if (pwdMatch) result.passcode = decodeURIComponent(pwdMatch[1]);
  return result;
}

function renderAdminBody() {
  const body = document.getElementById('admin-modal-body');

  if (state.adminTab === 'zoom') {
    const { liveConfig, sessions, course } = state.data;
    const parts = liveConfig.zoomParts || [];
    const activeIdx = liveConfig.activePartIndex || 0;

    body.innerHTML = `
      <div class="help-note">
        <strong>40 Dakika Hızlı Geçiş Modu:</strong> Yeni bir Zoom linki yapıştırdığınızda Toplantı ID ve Parola otomatik ayrıştırılır. İsterseniz ders başlamadan 3 parçanın linkini önceden girin, isterseniz 5 dakikalık arada tek tıkla <strong>Aktif Parçayı</strong> değiştirip yayınlayın.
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
            <label for="qz-url">Yeni Zoom Linkini Yapıştırın (ID ve Parola otomatik çıkar)</label>
            <input class="input-control" id="qz-url" value="${escapeAttr(parts[activeIdx]?.url || '')}" placeholder="https://us04web.zoom.us/j/12345678901?pwd=..." />
          </div>
          <div class="form-field">
            <label for="qz-id">Toplantı ID</label>
            <input class="input-control" id="qz-id" value="${escapeAttr(parts[activeIdx]?.meetingId || '')}" />
          </div>
          <div class="form-field">
            <label for="qz-pwd">Parola</label>
            <input class="input-control" id="qz-pwd" value="${escapeAttr(parts[activeIdx]?.passcode || '')}" />
          </div>
        </div>
        <div style="margin-top: 12px; display: flex; gap: 10px; flex-wrap: wrap;">
          <button type="button" class="btn btn-primary" id="qz-apply-btn">Aktif Zoom Linkini Güncelle</button>
          <button type="button" class="btn btn-secondary" id="qz-next-part-btn">Sonraki 40 Dk Parçaya Geç →</button>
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
          <label for="adm-remote-json">Uzak Canlı Zoom JSON URL (Opsiyonel — GitHub Gist vb.)</label>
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
      const idx = Number(partSel.value);
      state.data.liveConfig.activePartIndex = idx;
      state.data.liveConfig.mode = document.getElementById('qz-mode').value;
      state.data.liveConfig.activeSessionId = document.getElementById('adm-active-session').value;
      state.data.liveConfig.remoteLiveJsonUrl = document.getElementById('adm-remote-json').value.trim();
      state.data.course.announcement = document.getElementById('adm-announcement').value.trim();
      if (parts[idx]) {
        parts[idx].url = urlInput.value.trim();
        parts[idx].meetingId = idInput.value.trim();
        parts[idx].passcode = pwdInput.value.trim();
      }
      saveCourseData();
      renderAll();
      showToast(`${parts[idx].label} Zoom bağlantısı aktif edildi.`);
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
    return;
  }

  if (state.adminTab === 'sessions') {
    const sessions = state.data.sessions;
    const current = sessions.find((s) => s.id === state.adminSessionId) || sessions[0];
    state.adminSessionId = current.id;

    body.innerHTML = `
      <div class="form-grid">
        <div class="form-field full">
          <label for="adm-pick-session">Düzenlenecek Oturum</label>
          <select class="input-control" id="adm-pick-session">
            ${sessions.map((s) => `<option value="${escapeAttr(s.id)}" ${s.id === current.id ? 'selected' : ''}>Oturum 0${s.number} — ${escapeHtml(s.title)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field full">
          <label for="adm-sess-title">Oturum Başlığı</label>
          <input class="input-control" id="adm-sess-title" value="${escapeAttr(current.title)}" />
        </div>
        <div class="form-field">
          <label for="adm-sess-date">Tarih (YYYY-AA-GG)</label>
          <input type="date" class="input-control" id="adm-sess-date" value="${escapeAttr(current.date)}" />
        </div>
        <div class="form-field">
          <label for="adm-sess-status">Durum</label>
          <select class="input-control" id="adm-sess-status">
            <option value="upcoming" ${current.status === 'upcoming' ? 'selected' : ''}>Planlandı</option>
            <option value="recorded" ${current.status === 'recorded' ? 'selected' : ''}>Kayıt Yayında</option>
          </select>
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
          <label for="adm-sess-replay">Ders Tekrarı Video Linki (YouTube, Vimeo, Google Drive veya MP4)</label>
          <input class="input-control" id="adm-sess-replay" value="${escapeAttr(current.replayUrl || '')}" placeholder="https://www.youtube.com/watch?v=..." />
        </div>
        <div class="form-field full">
          <label for="adm-sess-notes">Ders Notları (Markdown destekli)</label>
          <textarea class="input-control" id="adm-sess-notes">${escapeHtml(current.notes || '')}</textarea>
        </div>
      </div>
      <div>
        <button type="button" class="btn btn-primary" id="adm-save-session-btn">Oturumu Güncelle</button>
      </div>
    `;

    document.getElementById('adm-pick-session').addEventListener('change', (e) => {
      state.adminSessionId = e.target.value;
      renderAdminBody();
    });

    document.getElementById('adm-save-session-btn').addEventListener('click', () => {
      current.title = document.getElementById('adm-sess-title').value.trim() || current.title;
      current.date = document.getElementById('adm-sess-date').value || current.date;
      current.startTime = document.getElementById('adm-sess-start').value || current.startTime;
      current.endTime = document.getElementById('adm-sess-end').value || current.endTime;
      current.replayUrl = document.getElementById('adm-sess-replay').value.trim();
      current.status = current.replayUrl ? 'recorded' : document.getElementById('adm-sess-status').value;
      current.notes = document.getElementById('adm-sess-notes').value;
      saveCourseData();
      renderAll();
      showToast(`Oturum 0${current.number} güncellendi.`);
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

  // Publish tab
  body.innerHTML = `
    <div class="help-note">
      <strong>40 Dk Zoom Linklerini Siteyi Tekrar Deploy Etmeden Güncelleme:</strong><br/>
      1) Ücretsiz bir <strong>GitHub Gist</strong> açıp içine sadece <code>liveConfig</code> JSON'unu koyun ve Raw URL'sini <em>Hızlı Zoom Değiştir → Uzak Canlı Zoom JSON URL</em> alanına yazın.<br/>
      2) Ders sırasında 40 dk dolduğunda sadece Gist içindeki Zoom linkini değiştirmeniz yeterli; tüm öğrencilerin ekranı 20 saniye içinde otomatik güncellenir!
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

  document.getElementById('adm-export-json-btn').addEventListener('click', exportCourseDataJson);
  document.getElementById('adm-copy-live-json-btn').addEventListener('click', () => {
    const snippet = JSON.stringify({ liveConfig: state.data.liveConfig }, null, 2);
    navigator.clipboard?.writeText(snippet);
    showToast('Sadece Zoom liveConfig JSON panoya kopyalandı (GitHub Gist için hazır).');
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
