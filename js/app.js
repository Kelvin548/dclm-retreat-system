/**
 * Main Application Logic for DCLM Mampong Division Youth Retreat System
 */
(function () {
  let state = loadState();
  let activeRegDay = 0;
  let activeAttDay = 0;
  let activeObsDay = 0;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function showToast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2800);
  }

  function persist(msg) {
    saveState(state);
    const ind = $('#saveIndicator');
    ind.textContent = 'Saved just now';
    if (msg) showToast(msg);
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

  /* ---------------- Calculations ---------------- */
  function getDayDistrictCounts(dayIndex) {
    const day = state.days[dayIndex];
    const result = {};
    state.districts.forEach((d) => {
      const m = (day.manualCounts && day.manualCounts[d]) || { boys: 0, girls: 0, nm: 0 };
      result[d] = {
        manualBoys: Number(m.boys) || 0,
        manualGirls: Number(m.girls) || 0,
        manualNm: Number(m.nm) || 0,
        boys: Number(m.boys) || 0,
        girls: Number(m.girls) || 0,
        nm: Number(m.nm) || 0,
        total: (Number(m.boys) || 0) + (Number(m.girls) || 0)
      };
    });

    (day.participants || []).forEach((p) => {
      if (!result[p.district]) {
        result[p.district] = {
          manualBoys: 0, manualGirls: 0, manualNm: 0,
          boys: 0, girls: 0, nm: 0, total: 0
        };
      }
      if (p.gender === 'boys') result[p.district].boys += 1;
      if (p.gender === 'girls') result[p.district].girls += 1;
      if (p.category === 'nm') result[p.district].nm += 1;
      result[p.district].total = result[p.district].boys + result[p.district].girls;
    });

    return result;
  }

  function getOverallStats() {
    const districtTotals = {};
    state.districts.forEach((d) => {
      districtTotals[d] = { boys: 0, girls: 0, nm: 0, total: 0 };
    });

    let totalBoys = 0;
    let totalGirls = 0;
    let totalNm = 0;
    let totalVisitors = 0;
    let highest = null;
    let lowest = null;

    state.days.forEach((day, idx) => {
      totalVisitors += Number(day.visitors) || 0;
      const counts = getDayDistrictCounts(idx);
      Object.keys(counts).forEach((d) => {
        if (!districtTotals[d]) districtTotals[d] = { boys: 0, girls: 0, nm: 0, total: 0 };
        districtTotals[d].boys += counts[d].boys;
        districtTotals[d].girls += counts[d].girls;
        districtTotals[d].nm += counts[d].nm;
        districtTotals[d].total += counts[d].total;

        totalBoys += counts[d].boys;
        totalGirls += counts[d].girls;
        totalNm += counts[d].nm;
      });

      (day.attendance || []).forEach((s) => {
        const b = s.boys === '' ? null : Number(s.boys);
        const g = s.girls === '' ? null : Number(s.girls);
        if (b !== null || g !== null) {
          const boys = b || 0;
          const girls = g || 0;
          const total = boys + girls;
          if (total > 0) {
            const entry = {
              dayNumber: day.dayNumber,
              dateLabel: day.dateLabel,
              title: s.title,
              boys,
              girls,
              total
            };
            if (!highest || entry.total > highest.total) highest = entry;
            if (!lowest || entry.total < lowest.total) lowest = entry;
          }
        }
      });
    });

    return {
      districtTotals,
      totalBoys,
      totalGirls,
      totalNm,
      totalRegistered: totalBoys + totalGirls,
      totalVisitors,
      highest,
      lowest
    };
  }

  /* ---------------- Navigation ---------------- */
  const TAB_TITLES = {
    overview: 'Front Page & Overview',
    programme: '2026 December Retreat Programme Outline',
    registration: 'Daily Participant Registration',
    attendance: 'Daily Session Attendance',
    observations: 'Daily Notes, Preachers & General Observations',
    report: 'Official 5-Day Program Report',
    sync: 'Share, Export & Merge Leader Records',
    settings: 'Program Setup & Districts'
  };

  function switchTab(tabName) {
    $$('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    $$('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === `tab-${tabName}`);
    });
    $('#topbarTitle').textContent = TAB_TITLES[tabName] || 'Retreat System';
    $('#sidebar').classList.remove('open');

    if (tabName === 'overview') renderOverview();
    if (tabName === 'registration') renderRegistration();
    if (tabName === 'attendance') renderAttendance();
    if (tabName === 'observations') renderObservations();
    if (tabName === 'report') renderReport();
    if (tabName === 'settings') renderSettings();
  }

  function renderDayPills(containerId, activeIndex, onSelect) {
    const wrap = $(containerId);
    wrap.innerHTML = '';
    state.days.forEach((d, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `day-pill ${idx === activeIndex ? 'active' : ''}`;
      btn.textContent = `Day ${d.dayNumber} (${d.dateLabel || ''})`;
      btn.addEventListener('click', () => onSelect(idx));
      wrap.appendChild(btn);
    });
  }

  /* ---------------- Render: Overview ---------------- */
  function renderOverview() {
    const m = state.meta;
    $('#heroProgramName').textContent = m.programName;
    $('#heroVenue').textContent = m.venue;
    $('#heroDates').textContent = m.dates;
    $('#heroOfficer').textContent = m.officer;
    $('#sidebarOfficerName').textContent = m.officer;
    $('#sidebarOfficerRole').textContent = m.role;
    $('#topbarSubtitle').textContent = `${m.ministry} • ${m.division}`;

    // Flyer
    const img = $('#flyerImage');
    const ph = $('#flyerPlaceholder');
    if (state.flyerDataUrl) {
      img.src = state.flyerDataUrl;
      img.classList.remove('hidden');
      ph.classList.add('hidden');
    } else {
      img.classList.add('hidden');
      ph.classList.remove('hidden');
    }

    const stats = getOverallStats();
    $('#kpiTotalRegistered').textContent = stats.totalRegistered;
    $('#kpiRegBreakdown').textContent = `${stats.totalBoys} Boys • ${stats.totalGirls} Girls • ${stats.totalNm} NM`;
    $('#kpiTotalVisitors').textContent = stats.totalVisitors;

    if (stats.highest) {
      $('#kpiHighestScore').textContent = stats.highest.total;
      $('#kpiHighestLabel').textContent = `${stats.highest.title} (Day ${stats.highest.dayNumber}, ${stats.highest.dateLabel})`;
    } else {
      $('#kpiHighestScore').textContent = '—';
      $('#kpiHighestLabel').textContent = 'No attendance recorded yet';
    }

    if (stats.lowest) {
      $('#kpiLowestScore').textContent = stats.lowest.total;
      $('#kpiLowestLabel').textContent = `${stats.lowest.title} (Day ${stats.lowest.dayNumber}, ${stats.lowest.dateLabel})`;
    } else {
      $('#kpiLowestScore').textContent = '—';
      $('#kpiLowestLabel').textContent = 'No attendance recorded yet';
    }

    const tbody = $('#overviewDistrictTable tbody');
    const tfoot = $('#overviewDistrictTable tfoot');
    tbody.innerHTML = '';
    Object.keys(stats.districtTotals).forEach((dist) => {
      const c = stats.districtTotals[dist];
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(dist)}</strong></td>
        <td>${c.boys}</td>
        <td>${c.girls}</td>
        <td>${c.nm}</td>
        <td><strong>${c.total}</strong></td>
      `;
      tbody.appendChild(tr);
    });
    tfoot.innerHTML = `
      <tr>
        <td>OVERALL TOTAL</td>
        <td>${stats.totalBoys}</td>
        <td>${stats.totalGirls}</td>
        <td>${stats.totalNm}</td>
        <td>${stats.totalRegistered}</td>
      </tr>
    `;
  }

  /* ---------------- Render: Registration ---------------- */
  function populateDistrictSelects() {
    const sel = $('#partDistrict');
    const filter = $('#partDistrictFilter');
    const prevSel = sel.value;
    const prevFilter = filter.value;

    sel.innerHTML = state.districts
      .map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`)
      .join('');
    filter.innerHTML =
      '<option value="">All Districts</option>' +
      state.districts.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');

    if (state.districts.includes(prevSel)) sel.value = prevSel;
    if (state.districts.includes(prevFilter)) filter.value = prevFilter;
  }

  function renderRegistration() {
    renderDayPills('#regDayPills', activeRegDay, (idx) => {
      activeRegDay = idx;
      renderRegistration();
    });
    populateDistrictSelects();

    const day = state.days[activeRegDay];
    $$('.current-day-text').forEach((el) => (el.textContent = `Day ${day.dayNumber}`));
    $('#regDayDateInput').value = day.dateLabel || '';
    $('#regVisitorsInput').value = day.visitors || 0;

    renderDayDistrictTable();
    renderParticipantsList();
  }

  function renderDayDistrictTable() {
    const day = state.days[activeRegDay];
    const counts = getDayDistrictCounts(activeRegDay);
    const tbody = $('#dayDistrictTable tbody');
    const tfoot = $('#dayDistrictTable tfoot');
    tbody.innerHTML = '';

    let sumBoys = 0;
    let sumGirls = 0;
    let sumNm = 0;
    let sumTotal = 0;

    state.districts.forEach((dist) => {
      const c = counts[dist];
      sumBoys += c.boys;
      sumGirls += c.girls;
      sumNm += c.nm;
      sumTotal += c.total;

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(dist)}</strong></td>
        <td><input type="number" min="0" class="table-num-input manual-count-input" data-dist="${escapeHtml(dist)}" data-field="boys" value="${c.manualBoys}" /></td>
        <td><input type="number" min="0" class="table-num-input manual-count-input" data-dist="${escapeHtml(dist)}" data-field="girls" value="${c.manualGirls}" /></td>
        <td><input type="number" min="0" class="table-num-input manual-count-input" data-dist="${escapeHtml(dist)}" data-field="nm" value="${c.manualNm}" /></td>
        <td><strong>${c.total}</strong> <small style="color:var(--muted)">(${c.boys}B / ${c.girls}G)</small></td>
      `;
      tbody.appendChild(tr);
    });

    tfoot.innerHTML = `
      <tr>
        <td>DAY ${day.dayNumber} TOTAL</td>
        <td>${sumBoys}</td>
        <td>${sumGirls}</td>
        <td>${sumNm}</td>
        <td>${sumTotal}</td>
      </tr>
    `;

    $$('.manual-count-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const dist = e.target.dataset.dist;
        const field = e.target.dataset.field;
        if (!day.manualCounts[dist]) day.manualCounts[dist] = { boys: 0, girls: 0, nm: 0 };
        day.manualCounts[dist][field] = Math.max(0, parseInt(e.target.value || '0', 10));
        persist();
        renderDayDistrictTable();
      });
    });
  }

  function renderParticipantsList() {
    const day = state.days[activeRegDay];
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

    const tbody = $('#participantsListTable tbody');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--muted)">No named participants registered for Day ${day.dayNumber} yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map(
        (p, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${escapeHtml(p.name)}</strong></td>
        <td>${p.gender === 'boys' ? 'Boy' : 'Girl'}</td>
        <td>${escapeHtml(p.district)}</td>
        <td>${p.category === 'nm' ? '<span class="badge badge-amber">NM</span>' : 'Member'}</td>
        <td>${escapeHtml(p.phone || '—')}</td>
        <td>${escapeHtml(p.notes || '—')}</td>
        <td><button type="button" class="btn btn-danger-outline btn-xs delete-part-btn" data-id="${escapeHtml(p.id)}">Remove</button></td>
      </tr>`
      )
      .join('');

    $$('.delete-part-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        day.participants = day.participants.filter((p) => p.id !== id);
        persist('Participant removed');
        renderDayDistrictTable();
        renderParticipantsList();
      });
    });
  }

  /* ---------------- Render: Attendance ---------------- */
  function renderAttendance() {
    renderDayPills('#attDayPills', activeAttDay, (idx) => {
      activeAttDay = idx;
      renderAttendance();
    });

    const day = state.days[activeAttDay];
    $('.current-att-day-text').textContent = `Day ${day.dayNumber}`;
    $('#attDayDateLabel').textContent = `Date: ${day.dateLabel || ''}`;

    const tbody = $('#attendanceTable tbody');
    const tfoot = $('#attendanceTable tfoot');
    tbody.innerHTML = '';

    let maxTotal = 0;
    let maxTitle = '';

    day.attendance.forEach((sess, idx) => {
      const b = sess.boys === '' ? 0 : Number(sess.boys);
      const g = sess.girls === '' ? 0 : Number(sess.girls);
      const hasVal = sess.boys !== '' || sess.girls !== '';
      const total = hasVal ? b + g : '';
      if (hasVal && b + g > maxTotal) {
        maxTotal = b + g;
        maxTitle = sess.title;
      }

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>
          <input type="text" class="input-sm att-title-input" data-idx="${idx}" value="${escapeHtml(sess.title)}" />
          ${sess.topic ? `<div style="font-size:0.76rem;color:var(--muted);margin-top:3px;">${escapeHtml(sess.topic)}</div>` : ''}
        </td>
        <td><input type="number" min="0" class="table-num-input att-num-input" data-idx="${idx}" data-field="boys" value="${sess.boys}" placeholder="—" /></td>
        <td><input type="number" min="0" class="table-num-input att-num-input" data-idx="${idx}" data-field="girls" value="${sess.girls}" placeholder="—" /></td>
        <td><strong>${total === '' ? '—' : total}</strong></td>
        <td><input type="text" class="input-sm att-preacher-input" data-idx="${idx}" value="${escapeHtml(sess.preacher || '')}" placeholder="Preacher name &amp; role" /></td>
        <td><button type="button" class="btn btn-danger-outline btn-xs del-sess-btn" data-idx="${idx}">Remove</button></td>
      `;
      tbody.appendChild(tr);
    });

    tfoot.innerHTML = `
      <tr>
        <td colspan="7">Day ${day.dayNumber} Peak Session: ${maxTitle ? `${escapeHtml(maxTitle)} (${maxTotal})` : 'No attendance entered yet'}</td>
      </tr>
    `;

    $$('.att-num-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.idx);
        const field = e.target.dataset.field;
        const val = e.target.value.trim();
        day.attendance[idx][field] = val === '' ? '' : Math.max(0, parseInt(val, 10));
        persist();
        renderAttendance();
      });
    });

    $$('.att-title-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.idx);
        day.attendance[idx].title = e.target.value.trim() || 'ACTIVITY';
        persist();
      });
    });

    $$('.att-preacher-input').forEach((inp) => {
      inp.addEventListener('change', (e) => {
        const idx = Number(e.target.dataset.idx);
        day.attendance[idx].preacher = e.target.value.trim();
        persist();
      });
    });

    $$('.del-sess-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.idx);
        day.attendance.splice(idx, 1);
        persist('Activity removed');
        renderAttendance();
      });
    });
  }

  /* ---------------- Render: Observations ---------------- */
  function renderObservations() {
    renderDayPills('#obsDayPills', activeObsDay, (idx) => {
      activeObsDay = idx;
      renderObservations();
    });

    const day = state.days[activeObsDay];
    $('.current-obs-day-text').textContent = `Day ${day.dayNumber}`;
    $('#obsGoodInput').value = day.goodThings || '';
    $('#obsChallengesInput').value = day.challenges || '';

    $('#overallAchievements').value = state.overall.achievements || '';
    $('#overallChallenges').value = state.overall.challenges || '';
    $('#overallConclusion').value = state.overall.conclusion || '';
    $('#overallRecommendations').value = state.overall.recommendations || '';
    $('#genObsYouth').value = state.overall.genObsYouth || '';
    $('#genObsService').value = state.overall.genObsService || '';
  }

  /* ---------------- Render: 5-Day Report ---------------- */
  function renderReport() {
    const m = state.meta;
    const stats = getOverallStats();

    let daysHtml = '';
    state.days.forEach((day, idx) => {
      const counts = getDayDistrictCounts(idx);
      let dBoys = 0, dGirls = 0, dNm = 0, dTotal = 0;

      const regRows = state.districts
        .map((dist) => {
          const c = counts[dist];
          dBoys += c.boys;
          dGirls += c.girls;
          dNm += c.nm;
          dTotal += c.total;
          return `<tr><td>${escapeHtml(dist)}</td><td>${c.boys}</td><td>${c.girls}</td><td>${c.nm}</td><td>${c.total}</td></tr>`;
        })
        .join('');

      const attRows = day.attendance
        .map((s, sIdx) => {
          const hasVal = s.boys !== '' || s.girls !== '';
          const b = s.boys === '' ? '' : Number(s.boys);
          const g = s.girls === '' ? '' : Number(s.girls);
          const tot = hasVal ? (Number(s.boys) || 0) + (Number(s.girls) || 0) : '';
          return `<tr><td>${sIdx + 1}</td><td>${escapeHtml(s.title)}</td><td>${b}</td><td>${g}</td><td>${tot}</td></tr>`;
        })
        .join('');

      const preachers = day.attendance
        .filter((s) => s.preacher && s.preacher.trim())
        .map((s) => `<li><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.preacher)}</li>`)
        .join('');

      daysHtml += `
        <div class="rep-day-box">
          <h3 class="rep-section-title">Day ${day.dayNumber} — Date: ${escapeHtml(day.dateLabel || '')}</h3>
          <p><strong>Day ${day.dayNumber} Registration of Participants</strong></p>
          <table class="rep-table">
            <thead><tr><th>DISTRICT</th><th>BOYS</th><th>GIRLS</th><th>NM</th><th>TOTAL</th></tr></thead>
            <tbody>${regRows}</tbody>
            <tfoot><tr class="rep-total-row"><td>TOTAL</td><td>${dBoys}</td><td>${dGirls}</td><td>${dNm}</td><td>${dTotal}</td></tr></tfoot>
          </table>

          <p><strong>Number of Attendees (Within Each Activity)</strong></p>
          <table class="rep-table">
            <thead><tr><th>NO.</th><th>TITLE</th><th>BOYS</th><th>GIRLS</th><th>TOTAL</th></tr></thead>
            <tbody>${attRows}</tbody>
          </table>

          <p><strong>Visitors Recorded This Day:</strong> ${Number(day.visitors) || 0}</p>
          ${preachers ? `<p><strong>Youth Section Preachers:</strong></p><ul>${preachers}</ul>` : ''}
          ${day.goodThings ? `<p><strong>Good Things Observed:</strong></p>${linesToHtmlList(day.goodThings)}` : ''}
          ${day.challenges ? `<p><strong>Challenges (Bad Things):</strong></p>${linesToHtmlList(day.challenges)}` : ''}
        </div>
      `;
    });

    const highestHtml = stats.highest
      ? `On Day ${stats.highest.dayNumber} (${escapeHtml(stats.highest.dateLabel)}), during <strong>${escapeHtml(stats.highest.title)}</strong>: Total of <strong>${stats.highest.total}</strong> (${stats.highest.boys} boys and ${stats.highest.girls} girls).`
      : 'No attendance records entered yet.';

    const lowestHtml = stats.lowest
      ? `On Day ${stats.lowest.dayNumber} (${escapeHtml(stats.lowest.dateLabel)}), during <strong>${escapeHtml(stats.lowest.title)}</strong>: Total of <strong>${stats.lowest.total}</strong> (${stats.lowest.boys} boys and ${stats.lowest.girls} girls).`
      : 'No attendance records entered yet.';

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

      ${daysHtml}

      <h3 class="rep-section-title">Overall Total Number of Registered Attendees</h3>
      <table class="rep-table">
        <thead><tr><th>Boys</th><th>Girls</th><th>NM (New Members)</th><th>Visitors</th><th>Grand Total Registered</th></tr></thead>
        <tbody><tr class="rep-total-row"><td>${stats.totalBoys}</td><td>${stats.totalGirls}</td><td>${stats.totalNm}</td><td>${stats.totalVisitors}</td><td>${stats.totalRegistered}</td></tr></tbody>
      </table>

      <p><strong>Overall Highest Attendance Score:</strong> ${highestHtml}</p>
      <p><strong>Overall Lowest Attendance Score:</strong> ${lowestHtml}</p>

      <h3 class="rep-section-title">Overall Achievements</h3>
      ${linesToHtmlList(state.overall.achievements)}

      <h3 class="rep-section-title">Overall Challenges</h3>
      ${linesToHtmlList(state.overall.challenges)}

      <h3 class="rep-section-title">Conclusion</h3>
      <p>${escapeHtml(state.overall.conclusion)}</p>

      <h3 class="rep-section-title">Recommendations</h3>
      ${linesToHtmlList(state.overall.recommendations)}

      <h3 class="rep-section-title">General Observation (Youth, Service &amp; Security)</h3>
      <p><strong>Youth &amp; Auxiliary Performance:</strong> ${escapeHtml(state.overall.genObsYouth || 'None recorded.')}</p>
      <p><strong>Service, Food &amp; Security:</strong> ${escapeHtml(state.overall.genObsService || 'None recorded.')}</p>
    `;
  }

  /* ---------------- Render: Settings ---------------- */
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
    $('#setSessions').value = state.defaultSessions.join('\n');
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

  function exportJson() {
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`retreat-data-${stamp}.json`, JSON.stringify(state, null, 2), 'application/json');
    showToast('Data exported as JSON');
  }

  function exportCsv() {
    const rows = [['Day', 'Date', 'Full Name', 'Gender', 'District', 'Status', 'Phone', 'Notes']];
    state.days.forEach((d) => {
      (d.participants || []).forEach((p) => {
        rows.push([
          `Day ${d.dayNumber}`,
          d.dateLabel,
          p.name,
          p.gender === 'boys' ? 'Boy' : 'Girl',
          p.district,
          p.category === 'nm' ? 'NM' : 'Member',
          p.phone || '',
          p.notes || ''
        ]);
      });
    });
    const csv = rows
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    downloadFile('retreat-participants.csv', csv, 'text/csv;charset=utf-8;');
    showToast('Participants exported as CSV');
  }

  function exportWordDoc() {
    renderReport();
    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><title>5-Day Program Report</title>
      <style>
        body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        table { border-collapse: collapse; width: 100%; margin: 10px 0; }
        th, td { border: 1px solid #888; padding: 5px 8px; text-align: left; }
        th { background: #e2e8f0; }
        h2, h3 { color: #1e3a8a; }
      </style>
      </head>
      <body>${$('#reportDocument').innerHTML}</body>
      </html>`;
    downloadFile('5-Day-Program-Report.doc', html, 'application/msword');
    showToast('Word report downloaded');
  }

  /* ---------------- Event Listeners ---------------- */
  function bindEvents() {
    $$('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    $$('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.goto));
    });

    $('#openSidebarBtn').addEventListener('click', () => $('#sidebar').classList.add('open'));
    $('#closeSidebarBtn').addEventListener('click', () => $('#sidebar').classList.remove('open'));

    $('#quickExportBtn').addEventListener('click', exportJson);
    $('#quickReportBtn').addEventListener('click', () => switchTab('report'));

    // Flyer upload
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

    // Registration day metadata
    $('#regDayDateInput').addEventListener('change', (e) => {
      state.days[activeRegDay].dateLabel = e.target.value.trim();
      persist();
      renderDayPills('#regDayPills', activeRegDay, (idx) => {
        activeRegDay = idx;
        renderRegistration();
      });
    });

    $('#regVisitorsInput').addEventListener('change', (e) => {
      state.days[activeRegDay].visitors = Math.max(0, parseInt(e.target.value || '0', 10));
      persist();
    });

    // Add participant
    $('#participantForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('#partName').value.trim();
      if (!name) return;

      const day = state.days[activeRegDay];
      day.participants.unshift({
        id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        gender: $('#partGender').value,
        district: $('#partDistrict').value,
        category: $('#partCategory').value,
        phone: $('#partPhone').value.trim(),
        notes: $('#partNotes').value.trim(),
        createdAt: new Date().toISOString()
      });

      $('#partName').value = '';
      $('#partPhone').value = '';
      $('#partNotes').value = '';
      persist(`Added ${name} to Day ${day.dayNumber}`);
      renderDayDistrictTable();
      renderParticipantsList();
    });

    $('#partSearchInput').addEventListener('input', renderParticipantsList);
    $('#partDistrictFilter').addEventListener('change', renderParticipantsList);

    // Attendance custom session
    $('#addCustomSessionBtn').addEventListener('click', () => {
      const title = prompt('Enter activity / session title:');
      if (!title || !title.trim()) return;
      const day = state.days[activeAttDay];
      day.attendance.push({
        id: `d${day.dayNumber}_s_${Date.now()}`,
        title: title.trim().toUpperCase(),
        boys: '',
        girls: '',
        preacher: ''
      });
      persist('Activity added');
      renderAttendance();
    });

    // Observations auto-save
    $('#obsGoodInput').addEventListener('change', (e) => {
      state.days[activeObsDay].goodThings = e.target.value;
      persist();
    });
    $('#obsChallengesInput').addEventListener('change', (e) => {
      state.days[activeObsDay].challenges = e.target.value;
      persist();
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
        state.overall[map[id]] = e.target.value;
        persist();
      });
    });

    // Report actions
    $('#printReportBtn').addEventListener('click', () => window.print());
    $('#downloadWordBtn').addEventListener('click', exportWordDoc);

    // Sync & Merge
    $('#exportJsonBtn').addEventListener('click', exportJson);
    $('#exportCsvBtn').addEventListener('click', exportCsv);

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
          msg.textContent = `Merge complete! Added ${addedParticipants} new participant(s) and updated empty day records.`;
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
      if (!confirm('This will replace all current records on this device with the imported backup. Continue?')) {
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const incoming = JSON.parse(reader.result);
          if (!incoming || !Array.isArray(incoming.days)) throw new Error('Invalid backup file');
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

    $('#load2025SampleBtn').addEventListener('click', () => {
      if (!confirm('Load the 2025 December Retreat report data as a sample? This will replace current data on this device.')) return;
      state = get2025SampleData();
      persist('2025 sample report loaded');
      switchTab('report');
    });

    $('#resetAllDataBtn').addEventListener('click', () => {
      if (!confirm('Are you sure you want to clear all records and start fresh?')) return;
      state = createDefaultState();
      persist('All data cleared');
      renderOverview();
    });

    // Settings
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
      const sess = $('#setSessions').value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (dists.length) state.districts = dists;
      if (sess.length) state.defaultSessions = sess;
      persist('Districts & sessions updated');
      populateDistrictSelects();
    });
  }

  // Init
  bindEvents();
  renderOverview();
})();
