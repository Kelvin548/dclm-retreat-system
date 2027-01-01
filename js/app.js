/**
 * Main Application Logic — 4 Sections (Youth, Campus, Children, Adult),
 * Excel-Structured Headcounts, Results & Master Records, and Firebase REST Sync
 */
(function () {
  const SESSION_USER_KEY = 'dclm_retreat_current_user';
  let state;
  try {
    state = loadState();
  } catch (err) {
    console.error('loadState failed, resetting:', err);
    state = createDefaultState();
  }
  let currentUser = null;
  try {
    currentUser = JSON.parse(localStorage.getItem(SESSION_USER_KEY) || 'null');
  } catch (_) {}
  let activeSection = 'youth';
  let activeObsUnit = 'youth';
  let activeRegDay = 0;
  let activeAltarDay = 0;
  let activeAttDay = 0;
  let activeObsDay = 0;
  let activeResultsFilter = 'all'; // 'all' | 'youth' | 'campus' | 'children' | 'adult'

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function showToast(msg, isError = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('toast-error', Boolean(isError));
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), isError ? 4500 : 2800);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function linesToHtmlList(text) {
    const lines = String(text || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return '<p><em>None recorded.</em></p>';
    return `<ul>${lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`;
  }

  function getSectionLabel(secId) {
    const s = REPORT_UNITS.find((x) => x.id === secId);
    return s ? s.label : secId;
  }

  function getSectionShort(secId) {
    const s = REPORT_UNITS.find((x) => x.id === secId);
    return s ? s.short : secId;
  }

  /* ---------------- Cloud Sync (Firebase REST) ---------------- */
  const dirtySessionFields = new Set();
  let isCloudPushing = false;
  let pendingPushTimer = null;

  function markSessionDirty(secId, dayIdx, sess, field) {
    dirtySessionFields.add(`${secId}|${dayIdx}|${sess.id || sess.title}|${field}`);
  }

  function isUserEditingField() {
    const activeEl = document.activeElement;
    return Boolean(
      activeEl &&
        activeEl.closest &&
        activeEl.closest('.content-wrap') &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName)
    );
  }

  function cleanStateForFirebase(rawState) {
    const copy = JSON.parse(JSON.stringify(rawState));
    SECTIONS.forEach((sec) => {
      (copy.sectionsData[sec.id] || []).forEach((d) => {
        if (!d) return;
        if ('manualCounts' in d) delete d.manualCounts;
        if (!d.participants_by_id) d.participants_by_id = {};
        (d.participants || []).forEach((p) => {
          if (p && p.id) d.participants_by_id[p.id] = p;
        });
        if (!d.altar_by_id) d.altar_by_id = {};
        (d.altarRecords || []).forEach((a) => {
          if (a && a.id) d.altar_by_id[a.id] = a;
        });
      });
    });
    return copy;
  }

  async function saveParticipantToCloud(secId, dayIdx, pObj) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !pObj || !pObj.id || !navigator.onLine) return false;
    try {
      const res = await fetch(
        `${url}/retreatData/sectionsData/${secId}/${dayIdx}/participants_by_id/${encodeURIComponent(pObj.id)}.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(pObj)
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Synced Live';
      return true;
    } catch (err) {
      console.error('Participant cloud save failed:', err);
      return false;
    }
  }

  async function deleteParticipantFromCloud(secId, dayIdx, partId) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !partId || !navigator.onLine) return;
    try {
      const day = state.sectionsData[secId][dayIdx];
      await fetch(
        `${url}/retreatData/sectionsData/${secId}/${dayIdx}/participants_by_id/${encodeURIComponent(partId)}.json`,
        { method: 'DELETE' }
      );
      await fetch(`${url}/retreatData/sectionsData/${secId}/${dayIdx}/deletedIds.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(day.deletedIds || [])
      });
    } catch (err) {
      console.error('Delete cloud sync failed:', err);
    }
  }

  async function saveAltarToCloud(secId, dayIdx, aObj) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !aObj || !aObj.id || !navigator.onLine) return false;
    try {
      const res = await fetch(
        `${url}/retreatData/sectionsData/${secId}/${dayIdx}/altar_by_id/${encodeURIComponent(aObj.id)}.json`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(aObj)
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Synced Live';
      return true;
    } catch (err) {
      console.error('Altar cloud save failed:', err);
      return false;
    }
  }

  async function saveHeadcountsToCloud(secId, dayIdx, dayObj) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !navigator.onLine) return false;
    try {
      const res = await fetch(`${url}/retreatData/sectionsData/${secId}/${dayIdx}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          headcounts: dayObj.headcounts,
          headcountsUpdatedAt: dayObj.headcountsUpdatedAt || Date.now()
        })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Synced Live';
      return true;
    } catch (err) {
      console.error('Headcounts cloud save failed:', err);
      return false;
    }
  }

  async function pushLocalChangesAtomically() {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !navigator.onLine) return false;
    try {
      for (const sec of SECTIONS) {
        const days = state.sectionsData[sec.id] || [];
        for (let dIdx = 0; dIdx < days.length; dIdx++) {
          const day = days[dIdx];
          if (!day) continue;

          if ((day.participants || []).length) {
            const pPatch = {};
            day.participants.forEach((p) => {
              if (p && p.id) pPatch[p.id] = p;
            });
            const r1 = await fetch(`${url}/retreatData/sectionsData/${sec.id}/${dIdx}/participants_by_id.json`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(pPatch)
            });
            if (!r1.ok) throw new Error(`HTTP ${r1.status}`);
          }

          if ((day.altarRecords || []).length) {
            const aPatch = {};
            day.altarRecords.forEach((a) => {
              if (a && a.id) aPatch[a.id] = a;
            });
            const r2 = await fetch(`${url}/retreatData/sectionsData/${sec.id}/${dIdx}/altar_by_id.json`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(aPatch)
            });
            if (!r2.ok) throw new Error(`HTTP ${r2.status}`);
          }

          const hc = day.headcounts || {};
          const hasNonZeroHc = ['members', 'visitors', 'workers', 'altarCall', 'waterBaptism'].some(
            (k) => hc[k] && ((Number(hc[k].male) || 0) > 0 || (Number(hc[k].female) || 0) > 0)
          );
          if (hasNonZeroHc) {
            const r3 = await fetch(`${url}/retreatData/sectionsData/${sec.id}/${dIdx}.json`, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                headcounts: hc,
                headcountsUpdatedAt: day.headcountsUpdatedAt || Date.now()
              })
            });
            if (!r3.ok) throw new Error(`HTTP ${r3.status}`);
          }
        }
      }
      return true;
    } catch (err) {
      console.error('Atomic sync push failed:', err);
      showToast(`Upload error (${err.message}). Please check your internet and try Sync again.`, true);
      return false;
    }
  }

  async function pushToCloud(silent = false) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url) return;
    if (!navigator.onLine) {
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Offline (saved locally)';
      showToast('No internet connection! Connect to Wi-Fi and click Sync to upload.', true);
      return;
    }
    isCloudPushing = true;
    const pushedKeys = new Set(dirtySessionFields);
    try {
      // Pull & merge latest cloud data first so simultaneous leaders never overwrite each other
      const getRes = await fetch(`${url}/retreatData.json?t=${Date.now()}`, { cache: 'no-store' });
      if (getRes.ok) {
        const remote = await getRes.json();
        if (remote && remote.sectionsData) {
          const { merged } = mergeAppData(state, remote, false, dirtySessionFields);
          merged.firebaseUrl = state.firebaseUrl;
          state = merged;
          saveState(state);
        }
      }

      const payload = cleanStateForFirebase(state);
      const res = await fetch(`${url}/retreatData.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      pushedKeys.forEach((k) => dirtySessionFields.delete(k));
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Synced Live';
      if (!silent) showToast('Synced successfully to shared cloud database!');
    } catch (err) {
      console.error('Cloud push failed:', err);
      const isOfflineErr = !navigator.onLine || err instanceof TypeError;
      if ($('#saveIndicator')) $('#saveIndicator').textContent = isOfflineErr ? 'Sync failed (offline)' : 'Sync error';
      showToast(
        isOfflineErr
          ? 'Not connected to the internet — saved locally. Click Sync when back online.'
          : `Cloud save error (${err.message}) — saved locally.`,
        true
      );
    } finally {
      isCloudPushing = false;
    }
  }

  async function pullFromCloud(silent = false) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url) {
      if (!silent) showToast('Enter a Firebase URL in Cloud Sync & Merge first', true);
      return;
    }
    if (silent && (isCloudPushing || pendingPushTimer || Object.keys(persistSessionRow._timers).length > 0)) return;
    if (!navigator.onLine) {
      if (!silent) showToast('Sync failed: You are not connected to the internet (Wi-Fi is off).', true);
      return;
    }

    const syncBtn = !silent ? $('#quickSyncBtn') : null;
    if (syncBtn) {
      syncBtn.classList.add('is-syncing');
      syncBtn.textContent = 'Syncing...';
    }

    try {
      const res = await fetch(`${url}/retreatData.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const incoming = await res.json();
      if (incoming && incoming.sectionsData) {
        if (incoming.programId && state.programId && incoming.programId !== state.programId) {
          incoming.firebaseUrl = state.firebaseUrl;
          state = incoming;
          saveState(state);
          updateProgramChrome();
          if (!silent || !isUserEditingField()) {
            refreshCurrentView();
          }
          if (!silent) showToast(`Synced active program: ${(state.meta && state.meta.division) || state.programId}`);
          return;
        }
        const { merged, addedParticipants } = mergeAppData(state, incoming, true, dirtySessionFields);
        merged.firebaseUrl = state.firebaseUrl;
        state = merged;
        saveState(state);
        updateProgramChrome();
        if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Pulled from Cloud';
        if (!silent) {
          showToast(
            addedParticipants > 0
              ? `Synced successfully! Merged ${addedParticipants} new record(s).`
              : 'Synced successfully! Everything is up to date.'
          );
        }
        // Never wipe/re-render inputs while the user is actively typing in a field
        if (!silent || !isUserEditingField()) {
          refreshCurrentView();
        }
      } else if (!silent) {
        showToast('Cloud database is empty — pushing your data now');
        await pushToCloud(true);
      }
    } catch (err) {
      console.error('Cloud pull failed:', err);
      if (!silent) {
        const isOfflineErr = !navigator.onLine || err instanceof TypeError;
        showToast(
          isOfflineErr
            ? 'Sync not successful: You are not connected to the internet.'
            : `Sync error (${err.message}). Please try again.`,
          true
        );
      }
    } finally {
      if (syncBtn) {
        syncBtn.classList.remove('is-syncing');
        syncBtn.textContent = 'Sync';
      }
    }
  }

  async function saveUserToCloud(userObj) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !userObj || !userObj.id) return false;
    try {
      const res = await fetch(`${url}/retreatData/users_by_id/${encodeURIComponent(userObj.id)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userObj)
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return true;
    } catch (err) {
      console.error('User sync failed:', err);
      return false;
    }
  }

  async function patchSessionRowToCloud(secId, dayIdx, rowIdx, rowObj) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url) return false;
    try {
      const res = await fetch(`${url}/retreatData/sectionsData/${secId}/${dayIdx}/attendance/${rowIdx}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: rowObj.id,
          title: rowObj.title,
          topic: rowObj.topic || '',
          male: rowObj.male,
          female: rowObj.female,
          preacher: rowObj.preacher || '',
          updatedAt: rowObj.updatedAt || Date.now(),
          updatedBy: currentUser ? currentUser.email : ''
        })
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      ['male', 'female', 'preacher', 'title'].forEach((f) => {
        dirtySessionFields.delete(`${secId}|${dayIdx}|${rowObj.id || rowObj.title}|${f}`);
      });
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Synced Live';
      return true;
    } catch (err) {
      console.error('Session row PATCH failed:', err);
      if ($('#saveIndicator')) $('#saveIndicator').textContent = 'Sync error (saved locally)';
      showToast('Cloud sync error — changes kept locally');
      return false;
    }
  }

  function persistSessionRow(secId, dayIdx, rowIdx) {
    saveState(state);
    if ($('#saveIndicator')) {
      $('#saveIndicator').textContent = state.firebaseUrl ? 'Saving & syncing...' : 'Saved locally';
    }
    if (!state.firebaseUrl) return;
    const key = `${secId}|${dayIdx}|${rowIdx}`;
    clearTimeout(persistSessionRow._timers[key]);
    persistSessionRow._timers[key] = setTimeout(() => {
      delete persistSessionRow._timers[key];
      const rowObj = state.sectionsData[secId][dayIdx].attendance[rowIdx];
      if (rowObj) patchSessionRowToCloud(secId, dayIdx, rowIdx, rowObj);
    }, 600);
  }
  persistSessionRow._timers = {};

  function persist(msg) {
    saveState(state);
    if ($('#saveIndicator')) {
      $('#saveIndicator').textContent = state.firebaseUrl ? 'Saving & syncing...' : 'Saved locally';
    }
    if (state.firebaseUrl && !navigator.onLine) {
      showToast('You are not connected to the internet! Saved locally — click Sync when online.', true);
      return;
    }
    if (msg) showToast(msg);
    if (state.firebaseUrl) {
      clearTimeout(pendingPushTimer);
      pendingPushTimer = setTimeout(() => {
        pendingPushTimer = null;
        pushToCloud(true);
      }, 900);
    }
  }

  /* ---------------- Calculations (Excel Structure) ---------------- */
  function computeDayHeadcounts(day) {
    const h = day.headcounts || {};
    const cats = ['members', 'visitors', 'workers', 'altarCall', 'waterBaptism'];
    const res = {};
    cats.forEach((c) => {
      res[c] = {
        manualMale: Number((h[c] && h[c].male) || 0),
        manualFemale: Number((h[c] && h[c].female) || 0),
        male: Number((h[c] && h[c].male) || 0),
        female: Number((h[c] && h[c].female) || 0),
        total: 0
      };
    });

    let namedGenMale = 0;
    let namedGenFemale = 0;

    (day.participants || []).forEach((p) => {
      const g = p.gender === 'female' ? 'female' : 'male';
      if (g === 'female') namedGenFemale += 1;
      else namedGenMale += 1;

      if (p.role === 'member') res.members[g] += 1;
      if (p.role === 'visitor') res.visitors[g] += 1;
      if (p.role === 'worker') {
        res.workers[g] += 1;
        res.members[g] += 1; // Every worker is also counted as a member (without double-counting General Attendance)
      }
      if (p.altarCall) res.altarCall[g] += 1;
      if (p.waterBaptism) res.waterBaptism[g] += 1;
    });

    (day.altarRecords || []).forEach((a) => {
      const g = a.gender === 'female' ? 'female' : 'male';
      if (a.type === 'altar' || a.type === 'both') res.altarCall[g] += 1;
      if (a.type === 'baptism' || a.type === 'both') res.waterBaptism[g] += 1;
    });

    cats.forEach((c) => {
      res[c].total = res[c].male + res[c].female;
    });

    // General Attendance = manual (A+B+C) + unique named participants (no double-counting workers)
    const genMale = res.members.manualMale + res.visitors.manualMale + res.workers.manualMale + namedGenMale;
    const genFemale = res.members.manualFemale + res.visitors.manualFemale + res.workers.manualFemale + namedGenFemale;
    res.general = {
      male: genMale,
      female: genFemale,
      total: genMale + genFemale
    };

    return res;
  }

  function computeSection5DaySummary(secId) {
    const days = state.sectionsData[secId] || [];
    const daySummaries = days.map((d) => ({
      dayNumber: d.dayNumber,
      dayName: d.dayName || `DAY ${d.dayNumber}`,
      dateLabel: d.dateLabel,
      counts: computeDayHeadcounts(d)
    }));

    const totals = {
      general: { male: 0, female: 0, total: 0 },
      members: { male: 0, female: 0, total: 0 },
      visitors: { male: 0, female: 0, total: 0 },
      altarCall: { male: 0, female: 0, total: 0 },
      waterBaptism: { male: 0, female: 0, total: 0 },
      workers: { male: 0, female: 0, total: 0 }
    };

    daySummaries.forEach((ds) => {
      Object.keys(totals).forEach((k) => {
        totals[k].male += ds.counts[k].male;
        totals[k].female += ds.counts[k].female;
        totals[k].total += ds.counts[k].total;
      });
    });

    return { daySummaries, totals };
  }

  function computeAllSectionsSummary() {
    const bySection = {};
    SECTIONS.forEach((s) => {
      bySection[s.id] = computeSection5DaySummary(s.id);
    });

    const combinedDays = PROGRAMME_2026_DAYS.map((def, idx) => {
      const counts = {
        general: { male: 0, female: 0, total: 0 },
        members: { male: 0, female: 0, total: 0 },
        visitors: { male: 0, female: 0, total: 0 },
        altarCall: { male: 0, female: 0, total: 0 },
        waterBaptism: { male: 0, female: 0, total: 0 },
        workers: { male: 0, female: 0, total: 0 }
      };
      SECTIONS.forEach((s) => {
        const ds = bySection[s.id].daySummaries[idx];
        if (!ds) return;
        Object.keys(counts).forEach((k) => {
          counts[k].male += ds.counts[k].male;
          counts[k].female += ds.counts[k].female;
          counts[k].total += ds.counts[k].total;
        });
      });
      return {
        dayNumber: idx + 1,
        dayName: def.dayName,
        dateLabel: def.dateLabel,
        counts
      };
    });

    const grandTotals = {
      general: { male: 0, female: 0, total: 0 },
      members: { male: 0, female: 0, total: 0 },
      visitors: { male: 0, female: 0, total: 0 },
      altarCall: { male: 0, female: 0, total: 0 },
      waterBaptism: { male: 0, female: 0, total: 0 },
      workers: { male: 0, female: 0, total: 0 }
    };

    combinedDays.forEach((cd) => {
      Object.keys(grandTotals).forEach((k) => {
        grandTotals[k].male += cd.counts[k].male;
        grandTotals[k].female += cd.counts[k].female;
        grandTotals[k].total += cd.counts[k].total;
      });
    });

    return { bySection, combinedDays, grandTotals };
  }

  /* ---------------- Navigation & Pills ---------------- */
  const TAB_TITLES = {
    overview: 'Front Page & Overview',
    programme: '2026 December Retreat Programme Outline',
    registration: 'Registration & Headcount (By Section)',
    altar: 'Altar Call & Water Baptism Records',
    attendance: 'Daily Session Attendance',
    results: 'Results & Organized Master Records',
    observations: 'Daily Observation & Report Writing',
    'pa-report': 'P.A. Report — Activity & Financial Accountability',
    'corps-report': 'General Choir Report',
    album: 'Program Album — Pictures & Videos',
    report: 'Daily & 5-Day Official Reports',
    users: 'Head Usher Monitor & User Management',
    sync: 'Cloud Sync, Export & Merge',
    settings: 'Program Setup & Districts'
  };

  function getActiveTab() {
    const active = $('.nav-item.active');
    return active ? active.dataset.tab : 'overview';
  }

  function getEventShortTitle() {
    const div = (state.meta && state.meta.division) || '';
    const parts = div.split('—');
    return (parts.length > 1 ? parts[parts.length - 1] : div).trim() || 'Retreat System';
  }

  function updateProgramChrome() {
    const m = state.meta || {};
    const eventShort = getEventShortTitle();
    document.title = `DCLM Mampong Division — ${eventShort}`;
    if ($('#sidebarBrandSub')) $('#sidebarBrandSub').textContent = eventShort;
    if ($('#navProgrammeLabel')) $('#navProgrammeLabel').textContent = `${eventShort} Outline`;
    if ($('#qrObsSubtitle')) $('#qrObsSubtitle').textContent = `${m.division || 'DCLM Mampong Division'}`;
    if ($('#authBrandSub')) $('#authBrandSub').textContent = `${eventShort} • Attendance & Registration`;
    if ($('#topbarSubtitle')) $('#topbarSubtitle').textContent = `${m.ministry} • ${m.division}`;
    const activeTab = getActiveTab();
    if (activeTab === 'programme' && $('#topbarTitle')) {
      $('#topbarTitle').textContent = `${eventShort} Programme Outline`;
    }
  }

  function refreshCurrentView() {
    updateProgramChrome();
    const tab = getActiveTab();
    if (tab === 'overview') renderOverview();
    if (tab === 'programme') renderProgrammeOutline();
    if (tab === 'registration') renderRegistration();
    if (tab === 'altar') renderAltarTab();
    if (tab === 'attendance') renderAttendance();
    if (tab === 'results') renderResults();
    if (tab === 'observations') renderObservations();
    if (tab === 'pa-report') renderPaReport();
    if (tab === 'corps-report') renderCorpsReport();
    if (tab === 'album') renderAlbumTab();
    if (tab === 'report') renderReport();
    if (tab === 'users') renderUsersMonitor();
    if (tab === 'sync') renderSyncTab();
    if (tab === 'settings') renderSettings();
  }

  function switchTab(tabName) {
    $$('.nav-item').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
    $$('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tabName}`));
    $('#topbarTitle').textContent = tabName === 'programme' ? `${getEventShortTitle()} Programme Outline` : (TAB_TITLES[tabName] || 'Retreat System');
    $('#sidebar').classList.remove('open');
    try { sessionStorage.setItem('dclm_active_tab', tabName); } catch (_) {}
    refreshCurrentView();
    if (state.firebaseUrl && ['overview', 'registration', 'altar', 'attendance', 'results', 'pa-report', 'corps-report', 'report', 'users'].includes(tabName)) {
      pullFromCloud(true);
    }
    if (tabName === 'album') {
      fetchAlbumFromCloud(true);
    }
  }

  function renderSectionPills(containerId, currentSec, onSelect) {
    const wrap = $(containerId);
    wrap.innerHTML = '';
    SECTIONS.forEach((sec) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `section-pill ${sec.id === currentSec ? 'active' : ''}`;
      btn.textContent = sec.label;
      btn.addEventListener('click', () => onSelect(sec.id));
      wrap.appendChild(btn);
    });
  }

  function renderDayPills(containerId, secId, activeIndex, onSelect) {
    const wrap = $(containerId);
    wrap.innerHTML = '';
    const days = state.sectionsData[secId] || [];
    days.forEach((d, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `day-pill ${idx === activeIndex ? 'active' : ''}`;
      btn.textContent = `Day ${d.dayNumber} (${d.dateLabel || ''})`;
      btn.addEventListener('click', () => onSelect(idx));
      wrap.appendChild(btn);
    });
  }

  /* ---------------- Render: 2026 Program Outline (All 4 Sections) ---------------- */
  function renderProgrammeOutline() {
    renderSectionPills('#progSectionPills', activeSection, (secId) => {
      activeSection = secId;
      renderProgrammeOutline();
    });

    const eventTitle = getEventShortTitle().toUpperCase();
    const titles = {
      youth: `${eventTitle} PROGRAMME (YOUTHS)`,
      adult: `${eventTitle} PROGRAMME (ADULT)`,
      campus: `${eventTitle} DLCF PROGRAMME (CAMPUS)`,
      children: `${eventTitle} PROGRAMME (CHILDREN)`
    };
    $('#progOutlineHeading').textContent = titles[activeSection] || titles.youth;

    const days = PROGRAMME_2026_BY_SECTION[activeSection] || PROGRAMME_2026_DAYS;
    const thead = $('#programmeOutlineTable thead');
    const tbody = $('#programmeOutlineTable tbody');

    thead.innerHTML = `
      <tr>
        <th style="min-width:140px;">Day &amp; Date</th>
        <th>Scheduled Periods, Allocated Times &amp; Topics</th>
      </tr>
    `;

    tbody.innerHTML = days
      .map((d) => {
        const itemsHtml = d.sessions
          .map(
            (s) => `
          <div style="padding:6px 0;border-bottom:1px dashed var(--border);">
            <strong style="color:var(--primary-dark);">${escapeHtml(s.title)}:</strong>
            <span>${escapeHtml(s.topic)}</span>
          </div>`
          )
          .join('');
        return `
        <tr>
          <td><strong>${escapeHtml(d.dayName)}</strong><br><small style="color:var(--muted)">${escapeHtml(d.dateLabel)}</small></td>
          <td style="text-align:left;">${itemsHtml}</td>
        </tr>`;
      })
      .join('');
  }

  /* ---------------- Render: Overview ---------------- */
  function renderOverview() {
    const m = state.meta;
    $('#heroProgramName').textContent = m.programName;
    $('#heroVenue').textContent = m.venue;
    $('#heroDates').textContent = m.dates;
    $('#heroOfficer').textContent = m.officer;
    if (currentUser) {
      $('#sidebarRoleBadge').textContent = currentUser.role === 'head_usher' ? 'Head Usher' : 'Leader / Worker';
      $('#sidebarOfficerName').textContent = currentUser.name;
      $('#sidebarOfficerRole').textContent = currentUser.email;
    } else {
      $('#sidebarOfficerName').textContent = m.officer;
      $('#sidebarOfficerRole').textContent = m.role;
    }
    $('#topbarSubtitle').textContent = `${m.ministry} • ${m.division}`;

    const img = $('#flyerImage');
    const vid = $('#flyerVideo');
    const ph = $('#flyerPlaceholder');
    img.src = state.flyerDataUrl || 'assets/flyer.jpg';
    ph.classList.add('hidden');
    if (vid && !vid._loopBound) {
      vid._loopBound = true;
      const showVideo = () => {
        img.classList.add('hidden');
        vid.classList.remove('hidden');
        vid.currentTime = 0;
        vid.play().catch(() => {
          // If autoplay is blocked, show flyer image cleanly
          vid.classList.add('hidden');
          img.classList.remove('hidden');
        });
      };
      const showFlyerThenVideo = () => {
        vid.classList.add('hidden');
        img.classList.remove('hidden');
        clearTimeout(vid._flyerTimer);
        vid._flyerTimer = setTimeout(showVideo, 5000);
      };
      vid.addEventListener('ended', showFlyerThenVideo);
      vid.addEventListener('error', () => {
        vid.classList.add('hidden');
        img.classList.remove('hidden');
      });
      showVideo();
    }

    const all = computeAllSectionsSummary();
    const gt = all.grandTotals;

    $('#launchCountYouth').textContent = `${all.bySection.youth.totals.general.total} Total`;
    $('#launchCountCampus').textContent = `${all.bySection.campus.totals.general.total} Total`;
    $('#launchCountChildren').textContent = `${all.bySection.children.totals.general.total} Total`;
    $('#launchCountAdult').textContent = `${all.bySection.adult.totals.general.total} Total`;

    $('#kpiTotalRegistered').textContent = gt.general.total;
    $('#kpiRegBreakdown').textContent = `${gt.general.male} Male • ${gt.general.female} Female`;
    $('#kpiTotalVisitors').textContent = gt.visitors.total;
    $('#kpiVisitorsBreakdown').textContent = `${gt.visitors.male} Male • ${gt.visitors.female} Female`;
    $('#kpiAltarCall').textContent = gt.altarCall.total;
    $('#kpiAltarBreakdown').textContent = `${gt.altarCall.male} Male • ${gt.altarCall.female} Female`;
    $('#kpiBaptism').textContent = gt.waterBaptism.total;
    $('#kpiBaptismBreakdown').textContent = `${gt.waterBaptism.male} Male • ${gt.waterBaptism.female} Female`;

    // District breakdown across all sections (named participants)
    const distTotals = {};
    state.districts.forEach((d) => (distTotals[d] = { male: 0, female: 0, total: 0 }));
    let sumM = 0, sumF = 0;

    SECTIONS.forEach((s) => {
      (state.sectionsData[s.id] || []).forEach((day) => {
        (day.participants || []).forEach((p) => {
          if (!distTotals[p.district]) distTotals[p.district] = { male: 0, female: 0, total: 0 };
          if (p.gender === 'female') {
            distTotals[p.district].female += 1;
            sumF += 1;
          } else {
            distTotals[p.district].male += 1;
            sumM += 1;
          }
          distTotals[p.district].total += 1;
        });
      });
    });

    const tbody = $('#overviewDistrictTable tbody');
    tbody.innerHTML = Object.keys(distTotals)
      .map(
        (d) => `
      <tr>
        <td><strong>${escapeHtml(d)}</strong></td>
        <td>${distTotals[d].male}</td>
        <td>${distTotals[d].female}</td>
        <td><strong>${distTotals[d].total}</strong></td>
      </tr>`
      )
      .join('');
    $('#overviewDistrictTable tfoot').innerHTML = `
      <tr>
        <td>NAMED PARTICIPANTS TOTAL</td>
        <td>${sumM}</td>
        <td>${sumF}</td>
        <td>${sumM + sumF}</td>
      </tr>
    `;
  }

  /* ---------------- Render: Registration & Headcount ---------------- */
  function populateDistrictSelects() {
    const sel = $('#partDistrict');
    const filter = $('#partDistrictFilter');
    const prevSel = sel.value;
    const prevFilter = filter.value;

    sel.innerHTML = state.districts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
    filter.innerHTML =
      '<option value="">All Districts</option>' +
      state.districts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');

    if (state.districts.includes(prevSel)) sel.value = prevSel;
    if (state.districts.includes(prevFilter)) filter.value = prevFilter;
  }

  function renderRegistration() {
    renderSectionPills('#regSectionPills', activeSection, (secId) => {
      activeSection = secId;
      renderRegistration();
    });
    renderDayPills('#regDayPills', activeSection, activeRegDay, (idx) => {
      activeRegDay = idx;
      renderRegistration();
    });
    populateDistrictSelects();

    const day = state.sectionsData[activeSection][activeRegDay];
    $$('.current-sec-text').forEach((el) => (el.textContent = getSectionShort(activeSection)));
    $$('.current-day-text').forEach((el) => (el.textContent = `Day ${day.dayNumber}`));
    $('#regDayDateInput').value = day.dateLabel || '';

    renderDayHeadcountTable();
    renderParticipantsList();
  }

  function renderDayHeadcountTable() {
    const day = state.sectionsData[activeSection][activeRegDay];
    const hc = computeDayHeadcounts(day);

    const rows = [
      { key: 'members', label: 'Members (A)' },
      { key: 'visitors', label: 'Visitors / New Comers (B)' },
      { key: 'workers', label: 'Workers / Leaders (C)' },
      { key: 'altarCall', label: 'Altar Call' },
      { key: 'waterBaptism', label: 'Water Baptism' }
    ];

    const tbody = $('#dayHeadcountTable tbody');
    tbody.innerHTML = rows
      .map(
        (r) => `
      <tr>
        <td><strong>${r.label}</strong></td>
        <td><input type="number" min="0" class="table-num-input hc-input" data-cat="${r.key}" data-field="male" value="${hc[r.key].manualMale}" /></td>
        <td><input type="number" min="0" class="table-num-input hc-input" data-cat="${r.key}" data-field="female" value="${hc[r.key].manualFemale}" /></td>
        <td><strong>${hc[r.key].total}</strong> <small style="color:var(--muted)">(${hc[r.key].male}M / ${hc[r.key].female}F)</small></td>
      </tr>`
      )
      .join('');

    $('#dayHeadcountTable tfoot').innerHTML = `
      <tr>
        <td>GENERAL ATTENDANCE (A+B+C)</td>
        <td>${hc.general.male} M</td>
        <td>${hc.general.female} F</td>
        <td>${hc.general.total}</td>
      </tr>
    `;

    $$('.hc-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const cat = e.target.dataset.cat;
        const field = e.target.dataset.field;
        if (!day.headcounts) day.headcounts = {};
        if (!day.headcounts[cat]) day.headcounts[cat] = { male: 0, female: 0 };
        day.headcounts[cat][field] = Math.max(0, parseInt(e.target.value || '0', 10));
        day.headcountsUpdatedAt = Date.now();
        saveState(state);
        saveHeadcountsToCloud(activeSection, activeRegDay, day);
        renderDayHeadcountTable();
      });
    });
  }

  function renderParticipantsList() {
    const day = state.sectionsData[activeSection][activeRegDay];
    const query = ($('#partSearchInput').value || '').trim().toLowerCase();
    const distFilter = $('#partDistrictFilter').value;

    const list = (day.participants || []).filter((p) => {
      const matchDist = !distFilter || p.district === distFilter;
      const matchQuery =
        !query ||
        p.name.toLowerCase().includes(query) ||
        p.district.toLowerCase().includes(query) ||
        (p.phone || '').toLowerCase().includes(query);
      return matchDist && matchQuery;
    });

    const roleLabels = {
      member: 'Member',
      visitor: 'Visitor / New Comer',
      worker: 'Worker / Leader (Member)'
    };

    const tbody = $('#participantsListTable tbody');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--muted)">No named participants in ${escapeHtml(getSectionLabel(activeSection))} for Day ${day.dayNumber} yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (p, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${p.gender === 'female' ? 'Female' : 'Male'}</td>
        <td>${escapeHtml(p.district)}</td>
        <td>${escapeHtml(p.subLocation || '—')}</td>
        <td>${roleLabels[p.role] || 'Member'}</td>
        <td>${escapeHtml(p.phone || '—')}</td>
        <td style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-xs edit-part-btn" data-sec="${escapeHtml(activeSection)}" data-day="${activeRegDay}" data-id="${escapeHtml(p.id)}">Edit</button>
          <button type="button" class="btn btn-danger-outline btn-xs delete-part-btn" data-id="${escapeHtml(p.id)}">Remove</button>
        </td>
      </tr>`
      )
      .join('');

    $$('.edit-part-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        openEditParticipantModal(btn.dataset.sec, Number(btn.dataset.day), btn.dataset.id);
      });
    });

    $$('.delete-part-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        day.participants = day.participants.filter((p) => p.id !== id);
        persist('Participant removed');
        renderDayHeadcountTable();
        renderParticipantsList();
      });
    });
  }

  /* ---------------- Render: Altar Call & Water Baptism ---------------- */
  const RETREAT_DATES_ISO = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];

  function renderAltarTab() {
    renderSectionPills('#altarSectionPills', activeSection, (secId) => {
      activeSection = secId;
      renderAltarTab();
    });

    const distOpts = state.districts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
    [$('#altarDistrict'), $('#baptismDistrict')].forEach((sel) => {
      const prev = sel.value;
      sel.innerHTML = distOpts;
      if (state.districts.includes(prev)) sel.value = prev;
    });

    if (!$('#altarDateInput').value) {
      $('#altarDateInput').value = RETREAT_DATES_ISO[Number($('#altarDaySelect').value) || 0];
    }
    if (!$('#baptismDateInput').value) {
      $('#baptismDateInput').value = RETREAT_DATES_ISO[Number($('#baptismDaySelect').value) || 0];
    }

    $$('.current-altar-sec-text').forEach((el) => (el.textContent = getSectionShort(activeSection)));

    const days = state.sectionsData[activeSection] || [];
    let totAltarM = 0, totAltarF = 0, totBapM = 0, totBapF = 0;
    const altarRows = [];
    const bapRows = [];

    days.forEach((day, idx) => {
      const hc = computeDayHeadcounts(day);
      totAltarM += hc.altarCall.male;
      totAltarF += hc.altarCall.female;
      totBapM += hc.waterBaptism.male;
      totBapF += hc.waterBaptism.female;

      altarRows.push(`
        <tr>
          <td><strong>Day ${day.dayNumber}</strong> <small style="color:var(--muted)">(${escapeHtml(day.dateLabel)})</small></td>
          <td><input type="number" min="0" class="table-num-input altar-hc-input" data-day="${idx}" data-cat="altarCall" data-field="male" value="${hc.altarCall.manualMale}" /></td>
          <td><input type="number" min="0" class="table-num-input altar-hc-input" data-day="${idx}" data-cat="altarCall" data-field="female" value="${hc.altarCall.manualFemale}" /></td>
          <td><strong>${hc.altarCall.total}</strong></td>
        </tr>`);

      bapRows.push(`
        <tr>
          <td><strong>Day ${day.dayNumber}</strong> <small style="color:var(--muted)">(${escapeHtml(day.dateLabel)})</small></td>
          <td><input type="number" min="0" class="table-num-input altar-hc-input" data-day="${idx}" data-cat="waterBaptism" data-field="male" value="${hc.waterBaptism.manualMale}" /></td>
          <td><input type="number" min="0" class="table-num-input altar-hc-input" data-day="${idx}" data-cat="waterBaptism" data-field="female" value="${hc.waterBaptism.manualFemale}" /></td>
          <td><strong>${hc.waterBaptism.total}</strong></td>
        </tr>`);
    });

    $('#altarTotalBadge').textContent = `Total: ${totAltarM + totAltarF}`;
    $('#baptismTotalBadge').textContent = `Total: ${totBapM + totBapF}`;

    $('#altarDaySummaryTable tbody').innerHTML = altarRows.join('');
    $('#altarDaySummaryTable tfoot').innerHTML = `<tr><td>TOTAL</td><td>${totAltarM} M</td><td>${totAltarF} F</td><td>${totAltarM + totAltarF}</td></tr>`;

    $('#baptismDaySummaryTable tbody').innerHTML = bapRows.join('');
    $('#baptismDaySummaryTable tfoot').innerHTML = `<tr><td>TOTAL</td><td>${totBapM} M</td><td>${totBapF} F</td><td>${totBapM + totBapF}</td></tr>`;

    $$('.altar-hc-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const dIdx = Number(e.target.dataset.day);
        const cat = e.target.dataset.cat;
        const field = e.target.dataset.field;
        const d = state.sectionsData[activeSection][dIdx];
        if (!d.headcounts) d.headcounts = {};
        if (!d.headcounts[cat]) d.headcounts[cat] = { male: 0, female: 0 };
        d.headcounts[cat][field] = Math.max(0, parseInt(e.target.value || '0', 10));
        persist();
        renderAltarTab();
      });
    });

    // Render separate lists across all days
    const allAltar = [];
    const allBaptism = [];
    days.forEach((day, dIdx) => {
      (day.altarRecords || []).forEach((a) => {
        if (a.type === 'altar' || a.type === 'both') allAltar.push({ dIdx, dayNumber: day.dayNumber, dateLabel: day.dateLabel, a });
        if (a.type === 'baptism' || a.type === 'both') allBaptism.push({ dIdx, dayNumber: day.dayNumber, dateLabel: day.dateLabel, a });
      });
    });

    const altarTbody = $('#altarListTable tbody');
    altarTbody.innerHTML = allAltar.length
      ? allAltar
          .map(
            ({ dIdx, dayNumber, a }, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(a.name)}</strong></td>
            <td>${a.gender === 'female' ? 'Female' : 'Male'}</td>
            <td>${escapeHtml(a.district)}</td>
            <td>Day ${dayNumber} (${escapeHtml(a.recordDate || '')})</td>
            <td>${escapeHtml(a.messageTaught || '—')}</td>
            <td>${escapeHtml(a.preacher || '—')}</td>
            <td><button type="button" class="btn btn-danger-outline btn-xs del-altar-btn" data-day="${dIdx}" data-id="${escapeHtml(a.id)}">Remove</button></td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="8" style="text-align:center;color:var(--muted)">No Altar Call records in ${escapeHtml(getSectionLabel(activeSection))} yet.</td></tr>`;

    const bapTbody = $('#baptismListTable tbody');
    bapTbody.innerHTML = allBaptism.length
      ? allBaptism
          .map(
            ({ dIdx, a }, i) => `
          <tr>
            <td>${i + 1}</td>
            <td><strong>${escapeHtml(a.name)}</strong></td>
            <td>${a.gender === 'female' ? 'Female' : 'Male'}</td>
            <td>${escapeHtml(a.district)}</td>
            <td>${escapeHtml(a.recordDate || '—')}</td>
            <td>${escapeHtml(a.baptizedBy || '—')}</td>
            <td><button type="button" class="btn btn-danger-outline btn-xs del-altar-btn" data-day="${dIdx}" data-id="${escapeHtml(a.id)}">Remove</button></td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="7" style="text-align:center;color:var(--muted)">No Water Baptism records in ${escapeHtml(getSectionLabel(activeSection))} yet.</td></tr>`;

    $$('.del-altar-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dIdx = Number(btn.dataset.day);
        const d = state.sectionsData[activeSection][dIdx];
        d.altarRecords = (d.altarRecords || []).filter((a) => a.id !== btn.dataset.id);
        persist('Record removed');
        renderAltarTab();
      });
    });
  }

  /* ---------------- Render: Daily Sessions Attendance ---------------- */
  function renderAttendance() {
    renderSectionPills('#attSectionPills', activeSection, (secId) => {
      activeSection = secId;
      renderAttendance();
    });
    renderDayPills('#attDayPills', activeSection, activeAttDay, (idx) => {
      activeAttDay = idx;
      renderAttendance();
    });

    const day = state.sectionsData[activeSection][activeAttDay];
    $('.current-att-sec-text').textContent = getSectionShort(activeSection);
    $('.current-att-day-text').textContent = `Day ${day.dayNumber}`;
    $('#attDayDateLabel').textContent = `Date: ${day.dateLabel || ''}`;

    const tbody = $('#attendanceTable tbody');
    tbody.innerHTML = '';
    let maxTotal = 0;
    let maxTitle = '';

    const unlockedRows = renderAttendance._unlocked || (renderAttendance._unlocked = new Set());

    day.attendance.forEach((sess, idx) => {
      const m = sess.male === '' ? 0 : Number(sess.male);
      const f = sess.female === '' ? 0 : Number(sess.female);
      const hasVal = sess.male !== '' || sess.female !== '';
      const total = hasVal ? m + f : '';
      if (hasVal && m + f > maxTotal) {
        maxTotal = m + f;
        maxTitle = sess.title;
      }

      const rowKey = `${activeSection}|${activeAttDay}|${idx}`;
      const isEditing = unlockedRows.has(rowKey);
      const dis = isEditing ? '' : 'disabled';

      const tr = document.createElement('tr');
      if (isEditing) tr.classList.add('row-editing');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>
          <input type="text" class="input-sm att-title-input" data-idx="${idx}" value="${escapeHtml(sess.title)}" ${dis} />
          ${sess.topic ? `<div style="font-size:0.76rem;color:var(--muted);margin-top:3px;">${escapeHtml(sess.topic)}</div>` : ''}
        </td>
        <td><input type="number" min="0" class="table-num-input att-num-input" data-idx="${idx}" data-field="male" value="${sess.male}" placeholder="—" ${dis} /></td>
        <td><input type="number" min="0" class="table-num-input att-num-input" data-idx="${idx}" data-field="female" value="${sess.female}" placeholder="—" ${dis} /></td>
        <td><strong class="att-row-total">${total === '' ? '—' : total}</strong></td>
        <td><input type="text" class="input-sm att-preacher-input" data-idx="${idx}" value="${escapeHtml(sess.preacher || '')}" placeholder="—" ${dis} /></td>
        <td>
          <button type="button" class="btn ${isEditing ? 'btn-primary' : 'btn-outline'} btn-xs toggle-edit-sess-btn" data-idx="${idx}">
            ${isEditing ? 'Save' : 'Edit'}
          </button>
        </td>
      `;
      tbody.appendChild(tr);
    });

    $('#attendanceTable tfoot').innerHTML = `
      <tr>
        <td colspan="7">${escapeHtml(getSectionLabel(activeSection))} — Day ${day.dayNumber} Peak Session: ${maxTitle ? `${escapeHtml(maxTitle)} (${maxTotal})` : 'No attendance entered yet'}</td>
      </tr>
    `;

    const getLiveAttendanceDay = () => state.sectionsData[activeSection][activeAttDay];

    const updatePeakFooter = (liveDay) => {
      let peakTotal = 0;
      let peakTitle = '';
      (liveDay.attendance || []).forEach((item) => {
        const mC = item.male === '' ? 0 : Number(item.male);
        const fC = item.female === '' ? 0 : Number(item.female);
        if ((item.male !== '' || item.female !== '') && mC + fC > peakTotal) {
          peakTotal = mC + fC;
          peakTitle = item.title;
        }
      });
      const footTd = $('#attendanceTable tfoot td');
      if (footTd) {
        footTd.textContent = `${getSectionLabel(activeSection)} — Day ${liveDay.dayNumber} Peak Session: ${peakTitle ? `${peakTitle} (${peakTotal})` : 'No attendance entered yet'}`;
      }
    };

    $$('.att-num-input').forEach((inp) => {
      const saveNum = (e) => {
        const liveDay = getLiveAttendanceDay();
        const idx = Number(e.target.dataset.idx);
        const field = e.target.dataset.field;
        const val = e.target.value.trim();
        const s = liveDay.attendance[idx];
        if (!s) return;
        s[field] = val === '' ? '' : Math.max(0, parseInt(val, 10));
        s.updatedAt = Date.now();
        markSessionDirty(activeSection, activeAttDay, s, field);
        const hasVal = s.male !== '' || s.female !== '';
        const totEl = e.target.closest('tr').querySelector('.att-row-total');
        if (totEl) totEl.textContent = hasVal ? (Number(s.male) || 0) + (Number(s.female) || 0) : '—';
        updatePeakFooter(liveDay);
        persistSessionRow(activeSection, activeAttDay, idx);
      };
      inp.addEventListener('input', saveNum);
      inp.addEventListener('change', saveNum);
    });

    $$('.att-title-input').forEach((inp) => {
      const saveTitle = (e) => {
        const liveDay = getLiveAttendanceDay();
        const idx = Number(e.target.dataset.idx);
        const s = liveDay.attendance[idx];
        if (!s) return;
        s.title = e.target.value.trim() || 'ACTIVITY';
        s.updatedAt = Date.now();
        markSessionDirty(activeSection, activeAttDay, s, 'title');
        updatePeakFooter(liveDay);
        persistSessionRow(activeSection, activeAttDay, idx);
      };
      inp.addEventListener('input', saveTitle);
      inp.addEventListener('change', saveTitle);
    });

    $$('.att-preacher-input').forEach((inp) => {
      const savePreacher = (e, trimVal) => {
        const liveDay = getLiveAttendanceDay();
        const idx = Number(e.target.dataset.idx);
        const s = liveDay.attendance[idx];
        if (!s) return;
        s.preacher = trimVal ? e.target.value.trim() : e.target.value;
        s.updatedAt = Date.now();
        markSessionDirty(activeSection, activeAttDay, s, 'preacher');
        persistSessionRow(activeSection, activeAttDay, idx);
      };
      inp.addEventListener('input', (e) => savePreacher(e, false));
      inp.addEventListener('change', (e) => savePreacher(e, true));
    });

    const lockAndSaveRow = (idx) => {
      const rowKey = `${activeSection}|${activeAttDay}|${idx}`;
      unlockedRows.delete(rowKey);
      const liveDay = getLiveAttendanceDay();
      const s = liveDay.attendance[idx];
      if (s) {
        s.updatedAt = Date.now();
        saveState(state);
        patchSessionRowToCloud(activeSection, activeAttDay, idx, s);
      }
      renderAttendance();
    };

    $$('#attendanceTable tbody input').forEach((inp) => {
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          inp.blur();
          lockAndSaveRow(Number(inp.dataset.idx));
        }
      });
    });

    $$('.toggle-edit-sess-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        const rowKey = `${activeSection}|${activeAttDay}|${idx}`;
        if (unlockedRows.has(rowKey)) {
          lockAndSaveRow(idx);
        } else {
          unlockedRows.add(rowKey);
          renderAttendance();
          const maleInp = $(`#attendanceTable tbody input.att-num-input[data-idx="${idx}"][data-field="male"]`);
          if (maleInp) maleInp.focus();
        }
      });
    });
  }

  /* ---------------- Render: Results & Master Records ---------------- */
  function buildExcelSummaryRows(daySummaries, totals) {
    const bodyHtml = daySummaries
      .map((ds) => {
        const c = ds.counts;
        return `
        <tr>
          <td>${escapeHtml(ds.dayName)}</td>
          <td>${c.general.male}</td><td>${c.general.female}</td><td><strong>${c.general.total}</strong></td>
          <td>${c.members.male}</td><td>${c.members.female}</td><td><strong>${c.members.total}</strong></td>
          <td>${c.visitors.male}</td><td>${c.visitors.female}</td><td><strong>${c.visitors.total}</strong></td>
          <td>${c.altarCall.male}</td><td>${c.altarCall.female}</td><td><strong>${c.altarCall.total}</strong></td>
          <td>${c.waterBaptism.male}</td><td>${c.waterBaptism.female}</td><td><strong>${c.waterBaptism.total}</strong></td>
          <td>${c.workers.male}</td><td>${c.workers.female}</td><td><strong>${c.workers.total}</strong></td>
        </tr>`;
      })
      .join('');

    const footHtml = `
      <tr>
        <td>TOTAL</td>
        <td>${totals.general.male}</td><td>${totals.general.female}</td><td>${totals.general.total}</td>
        <td>${totals.members.male}</td><td>${totals.members.female}</td><td>${totals.members.total}</td>
        <td>${totals.visitors.male}</td><td>${totals.visitors.female}</td><td>${totals.visitors.total}</td>
        <td>${totals.altarCall.male}</td><td>${totals.altarCall.female}</td><td>${totals.altarCall.total}</td>
        <td>${totals.waterBaptism.male}</td><td>${totals.waterBaptism.female}</td><td>${totals.waterBaptism.total}</td>
        <td>${totals.workers.male}</td><td>${totals.workers.female}</td><td>${totals.workers.total}</td>
      </tr>`;

    return { bodyHtml, footHtml };
  }

  function renderResults() {
    // Filter pills: All Sections + 4 sections
    const wrap = $('#resultsSectionPills');
    wrap.innerHTML = '';
    const options = [{ id: 'all', label: 'All Sections Combined' }, ...SECTIONS];
    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `section-pill ${opt.id === activeResultsFilter ? 'active' : ''}`;
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        activeResultsFilter = opt.id;
        renderResults();
      });
      wrap.appendChild(btn);
    });

    const all = computeAllSectionsSummary();
    let daySummaries, totals;
    const eventTitle = getEventShortTitle().toUpperCase();
    if (activeResultsFilter === 'all') {
      $('#resultsTableHeading').textContent = `${eventTitle} — ALL SECTIONS COMBINED (GRAND TOTAL)`;
      daySummaries = all.combinedDays;
      totals = all.grandTotals;
      $('#sectionSplitCard').classList.remove('hidden');
    } else {
      $('#resultsTableHeading').textContent = `${eventTitle} — ${getSectionLabel(activeResultsFilter).toUpperCase()}`;
      daySummaries = all.bySection[activeResultsFilter].daySummaries;
      totals = all.bySection[activeResultsFilter].totals;
      $('#sectionSplitCard').classList.add('hidden');
    }

    const { bodyHtml, footHtml } = buildExcelSummaryRows(daySummaries, totals);
    $('#excelSummaryTable tbody').innerHTML = bodyHtml;
    $('#excelSummaryTable tfoot').innerHTML = footHtml;

    // Section-by-Section Split Table
    const splitTbody = $('#sectionSplitTable tbody');
    splitTbody.innerHTML = SECTIONS.map((s) => {
      const t = all.bySection[s.id].totals;
      return `
        <tr>
          <td><strong>${escapeHtml(s.label)}</strong></td>
          <td>${t.general.male}M / ${t.general.female}F / <strong>${t.general.total}</strong></td>
          <td>${t.members.total} (${t.members.male}M/${t.members.female}F)</td>
          <td>${t.visitors.total} (${t.visitors.male}M/${t.visitors.female}F)</td>
          <td>${t.workers.total} (${t.workers.male}M/${t.workers.female}F)</td>
          <td>${t.altarCall.total} (${t.altarCall.male}M/${t.altarCall.female}F)</td>
          <td>${t.waterBaptism.total} (${t.waterBaptism.male}M/${t.waterBaptism.female}F)</td>
        </tr>`;
    }).join('');

    const gt = all.grandTotals;
    $('#sectionSplitTable tfoot').innerHTML = `
      <tr>
        <td>ALL SECTIONS TOTAL</td>
        <td>${gt.general.male}M / ${gt.general.female}F / ${gt.general.total}</td>
        <td>${gt.members.total}</td>
        <td>${gt.visitors.total}</td>
        <td>${gt.workers.total}</td>
        <td>${gt.altarCall.total}</td>
        <td>${gt.waterBaptism.total}</td>
      </tr>
    `;

    renderResultsCharts(all, totals);
    renderFiveDayBarChart();
    renderSessionFrequencyTable();
    renderMasterParticipants();
  }

  function renderFiveDayBarChart() {
    const targetSections = activeResultsFilter === 'all' ? SECTIONS.map((s) => s.id) : [activeResultsFilter];
    const dayStats = PROGRAMME_2026_DAYS.map((def, dIdx) => {
      let peakSessionTotal = 0;
      let peakSessionName = '';
      let regTotal = 0;

      if (activeResultsFilter === 'all') {
        // Sum each day's highest session across sections, or take combined session totals
        targetSections.forEach((secId) => {
          const day = state.sectionsData[secId] && state.sectionsData[secId][dIdx];
          if (!day) return;
          regTotal += computeDayHeadcounts(day).general.total;
          let secMax = 0;
          (day.attendance || []).forEach((s) => {
            const tot = (s.male === '' ? 0 : Number(s.male)) + (s.female === '' ? 0 : Number(s.female));
            if (tot > secMax) secMax = tot;
          });
          peakSessionTotal += secMax;
        });
      } else {
        const day = state.sectionsData[activeResultsFilter] && state.sectionsData[activeResultsFilter][dIdx];
        if (day) {
          regTotal = computeDayHeadcounts(day).general.total;
          (day.attendance || []).forEach((s) => {
            const tot = (s.male === '' ? 0 : Number(s.male)) + (s.female === '' ? 0 : Number(s.female));
            if (tot > peakSessionTotal) {
              peakSessionTotal = tot;
              peakSessionName = s.title;
            }
          });
        }
      }

      const value = peakSessionTotal > 0 ? peakSessionTotal : regTotal;
      return {
        dayLabel: `Day ${dIdx + 1}`,
        dateLabel: def.dateLabel,
        value,
        subLabel: peakSessionTotal > 0 ? (peakSessionName || 'Session Peak') : (regTotal > 0 ? 'Registered' : '—')
      };
    });

    const maxVal = Math.max(...dayStats.map((d) => d.value), 1);
    const best = dayStats.reduce((a, b) => (b.value > a.value ? b : a), dayStats[0]);
    $('#peakDayBadge').textContent = best && best.value > 0 ? `Highest: ${best.dayLabel} (${best.value})` : 'Highest Day: —';

    $('#fiveDayBarChart').innerHTML = dayStats
      .map((d) => {
        const pct = d.value > 0 ? Math.max(6, Math.round((d.value / maxVal) * 100)) : 0;
        const isPeak = d.value > 0 && d.value === best.value;
        return `
        <div class="day-col">
          <div class="day-col-val">${d.value}</div>
          <div class="day-col-bar-wrap" title="${escapeHtml(d.dayLabel)}: ${d.value}">
            <div class="day-col-bar ${isPeak ? 'peak' : ''}" style="height:${pct}%"></div>
          </div>
          <div class="day-col-label">${escapeHtml(d.dayLabel)}</div>
          <div class="day-col-sub">${escapeHtml(d.dateLabel)}</div>
        </div>`;
      })
      .join('');
  }

  function renderResultsCharts(all, activeTotals) {
    // 1. Section Frequency Diagram (Youth, Campus, Children, Adult)
    const secRows = SECTIONS.map((s) => ({
      label: s.label,
      total: all.bySection[s.id].totals.general.total
    })).sort((a, b) => b.total - a.total);

    const peakVal = Math.max(...secRows.map((r) => r.total), 1);
    const topSec = secRows[0];
    $('#topSectionBadge').textContent = topSec && topSec.total > 0 ? `Highest: ${topSec.label} (${topSec.total})` : 'Highest: —';

    $('#sectionFreqChart').innerHTML = secRows
      .map((r, idx) => {
        const pct = Math.round((r.total / peakVal) * 100);
        return `
        <div class="sec-bar-row">
          <div class="sec-bar-label">
            <span>${escapeHtml(r.label)}</span>
            <strong>${r.total}</strong>
          </div>
          <div class="sec-bar-track">
            <div class="sec-bar-fill ${idx === 0 && r.total > 0 ? 'peak' : ''}" style="width:${pct}%"></div>
          </div>
        </div>`;
      })
      .join('');

    // 2. Male vs Female Pie Chart
    const m = activeTotals.general.male;
    const f = activeTotals.general.female;
    const tot = m + f;
    $('#genderRatioBadge').textContent = `Total: ${tot}`;

    if (tot === 0) {
      $('#genderPieChart').innerHTML = '<p class="helper-text">No attendance data to chart yet.</p>';
      return;
    }

    const mPct = Math.round((m / tot) * 100);
    const fPct = 100 - mPct;
    const r = 54;
    const c = 2 * Math.PI * r;
    const mDash = (m / tot) * c;

    $('#genderPieChart').innerHTML = `
      <svg width="140" height="140" viewBox="0 0 140 140" aria-label="Male vs Female Pie Chart">
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="#cf1e28" stroke-width="26" />
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="#1a3b72" stroke-width="26"
          stroke-dasharray="${mDash.toFixed(2)} ${c.toFixed(2)}"
          transform="rotate(-90 70 70)" />
        <text x="70" y="75" text-anchor="middle" font-size="14" font-weight="700" fill="#0f1f3d">${tot}</text>
      </svg>
      <div class="pie-legend">
        <div class="pie-legend-item">
          <span class="pie-dot" style="background:#1a3b72;"></span>
          <span><strong>Male:</strong> ${m} (${mPct}%)</span>
        </div>
        <div class="pie-legend-item">
          <span class="pie-dot" style="background:#cf1e28;"></span>
          <span><strong>Female:</strong> ${f} (${fPct}%)</span>
        </div>
      </div>
    `;
  }

  function getSessionFrequencyList(filterSec) {
    const targetSections = filterSec === 'all' ? SECTIONS.map((s) => s.id) : [filterSec];
    const items = [];
    targetSections.forEach((secId) => {
      (state.sectionsData[secId] || []).forEach((day) => {
        (day.attendance || []).forEach((s) => {
          const m = s.male === '' ? 0 : Number(s.male);
          const f = s.female === '' ? 0 : Number(s.female);
          const total = m + f;
          if (total > 0 || (s.preacher && s.preacher.trim())) {
            items.push({
              dayNumber: day.dayNumber,
              dateLabel: day.dateLabel,
              secShort: getSectionShort(secId),
              title: s.title,
              topic: s.topic || '',
              preacher: s.preacher || '—',
              male: m,
              female: f,
              total
            });
          }
        });
      });
    });
    items.sort((a, b) => b.total - a.total);
    return items;
  }

  function renderSessionFrequencyTable() {
    const items = getSessionFrequencyList(activeResultsFilter);
    const tbody = $('#sessionFrequencyTable tbody');
    const peakBadge = $('#freqPeakBadge');

    if (!items.length) {
      peakBadge.textContent = 'Peak: —';
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted)">No session headcounts or preachers recorded yet.</td></tr>';
      return;
    }

    const maxTotal = Math.max(...items.map((x) => x.total), 1);
    const top = items[0];
    peakBadge.textContent = `Peak: ${top.title} (${top.total})`;

    tbody.innerHTML = items
      .map((item) => {
        const pct = Math.round((item.total / maxTotal) * 100);
        return `
        <tr>
          <td>Day ${item.dayNumber} <small style="color:var(--muted)">(${escapeHtml(item.dateLabel)})</small></td>
          <td><span class="badge badge-blue">${escapeHtml(item.secShort)}</span></td>
          <td>
            <strong>${escapeHtml(item.title)}</strong>
            ${item.topic ? `<div style="font-size:0.74rem;color:var(--muted)">${escapeHtml(item.topic)}</div>` : ''}
          </td>
          <td>${escapeHtml(item.preacher)}</td>
          <td>${item.male}</td>
          <td>${item.female}</td>
          <td><strong>${item.total}</strong></td>
          <td>
            <div class="freq-bar-wrap" title="${pct}% of peak"><div class="freq-bar-fill" style="width:${pct}%"></div></div>
            <small style="margin-left:6px;color:var(--muted)">${pct}%</small>
          </td>
        </tr>`;
      })
      .join('');
  }

  function renderMasterParticipants() {
    const query = ($('#resSearchInput').value || '').trim().toLowerCase();
    const dayFilter = $('#resDayFilter').value;
    const roleFilter = $('#resRoleFilter').value;

    const targetSections = activeResultsFilter === 'all' ? SECTIONS.map((s) => s.id) : [activeResultsFilter];
    const rows = [];

    targetSections.forEach((secId) => {
      (state.sectionsData[secId] || []).forEach((day) => {
        if (dayFilter && String(day.dayNumber) !== dayFilter) return;
        (day.participants || []).forEach((p) => {
          if (roleFilter === 'member' && p.role !== 'member') return;
          if (roleFilter === 'visitor' && p.role !== 'visitor') return;
          if (roleFilter === 'worker' && p.role !== 'worker') return;
          if (roleFilter === 'altar' && !p.altarCall) return;
          if (roleFilter === 'baptism' && !p.waterBaptism) return;
          if (
            query &&
            !p.name.toLowerCase().includes(query) &&
            !p.district.toLowerCase().includes(query) &&
            !(p.phone || '').toLowerCase().includes(query)
          ) {
            return;
          }
          rows.push({ secId, secShort: getSectionShort(secId), dayIdx: day.dayNumber - 1, dayNumber: day.dayNumber, p });
        });
      });
    });

    const roleLabels = { member: 'Member', visitor: 'Visitor / New Comer', worker: 'Worker / Leader' };
    const tbody = $('#masterParticipantsTable tbody');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--muted)">No matching participant records found.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map(
        (r, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><span class="badge badge-blue">${escapeHtml(r.secShort)}</span></td>
        <td>Day ${r.dayNumber}</td>
        <td><strong>${escapeHtml(r.p.name)}</strong></td>
        <td>${r.p.gender === 'female' ? 'Female' : 'Male'}</td>
        <td>${escapeHtml(r.p.district)}</td>
        <td>${escapeHtml(r.p.subLocation || '—')}</td>
        <td>${roleLabels[r.p.role] || 'Member'}</td>
        <td>${escapeHtml(r.p.phone || '—')}</td>
        <td style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-xs master-edit-btn" data-sec="${escapeHtml(r.secId)}" data-day="${r.dayIdx}" data-id="${escapeHtml(r.p.id)}">Edit</button>
          <button type="button" class="btn btn-danger-outline btn-xs master-del-btn" data-sec="${escapeHtml(r.secId)}" data-day="${r.dayIdx}" data-id="${escapeHtml(r.p.id)}">Remove</button>
        </td>
      </tr>`
      )
      .join('');

    $$('.master-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        openEditParticipantModal(btn.dataset.sec, Number(btn.dataset.day), btn.dataset.id);
      });
    });

    $$('.master-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = state.sectionsData[btn.dataset.sec][Number(btn.dataset.day)];
        if (!d) return;
        d.participants = (d.participants || []).filter((x) => x.id !== btn.dataset.id);
        persist('Participant removed');
        renderResults();
      });
    });
  }

  /* ---------------- Duplicate Check & Edit Participant Modal ---------------- */
  function normalizeField(v) {
    return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function findExactDuplicateParticipant(candidate, excludeId = null) {
    const cName = normalizeField(candidate.name);
    const cGender = normalizeField(candidate.gender);
    const cDist = normalizeField(candidate.district);
    const cLoc = normalizeField(candidate.subLocation);
    const cRole = normalizeField(candidate.role);
    const cPhone = normalizeField(candidate.phone);

    for (const sec of SECTIONS) {
      const days = state.sectionsData[sec.id] || [];
      for (const d of days) {
        for (const p of d.participants || []) {
          if (excludeId && p.id === excludeId) continue;
          if (
            normalizeField(p.name) === cName &&
            normalizeField(p.gender) === cGender &&
            normalizeField(p.district) === cDist &&
            normalizeField(p.subLocation) === cLoc &&
            normalizeField(p.role) === cRole &&
            normalizeField(p.phone) === cPhone
          ) {
            return { section: sec.label, dayNumber: d.dayNumber, participant: p };
          }
        }
      }
    }
    return null;
  }

  let editingPartRef = null;

  function openEditParticipantModal(secId, dayIdx, partId) {
    const day = state.sectionsData[secId] && state.sectionsData[secId][dayIdx];
    const p = day && (day.participants || []).find((x) => x.id === partId);
    if (!p) return;

    editingPartRef = { secId, dayIdx, partId };
    $('#editPartDistrict').innerHTML = state.districts
      .map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`)
      .join('');
    $('#editPartSection').value = secId;
    $('#editPartDay').value = String(dayIdx);
    $('#editPartName').value = p.name || '';
    $('#editPartGender').value = p.gender || 'male';
    $('#editPartDistrict').value = p.district || state.districts[0];
    $('#editPartSubLocation').value = p.subLocation || '';
    $('#editPartRole').value = p.role || 'member';
    $('#editPartPhone').value = p.phone || '';
    $('#editPartErrorMsg').classList.add('hidden');
    $('#editPartModal').classList.remove('hidden');
  }

  function closeEditParticipantModal() {
    editingPartRef = null;
    $('#editPartModal').classList.add('hidden');
  }

  /* ---------------- Render: Observations ---------------- */
  function getSectionObs(secId) {
    if (!state.sectionObservations) state.sectionObservations = {};
    if (!state.sectionObservations[secId]) state.sectionObservations[secId] = createEmptySectionObs();
    return state.sectionObservations[secId];
  }

  async function patchSectionObsToCloud(secId, dayIdx) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url) return;
    try {
      const obs = getSectionObs(secId);
      obs.updatedAt = Date.now();
      await fetch(`${url}/retreatData/sectionObservations/${secId}.json`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(obs)
      });
      if (typeof dayIdx === 'number' && state.sectionsData[secId] && state.sectionsData[secId][dayIdx]) {
        const d = state.sectionsData[secId][dayIdx];
        await fetch(`${url}/retreatData/sectionsData/${secId}/${dayIdx}.json`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goodThings: d.goodThings || '',
            challenges: d.challenges || ''
          })
        });
      }
      showToast('Observation saved to cloud');
    } catch (err) {
      console.error('Observation PATCH failed:', err);
    }
  }

  function renderObservations() {
    const wrap = $('#obsSectionPills');
    wrap.innerHTML = '';
    REPORT_UNITS.forEach((unit) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `section-pill ${unit.id === activeObsUnit ? 'active' : ''}`;
      btn.textContent = unit.label;
      btn.addEventListener('click', () => {
        activeObsUnit = unit.id;
        renderObservations();
      });
      wrap.appendChild(btn);
    });

    const hasDays = Boolean(state.sectionsData[activeObsUnit]);
    const dayBar = $('#obsDayPills').closest('.day-bar');
    const dailyObsCard = $('#obsGoodInput').closest('.card');
    if (dayBar) dayBar.classList.toggle('hidden', !hasDays);
    if (dailyObsCard) dailyObsCard.classList.toggle('hidden', !hasDays);

    if (hasDays) {
      renderDayPills('#obsDayPills', activeObsUnit, activeObsDay, (idx) => {
        activeObsDay = idx;
        renderObservations();
      });
      const day = state.sectionsData[activeObsUnit][activeObsDay];
      $('.current-obs-day-text').textContent = `Day ${day.dayNumber}`;
      $('#obsGoodInput').value = day.goodThings || '';
      $('#obsChallengesInput').value = day.challenges || '';
    }

    // Populate QR Code for sharing
    const obsUrl = `${window.location.origin}${window.location.pathname}?mode=observe`;
    const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(obsUrl)}`;
    if ($('#qrShareLinkInput')) $('#qrShareLinkInput').value = obsUrl;
    if ($('#obsQrImage')) $('#obsQrImage').src = qrImgUrl;

    const secObs = getSectionObs(activeObsUnit);
    $$('.current-obs-sec-text').forEach((el) => (el.textContent = getSectionShort(activeObsUnit)));

    $('#overallAchievements').value = secObs.achievements || '';
    $('#overallChallenges').value = secObs.challenges || '';
    $('#overallConclusion').value = secObs.conclusion || '';
    $('#overallRecommendations').value = secObs.recommendations || '';
    $('#genObsYouth').value = secObs.genObsYouth || '';
    $('#genObsService').value = secObs.genObsService || '';
  }

  /* ---------------- Render: Daily & 5-Day Reports ---------------- */
  function renderReport() {
    const m = state.meta;
    const scope = ($('#reportScopeSelect') && $('#reportScopeSelect').value) || 'all';
    const all = computeAllSectionsSummary();

    if (scope !== 'all') {
      const dayIdx = Number(scope) - 1;
      const dayDef = PROGRAMME_2026_DAYS[dayIdx];
      const dayName = dayDef ? dayDef.dayName : `DAY ${scope}`;
      const dateLabel = dayDef ? dayDef.dateLabel : '';

      let secRows = '';
      let totGenM = 0, totGenF = 0, totMem = 0, totVis = 0, totWork = 0, totAlt = 0, totBap = 0;

      SECTIONS.forEach((s) => {
        const ds = all.bySection[s.id].daySummaries[dayIdx];
        const c = ds.counts;
        totGenM += c.general.male; totGenF += c.general.female;
        totMem += c.members.total; totVis += c.visitors.total; totWork += c.workers.total;
        totAlt += c.altarCall.total; totBap += c.waterBaptism.total;
        secRows += `
          <tr>
            <td><strong>${escapeHtml(s.label)}</strong></td>
            <td>${c.general.male}M / ${c.general.female}F / <strong>${c.general.total}</strong></td>
            <td>${c.members.total} (${c.members.male}M/${c.members.female}F)</td>
            <td>${c.visitors.total} (${c.visitors.male}M/${c.visitors.female}F)</td>
            <td>${c.workers.total} (${c.workers.male}M/${c.workers.female}F)</td>
            <td>${c.altarCall.total} (${c.altarCall.male}M/${c.altarCall.female}F)</td>
            <td>${c.waterBaptism.total} (${c.waterBaptism.male}M/${c.waterBaptism.female}F)</td>
          </tr>`;
      });

      const daySessions = [];
      SECTIONS.forEach((s) => {
        const d = state.sectionsData[s.id][dayIdx];
        (d.attendance || []).forEach((sess) => {
          const mC = sess.male === '' ? 0 : Number(sess.male);
          const fC = sess.female === '' ? 0 : Number(sess.female);
          if (mC + fC > 0 || (sess.preacher && sess.preacher.trim())) {
            daySessions.push({
              sec: s.short,
              title: sess.title,
              preacher: sess.preacher || '—',
              male: mC,
              female: fC,
              total: mC + fC
            });
          }
        });
      });

      const sessRows = daySessions.length
        ? daySessions.map((x) => `<tr><td>${escapeHtml(x.sec)}</td><td>${escapeHtml(x.title)}</td><td>${escapeHtml(x.preacher)}</td><td>${x.male}</td><td>${x.female}</td><td><strong>${x.total}</strong></td></tr>`).join('')
        : '<tr><td colspan="6">No session headcounts recorded for this day yet.</td></tr>';

      let obsHtml = '';
      SECTIONS.forEach((s) => {
        const d = state.sectionsData[s.id][dayIdx];
        if (d.goodThings || d.challenges) {
          obsHtml += `<p><strong>${escapeHtml(s.label)}:</strong></p>`;
          if (d.goodThings) obsHtml += `<p><em>Good Things:</em></p>${linesToHtmlList(d.goodThings)}`;
          if (d.challenges) obsHtml += `<p><em>Challenges:</em></p>${linesToHtmlList(d.challenges)}`;
        }
      });

      $('#reportDocument').innerHTML = `
        <div class="rep-header">
          <h2>${escapeHtml(m.ministry)}</h2>
          <h3>${escapeHtml(m.division)} — DAY ${scope} DAILY REPORT (${escapeHtml(dayName)})</h3>
        </div>
        <div class="rep-meta-grid">
          <div><strong>Program:</strong> ${escapeHtml(m.programName)}</div>
          <div><strong>Venue:</strong> ${escapeHtml(m.venue)}</div>
          <div><strong>Date:</strong> ${escapeHtml(dateLabel)} (${escapeHtml(dayName)})</div>
          <div><strong>Prepared by:</strong> ${escapeHtml(m.officer)} (${escapeHtml(m.role)})</div>
        </div>
        <h3 class="rep-section-title">Day ${scope} Headcount Summary (All Sections)</h3>
        <table class="rep-table" style="font-size:0.82rem;">
          <thead><tr><th>Section</th><th>General Att.</th><th>Members</th><th>Visitors/NC</th><th>Workers/Leaders</th><th>Altar Call</th><th>Water Baptism</th></tr></thead>
          <tbody>${secRows}</tbody>
          <tfoot><tr class="rep-total-row"><td>DAY ${scope} TOTAL</td><td>${totGenM}M / ${totGenF}F / ${totGenM + totGenF}</td><td>${totMem}</td><td>${totVis}</td><td>${totWork}</td><td>${totAlt}</td><td>${totBap}</td></tr></tfoot>
        </table>
        <h3 class="rep-section-title">Day ${scope} Session Headcounts &amp; Preachers</h3>
        <table class="rep-table" style="font-size:0.82rem;">
          <thead><tr><th>Section</th><th>Period / Session</th><th>Preacher</th><th>Male</th><th>Female</th><th>Total</th></tr></thead>
          <tbody>${sessRows}</tbody>
        </table>
        ${obsHtml ? `<h3 class="rep-section-title">Day ${scope} Observations</h3>${obsHtml}` : ''}
      `;
      return;
    }

    const buildSectionSummaryTable = (title, daySummaries, totals) => {
      const { bodyHtml, footHtml } = buildExcelSummaryRows(daySummaries, totals);
      return `
        <h3 class="rep-section-title">${escapeHtml(title)}</h3>
        <div class="table-responsive">
          <table class="rep-table" style="font-size:0.74rem;text-align:center;">
            <thead>
              <tr>
                <th rowspan="2">SUMMARY</th>
                <th colspan="3">GENERAL (A+B+C)</th>
                <th colspan="3">MEMBERS (A)</th>
                <th colspan="3">VISITORS (B)</th>
                <th colspan="3">ALTAR CALL</th>
                <th colspan="3">BAPTISM</th>
                <th colspan="3">WORKERS (C)</th>
              </tr>
              <tr>
                <th>M</th><th>F</th><th>T</th>
                <th>M</th><th>F</th><th>T</th>
                <th>M</th><th>F</th><th>T</th>
                <th>M</th><th>F</th><th>T</th>
                <th>M</th><th>F</th><th>T</th>
                <th>M</th><th>F</th><th>T</th>
              </tr>
            </thead>
            <tbody>${bodyHtml}</tbody>
            <tfoot>${footHtml}</tfoot>
          </table>
        </div>`;
    };

    let sectionsHtml = buildSectionSummaryTable(
      'ALL SECTIONS COMBINED — GRAND SUMMARY',
      all.combinedDays,
      all.grandTotals
    );

    SECTIONS.forEach((s) => {
      sectionsHtml += buildSectionSummaryTable(
        `${s.label.toUpperCase()} — 5-DAY SUMMARY`,
        all.bySection[s.id].daySummaries,
        all.bySection[s.id].totals
      );
    });

    const freqItems = getSessionFrequencyList('all');
    const freqRowsHtml = freqItems.length
      ? freqItems
          .map(
            (x) => `
          <tr>
            <td>Day ${x.dayNumber} (${escapeHtml(x.dateLabel)})</td>
            <td>${escapeHtml(x.secShort)}</td>
            <td>${escapeHtml(x.title)}</td>
            <td>${escapeHtml(x.preacher)}</td>
            <td>${x.male}</td>
            <td>${x.female}</td>
            <td><strong>${x.total}</strong></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7">No session headcounts recorded yet.</td></tr>';

    sectionsHtml += `
      <h3 class="rep-section-title">SESSION HEADCOUNT &amp; PREACHER FREQUENCY (HIGHEST TO LOWEST)</h3>
      <table class="rep-table" style="font-size:0.8rem;">
        <thead><tr><th>Day</th><th>Section</th><th>Period / Message</th><th>Preacher</th><th>Male</th><th>Female</th><th>Total</th></tr></thead>
        <tbody>${freqRowsHtml}</tbody>
      </table>`;

    let secObsReportHtml = '';
    REPORT_UNITS.forEach((s) => {
      const o = getSectionObs(s.id);
      const hasAny = o.achievements || o.challenges || o.conclusion || o.recommendations || o.genObsYouth || o.genObsService;
      if (!hasAny) return;
      secObsReportHtml += `
        <h3 class="rep-section-title">${escapeHtml(s.label.toUpperCase())} — OBSERVATIONS &amp; REPORT</h3>
        ${o.achievements ? `<p><strong>Achievements / Commendations:</strong></p>${linesToHtmlList(o.achievements)}` : ''}
        ${o.challenges ? `<p><strong>Challenges / Problems Encountered:</strong></p>${linesToHtmlList(o.challenges)}` : ''}
        ${o.conclusion ? `<p><strong>Conclusion:</strong> ${escapeHtml(o.conclusion)}</p>` : ''}
        ${o.recommendations ? `<p><strong>Recommendations / Requests:</strong></p>${linesToHtmlList(o.recommendations)}` : ''}
        ${o.genObsYouth ? `<p><strong>General Observation:</strong> ${escapeHtml(o.genObsYouth)}</p>` : ''}
        ${o.genObsService ? `<p><strong>Service, Food &amp; Logistics Notes:</strong> ${escapeHtml(o.genObsService)}</p>` : ''}
      `;
    });

    $('#reportDocument').innerHTML = `
      <div class="rep-header">
        <h2>${escapeHtml(m.ministry)}</h2>
        <h3>${escapeHtml(m.division)} — FIVE DAYS PROGRAM REPORT</h3>
      </div>

      <div class="rep-meta-grid">
        <div><strong>1. Name of Program:</strong> ${escapeHtml(m.programName)}</div>
        <div><strong>Venue:</strong> ${escapeHtml(m.venue)}</div>
        <div><strong>Date:</strong> ${escapeHtml(m.dates)}</div>
        <div><strong>Prepared by:</strong> ${escapeHtml(m.officer)} (${escapeHtml(m.role)})</div>
      </div>

      <h3 class="rep-section-title">2. Introduction</h3>
      <p>${escapeHtml(m.intro)}</p>

      ${sectionsHtml}
      ${secObsReportHtml || '<p><em>No section observations submitted yet.</em></p>'}
      ${hasPaReportData(state.paReport) ? `<div style="page-break-before:always;margin-top:24px;border-top:2px solid #cbd5e1;padding-top:16px;">${buildPaReportHtml(state.paReport)}</div>` : ''}
      ${hasAnyCorpsReportData() ? `<div style="page-break-before:always;margin-top:24px;border-top:2px solid #cbd5e1;padding-top:16px;">${buildCorpsReportsHtml()}</div>` : ''}
    `;
  }

  /* ---------------- P.A. Report (Template & Accountability) ---------------- */
  function getPaReport() {
    if (!state.paReport) state.paReport = createDefaultPaReport();
    if (!Array.isArray(state.paReport.workers)) state.paReport.workers = [];
    if (!Array.isArray(state.paReport.items)) state.paReport.items = [];
    return state.paReport;
  }

  function hasPaReportData(pa) {
    if (!pa) return false;
    return Boolean(
      (pa.workers && pa.workers.length) ||
      (pa.items && pa.items.length) ||
      pa.totalBudget ||
      pa.amountApproved ||
      pa.successes ||
      pa.challenges ||
      pa.recommendations ||
      pa.conclusion ||
      pa.finalRemarks ||
      pa.preparedBy
    );
  }

  function formatGhc(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return '0.00';
    return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatTitledLinesHtml(text) {
    const lines = String(text || '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (!lines.length) return '<p><em>None recorded.</em></p>';
    return lines
      .map((line) => {
        const idx = line.indexOf(':');
        if (idx > 0 && idx < 60) {
          const title = line.slice(0, idx).trim();
          const body = line.slice(idx + 1).trim();
          return `<p style="margin:6px 0;"><strong>${escapeHtml(title)}:</strong> ${escapeHtml(body)}</p>`;
        }
        return `<p style="margin:6px 0;">${escapeHtml(line)}</p>`;
      })
      .join('');
  }

  function computePaTotals(pa) {
    const items = Array.isArray(pa.items) ? pa.items : [];
    const totalExpenditure = items.reduce((sum, it) => {
      const t = Number(it.total);
      return sum + (Number.isFinite(t) ? t : 0);
    }, 0);
    const approved = Number(pa.amountApproved || pa.totalBudget || 0);
    const balance = (Number.isFinite(approved) ? approved : 0) - totalExpenditure;
    return { totalExpenditure, balance };
  }

  function buildPaReportHtml(pa) {
    const p = pa || createDefaultPaReport();
    const { totalExpenditure, balance } = computePaTotals(p);

    const workerRows = (p.workers || []).length
      ? p.workers
          .map(
            (w, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:left;">${escapeHtml(w.name || '')}</td>
            <td style="text-align:left;">${escapeHtml(w.section || '')}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="3">No workers recorded yet.</td></tr>';

    const itemRows = (p.items || []).length
      ? p.items
          .map(
            (it, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td style="text-align:left;">${escapeHtml(it.item || '')}</td>
            <td>${escapeHtml(it.quantity || '')}</td>
            <td style="text-align:right;">${formatGhc(it.amount)}</td>
            <td style="text-align:right;">${formatGhc(it.total)}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5">No items purchased recorded yet.</td></tr>';

    return `
      <div class="rep-header">
        <h2>P.A REPORT</h2>
        <h3>${escapeHtml(p.subtitle || 'ACTIVITY AND FINANCIAL ACCOUNTABILITY REPORT')}</h3>
        <div style="font-size:0.85rem;color:var(--muted);margin-top:4px;">${escapeHtml(state.meta.division)} • ${escapeHtml(state.meta.programName)}</div>
      </div>

      ${p.summary ? `<p>${escapeHtml(p.summary)}</p>` : ''}

      <h3 class="rep-section-title">1.0 INTRODUCTION</h3>
      <p>${escapeHtml(p.introduction || '')}</p>

      <h3 class="rep-section-title">2.0 HUMAN RESOURCE / WORKERS</h3>
      <table class="rep-table" style="font-size:0.85rem;">
        <thead><tr><th style="width:55px;">No.</th><th style="text-align:left;">Name</th><th style="text-align:left;">Section</th></tr></thead>
        <tbody>${workerRows}</tbody>
      </table>

      <h3 class="rep-section-title">3.0 BUDGET AND FINANCIAL APPROVAL</h3>
      <p style="margin:4px 0;"><strong>Total budget:</strong> GH&#8373;${formatGhc(p.totalBudget)}</p>
      <p style="margin:4px 0;"><strong>Amount approved:</strong> GH&#8373;${formatGhc(p.amountApproved)}</p>
      ${p.approvalNote ? `<p style="margin:6px 0;">${escapeHtml(p.approvalNote)}</p>` : ''}

      <h3 class="rep-section-title">4.0 ITEMS PURCHASED</h3>
      <table class="rep-table" style="font-size:0.85rem;">
        <thead>
          <tr>
            <th style="width:55px;">No.</th>
            <th style="text-align:left;">Item</th>
            <th>Quantity</th>
            <th style="text-align:right;">Amount (GH&#8373;)</th>
            <th style="text-align:right;">Total (GH&#8373;)</th>
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
      </table>
      <p style="margin:6px 0 2px;"><strong>Total expenditure:</strong> GH&#8373;${formatGhc(totalExpenditure)}</p>
      <p style="margin:2px 0 10px;"><strong>Balance remaining:</strong> GH&#8373;${formatGhc(balance)}</p>

      <h3 class="rep-section-title">5.0 SUCCESSES ACHIEVED</h3>
      ${formatTitledLinesHtml(p.successes)}

      <h3 class="rep-section-title">6.0 CHALLENGES ENCOUNTERED</h3>
      ${formatTitledLinesHtml(p.challenges)}

      <h3 class="rep-section-title">7.0 RECOMMENDATIONS</h3>
      ${formatTitledLinesHtml(p.recommendations)}

      <h3 class="rep-section-title">8.0 CONCLUSION</h3>
      <p>${escapeHtml(p.conclusion || '—')}</p>

      <h3 class="rep-section-title">9.0 FINAL REMARKS</h3>
      <p>${escapeHtml(p.finalRemarks || '—')}</p>

      <div style="margin-top:22px;padding-top:12px;border-top:1px solid #cbd5e1;font-size:0.9rem;">
        <p style="margin:4px 0;"><strong>Prepared by:</strong> ${escapeHtml(p.preparedBy || '____________________________')}</p>
        <p style="margin:4px 0;"><strong>Position:</strong> ${escapeHtml(p.position || 'P.A. Section')}</p>
        <p style="margin:10px 0 4px;"><strong>Signature:</strong> ________________________________</p>
        <p style="margin:4px 0;"><strong>Date:</strong> ${escapeHtml(p.reportDate || '____________________')}</p>
      </div>
    `;
  }

  function renderPaReportTables() {
    const pa = getPaReport();
    const wTbody = $('#paWorkersTable tbody');
    if (wTbody) {
      wTbody.innerHTML = pa.workers.length
        ? pa.workers
            .map(
              (w, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><input type="text" class="input-sm pa-worker-name" data-idx="${idx}" value="${escapeHtml(w.name || '')}" placeholder="Worker name" style="width:100%;" /></td>
            <td><input type="text" class="input-sm pa-worker-sec" data-idx="${idx}" value="${escapeHtml(w.section || '')}" placeholder="e.g. Adult, Youth, General" style="width:100%;" /></td>
            <td><button type="button" class="btn btn-outline btn-xs pa-del-worker" data-idx="${idx}">Remove</button></td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="4" style="text-align:center;color:var(--muted);">No workers added. Click "+ Add Worker" above.</td></tr>';
    }

    const iTbody = $('#paItemsTable tbody');
    if (iTbody) {
      iTbody.innerHTML = pa.items.length
        ? pa.items
            .map(
              (it, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><input type="text" class="input-sm pa-item-name" data-idx="${idx}" value="${escapeHtml(it.item || '')}" placeholder="Item name" style="width:100%;" /></td>
            <td><input type="text" class="input-sm pa-item-qty" data-idx="${idx}" value="${escapeHtml(it.quantity || '')}" placeholder="e.g. 2 or 12 pieces" style="width:100%;" /></td>
            <td><input type="number" step="0.01" class="input-sm pa-item-amt" data-idx="${idx}" value="${escapeHtml((it.amount != null ? it.amount : ''))}" placeholder="0.00" style="width:100%;" /></td>
            <td><input type="number" step="0.01" class="input-sm pa-item-tot" data-idx="${idx}" value="${escapeHtml((it.total != null ? it.total : ''))}" placeholder="0.00" style="width:100%;" /></td>
            <td><button type="button" class="btn btn-outline btn-xs pa-del-item" data-idx="${idx}">Remove</button></td>
          </tr>`
            )
            .join('')
        : '<tr><td colspan="6" style="text-align:center;color:var(--muted);">No items added. Click "+ Add Item" above.</td></tr>';
    }

    updatePaLivePreview();
  }

  function updatePaLivePreview() {
    const pa = getPaReport();
    const { totalExpenditure, balance } = computePaTotals(pa);
    if ($('#paLiveExpenditure')) $('#paLiveExpenditure').textContent = `GH₵${formatGhc(totalExpenditure)}`;
    if ($('#paLiveBalance')) $('#paLiveBalance').textContent = `GH₵${formatGhc(balance)}`;
    if ($('#paReportDocument')) $('#paReportDocument').innerHTML = buildPaReportHtml(pa);
  }

  function renderPaReport() {
    const pa = getPaReport();
    if ($('#paSubtitleInput')) $('#paSubtitleInput').value = pa.subtitle || '';
    if ($('#paPositionInput')) $('#paPositionInput').value = pa.position || 'P.A. Section';
    if ($('#paSummaryInput')) $('#paSummaryInput').value = pa.summary || '';
    if ($('#paIntroInput')) $('#paIntroInput').value = pa.introduction || '';
    if ($('#paTotalBudgetInput')) $('#paTotalBudgetInput').value = (pa.totalBudget != null ? pa.totalBudget : '');
    if ($('#paAmountApprovedInput')) $('#paAmountApprovedInput').value = (pa.amountApproved != null ? pa.amountApproved : '');
    if ($('#paApprovalNoteInput')) $('#paApprovalNoteInput').value = pa.approvalNote || '';
    if ($('#paSuccessesInput')) $('#paSuccessesInput').value = pa.successes || '';
    if ($('#paChallengesInput')) $('#paChallengesInput').value = pa.challenges || '';
    if ($('#paRecommendationsInput')) $('#paRecommendationsInput').value = pa.recommendations || '';
    if ($('#paConclusionInput')) $('#paConclusionInput').value = pa.conclusion || '';
    if ($('#paFinalRemarksInput')) $('#paFinalRemarksInput').value = pa.finalRemarks || '';
    if ($('#paPreparedByInput')) $('#paPreparedByInput').value = pa.preparedBy || '';
    if ($('#paReportDateInput')) $('#paReportDateInput').value = pa.reportDate || '';
    renderPaReportTables();
  }

  async function patchPaReportToCloud() {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !navigator.onLine) return false;
    try {
      const pa = getPaReport();
      await fetch(`${url}/retreatData/paReport.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pa)
      });
      return true;
    } catch (e) {
      console.warn('PA Report cloud patch failed:', e);
      return false;
    }
  }

  function savePaReportFromInputs(notify = false) {
    const pa = getPaReport();
    pa.subtitle = (($('#paSubtitleInput') ? $('#paSubtitleInput').value : '') || '').trim();
    pa.position = (($('#paPositionInput') ? $('#paPositionInput').value : '') || '').trim();
    pa.summary = (($('#paSummaryInput') ? $('#paSummaryInput').value : '') || '').trim();
    pa.introduction = (($('#paIntroInput') ? $('#paIntroInput').value : '') || '').trim();
    pa.totalBudget = (($('#paTotalBudgetInput') ? $('#paTotalBudgetInput').value : '') || '').trim();
    pa.amountApproved = (($('#paAmountApprovedInput') ? $('#paAmountApprovedInput').value : '') || '').trim();
    pa.approvalNote = (($('#paApprovalNoteInput') ? $('#paApprovalNoteInput').value : '') || '').trim();
    pa.successes = ($('#paSuccessesInput') ? $('#paSuccessesInput').value : '') || '';
    pa.challenges = ($('#paChallengesInput') ? $('#paChallengesInput').value : '') || '';
    pa.recommendations = ($('#paRecommendationsInput') ? $('#paRecommendationsInput').value : '') || '';
    pa.conclusion = ($('#paConclusionInput') ? $('#paConclusionInput').value : '') || '';
    pa.finalRemarks = ($('#paFinalRemarksInput') ? $('#paFinalRemarksInput').value : '') || '';
    pa.preparedBy = (($('#paPreparedByInput') ? $('#paPreparedByInput').value : '') || '').trim();
    pa.reportDate = (($('#paReportDateInput') ? $('#paReportDateInput').value : '') || '').trim();
    pa.updatedAt = Date.now();
    saveState(state);
    updatePaLivePreview();
    if (notify) {
      patchPaReportToCloud().then((ok) => {
        showToast(ok ? 'P.A. Report saved & synced to cloud!' : 'P.A. Report saved locally');
      });
    } else {
      scheduleCloudPush();
    }
  }

  function exportPaWordDoc() {
    savePaReportFromInputs(false);
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>P.A Report</title>
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 10.5pt; }
        table { border-collapse: collapse; width: 100%; margin: 10px 0; }
        th, td { border: 1px solid #888; padding: 5px 7px; }
        th { background: #e2e8f0; }
        h2, h3 { color: #1e3a8a; }
      </style>
      </head>
      <body>${buildPaReportHtml(getPaReport())}</body>
      </html>`;
    downloadFile('PA-Report.doc', html, 'application/msword');
    showToast('PA-Report.doc downloaded');
  }

  /* ---------------- General Corps Report ---------------- */
  const CORPS_SECTIONS = [
    { id: 'adult', label: 'Adult' },
    { id: 'youth', label: 'Youth' },
    { id: 'children', label: 'Children' },
    { id: 'campus', label: 'Campus' },
    { id: 'general', label: 'General (All Sections)' }
  ];
  let activeCorpsSection = 'adult';

  function getCorpsReport(secId) {
    if (!state.corpsReports) state.corpsReports = createDefaultCorpsReports();
    if (!state.corpsReports[secId]) state.corpsReports[secId] = createEmptyCorpsReport(secId);
    return state.corpsReports[secId];
  }

  function hasCorpsReportData(c) {
    if (!c) return false;
    return Boolean(c.reportTitle || c.preparedBy || c.activities || c.challenges || c.recommendations || c.remarks);
  }

  function hasAnyCorpsReportData() {
    return CORPS_SECTIONS.some((s) => hasCorpsReportData(getCorpsReport(s.id)));
  }

  function buildCorpsReportsHtml() {
    const filled = CORPS_SECTIONS.filter((s) => hasCorpsReportData(getCorpsReport(s.id)));
    const body = filled.length
      ? filled
          .map((s) => {
            const c = getCorpsReport(s.id);
            const titleText = c.reportTitle || `${s.label} Corps Report`;
            return `
              <div style="margin-bottom:22px;padding-bottom:14px;border-bottom:1px solid #e2e8f0;">
                <h3 class="rep-section-title">${escapeHtml(s.label.toUpperCase())} — ${escapeHtml(titleText)}</h3>
                ${c.preparedBy ? `<p style="margin:4px 0;"><strong>Prepared by:</strong> ${escapeHtml(c.preparedBy)}</p>` : ''}
                ${c.activities ? `<p style="margin:8px 0 4px;"><strong>Activities &amp; Achievements:</strong></p>${formatTitledLinesHtml(c.activities)}` : ''}
                ${c.challenges ? `<p style="margin:8px 0 4px;"><strong>Challenges Encountered:</strong></p>${formatTitledLinesHtml(c.challenges)}` : ''}
                ${c.recommendations ? `<p style="margin:8px 0 4px;"><strong>Recommendations:</strong></p>${formatTitledLinesHtml(c.recommendations)}` : ''}
                ${c.remarks ? `<p style="margin:8px 0 4px;"><strong>General Report / Remarks:</strong></p><p>${escapeHtml(c.remarks)}</p>` : ''}
              </div>
            `;
          })
          .join('')
      : '<p><em>No Corps Reports submitted yet. Select a section above to write and send a report.</em></p>';

    return `
      <div class="rep-header">
        <h2>GENERAL CHOIR REPORT</h2>
        <h3>${escapeHtml(state.meta.division)} • ${escapeHtml(state.meta.programName)}</h3>
      </div>
      ${body}
    `;
  }

  function renderCorpsReport() {
    const sel = $('#corpsSectionSelect');
    if (sel) sel.value = activeCorpsSection;
    const c = getCorpsReport(activeCorpsSection);
    if ($('#corpsPreparedByInput')) $('#corpsPreparedByInput').value = c.preparedBy || '';
    if ($('#corpsTitleInput')) $('#corpsTitleInput').value = c.reportTitle || '';
    if ($('#corpsActivitiesInput')) $('#corpsActivitiesInput').value = c.activities || '';
    if ($('#corpsChallengesInput')) $('#corpsChallengesInput').value = c.challenges || '';
    if ($('#corpsRecommendationsInput')) $('#corpsRecommendationsInput').value = c.recommendations || '';
    if ($('#corpsRemarksInput')) $('#corpsRemarksInput').value = c.remarks || '';
    if ($('#corpsReportDocument')) $('#corpsReportDocument').innerHTML = buildCorpsReportsHtml();
  }

  async function patchCorpsReportToCloud(secId) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !navigator.onLine) return false;
    try {
      const c = getCorpsReport(secId);
      await fetch(`${url}/retreatData/corpsReports/${secId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(c)
      });
      return true;
    } catch (e) {
      console.warn('Corps Report cloud patch failed:', e);
      return false;
    }
  }

  function saveCorpsReportFromInputs(notify = false) {
    const c = getCorpsReport(activeCorpsSection);
    c.section = activeCorpsSection;
    c.preparedBy = (($('#corpsPreparedByInput') ? $('#corpsPreparedByInput').value : '') || '').trim();
    c.reportTitle = (($('#corpsTitleInput') ? $('#corpsTitleInput').value : '') || '').trim();
    c.activities = ($('#corpsActivitiesInput') ? $('#corpsActivitiesInput').value : '') || '';
    c.challenges = ($('#corpsChallengesInput') ? $('#corpsChallengesInput').value : '') || '';
    c.recommendations = ($('#corpsRecommendationsInput') ? $('#corpsRecommendationsInput').value : '') || '';
    c.remarks = ($('#corpsRemarksInput') ? $('#corpsRemarksInput').value : '') || '';
    c.updatedAt = Date.now();
    saveState(state);
    if ($('#corpsReportDocument')) $('#corpsReportDocument').innerHTML = buildCorpsReportsHtml();
    if (notify) {
      patchCorpsReportToCloud(activeCorpsSection).then((ok) => {
        const label = (CORPS_SECTIONS.find((s) => s.id === activeCorpsSection) || {}).label || activeCorpsSection;
        showToast(ok ? `${label} Corps Report sent & synced!` : `${label} Corps Report saved locally`);
      });
    } else {
      scheduleCloudPush();
    }
  }

  function exportCorpsWordDoc() {
    saveCorpsReportFromInputs(false);
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>General Corps Report</title>
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 10.5pt; }
        h2, h3 { color: #1e3a8a; }
      </style>
      </head>
      <body>${buildCorpsReportsHtml()}</body>
      </html>`;
    downloadFile('General-Choir-Report.doc', html, 'application/msword');
    showToast('General-Choir-Report.doc downloaded');
  }

  /* ---------------- Program Album (Pictures & Videos) ---------------- */
  let albumItems = [];
  let albumFilterType = 'all';
  let albumFilterEvent = 'all';
  let albumFilteredCache = [];
  let albumLightboxIdx = -1;

  function compressImageFile(file, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Invalid image file.'));
      };
      img.onload = () => {
        try {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const out = canvas.toDataURL('image/jpeg', quality);
          URL.revokeObjectURL(objUrl);
          resolve(out);
        } catch (err) {
          URL.revokeObjectURL(objUrl);
          reject(err);
        }
      };
      img.src = objUrl;
    });
  }

  function uploadBinaryToFirebaseStorage(bucket, file, pathKey, onProgress) {
    return new Promise((resolve, reject) => {
      const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(pathKey)}`;
      const xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.timeout = 300000;
      if (xhr.upload && typeof onProgress === 'function') {
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            onProgress(Math.round((ev.loaded / ev.total) * 100));
          }
        };
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const meta = JSON.parse(xhr.responseText);
            const token = meta.downloadTokens ? `&token=${encodeURIComponent(meta.downloadTokens)}` : '';
            const dlUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(meta.name)}?alt=media${token}`;
            resolve(dlUrl);
          } catch (e) {
            reject(e);
          }
        } else {
          reject(new Error(`Storage HTTP ${xhr.status}`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error uploading to Firebase Storage'));
      xhr.ontimeout = () => reject(new Error('Video upload timed out'));
      xhr.send(file);
    });
  }

  function putJsonWithProgress(url, payload, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url, true);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.timeout = 60000;
      if (xhr.upload && typeof onProgress === 'function') {
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && ev.total > 0) {
            onProgress(Math.round((ev.loaded / ev.total) * 100));
          }
        };
      }
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(xhr.responseText);
        } else {
          reject(new Error(`HTTP ${xhr.status}`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error while uploading'));
      xhr.ontimeout = () => reject(new Error('Upload timed out'));
      xhr.send(JSON.stringify(payload));
    });
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }

  function toVideoEmbedUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    if (!u) return '';
    // YouTube watch or youtu.be
    const ytMatch = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/);
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
    // Google Drive /file/d/<ID>/view
    const gdMatch = u.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (gdMatch) return `https://drive.google.com/file/d/${gdMatch[1]}/preview`;
    return '';
  }

  function toVideoDownloadUrl(rawUrl) {
    const u = String(rawUrl || '').trim();
    const gdMatch = u.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (gdMatch) return `https://drive.google.com/uc?export=download&id=${gdMatch[1]}`;
    return u;
  }

  async function fetchAlbumFromCloud(silent) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url) {
      renderAlbumTab();
      return;
    }
    if (!navigator.onLine) {
      if (!silent) showToast('Cannot refresh album: you are offline.', true);
      renderAlbumTab();
      return;
    }
    try {
      const res = await fetch(`${url}/programAlbum.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const raw = await res.json();
      const list = [];
      if (raw && typeof raw === 'object') {
        Object.keys(raw).forEach((k) => {
          const it = raw[k];
          if (it && typeof it === 'object') {
            list.push({ ...it, id: it.id || k });
          }
        });
      }
      list.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      albumItems = list;
      if (!silent) showToast(`Album refreshed (${albumItems.length} item${albumItems.length === 1 ? '' : 's'}).`);
    } catch (err) {
      console.warn('Album fetch failed:', err);
      if (!silent) showToast('Could not load album from cloud.', true);
    }
    renderAlbumTab();
  }

  function getFilteredAlbumItems() {
    const q = ($('#albumSearchInput') ? $('#albumSearchInput').value : '').trim().toLowerCase();
    return albumItems.filter((it) => {
      if (albumFilterType !== 'all' && it.type !== albumFilterType) return false;
      if (albumFilterEvent !== 'all' && (it.eventName || '') !== albumFilterEvent) return false;
      if (q) {
        const hay = `${it.title || ''} ${it.eventName || ''} ${it.uploadedBy || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderAlbumTab() {
    const evSel = $('#albumEventFilter');
    if (evSel) {
      const events = Array.from(new Set(albumItems.map((x) => (x.eventName || '').trim()).filter(Boolean)));
      const prev = albumFilterEvent;
      evSel.innerHTML = '<option value="all">All Programs / Events</option>' +
        events.map((ev) => `<option value="${escapeHtml(ev)}">${escapeHtml(ev)}</option>`).join('');
      evSel.value = events.includes(prev) ? prev : 'all';
      albumFilterEvent = evSel.value;
    }

    const filtered = getFilteredAlbumItems();
    albumFilteredCache = filtered;
    const badge = $('#albumCountBadge');
    if (badge) {
      const photos = filtered.filter((x) => x.type === 'photo').length;
      const videos = filtered.filter((x) => x.type === 'video').length;
      badge.textContent = `Showing ${filtered.length} item(s) — ${photos} picture(s), ${videos} video(s)`;
    }

    const grid = $('#albumGrid');
    if (!grid) return;
    if (!filtered.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:28px;color:var(--muted);">No pictures or videos uploaded yet. Upload your first picture or video above!</div>';
      return;
    }

    const isHeadUsher = currentUser && currentUser.role === 'head_usher';
    grid.innerHTML = filtered
      .map((item, idx) => {
        const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '';
        const canDelete = isHeadUsher || (currentUser && item.uploadedByEmail && item.uploadedByEmail === currentUser.email);
        let thumbHtml = '';
        if (item.type === 'photo') {
          thumbHtml = `<img src="${item.dataUrl}" alt="${escapeHtml(item.title || 'Program photo')}" loading="lazy" />`;
        } else if (item.dataUrl) {
          thumbHtml = `<video src="${item.dataUrl}" preload="metadata" muted></video>`;
        } else {
          thumbHtml = `<div class="album-video-link-thumb"><div class="play-circle">&#9654;</div><span>Click to Watch Video</span></div>`;
        }

        return `
          <div class="album-card">
            <div class="album-thumb-wrap" data-album-open="${idx}">
              ${thumbHtml}
              <span class="album-type-badge">${item.type === 'photo' ? 'Photo' : 'Video'}</span>
            </div>
            <div class="album-card-body">
              <span class="album-event-tag">${escapeHtml(item.eventName || 'Program')}</span>
              <div class="album-card-title">${escapeHtml(item.title || (item.type === 'photo' ? 'Program Photo' : 'Program Video'))}</div>
              <div class="album-card-meta">By ${escapeHtml(item.uploadedBy || 'Leader')} &bull; ${escapeHtml(dateStr)}</div>
              <div class="album-card-actions">
                <button type="button" class="btn btn-outline btn-xs" data-album-open="${idx}">View</button>
                <button type="button" class="btn btn-primary btn-xs" data-album-download="${idx}">Download</button>
                ${canDelete ? `<button type="button" class="btn btn-outline btn-xs" data-album-delete="${escapeHtml(item.id)}" style="margin-left:auto;color:#b91c1c;border-color:#fecaca;">Delete</button>` : ''}
              </div>
            </div>
          </div>`;
      })
      .join('');
  }

  function downloadAlbumItem(item) {
    if (!item) return;
    if (item.dataUrl) {
      const a = document.createElement('a');
      a.href = item.dataUrl;
      const ext = item.type === 'photo' ? 'jpg' : 'mp4';
      const baseName = (item.title || item.eventName || 'dclm-media').replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40);
      a.download = item.fileName || `${baseName}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('Download started');
      return;
    }
    if (item.videoUrl) {
      const dlUrl = toVideoDownloadUrl(item.videoUrl);
      window.open(dlUrl, '_blank', 'noopener');
    }
  }

  function openAlbumLightbox(idx) {
    if (idx < 0 || idx >= albumFilteredCache.length) return;
    albumLightboxIdx = idx;
    const item = albumFilteredCache[idx];
    const modal = $('#albumLightboxModal');
    const stage = $('#albumLightboxStage');
    const titleEl = $('#albumLightboxTitle');
    const metaEl = $('#albumLightboxMeta');
    if (!modal || !stage) return;

    if (titleEl) titleEl.textContent = item.title || item.eventName || 'Media Preview';
    const dateStr = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';
    if (metaEl) metaEl.textContent = `${item.eventName || ''} • Uploaded by ${item.uploadedBy || 'Leader'} (${dateStr})`;

    if (item.type === 'photo') {
      stage.innerHTML = `<img src="${item.dataUrl}" alt="${escapeHtml(item.title || 'Photo')}" />`;
    } else if (item.dataUrl) {
      stage.innerHTML = `<video src="${item.dataUrl}" controls autoplay style="width:100%;"></video>`;
    } else {
      const embed = toVideoEmbedUrl(item.videoUrl);
      if (embed) {
        stage.innerHTML = `<iframe src="${embed}" allowfullscreen allow="autoplay; encrypted-media"></iframe>`;
      } else {
        stage.innerHTML = `<div style="text-align:center;padding:24px;"><p style="margin-bottom:12px;">External Video Link</p><a href="${escapeHtml(item.videoUrl)}" target="_blank" rel="noopener" class="btn btn-primary">Open Video in New Tab</a></div>`;
      }
    }
    modal.classList.remove('hidden');
  }

  function closeAlbumLightbox() {
    const modal = $('#albumLightboxModal');
    const stage = $('#albumLightboxStage');
    if (stage) stage.innerHTML = '';
    if (modal) modal.classList.add('hidden');
    albumLightboxIdx = -1;
  }

  async function deleteAlbumItem(itemId) {
    if (!itemId) return;
    if (!confirm('Remove this item from the Program Album?')) return;
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (url && navigator.onLine) {
      try {
        await fetch(`${url}/programAlbum/${encodeURIComponent(itemId)}.json`, { method: 'DELETE' });
      } catch (err) {
        showToast('Failed to delete from cloud.', true);
        return;
      }
    }
    albumItems = albumItems.filter((x) => x.id !== itemId);
    renderAlbumTab();
    showToast('Removed from Album');
  }

  /* ---------------- Auth & Head Usher Monitor ---------------- */
  function applyAuthSession() {
    if (!currentUser) {
      $('#authOverlay').classList.remove('hidden');
      $('#appShell').classList.add('hidden');
      return;
    }
    $('#authOverlay').classList.add('hidden');
    $('#appShell').classList.remove('hidden');

    const isHeadUsher = currentUser.role === 'head_usher';
    $$('.head-usher-only').forEach((el) => {
      el.classList.toggle('hidden', !isHeadUsher);
    });

    if (!isHeadUsher && currentUser.section && currentUser.section !== 'all') {
      activeSection = currentUser.section;
    }

    // Ensure the currently signed-in user is always registered in cloud users_by_id & local state
    if (!Array.isArray(state.users)) state.users = [];
    const existingIdx = state.users.findIndex(
      (u) => u.email && currentUser.email && u.email.toLowerCase() === currentUser.email.toLowerCase()
    );
    currentUser.lastActive = new Date().toISOString();
    if (existingIdx === -1) {
      state.users.push(currentUser);
    } else {
      state.users[existingIdx].lastActive = currentUser.lastActive;
    }
    if (!state.users_by_id) state.users_by_id = {};
    if (currentUser.id) state.users_by_id[currentUser.id] = currentUser;
    localStorage.setItem(SESSION_USER_KEY, JSON.stringify(currentUser));
    saveState(state);
    saveUserToCloud(currentUser);

    renderOverview();
  }

  function renderUsersMonitor() {
    const users = state.users || [];
    const tbody = $('#usersMonitorTable tbody');
    tbody.innerHTML = users
      .map(
        (u, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(u.name)}</strong></td>
        <td>${escapeHtml(u.email)}</td>
        <td>${escapeHtml(u.phone || '—')}</td>
        <td>${u.section === 'all' ? 'All Sections' : escapeHtml(getSectionShort(u.section || 'youth'))}</td>
        <td>${u.role === 'head_usher' ? '<span class="badge badge-amber">Head Usher</span>' : '<span class="badge badge-blue">Leader</span>'}</td>
        <td><small>${u.lastActive ? new Date(u.lastActive).toLocaleString() : '—'}</small></td>
        <td style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-xs edit-user-btn" data-id="${escapeHtml(u.id)}">Edit</button>
          <button type="button" class="btn btn-secondary btn-xs reset-pw-btn" data-id="${escapeHtml(u.id)}">Reset Password</button>
        </td>
      </tr>`
      )
      .join('');

    $$('.edit-user-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = state.users.find((x) => x.id === btn.dataset.id);
        if (!u) return;
        const newName = prompt('Full Name:', u.name);
        if (newName === null) return;
        const newPhone = prompt('Phone Number:', u.phone || '');
        if (newPhone === null) return;
        const newSec = prompt('Assigned Section (youth, campus, children, adult, or all):', u.section || 'youth');
        if (newSec === null) return;
        u.name = newName.trim() || u.name;
        u.phone = newPhone.trim();
        u.section = newSec.trim().toLowerCase() || u.section;
        u.updatedAt = Date.now();
        saveState(state);
        saveUserToCloud(u);
        showToast(`Updated details for ${u.name}`);
        renderUsersMonitor();
      });
    });

    $$('.reset-pw-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const u = state.users.find((x) => x.id === btn.dataset.id);
        if (!u) return;
        const newPw = prompt(`Enter new password for ${u.name} (${u.email}):`);
        if (!newPw || newPw.trim().length < 4) {
          if (newPw !== null) alert('Password must be at least 4 characters.');
          return;
        }
        u.password = newPw.trim();
        u.updatedAt = Date.now();
        saveState(state);
        saveUserToCloud(u);
        showToast(`Password reset for ${u.name}`);
      });
    });

    // Submission Monitor
    const submissions = [];
    SECTIONS.forEach((sec) => {
      (state.sectionsData[sec.id] || []).forEach((day) => {
        (day.participants || []).forEach((p) => {
          submissions.push({
            by: p.submittedBy || 'Unknown / Direct',
            sec: sec.short,
            day: `Day ${day.dayNumber}`,
            type: p.role === 'worker' ? 'Worker/Leader' : p.role === 'visitor' ? 'Visitor' : 'Member',
            name: p.name,
            district: p.district,
            at: p.createdAt || ''
          });
        });
        (day.altarRecords || []).forEach((a) => {
          submissions.push({
            by: a.submittedBy || 'Unknown / Direct',
            sec: sec.short,
            day: `Day ${day.dayNumber}`,
            type: a.type === 'baptism' ? 'Water Baptism' : 'Altar Call',
            name: a.name,
            district: a.district,
            at: a.createdAt || ''
          });
        });
      });
    });
    submissions.sort((a, b) => (b.at || '').localeCompare(a.at || ''));

    const subTbody = $('#submissionMonitorTable tbody');
    subTbody.innerHTML = submissions.length
      ? submissions
          .slice(0, 100)
          .map(
            (s) => `
          <tr>
            <td>${escapeHtml(s.by)}</td>
            <td><span class="badge badge-blue">${escapeHtml(s.sec)}</span></td>
            <td>${escapeHtml(s.day)}</td>
            <td>${escapeHtml(s.type)}</td>
            <td><strong>${escapeHtml(s.name)}</strong></td>
            <td>${escapeHtml(s.district)}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6" style="text-align:center;color:var(--muted)">No submissions recorded yet.</td></tr>';
  }

  /* ---------------- Render: Sync & Settings ---------------- */
  function renderSyncTab() {
    $('#firebaseUrlInput').value = state.firebaseUrl || '';
  }

  function renderSettings() {
    const m = state.meta;
    $('#setMinistry').value = m.ministry;
    $('#setDivision').value = m.division;
    $('#setProgramName').value = m.programName;
    $('#setVenue').value = m.venue;
    $('#setDates').value = m.dates;
    $('#setOfficer').value = m.officer;
    $('#setRole').value = m.role;
    $('#setIntro').value = m.intro;
    $('#setDistricts').value = state.districts.join('\n');
    loadSavedProgramsList();
  }

  function makeProgramSlug(divisionText) {
    return String(divisionText || 'program')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'program';
  }

  async function saveProgramSnapshotToCloud(progObj) {
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url || !progObj || !progObj.meta) return;
    const slug = progObj.programId || makeProgramSlug(progObj.meta.division);
    progObj.programId = slug;
    await fetch(`${url}/savedPrograms/${slug}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(progObj)
    });
  }

  async function loadSavedProgramsList() {
    const tbody = $('#savedProgramsTable tbody');
    if (!tbody) return;
    const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
    if (!url) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">Connect Firebase URL to view saved programs.</td></tr>';
      return;
    }
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">Loading saved programs...</td></tr>';
    try {
      const res = await fetch(`${url}/savedPrograms.json`);
      const map = (await res.json()) || {};
      const list = Object.entries(map).map(([key, val]) => ({ key, val })).filter((x) => x.val && x.val.meta);
      if (!list.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--muted);">No saved programs yet.</td></tr>';
        return;
      }
      const curSlug = state.programId || makeProgramSlug(state.meta.division);
      tbody.innerHTML = list
        .map(({ key, val }) => {
          const isCurrent = key === curSlug || (val.meta.division === state.meta.division && val.meta.dates === state.meta.dates);
          return `
            <tr>
              <td><strong>${escapeHtml(val.meta.division || key)}</strong></td>
              <td>${escapeHtml(val.meta.programName || '—')}</td>
              <td>${escapeHtml(val.meta.dates || '—')}</td>
              <td>${isCurrent ? '<span class="badge badge-green">Active Now</span>' : '<span class="badge badge-blue">Saved</span>'}</td>
              <td>
                ${
                  isCurrent
                    ? '<span style="font-size:0.8rem;color:var(--muted);">Current</span>'
                    : `<button type="button" class="btn btn-primary btn-xs switch-saved-prog-btn" data-prog-key="${escapeHtml(key)}">Switch to This</button>`
                }
              </td>
            </tr>`;
        })
        .join('');
    } catch (err) {
      console.warn('Failed to load saved programs:', err);
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#b91c1c;">Could not load saved programs.</td></tr>';
    }
  }

  /* ---------------- Exports ---------------- */
  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportExcelSummaryCsv() {
    const all = computeAllSectionsSummary();
    const isAll = activeResultsFilter === 'all';
    const eventTitle = getEventShortTitle().toUpperCase();
    const title = isAll
      ? `${eventTitle} ALL SECTIONS COMBINED`
      : `${eventTitle} ${getSectionLabel(activeResultsFilter).toUpperCase()}`;
    const daySummaries = isAll ? all.combinedDays : all.bySection[activeResultsFilter].daySummaries;
    const totals = isAll ? all.grandTotals : all.bySection[activeResultsFilter].totals;

    const lines = [
      [title],
      [],
      ['', '', 'GENERAL ATTENDANCE(A+B+C)', '', '', 'MEMBERS(A)', '', '', 'VISITORS/NEW COMERS(B)', '', '', 'ALTAR CALL', '', '', 'WATER BAPTISM', '', '', 'WORKERS/LEADERS(C)', '', ''],
      ['', 'SUMMARY', 'MALE', 'FEMALE', 'TOTAL', 'MALE', 'FEMALE', 'TOTAL', 'MALE', 'FEMALE', 'TOTAL', 'MALE', 'FEMALE', 'TOTAL', 'MALE', 'FEMALE', 'TOTAL', 'MALE', 'FEMALE', 'TOTAL']
    ];

    daySummaries.forEach((ds) => {
      const c = ds.counts;
      lines.push([
        ds.dayName, '',
        c.general.male, c.general.female, c.general.total,
        c.members.male, c.members.female, c.members.total,
        c.visitors.male, c.visitors.female, c.visitors.total,
        c.altarCall.male, c.altarCall.female, c.altarCall.total,
        c.waterBaptism.male, c.waterBaptism.female, c.waterBaptism.total,
        c.workers.male, c.workers.female, c.workers.total
      ]);
    });

    lines.push([
      'TOTAL', '',
      totals.general.male, totals.general.female, totals.general.total,
      totals.members.male, totals.members.female, totals.members.total,
      totals.visitors.male, totals.visitors.female, totals.visitors.total,
      totals.altarCall.male, totals.altarCall.female, totals.altarCall.total,
      totals.waterBaptism.male, totals.waterBaptism.female, totals.waterBaptism.total,
      totals.workers.male, totals.workers.female, totals.workers.total
    ]);

    const csv = lines
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    downloadFile(`retreat-summary-${activeResultsFilter}.csv`, csv, 'text/csv;charset=utf-8;');
    showToast('Excel Summary (.csv) downloaded');
  }

  function exportJson() {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`retreat-data-${stamp}.json`, JSON.stringify(state, null, 2), 'application/json');
    showToast('Data exported as JSON');
  }

  function exportAllParticipantsCsv() {
    const rows = [['S/N', 'Section', 'Day', 'Date', 'Full Name', 'Gender', 'District', 'Location', 'Category', 'Phone']];
    let sn = 1;
    SECTIONS.forEach((sec) => {
      (state.sectionsData[sec.id] || []).forEach((d) => {
        (d.participants || []).forEach((p) => {
          const phoneVal = p.phone ? `="${String(p.phone).trim()}"` : '';
          rows.push([
            sn++,
            sec.label,
            `Day ${d.dayNumber}`,
            d.dateLabel,
            p.name,
            p.gender === 'female' ? 'Female' : 'Male',
            p.district,
            p.subLocation || '',
            p.role === 'worker' ? 'Worker/Leader' : p.role === 'visitor' ? 'Visitor/New Comer' : 'Member',
            phoneVal
          ]);
        });
      });
    });
    const csv = rows
      .map((r) =>
        r
          .map((cell) => {
            const str = String(cell);
            return str.startsWith('="') ? str : `"${str.replace(/"/g, '""')}"`;
          })
          .join(',')
      )
      .join('\n');
    downloadFile('retreat-all-participants.csv', csv, 'text/csv;charset=utf-8;');
    showToast('All participants exported as CSV');
  }

  function exportWordDoc() {
    renderReport();
    const scope = ($('#reportScopeSelect') && $('#reportScopeSelect').value) || 'all';
    const fileLabel = scope === 'all' ? '5-Day-Program-Report.doc' : `Day-${scope}-Daily-Report.doc`;
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>Program Report</title>
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 10pt; }
        table { border-collapse: collapse; width: 100%; margin: 10px 0; }
        th, td { border: 1px solid #888; padding: 4px 6px; text-align: center; }
        th { background: #e2e8f0; }
        h2, h3 { color: #1e3a8a; }
      </style>
      </head>
      <body>${$('#reportDocument').innerHTML}</body>
      </html>`;
    downloadFile(fileLabel, html, 'application/msword');
    showToast(`${fileLabel} downloaded`);
  }

  /* ---------------- Event Listeners ---------------- */
  function bindEvents() {
    // Force Refresh App (clears stale Service Worker caches on mobile)
    if ($('#forceRefreshAppLink')) {
      $('#forceRefreshAppLink').addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          if ('serviceWorker' in navigator) {
            const regs = await navigator.serviceWorker.getRegistrations();
            await Promise.all(regs.map((r) => r.unregister()));
          }
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((k) => caches.delete(k)));
          }
        } catch (_) {}
        window.location.href = `${window.location.pathname}?refresh=${Date.now()}`;
      });
    }

    // Password Eye Toggle (Login & Register)
    const EYE_OPEN_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
    const EYE_OFF_SVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
    $$('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const input = document.getElementById(btn.dataset.togglePassword);
        if (!input) return;
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
        btn.innerHTML = show ? EYE_OFF_SVG : EYE_OPEN_SVG;
      });
    });

    // Auth Tabs & Forms
    $('#showLoginTabBtn').addEventListener('click', () => {
      $('#showLoginTabBtn').classList.add('active');
      $('#showRegisterTabBtn').classList.remove('active');
      $('#loginForm').classList.remove('hidden');
      $('#registerForm').classList.add('hidden');
    });
    $('#showRegisterTabBtn').addEventListener('click', () => {
      $('#showRegisterTabBtn').classList.add('active');
      $('#showLoginTabBtn').classList.remove('active');
      $('#registerForm').classList.remove('hidden');
      $('#loginForm').classList.add('hidden');
    });

    async function fetchUsersFastFromCloud() {
      const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
      if (!url || !navigator.onLine) return;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const [uRes, byIdRes] = await Promise.all([
          fetch(`${url}/retreatData/users.json?t=${Date.now()}`, { cache: 'no-store', signal: controller.signal }),
          fetch(`${url}/retreatData/users_by_id.json?t=${Date.now()}`, { cache: 'no-store', signal: controller.signal })
        ]);
        const uList = uRes.ok ? (await uRes.json()) : [];
        const uMap = byIdRes.ok ? (await byIdRes.json()) : {};
        const incoming = [
          ...(Array.isArray(uList) ? uList : (uList && typeof uList === 'object' ? Object.values(uList) : [])),
          ...(uMap && typeof uMap === 'object' ? Object.values(uMap) : [])
        ];
        if (!Array.isArray(state.users)) state.users = [];
        if (!state.users_by_id) state.users_by_id = {};
        incoming.forEach((incU) => {
          if (!incU || !(incU.email || '').trim()) return;
          const incEmail = incU.email.trim().toLowerCase();
          const idx = state.users.findIndex((u) => (u.email || '').trim().toLowerCase() === incEmail);
          if (idx === -1) {
            state.users.push(incU);
          } else if (Number(incU.updatedAt || 0) >= Number(state.users[idx].updatedAt || 0)) {
            state.users[idx] = { ...state.users[idx], ...incU };
          }
          if (incU.id) state.users_by_id[incU.id] = incU;
        });
        saveState(state);
      } catch (err) {
        console.warn('Fast user sync skipped/timed out:', err);
      } finally {
        clearTimeout(timer);
      }
    }

    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#loginErrorMsg');
      const submitBtn = $('#loginSubmitBtn');
      errEl.classList.add('hidden');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Signing in...';
      }
      try {
        await fetchUsersFastFromCloud();

        const email = ($('#loginEmail').value || '').trim().toLowerCase();
        const password = $('#loginPassword').value || '';

        if (!email || !email.includes('@')) {
          errEl.textContent = 'Please enter a valid Gmail address.';
          errEl.classList.remove('hidden');
          return;
        }
        if (!password) {
          errEl.textContent = 'Please enter your password.';
          errEl.classList.remove('hidden');
          return;
        }

        const matchedEmailUsers = (state.users || []).filter(
          (u) => u && (u.email || '').trim().toLowerCase() === email
        );
        if (!matchedEmailUsers.length) {
          errEl.textContent = 'No account found for this Gmail. Tap "New Leader Registration" above to create your account.';
          errEl.classList.remove('hidden');
          return;
        }

        const user = matchedEmailUsers.find(
          (u) => u.password === password || u.password === password.trim()
        );
        if (!user) {
          errEl.textContent = 'Incorrect password for this Gmail. Check for typos or ask the Head Usher to reset your password.';
          errEl.classList.remove('hidden');
          return;
        }

        user.lastActive = new Date().toISOString();
        currentUser = user;
        try {
          localStorage.setItem(SESSION_USER_KEY, JSON.stringify(user));
        } catch (storageErr) {
          console.warn('localStorage session save failed:', storageErr);
        }
        saveState(state);
        saveUserToCloud(user);
        if ($('#sidebar')) $('#sidebar').classList.remove('open');
        showToast(`Welcome, ${user.name}`);
        applyAuthSession();
        if (state.firebaseUrl) pullFromCloud(true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In to Portal';
        }
      }
    });

    $('#registerForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#regErrorMsg');
      const submitBtn = $('#regSubmitBtn');
      errEl.classList.add('hidden');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Registering...';
      }
      try {
        await fetchUsersFastFromCloud();

        const name = ($('#regUserName').value || '').trim();
        const email = ($('#regUserEmail').value || '').trim().toLowerCase();
        const phone = ($('#regUserPhone').value || '').trim();
        const role = $('#regUserRole').value;
        const section = role === 'head_usher' ? 'all' : $('#regUserSection').value;
        const password = ($('#regUserPassword').value || '').trim();

        if (!name) {
          errEl.textContent = 'Please enter your full name.';
          errEl.classList.remove('hidden');
          return;
        }
        if (!email || !email.includes('@')) {
          errEl.textContent = 'Please enter a valid Gmail address.';
          errEl.classList.remove('hidden');
          return;
        }
        if (!phone) {
          errEl.textContent = 'Please enter your phone number.';
          errEl.classList.remove('hidden');
          return;
        }
        if (password.length < 4) {
          errEl.textContent = 'Password must be at least 4 characters.';
          errEl.classList.remove('hidden');
          return;
        }
        if ((state.users || []).some((u) => u && (u.email || '').trim().toLowerCase() === email)) {
          errEl.textContent = 'This Gmail is already registered. Please sign in instead.';
          errEl.classList.remove('hidden');
          return;
        }

        const newUser = {
          id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name,
          email,
          phone,
          password,
          role,
          section,
          updatedAt: Date.now(),
          lastActive: new Date().toISOString()
        };
        if (!state.users) state.users = [];
        state.users.push(newUser);
        if (!state.users_by_id) state.users_by_id = {};
        state.users_by_id[newUser.id] = newUser;
        currentUser = newUser;
        localStorage.setItem(SESSION_USER_KEY, JSON.stringify(newUser));
        e.target.reset();
        saveState(state);
        await saveUserToCloud(newUser);
        showToast(`Registered & signed in as ${name}`);
        applyAuthSession();
        if (state.firebaseUrl) pullFromCloud(true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Register & Enter Portal';
        }
      }
    });

    $('#logoutBtn').addEventListener('click', () => {
      currentUser = null;
      try {
        localStorage.removeItem(SESSION_USER_KEY);
      } catch (_) {}
      if ($('#sidebar')) $('#sidebar').classList.remove('open');
      applyAuthSession();
    });

    $('#refreshUsersBtn').addEventListener('click', async () => {
      await pullFromCloud(false);
      renderUsersMonitor();
    });

    $$('.nav-item').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
    $$('[data-goto]').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.goto)));

    $$('[data-launch-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSection = btn.dataset.launchSection;
        switchTab('registration');
      });
    });

    $('#openSidebarBtn').addEventListener('click', () => $('#sidebar').classList.add('open'));
    $('#closeSidebarBtn').addEventListener('click', () => $('#sidebar').classList.remove('open'));

    $('#quickExportBtn').addEventListener('click', exportJson);
    $('#quickSyncBtn').addEventListener('click', async () => {
      if (!navigator.onLine) {
        showToast('Sync not successful: You are not connected to the internet.', true);
        return;
      }
      const syncBtn = $('#quickSyncBtn');
      syncBtn.classList.add('is-syncing');
      syncBtn.textContent = 'Syncing...';
      try {
        const pushedOk = await pushLocalChangesAtomically();
        if (!pushedOk) return;
        await pullFromCloud(false);
        const totalAll = computeAllSectionsSummary().grandTotals.general.total;
        showToast(`Cloud Sync Complete! All devices now match (Total: ${totalAll})`);
      } finally {
        syncBtn.classList.remove('is-syncing');
        syncBtn.textContent = 'Sync';
      }
    });

    $('#flyerUploadInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.flyerDataUrl = reader.result;
        persist('Program flyer updated');
        renderOverview();
      };
      reader.readAsDataURL(file);
    });

    $('#regDayDateInput').addEventListener('change', (e) => {
      state.sectionsData[activeSection][activeRegDay].dateLabel = e.target.value.trim();
      persist();
      renderRegistration();
    });

    // Add participant -> 100% duplicate check + auto-updates Headcount (Step B)
    $('#participantForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#partName').value.trim();
      if (!name) return;

      const phone = $('#partPhone').value.trim();
      if (phone && !/^\d{10}$/.test(phone)) {
        alert('Phone number must be exactly 10 digits (or leave it blank).');
        $('#partPhone').focus();
        return;
      }

      const candidate = {
        name,
        gender: $('#partGender').value,
        district: $('#partDistrict').value,
        subLocation: $('#partSubLocation').value.trim(),
        role: $('#partRole').value,
        phone
      };

      const dup = findExactDuplicateParticipant(candidate);
      if (dup) {
        alert(`Duplicate Error: This record already exists!\n\nName: ${candidate.name}\nFound in: ${dup.section} • Day ${dup.dayNumber}`);
        return;
      }

      const day = state.sectionsData[activeSection][activeRegDay];
      const newPart = {
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ...candidate,
        notes: '',
        submittedBy: currentUser ? `${currentUser.name} (${currentUser.email})` : '',
        createdAt: new Date().toISOString()
      };
      day.participants.unshift(newPart);

      e.target.reset();
      $('#partName').focus();

      saveState(state);
      saveParticipantToCloud(activeSection, activeRegDay, newPart);
      showToast(`Added ${name} to ${getSectionShort(activeSection)} (Day ${day.dayNumber})`);
      renderDayHeadcountTable();
      renderParticipantsList();

      const hcCard = $('#headcountStageCard');
      hcCard.style.boxShadow = '0 0 0 3px rgba(29, 78, 216, 0.35)';
      setTimeout(() => (hcCard.style.boxShadow = ''), 900);
    });

    // Edit Participant Modal handlers
    $('#closeEditModalBtn').addEventListener('click', closeEditParticipantModal);
    $('#cancelEditModalBtn').addEventListener('click', closeEditParticipantModal);
    $('#editParticipantForm').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!editingPartRef) return;
      const errEl = $('#editPartErrorMsg');
      errEl.classList.add('hidden');

      const newSec = $('#editPartSection').value;
      const newDayIdx = Number($('#editPartDay').value);
      const editPhone = $('#editPartPhone').value.trim();
      if (editPhone && !/^\d{10}$/.test(editPhone)) {
        errEl.textContent = 'Phone number must be exactly 10 digits (or leave it blank).';
        errEl.classList.remove('hidden');
        return;
      }
      const updated = {
        name: $('#editPartName').value.trim(),
        gender: $('#editPartGender').value,
        district: $('#editPartDistrict').value,
        subLocation: $('#editPartSubLocation').value.trim(),
        role: $('#editPartRole').value,
        phone: editPhone
      };
      if (!updated.name) return;

      const dup = findExactDuplicateParticipant(updated, editingPartRef.partId);
      if (dup) {
        errEl.textContent = `This record already exists in ${dup.section} • Day ${dup.dayNumber}.`;
        errEl.classList.remove('hidden');
        return;
      }

      const oldDay = state.sectionsData[editingPartRef.secId][editingPartRef.dayIdx];
      const idx = (oldDay.participants || []).findIndex((x) => x.id === editingPartRef.partId);
      if (idx === -1) {
        closeEditParticipantModal();
        return;
      }
      const existingObj = oldDay.participants[idx];
      const mergedObj = { ...existingObj, ...updated, updatedAt: new Date().toISOString() };

      if (newSec === editingPartRef.secId && newDayIdx === editingPartRef.dayIdx) {
        oldDay.participants[idx] = mergedObj;
        saveParticipantToCloud(newSec, newDayIdx, mergedObj);
      } else {
        oldDay.participants.splice(idx, 1);
        if (!Array.isArray(oldDay.deletedIds)) oldDay.deletedIds = [];
        oldDay.deletedIds.push(mergedObj.id);
        deleteParticipantFromCloud(editingPartRef.secId, editingPartRef.dayIdx, mergedObj.id);
        const targetDay = state.sectionsData[newSec][newDayIdx];
        if (!Array.isArray(targetDay.participants)) targetDay.participants = [];
        targetDay.participants.unshift(mergedObj);
        saveParticipantToCloud(newSec, newDayIdx, mergedObj);
      }

      closeEditParticipantModal();
      saveState(state);
      showToast(`Updated record for ${mergedObj.name}`);
      refreshCurrentView();
    });

    // Auto-fill date when Altar Call / Baptism program day changes
    $('#altarDaySelect').addEventListener('change', (e) => {
      $('#altarDateInput').value = RETREAT_DATES_ISO[Number(e.target.value) || 0];
    });
    $('#baptismDaySelect').addEventListener('change', (e) => {
      $('#baptismDateInput').value = RETREAT_DATES_ISO[Number(e.target.value) || 0];
    });

    // Add Altar Call record
    $('#altarForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#altarName').value.trim();
      if (!name) return;

      const dIdx = Number($('#altarDaySelect').value) || 0;
      const day = state.sectionsData[activeSection][dIdx];
      if (!day.altarRecords) day.altarRecords = [];
      const newAltar = {
        id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        gender: $('#altarGender').value,
        district: $('#altarDistrict').value,
        type: 'altar',
        recordDate: $('#altarDateInput').value,
        phone: $('#altarPhone').value.trim(),
        messageTaught: $('#altarMessage').value.trim(),
        preacher: $('#altarPreacher').value.trim(),
        submittedBy: currentUser ? `${currentUser.name} (${currentUser.email})` : '',
        createdAt: new Date().toISOString()
      };
      day.altarRecords.unshift(newAltar);

      e.target.reset();
      $('#altarDaySelect').value = String(dIdx);
      $('#altarDateInput').value = RETREAT_DATES_ISO[dIdx];
      $('#altarName').focus();
      saveState(state);
      saveAltarToCloud(activeSection, dIdx, newAltar);
      showToast(`Saved Altar Call record for ${name}`);
      renderAltarTab();
    });

    // Add Water Baptism record
    $('#baptismForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#baptismName').value.trim();
      const baptizedBy = $('#baptismMinister').value.trim();
      if (!name) return;

      const dIdx = Number($('#baptismDaySelect').value) || 0;
      const day = state.sectionsData[activeSection][dIdx];
      if (!day.altarRecords) day.altarRecords = [];
      const newBap = {
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        gender: $('#baptismGender').value,
        district: $('#baptismDistrict').value,
        type: 'baptism',
        recordDate: $('#baptismDateInput').value,
        baptizedBy,
        phone: $('#baptismPhone').value.trim(),
        submittedBy: currentUser ? `${currentUser.name} (${currentUser.email})` : '',
        createdAt: new Date().toISOString()
      };
      day.altarRecords.unshift(newBap);

      e.target.reset();
      $('#baptismDaySelect').value = String(dIdx);
      $('#baptismDateInput').value = RETREAT_DATES_ISO[dIdx];
      $('#baptismName').focus();
      saveState(state);
      saveAltarToCloud(activeSection, dIdx, newBap);
      showToast(`Saved Water Baptism record for ${name}`);
      renderAltarTab();
    });

    $('#partSearchInput').addEventListener('input', renderParticipantsList);
    $('#partDistrictFilter').addEventListener('change', renderParticipantsList);

    $('#resSearchInput').addEventListener('input', renderMasterParticipants);
    $('#resDayFilter').addEventListener('change', renderMasterParticipants);
    $('#resRoleFilter').addEventListener('change', renderMasterParticipants);
    $('#exportExcelSummaryBtn').addEventListener('click', exportExcelSummaryCsv);
    $('#printResultsBtn').addEventListener('click', () => window.print());

    $('#addCustomSessionBtn').addEventListener('click', () => {
      const title = prompt('Enter activity / session title:');
      if (!title || !title.trim()) return;
      const day = state.sectionsData[activeSection][activeAttDay];
      day.attendance.push({
        id: `d${day.dayNumber}_s_${Date.now()}`,
        title: title.trim().toUpperCase(),
        topic: '',
        male: '',
        female: '',
        preacher: ''
      });
      persist('Activity added');
      renderAttendance();
    });

    $('#obsGoodInput').addEventListener('change', (e) => {
      if (!state.sectionsData[activeObsUnit]) return;
      state.sectionsData[activeObsUnit][activeObsDay].goodThings = e.target.value;
      saveState(state);
      patchSectionObsToCloud(activeObsUnit, activeObsDay);
    });
    $('#obsChallengesInput').addEventListener('change', (e) => {
      if (!state.sectionsData[activeObsUnit]) return;
      state.sectionsData[activeObsUnit][activeObsDay].challenges = e.target.value;
      saveState(state);
      patchSectionObsToCloud(activeObsUnit, activeObsDay);
    });

    ['overallAchievements', 'overallChallenges', 'overallConclusion', 'overallRecommendations', 'genObsYouth', 'genObsService'].forEach((id) => {
      const map = {
        overallAchievements: 'achievements',
        overallChallenges: 'challenges',
        overallConclusion: 'conclusion',
        overallRecommendations: 'recommendations',
        genObsYouth: 'genObsYouth',
        genObsService: 'genObsService'
      };
      $(`#${id}`).addEventListener('change', (e) => {
        const obs = getSectionObs(activeObsUnit);
        obs[map[id]] = e.target.value;
        saveState(state);
        patchSectionObsToCloud(activeObsUnit);
      });
    });

    if ($('#copyQrLinkBtn')) {
      $('#copyQrLinkBtn').addEventListener('click', () => {
        const inp = $('#qrShareLinkInput');
        inp.select();
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(inp.value);
        showToast('Observation QR link copied!');
      });
    }

    if ($('#downloadQrBtn')) {
      $('#downloadQrBtn').addEventListener('click', () => {
        const obsUrl = $('#qrShareLinkInput').value;
        const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=420x420&data=${encodeURIComponent(obsUrl)}`;

        const canvas = document.createElement('canvas');
        canvas.width = 760;
        canvas.height = 980;
        const ctx = canvas.getContext('2d');

        // Background
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Outer Navy Border
        ctx.strokeStyle = '#1a3b72';
        ctx.lineWidth = 10;
        ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

        // Top Accent Strip
        const grad = ctx.createLinearGradient(24, 24, canvas.width - 24, 24);
        grad.addColorStop(0, '#112c54');
        grad.addColorStop(0.6, '#1fa8e0');
        grad.addColorStop(1, '#cf1e28');
        ctx.fillStyle = grad;
        ctx.fillRect(24, 24, canvas.width - 48, 16);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#112c54';
        ctx.font = 'bold 30px Segoe UI, Arial, sans-serif';
        ctx.fillText('DEEPER CHRISTIAN LIFE MINISTRY', canvas.width / 2, 165);

        ctx.fillStyle = '#cf1e28';
        ctx.font = 'bold 21px Segoe UI, Arial, sans-serif';
        ctx.fillText(`MAMPONG DIVISION • ${getEventShortTitle().toUpperCase()}`, canvas.width / 2, 202);

        ctx.fillStyle = '#0f1f3d';
        ctx.font = 'bold 20px Segoe UI, Arial, sans-serif';
        ctx.fillText('SECTION LEADERS OBSERVATION PORTAL', canvas.width / 2, 255);

        ctx.fillStyle = '#334155';
        ctx.font = '18px Segoe UI, Arial, sans-serif';
        ctx.fillText('Scan this QR code with your phone camera to select your section', canvas.width / 2, 290);
        ctx.fillText('(Youth, Campus, Children, Adult, Security, Welfare, or Prayer Band)', canvas.width / 2, 316);
        ctx.fillText('challenges, conclusions & recommendations.', canvas.width / 2, 342);

        // QR Box Frame
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.strokeRect(160, 380, 440, 440);

        ctx.fillStyle = '#64748b';
        ctx.font = '15px Segoe UI, Arial, sans-serif';
        ctx.fillText(obsUrl, canvas.width / 2, 875);

        const logoImg = new Image();
        logoImg.onload = () => {
          ctx.drawImage(logoImg, canvas.width / 2 - 42, 52, 84, 84);
          const qrImg = new Image();
          qrImg.crossOrigin = 'anonymous';
          qrImg.onload = () => {
            ctx.drawImage(qrImg, 180, 400, 400, 400);
            const a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
            a.download = 'DCLM-Observation-QR-Poster.png';
            document.body.appendChild(a);
            a.click();
            a.remove();
            showToast('QR Poster (.png) downloaded!');
          };
          qrImg.onerror = () => window.open(qrImgUrl, '_blank');
          qrImg.src = qrImgUrl;
        };
        logoImg.onerror = () => {
          const qrImg = new Image();
          qrImg.crossOrigin = 'anonymous';
          qrImg.onload = () => {
            ctx.drawImage(qrImg, 180, 400, 400, 400);
            const a = document.createElement('a');
            a.href = canvas.toDataURL('image/png');
            a.download = 'DCLM-Observation-QR-Poster.png';
            document.body.appendChild(a);
            a.click();
            a.remove();
            showToast('QR Poster (.png) downloaded!');
          };
          qrImg.src = qrImgUrl;
        };
        logoImg.src = 'assets/logo.png';
      });
    }

    if ($('#printQrBtn')) {
      $('#printQrBtn').addEventListener('click', () => {
        const obsUrl = $('#qrShareLinkInput').value;
        const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=360x360&data=${encodeURIComponent(obsUrl)}`;
        const w = window.open('', '_blank', 'width=700,height=820');
        if (!w) {
          alert('Please allow pop-ups to print the QR poster.');
          return;
        }
        w.document.write(`<!DOCTYPE html>
          <html><head><title>Print Observation QR Code</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; text-align: center; padding: 40px 24px; color: #0f1f3d; }
            .box { border: 3px solid #1a3b72; border-radius: 18px; padding: 32px 24px; max-width: 520px; margin: 0 auto; }
            h1 { margin: 8px 0 4px; font-size: 22px; color: #112c54; }
            h2 { margin: 0 0 18px; font-size: 16px; color: #cf1e28; }
            img.qr { width: 320px; height: 320px; margin: 12px 0; border: 1px solid #cbd5e1; padding: 10px; border-radius: 12px; }
            p { font-size: 14px; color: #334155; line-height: 1.5; }
            .url { font-size: 12px; color: #64748b; word-break: break-all; margin-top: 12px; }
          </style></head>
          <body>
            <div class="box">
              <h1>DEEPER CHRISTIAN LIFE MINISTRY</h1>
              <h2>MAMPONG DIVISION • ${escapeHtml(getEventShortTitle().toUpperCase())}</h2>
              <p><strong>SECTION &amp; UNIT OBSERVATION PORTAL</strong><br/>Scan this QR code with your phone camera to select your section or unit (<strong>Youth, Campus, Children, Adult, Security, Welfare, or Prayer Band</strong>) and submit observations, challenges, conclusions &amp; recommendations.</p>
              <img class="qr" src="${qrImgUrl}" onload="setTimeout(() => window.print(), 300)" />
              <div class="url">${obsUrl}</div>
            </div>
          </body></html>`);
        w.document.close();
      });
    }

    if ($('#qrObserveForm')) {
      $('#qrObserveForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const secId = $('#qrObsSection').value;
        const dayIdx = Number($('#qrObsDay').value) || 0;
        const author = $('#qrObsAuthor').value.trim();
        const tag = author ? `[${author}] ` : '';

        const appendLine = (existing, incoming) => {
          const clean = (incoming || '').trim();
          if (!clean) return existing || '';
          const entry = tag + clean;
          return existing ? `${existing}\n${entry}` : entry;
        };

        const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
        if (url) {
          try {
            const res = await fetch(`${url}/retreatData.json`);
            if (res.ok) {
              const remote = await res.json();
              if (remote && remote.sectionsData) state = mergeAppData(state, remote, true).merged;
            }
          } catch (_) {}
        }

        if (state.sectionsData[secId] && state.sectionsData[secId][dayIdx]) {
          const day = state.sectionsData[secId][dayIdx];
          day.goodThings = appendLine(day.goodThings, $('#qrObsGood').value);
          day.challenges = appendLine(day.challenges, $('#qrObsChallenges').value);
        }

        const secObs = getSectionObs(secId);
        secObs.achievements = appendLine(secObs.achievements, $('#qrObsAchievements').value);
        secObs.challenges = appendLine(secObs.challenges, $('#qrObsOverallChallenges').value);
        secObs.conclusion = appendLine(secObs.conclusion, $('#qrObsConclusion').value);
        secObs.recommendations = appendLine(secObs.recommendations, $('#qrObsRecommendations').value);
        secObs.genObsYouth = appendLine(secObs.genObsYouth, $('#qrObsGenYouth').value);
        secObs.genObsService = appendLine(secObs.genObsService, $('#qrObsGenService').value);
        secObs.updatedAt = Date.now();

        saveState(state);
        await patchSectionObsToCloud(secId, state.sectionsData[secId] ? dayIdx : undefined);

        e.target.reset();
        $('#qrObsSection').value = secId;
        $('#qrObsDay').value = String(dayIdx);
        const st = $('#qrObsStatusMsg');
        st.textContent = `Submitted successfully for ${getSectionLabel(secId)} (Day ${dayIdx + 1})! The Head Usher can now view it on their dashboard.`;
        st.classList.remove('hidden');
      });
    }

    $('#printReportBtn').addEventListener('click', () => window.print());
    $('#downloadWordBtn').addEventListener('click', exportWordDoc);
    $('#reportScopeSelect').addEventListener('change', renderReport);

    // Cloud Sync & Merge
    $('#saveFirebaseBtn').addEventListener('click', async () => {
      const url = $('#firebaseUrlInput').value.trim().replace(/\/+$/, '');
      if (!url) {
        alert('Please enter your Firebase Realtime Database URL.');
        return;
      }
      state.firebaseUrl = url;
      saveState(state);
      await pushToCloud(false);
      const st = $('#cloudSyncStatus');
      st.textContent = `Connected to ${url}`;
      st.classList.remove('hidden');
    });

    $('#pullFirebaseBtn').addEventListener('click', () => pullFromCloud(false));
    $('#exportJsonBtn').addEventListener('click', exportJson);
    $('#exportCsvBtn').addEventListener('click', exportAllParticipantsCsv);

    $('#importMergeInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const incoming = JSON.parse(reader.result);
          const { merged, addedParticipants } = mergeAppData(state, incoming);
          state = merged;
          persist('Records merged successfully');
          const msg = $('#mergeStatusMsg');
          msg.textContent = `Merge complete! Added ${addedParticipants} new participant(s).`;
          msg.classList.remove('hidden');
          renderOverview();
        } catch (err) {
          alert('Could not merge file: ' + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('#importReplaceInput').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm('Replace all current records on this device with the imported backup?')) {
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const incoming = JSON.parse(reader.result);
          if (!incoming || !incoming.sectionsData) throw new Error('Invalid backup file');
          state = incoming;
          persist('Backup restored');
          renderOverview();
        } catch (err) {
          alert('Invalid backup file: ' + err.message);
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    $('#resetAllDataBtn').addEventListener('click', () => {
      if (!confirm('Are you sure you want to clear all records and start fresh?')) return;
      const fb = state.firebaseUrl;
      state = createDefaultState();
      state.firebaseUrl = fb;
      persist('All data cleared');
      renderOverview();
    });

    $('#saveSettingsBtn').addEventListener('click', () => {
      state.meta.ministry = $('#setMinistry').value.trim();
      state.meta.division = $('#setDivision').value.trim();
      state.meta.programName = $('#setProgramName').value.trim();
      state.meta.venue = $('#setVenue').value.trim();
      state.meta.dates = $('#setDates').value.trim();
      state.meta.officer = $('#setOfficer').value.trim();
      state.meta.role = $('#setRole').value.trim();
      state.meta.intro = $('#setIntro').value.trim();
      persist('Program details saved');
      renderOverview();
    });

    $('#saveListsBtn').addEventListener('click', () => {
      const dists = $('#setDistricts').value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (dists.length) state.districts = dists;
      persist('Districts updated');
      populateDistrictSelects();
    });

    // Switch to New Program / Retreat (Keep Templates, Districts & Users)
    const switchProgBtn = $('#switchNewProgramBtn');
    if (switchProgBtn) {
      switchProgBtn.addEventListener('click', async () => {
        const divTitle = (($('#newProgDivision') ? $('#newProgDivision').value : '') || '').trim();
        const progName = (($('#newProgName') ? $('#newProgName').value : '') || '').trim();
        const venue = (($('#newProgVenue') ? $('#newProgVenue').value : '') || '').trim() || state.meta.venue;
        const dates = (($('#newProgDates') ? $('#newProgDates').value : '') || '').trim();
        if (!divTitle || !progName) {
          showToast('Please enter the New Division/Event Title and Program Name/Theme.', 'error');
          return;
        }
        if (
          !confirm(
            `Start "${divTitle}"?\n\nThis will clear the old program's participant, session, altar call, baptism, and report entries while keeping all your templates (including the P.A. Report template), districts, and registered leader/head usher accounts.`
          )
        ) {
          return;
        }
        if ($('#newProgBackupCheck') && $('#newProgBackupCheck').checked) {
          const stamp = new Date().toISOString().slice(0, 10);
          downloadFile(`retreat-backup-${stamp}.json`, JSON.stringify(state, null, 2), 'application/json');
        }

        const keptUsers = Array.isArray(state.users) ? state.users : [];
        const keptUsersById = state.users_by_id || {};
        const keptDistricts = Array.isArray(state.districts) && state.districts.length ? state.districts : [...DEFAULT_DISTRICTS];
        const keptFb = state.firebaseUrl;
        const keptFlyer = state.flyerDataUrl || '';
        const oldPa = getPaReport();
        const freshPaTemplate = {
          ...createDefaultPaReport(),
          subtitle: oldPa.subtitle || 'ACTIVITY AND FINANCIAL ACCOUNTABILITY REPORT',
          summary: oldPa.summary || createDefaultPaReport().summary,
          introduction: oldPa.introduction || createDefaultPaReport().introduction,
          position: oldPa.position || 'P.A. Section',
          updatedAt: Date.now()
        };

        const nextState = createDefaultState();
        nextState.firebaseUrl = keptFb;
        nextState.users = keptUsers;
        nextState.users_by_id = keptUsersById;
        nextState.districts = keptDistricts;
        nextState.flyerDataUrl = keptFlyer;
        nextState.meta = {
          ...state.meta,
          division: divTitle,
          programName: progName,
          venue,
          dates: dates || state.meta.dates
        };
        nextState.paReport = freshPaTemplate;

        state = nextState;
        state.programId = makeProgramSlug(divTitle);
        saveState(state);
        if (state.firebaseUrl) {
          await saveProgramSnapshotToCloud(state);
          await pushToCloud(false);
        }
        $('#newProgDivision').value = '';
        $('#newProgName').value = '';
        $('#newProgDates').value = '';
        renderSettings();
        renderOverview();
        showToast(`Switched to new program: ${divTitle}`);
      });
    }

    if ($('#refreshSavedProgramsBtn')) {
      $('#refreshSavedProgramsBtn').addEventListener('click', loadSavedProgramsList);
    }
    if ($('#savedProgramsTable')) {
      $('#savedProgramsTable').addEventListener('click', async (e) => {
        const btn = e.target.closest('.switch-saved-prog-btn');
        if (!btn) return;
        const key = btn.dataset.progKey;
        const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
        if (!key || !url) return;
        btn.disabled = true;
        btn.textContent = 'Switching...';
        try {
          await saveProgramSnapshotToCloud(state);
          const res = await fetch(`${url}/savedPrograms/${key}.json`);
          const targetProg = await res.json();
          if (!targetProg || !targetProg.sectionsData) {
            showToast('Saved program data is invalid.', 'error');
            return;
          }
          targetProg.programId = key;
          state = targetProg;
          saveState(state);
          await pushToCloud(false);
          renderSettings();
          renderOverview();
          showToast(`Switched to ${targetProg.meta.division}`);
        } catch (err) {
          console.error(err);
          showToast('Failed to switch program.', 'error');
        } finally {
          btn.disabled = false;
        }
      });
    }

    // P.A. Report Event Listeners
    const paTextIds = [
      '#paSubtitleInput', '#paPositionInput', '#paSummaryInput', '#paIntroInput',
      '#paTotalBudgetInput', '#paAmountApprovedInput', '#paApprovalNoteInput',
      '#paSuccessesInput', '#paChallengesInput', '#paRecommendationsInput',
      '#paConclusionInput', '#paFinalRemarksInput', '#paPreparedByInput', '#paReportDateInput'
    ];
    paTextIds.forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('input', () => savePaReportFromInputs(false));
    });

    if ($('#addPaWorkerBtn')) {
      $('#addPaWorkerBtn').addEventListener('click', () => {
        const pa = getPaReport();
        pa.workers.push({ name: '', section: '' });
        pa.updatedAt = Date.now();
        saveState(state);
        renderPaReportTables();
        scheduleCloudPush();
      });
    }

    if ($('#paWorkersTable')) {
      $('#paWorkersTable').addEventListener('input', (e) => {
        const idx = Number(e.target.dataset.idx);
        const pa = getPaReport();
        if (!pa.workers[idx]) return;
        if (e.target.classList.contains('pa-worker-name')) pa.workers[idx].name = e.target.value;
        if (e.target.classList.contains('pa-worker-sec')) pa.workers[idx].section = e.target.value;
        pa.updatedAt = Date.now();
        saveState(state);
        updatePaLivePreview();
        scheduleCloudPush();
      });
      $('#paWorkersTable').addEventListener('click', (e) => {
        const btn = e.target.closest('.pa-del-worker');
        if (!btn) return;
        const idx = Number(btn.dataset.idx);
        const pa = getPaReport();
        pa.workers.splice(idx, 1);
        pa.updatedAt = Date.now();
        saveState(state);
        renderPaReportTables();
        scheduleCloudPush();
      });
    }

    if ($('#addPaItemBtn')) {
      $('#addPaItemBtn').addEventListener('click', () => {
        const pa = getPaReport();
        pa.items.push({ item: '', quantity: '', amount: '', total: '' });
        pa.updatedAt = Date.now();
        saveState(state);
        renderPaReportTables();
        scheduleCloudPush();
      });
    }

    if ($('#paItemsTable')) {
      $('#paItemsTable').addEventListener('input', (e) => {
        const idx = Number(e.target.dataset.idx);
        const pa = getPaReport();
        if (!pa.items[idx]) return;
        if (e.target.classList.contains('pa-item-name')) pa.items[idx].item = e.target.value;
        if (e.target.classList.contains('pa-item-qty')) pa.items[idx].quantity = e.target.value;
        if (e.target.classList.contains('pa-item-amt')) {
          pa.items[idx].amount = e.target.value;
          const q = Number(pa.items[idx].quantity);
          const a = Number(e.target.value);
          if (Number.isFinite(q) && q > 0 && Number.isFinite(a)) {
            const calc = (q * a).toFixed(2);
            pa.items[idx].total = calc;
            const rowTr = e.target.closest('tr');
            const totEl = rowTr ? rowTr.querySelector('.pa-item-tot') : null;
            if (totEl) totEl.value = calc;
          }
        }
        if (e.target.classList.contains('pa-item-tot')) pa.items[idx].total = e.target.value;
        pa.updatedAt = Date.now();
        saveState(state);
        updatePaLivePreview();
        scheduleCloudPush();
      });
      $('#paItemsTable').addEventListener('click', (e) => {
        const btn = e.target.closest('.pa-del-item');
        if (!btn) return;
        const idx = Number(btn.dataset.idx);
        const pa = getPaReport();
        pa.items.splice(idx, 1);
        pa.updatedAt = Date.now();
        saveState(state);
        renderPaReportTables();
        scheduleCloudPush();
      });
    }

    if ($('#savePaReportBtn')) {
      $('#savePaReportBtn').addEventListener('click', () => savePaReportFromInputs(true));
    }
    if ($('#downloadPaWordBtn')) {
      $('#downloadPaWordBtn').addEventListener('click', exportPaWordDoc);
    }
    if ($('#printPaReportBtn')) {
      $('#printPaReportBtn').addEventListener('click', () => {
        savePaReportFromInputs(false);
        const win = window.open('', '_blank', 'width=850,height=950');
        if (!win) {
          window.print();
          return;
        }
        win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>P.A. Report</title><style>body{font-family:Calibri,Arial,sans-serif;padding:30px;color:#1e293b;line-height:1.5;}h2,h3{color:#1e3a8a;margin-top:16px;}table{width:100%;border-collapse:collapse;margin:10px 0;}th,td{border:1px solid #94a3b8;padding:6px 8px;}th{background:#f1f5f9;}@media print{body{padding:10px;}}</style></head><body>${buildPaReportHtml(getPaReport())}</body></html>`);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 300);
      });
    }

    // General Corps Report Event Listeners
    if ($('#corpsSectionSelect')) {
      $('#corpsSectionSelect').addEventListener('change', (e) => {
        activeCorpsSection = e.target.value || 'adult';
        renderCorpsReport();
      });
    }
    ['#corpsPreparedByInput', '#corpsTitleInput', '#corpsActivitiesInput', '#corpsChallengesInput', '#corpsRecommendationsInput', '#corpsRemarksInput'].forEach((sel) => {
      const el = $(sel);
      if (el) el.addEventListener('input', () => saveCorpsReportFromInputs(false));
    });
    if ($('#saveCorpsReportBtn')) {
      $('#saveCorpsReportBtn').addEventListener('click', () => saveCorpsReportFromInputs(true));
    }
    if ($('#saveCorpsReportBottomBtn')) {
      $('#saveCorpsReportBottomBtn').addEventListener('click', () => saveCorpsReportFromInputs(true));
    }
    if ($('#downloadCorpsWordBtn')) {
      $('#downloadCorpsWordBtn').addEventListener('click', exportCorpsWordDoc);
    }
    if ($('#printCorpsReportBtn')) {
      $('#printCorpsReportBtn').addEventListener('click', () => {
        saveCorpsReportFromInputs(false);
        const win = window.open('', '_blank', 'width=850,height=950');
        if (!win) {
          window.print();
          return;
        }
        win.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>General Corps Report</title><style>body{font-family:Calibri,Arial,sans-serif;padding:30px;color:#1e293b;line-height:1.5;}h2,h3{color:#1e3a8a;margin-top:16px;}@media print{body{padding:10px;}}</style></head><body>${buildCorpsReportsHtml()}</body></html>`);
        win.document.close();
        win.focus();
        setTimeout(() => win.print(), 300);
      });
    }

    // Program Album Event Listeners
    if ($('#refreshAlbumBtn')) {
      $('#refreshAlbumBtn').addEventListener('click', () => fetchAlbumFromCloud(false));
    }
    if ($('#albumTypePills')) {
      $('#albumTypePills').addEventListener('click', (e) => {
        const btn = e.target.closest('[data-album-type]');
        if (!btn) return;
        albumFilterType = btn.dataset.albumType;
        $$('#albumTypePills .pill-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderAlbumTab();
      });
    }
    if ($('#albumEventFilter')) {
      $('#albumEventFilter').addEventListener('change', (e) => {
        albumFilterEvent = e.target.value || 'all';
        renderAlbumTab();
      });
    }
    if ($('#albumSearchInput')) {
      $('#albumSearchInput').addEventListener('input', () => renderAlbumTab());
    }
    if ($('#albumGrid')) {
      $('#albumGrid').addEventListener('click', (e) => {
        const openBtn = e.target.closest('[data-album-open]');
        if (openBtn) {
          openAlbumLightbox(Number(openBtn.dataset.albumOpen));
          return;
        }
        const dlBtn = e.target.closest('[data-album-download]');
        if (dlBtn) {
          downloadAlbumItem(albumFilteredCache[Number(dlBtn.dataset.albumDownload)]);
          return;
        }
        const delBtn = e.target.closest('[data-album-delete]');
        if (delBtn) {
          deleteAlbumItem(delBtn.dataset.albumDelete);
        }
      });
    }
    if ($('#closeAlbumLightboxBtn')) {
      $('#closeAlbumLightboxBtn').addEventListener('click', closeAlbumLightbox);
    }
    if ($('#albumLightboxModal')) {
      $('#albumLightboxModal').addEventListener('click', (e) => {
        if (e.target.id === 'albumLightboxModal') closeAlbumLightbox();
      });
    }
    if ($('#albumPrevBtn')) {
      $('#albumPrevBtn').addEventListener('click', () => {
        if (!albumFilteredCache.length) return;
        const nextIdx = (albumLightboxIdx - 1 + albumFilteredCache.length) % albumFilteredCache.length;
        openAlbumLightbox(nextIdx);
      });
    }
    if ($('#albumNextBtn')) {
      $('#albumNextBtn').addEventListener('click', () => {
        if (!albumFilteredCache.length) return;
        const nextIdx = (albumLightboxIdx + 1) % albumFilteredCache.length;
        openAlbumLightbox(nextIdx);
      });
    }
    if ($('#albumLightboxDownloadBtn')) {
      $('#albumLightboxDownloadBtn').addEventListener('click', () => {
        if (albumLightboxIdx >= 0 && albumFilteredCache[albumLightboxIdx]) {
          downloadAlbumItem(albumFilteredCache[albumLightboxIdx]);
        }
      });
    }

    if ($('#albumPhotoForm')) {
      $('#albumPhotoForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = $('#albumPhotoStatus');
        const btn = $('#albumPhotoSubmitBtn');
        const progWrap = $('#albumPhotoProgressWrap');
        const progBar = $('#albumPhotoProgressBar');
        const files = Array.from(($('#albumPhotoFiles') && $('#albumPhotoFiles').files) || []);
        const eventName = ($('#albumPhotoEvent') ? $('#albumPhotoEvent').value : '').trim() || 'Program Album';
        const caption = ($('#albumPhotoCaption') ? $('#albumPhotoCaption').value : '').trim();
        const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');

        if (!files.length) {
          const msg = 'No picture was attached (your phone browser may have cleared the selection). Please tap Choose Picture(s) and select again.';
          if (statusEl) {
            statusEl.textContent = msg;
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
          showToast(msg, true);
          return;
        }
        if (!url || !navigator.onLine) {
          if (statusEl) {
            statusEl.textContent = 'Connect to the internet to upload pictures to the shared Album.';
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
          return;
        }

        if (btn) {
          btn.disabled = true;
          btn.textContent = `Uploading 0 / ${files.length}...`;
        }
        if (progWrap && progBar) {
          progWrap.classList.remove('hidden');
          progBar.style.width = '5%';
        }
        if (statusEl) statusEl.classList.add('hidden');

        let uploaded = 0;
        try {
          for (let i = 0; i < files.length; i++) {
            const f = files[i];
            if (btn) btn.textContent = `Uploading ${i + 1} / ${files.length}...`;
            const dataUrl = await compressImageFile(f, 1920, 0.88);
            const itemId = `alb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const item = {
              id: itemId,
              type: 'photo',
              eventName,
              title: caption || f.name.replace(/\.[^.]+$/, ''),
              fileName: f.name,
              dataUrl,
              uploadedBy: currentUser ? currentUser.name : state.meta.officer,
              uploadedByEmail: currentUser ? currentUser.email : '',
              createdAt: Date.now()
            };
            await putJsonWithProgress(`${url}/programAlbum/${itemId}.json`, item, (pct) => {
              const overall = Math.round(((i + pct / 100) / files.length) * 100);
              if (progBar) progBar.style.width = `${Math.max(5, overall)}%`;
              if (btn) btn.textContent = `Uploading ${i + 1}/${files.length} (${pct}%)...`;
            });
            albumItems.unshift(item);
            uploaded++;
          }
          $('#albumPhotoFiles').value = '';
          if ($('#albumPhotoFileCount')) $('#albumPhotoFileCount').textContent = 'You can select multiple pictures at once (HD 1920px).';
          if ($('#albumPhotoPreview')) {
            $('#albumPhotoPreview').classList.add('hidden');
            $('#albumPhotoPreview').innerHTML = '';
          }
          if ($('#albumPhotoCaption')) $('#albumPhotoCaption').value = '';
          if (statusEl) {
            statusEl.textContent = `Uploaded ${uploaded} HD picture(s) to "${eventName}"! Everyone can view and download them now.`;
            statusEl.className = 'status-banner';
            statusEl.classList.remove('hidden');
          }
          renderAlbumTab();
        } catch (err) {
          console.error('Album photo upload failed:', err);
          if (statusEl) {
            statusEl.textContent = `Upload stopped (${err.message}). Uploaded ${uploaded} of ${files.length}.`;
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
        } finally {
          if (progWrap) progWrap.classList.add('hidden');
          if (progBar) progBar.style.width = '0%';
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Upload Picture(s) to Album';
          }
        }
      });
    }

    if ($('#albumPhotoFiles')) {
      $('#albumPhotoFiles').addEventListener('change', (e) => {
        const files = Array.from((e.target.files) || []);
        const count = files.length;
        const badge = $('#albumPhotoFileCount');
        const strip = $('#albumPhotoPreview');
        if (badge) {
          badge.textContent = count
            ? `${count} picture(s) selected — tap "Upload Picture(s) to Album" below.`
            : 'You can select multiple pictures at once (HD 1920px).';
        }
        if (strip) {
          if (!count) {
            strip.classList.add('hidden');
            strip.innerHTML = '';
          } else {
            strip.classList.remove('hidden');
            strip.innerHTML = files
              .slice(0, 8)
              .map((f) => {
                const mb = (f.size / (1024 * 1024)).toFixed(1);
                return `<div class="album-preview-chip"><span>&#128247; ${escapeHtml(f.name.slice(0, 20))} (${mb}MB)</span></div>`;
              })
              .join('') + (count > 8 ? `<div class="album-preview-chip">+${count - 8} more</div>` : '');
          }
        }
      });
    }
    if ($('#albumVideoFile')) {
      $('#albumVideoFile').addEventListener('change', (e) => {
        const files = Array.from((e.target.files) || []);
        const count = files.length;
        const badge = $('#albumVideoFileCount');
        const strip = $('#albumVideoPreview');
        const maxBytes = 15 * 1024 * 1024;
        const hasBucket = Boolean((state.storageBucket || '').trim());
        const oversized = !hasBucket && files.some((f) => f.size > maxBytes);
        if ($('#albumLargeVideoHelper')) {
          $('#albumLargeVideoHelper').classList.toggle('hidden', !oversized);
        }
        if (badge) {
          badge.textContent = count
            ? (oversized ? `${count} video(s) selected — file is over 15 MB (use Google Drive link below).` : `${count} video(s) selected — uploading now...`)
            : 'Select short clips (up to 15 MB) to upload directly, or paste a Google Drive / YouTube link below for large HD videos (100 MB+).';
        }
        if (strip) {
          if (!count) {
            strip.classList.add('hidden');
            strip.innerHTML = '';
          } else {
            strip.classList.remove('hidden');
            strip.innerHTML = files
              .map((f) => {
                const mb = (f.size / (1024 * 1024)).toFixed(1);
                const tooBig = !hasBucket && f.size > maxBytes;
                return `<div class="album-preview-chip ${tooBig ? 'chip-warn' : ''}"><span>&#127909; ${escapeHtml(f.name.slice(0, 20))} (${mb}MB)${tooBig ? ' — over 15MB, use link' : ''}</span></div>`;
              })
              .join('');
          }
        }
        if (count && !oversized && $('#albumVideoForm')) {
          $('#albumVideoForm').dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      });
    }

    if ($('#albumVideoForm')) {
      $('#albumVideoForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const statusEl = $('#albumVideoStatus');
        const btn = $('#albumVideoSubmitBtn');
        const progWrap = $('#albumVideoProgressWrap');
        const progBar = $('#albumVideoProgressBar');
        const eventName = ($('#albumVideoEvent') ? $('#albumVideoEvent').value : '').trim() || 'Program Album';
        const title = ($('#albumVideoTitle') ? $('#albumVideoTitle').value : '').trim();
        const files = Array.from(($('#albumVideoFile') && $('#albumVideoFile').files) || []);
        const videoUrl = ($('#albumVideoUrl') ? $('#albumVideoUrl').value : '').trim();
        const url = (state.firebaseUrl || '').trim().replace(/\/+$/, '');
        const maxBytes = 15 * 1024 * 1024;

        if (!title && !files.length) {
          const msg = 'Please enter a Video Title / Caption before saving a video link.';
          if (statusEl) {
            statusEl.textContent = msg;
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
          showToast(msg, true);
          return;
        }
        if (!files.length && !videoUrl) {
          if (statusEl) {
            statusEl.textContent = 'Please choose video file(s) (up to 15 MB each) OR paste a Google Drive / YouTube video link.';
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
          return;
        }
        const storageBucket = (state.storageBucket || '').trim();
        const oversized = storageBucket ? [] : files.filter((f) => f.size > maxBytes);
        if (oversized.length) {
          if ($('#albumLargeVideoHelper')) $('#albumLargeVideoHelper').classList.remove('hidden');
          if (statusEl) {
            statusEl.textContent = `${oversized.length} video(s) exceed 15 MB (${oversized.map((x) => `${x.name} ${(x.size / 1048576).toFixed(1)}MB`).join(', ')}). Use the Google Drive steps above and paste the link below.`;
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
          return;
        }
        if (!url || !navigator.onLine) {
          if (statusEl) {
            statusEl.textContent = 'Connect to the internet to save videos to the shared Album.';
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
          return;
        }

        if (btn) {
          btn.disabled = true;
          btn.textContent = files.length ? `Uploading 0 / ${files.length}...` : 'Saving video...';
        }
        if (progWrap && progBar) {
          progWrap.classList.remove('hidden');
          progBar.style.width = '5%';
        }
        if (statusEl) statusEl.classList.add('hidden');

        let uploaded = 0;
        try {
          if (files.length) {
            for (let i = 0; i < files.length; i++) {
              const f = files[i];
              const itemId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
              const itemTitle = title ? (files.length > 1 ? `${title} (${i + 1})` : title) : f.name.replace(/\.[^.]+$/, '');
              let item;
              if (storageBucket) {
                if (btn) btn.textContent = `Uploading ${i + 1}/${files.length} to Cloud Storage...`;
                const storageUrl = await uploadBinaryToFirebaseStorage(storageBucket, f, `album/${itemId}_${f.name}`, (pct) => {
                  const overall = Math.round(((i + pct / 100) / files.length) * 100);
                  if (progBar) progBar.style.width = `${Math.max(5, overall)}%`;
                  if (btn) btn.textContent = `Uploading ${i + 1}/${files.length} (${pct}%)...`;
                });
                item = {
                  id: itemId,
                  type: 'video',
                  eventName,
                  title: itemTitle,
                  fileName: f.name,
                  dataUrl: '',
                  videoUrl: storageUrl,
                  uploadedBy: currentUser ? currentUser.name : state.meta.officer,
                  uploadedByEmail: currentUser ? currentUser.email : '',
                  createdAt: Date.now()
                };
                await putJsonWithProgress(`${url}/programAlbum/${itemId}.json`, item);
              } else {
                if (btn) btn.textContent = `Reading video ${i + 1} / ${files.length}...`;
                const dataUrl = await readFileAsDataUrl(f);
                item = {
                  id: itemId,
                  type: 'video',
                  eventName,
                  title: itemTitle,
                  fileName: f.name,
                  dataUrl,
                  videoUrl: '',
                  uploadedBy: currentUser ? currentUser.name : state.meta.officer,
                  uploadedByEmail: currentUser ? currentUser.email : '',
                  createdAt: Date.now()
                };
                await putJsonWithProgress(`${url}/programAlbum/${itemId}.json`, item, (pct) => {
                  const overall = Math.round(((i + pct / 100) / files.length) * 100);
                  if (progBar) progBar.style.width = `${Math.max(5, overall)}%`;
                  if (btn) btn.textContent = `Uploading ${i + 1}/${files.length} (${pct}%)...`;
                });
              }
              albumItems.unshift(item);
              uploaded++;
            }
          } else {
            const itemId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            const item = {
              id: itemId,
              type: 'video',
              eventName,
              title,
              fileName: '',
              dataUrl: '',
              videoUrl,
              uploadedBy: currentUser ? currentUser.name : state.meta.officer,
              uploadedByEmail: currentUser ? currentUser.email : '',
              createdAt: Date.now()
            };
            await putJsonWithProgress(`${url}/programAlbum/${itemId}.json`, item, (pct) => {
              if (progBar) progBar.style.width = `${pct}%`;
            });
            albumItems.unshift(item);
            uploaded = 1;
          }

          $('#albumVideoTitle').value = '';
          if ($('#albumVideoFile')) $('#albumVideoFile').value = '';
          if ($('#albumVideoFileCount')) $('#albumVideoFileCount').textContent = 'You can select multiple video clips at once, or paste a link below for full-length HD videos.';
          if ($('#albumVideoPreview')) {
            $('#albumVideoPreview').classList.add('hidden');
            $('#albumVideoPreview').innerHTML = '';
          }
          if ($('#albumVideoUrl')) $('#albumVideoUrl').value = '';
          if (statusEl) {
            statusEl.textContent = `Saved ${uploaded} video(s) to "${eventName}"!`;
            statusEl.className = 'status-banner';
            statusEl.classList.remove('hidden');
          }
          renderAlbumTab();
        } catch (err) {
          console.error('Album video save failed:', err);
          if (statusEl) {
            statusEl.textContent = `Could not save video (${err.message}). For large videos, paste a Google Drive or YouTube link instead.`;
            statusEl.className = 'status-banner error-banner';
            statusEl.classList.remove('hidden');
          }
        } finally {
          if (progWrap) progWrap.classList.add('hidden');
          if (progBar) progBar.style.width = '0%';
          if (btn) {
            btn.disabled = false;
            btn.textContent = 'Save Video to Album';
          }
        }
      });
    }
  }

  // PWA Service Worker & Install App Prompt
  let deferredInstallPrompt = null;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service worker registration failed:', err);
    });
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = $('#installAppBtn');
    if (btn) btn.classList.remove('hidden');
  });
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    const btn = $('#installAppBtn');
    if (btn) btn.classList.add('hidden');
    showToast('DCLM Retreat app installed!');
  });
  if ($('#installAppBtn')) {
    $('#installAppBtn').addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      $('#installAppBtn').classList.add('hidden');
    });
  }

  // Init
  try {
    const isObserveMode = new URLSearchParams(window.location.search).get('mode') === 'observe';
    bindEvents();
    window.__dclmAppReady = true;
    if (isObserveMode) {
      $('#authOverlay').classList.add('hidden');
      $('#appShell').classList.add('hidden');
      $('#qrObserveShell').classList.remove('hidden');
    } else {
      applyAuthSession();
      try {
        const savedTab = sessionStorage.getItem('dclm_active_tab');
        if (savedTab && savedTab !== 'overview') {
          const tabBtn = $(`.nav-item[data-tab="${savedTab}"]`);
          if (tabBtn && !tabBtn.classList.contains('hidden')) {
            switchTab(savedTab);
          }
        }
      } catch (_) {}
    }
    if (state.firebaseUrl) {
      pullFromCloud(true);
      setInterval(() => {
        if (!isObserveMode && !document.hidden && !isUserEditingField() && !isCloudPushing && !pendingPushTimer) {
          pullFromCloud(true);
        }
      }, 8000);
    }
  } catch (initErr) {
    console.error('App init failed:', initErr);
    window.__dclmStartupError = initErr && initErr.message ? initErr.message : String(initErr);
    const errEl = document.getElementById('loginErrorMsg');
    if (errEl) {
      errEl.textContent = `Startup error: ${window.__dclmStartupError}`;
      errEl.classList.remove('hidden');
    }
  }
})();
