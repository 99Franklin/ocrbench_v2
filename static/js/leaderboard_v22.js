/* ==========================================================================
   OCRBench v2.2 Dynamic Leaderboard Renderer (Private Split)
   Reads `window.OCRBENCH_V22_DATA` from `./data/leaderboard_data.js`.
   ========================================================================== */

(function () {
  const state = {
    period: null,
    split: 'private',
    openFilter: 'all', // 'all' | 'open' | 'closed'
    sortEn: { col: 'Average', dir: 'desc' },
    sortCn: { col: 'Average', dir: 'desc' },
  };

  function getData() {
    return window.OCRBENCH_V22_DATA || null;
  }

  function formatScore(val, decimals) {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return Number(val).toFixed(decimals);
  }

  function computeColumnTopTwo(rows, colName) {
    const vals = Array.from(
      new Set(
        rows
          .map((r) => (colName === 'Average' ? r.average : r.scores[colName]))
          .filter((v) => typeof v === 'number' && !Number.isNaN(v))
      )
    ).sort((a, b) => b - a);
    return {
      best: vals.length > 0 ? vals[0] : null,
      second: vals.length > 1 ? vals[1] : null,
    };
  }

  function filterAndSortRows(rows, sortCfg) {
    const filtered = rows.filter((r) => {
      const isOpen = String(r.openSource || '').toLowerCase() === 'yes';
      if (state.openFilter === 'open' && !isOpen) return false;
      if (state.openFilter === 'closed' && isOpen) return false;
      return true;
    });

    const dirMul = sortCfg.dir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
      const va = sortCfg.col === 'Average' ? a.average : a.scores[sortCfg.col];
      const vb = sortCfg.col === 'Average' ? b.average : b.scores[sortCfg.col];
      const na = typeof va === 'number' ? va : -Infinity;
      const nb = typeof vb === 'number' ? vb : -Infinity;
      if (na !== nb) return (na - nb) * dirMul;
      return b.average - a.average;
    });

    return filtered;
  }

  function buildColGroupHtml(capCount) {
    // First 8 columns take exactly 53.6% on BOTH English and Chinese tables!
    // Remaining 46.4% is divided equally across capability columns (8 -> 5.8%, 5 -> 9.28%).
    const capWidth = (46.4 / capCount).toFixed(3);
    const fixedWidths = ['4.0%', '15.6%', '7.4%', '5.4%', '6.2%', '4.5%', '4.5%', '6.0%'];
    let cols = fixedWidths.map((w) => `<col style="width:${w}">`).join('');
    for (let i = 0; i < capCount; i++) {
      cols += `<col style="width:${capWidth}%">`;
    }
    return `<colgroup>${cols}</colgroup>`;
  }

  function renderTable(containerId, subtitleId, rawRows, allCapCols, langKey) {
    const data = getData();
    const decimals = data && typeof data.scoreDecimals === 'number' ? data.scoreDecimals : 1;
    const sortCfg = langKey === 'en' ? state.sortEn : state.sortCn;
    const container = document.getElementById(containerId);
    const subtitleEl = document.getElementById(subtitleId);
    if (!container) return;

    // Automatically omit capability columns that have no data across all rows (e.g., 0-sample dimensions)
    const capCols = (allCapCols || []).filter((c) =>
      (rawRows || []).some((r) => r.scores && typeof r.scores[c] === 'number' && !Number.isNaN(r.scores[c]))
    );
    if (sortCfg.col !== 'Average' && !capCols.includes(sortCfg.col)) {
      sortCfg.col = 'Average';
      sortCfg.dir = 'desc';
    }

    const rows = filterAndSortRows(rawRows || [], sortCfg);
    if (subtitleEl) {
      subtitleEl.textContent = `${rows.length} model${rows.length === 1 ? '' : 's'}`;
    }

    const topMap = {};
    capCols.forEach((c) => {
      topMap[c] = computeColumnTopTwo(rows, c);
    });

    const sortHeader = (colLabel, extraClass) => {
      const isSorted = sortCfg.col === colLabel;
      const arrow = isSorted ? (sortCfg.dir === 'desc' ? '▼' : '▲') : '⇅';
      const cls = ['is-sortable', extraClass || '', isSorted ? 'is-sorted' : ''].filter(Boolean).join(' ');
      return `<th class="${cls}" data-lang="${langKey}" data-sort-col="${colLabel}" title="Click to sort by ${colLabel}">${colLabel}<span class="v22-sort-icon">${arrow}</span></th>`;
    };

    const theadHtml = `
      <thead>
        <tr>
          <th>Rank</th>
          <th class="col-method">Method</th>
          <th>Source</th>
          <th>Open-source</th>
          <th>Modality</th>
          <th title="Total LLM Parameters">LLM Size</th>
          <th title="Active Parameters per Token">Active</th>
          ${sortHeader('Average', 'col-average')}
          ${capCols.map((c) => sortHeader(c, '')).join('')}
        </tr>
      </thead>
    `;

    let tbodyRowsHtml = '';
    if (rows.length === 0) {
      tbodyRowsHtml = `<tr><td colspan="${8 + capCols.length}" style="padding:1.5rem;color:#64748b;">No models match the current filter.</td></tr>`;
    } else {
      tbodyRowsHtml = rows
        .map((r, idx) => {
          const rank = idx + 1;
          const rankCls = rank <= 3 ? `v22-rank-${rank}` : '';
          const medal = rank === 1 ? ' 🥇' : rank === 2 ? ' 🥈' : rank === 3 ? ' 🥉' : '';
          const isOpen = String(r.openSource || '').toLowerCase() === 'yes';
          const openBadge = isOpen
            ? '<span class="v22-badge-yes">Yes</span>'
            : '<span class="v22-badge-no">No</span>';
          const isOmni = String(r.modality || '').toLowerCase().includes('omni');
          const modBadge = isOmni
            ? `<span class="v22-badge-omni">${r.modality}</span>`
            : `<span class="v22-badge-mod">${r.modality}</span>`;

          const sourceHtml = r.sourceUrl
            ? `<a class="v22-source-link" href="${r.sourceUrl}" target="_blank" rel="noopener noreferrer">${r.sourceLabel || 'Link'}</a>`
            : `${r.sourceLabel || '—'}`;

          const capCells = capCols
            .map((c) => {
              const v = r.scores[c];
              let cls = '';
              if (typeof v === 'number' && rows.length >= 2) {
                if (topMap[c].best !== null && Math.abs(v - topMap[c].best) < 1e-6) {
                  cls = 'is-best-score';
                } else if (topMap[c].second !== null && Math.abs(v - topMap[c].second) < 1e-6) {
                  cls = 'is-second-score';
                }
              }
              return `<td class="${cls}">${formatScore(v, decimals)}</td>`;
            })
            .join('');

          return `
            <tr>
              <td><span class="v22-rank-badge ${rankCls}">${rank}</span></td>
              <td class="col-method" title="${r.displayName}">${r.displayName}${medal}</td>
              <td>${sourceHtml}</td>
              <td>${openBadge}</td>
              <td>${modBadge}</td>
              <td>${r.llmSize}</td>
              <td>${r.activeParams}</td>
              <td class="col-average">${formatScore(r.average, decimals)}</td>
              ${capCells}
            </tr>
          `;
        })
        .join('');
    }

    container.innerHTML = `
      <table class="v22-table">
        ${buildColGroupHtml(capCols.length)}
        ${theadHtml}
        <tbody>${tbodyRowsHtml}</tbody>
      </table>
    `;

    container.querySelectorAll('th.is-sortable').forEach((th) => {
      th.addEventListener('click', () => {
        const col = th.dataset.sortCol;
        const targetSort = langKey === 'en' ? state.sortEn : state.sortCn;
        if (targetSort.col === col) {
          targetSort.dir = targetSort.dir === 'desc' ? 'asc' : 'desc';
        } else {
          targetSort.col = col;
          targetSort.dir = 'desc';
        }
        renderAll();
      });
    });
  }

  function renderControls() {
    const data = getData();
    if (!data) return;

    const periodGroup = document.getElementById('v22-period-buttons');
    if (periodGroup) {
      periodGroup.innerHTML = data.periodsOrder
        .map((pid) => {
          const pMeta = data.periods[pid].meta;
          const active = pid === state.period ? 'active' : '';
          return `<button type="button" class="v22-seg-btn ${active}" data-period="${pid}">${pMeta.label}</button>`;
        })
        .join('');
      periodGroup.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.period = btn.dataset.period;
          renderAll();
        });
      });
    }

    document.querySelectorAll('#v22-opensource-buttons button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === state.openFilter);
    });
  }

  function renderAll() {
    const data = getData();
    if (!data || !data.periodsOrder || data.periodsOrder.length === 0) return;

    if (!state.period || !data.periods[state.period]) {
      state.period = data.defaultPeriod || data.periodsOrder[0];
    }

    renderControls();

    const periodObj = data.periods[state.period];
    const splitObj = (periodObj && periodObj.splits && periodObj.splits[state.split]) || null;

    renderTable('v22-en-table-mount', 'v22-en-subtitle', splitObj ? splitObj.en : [], data.enColumns, 'en');
    renderTable('v22-cn-table-mount', 'v22-cn-subtitle', splitObj ? splitObj.cn : [], data.cnColumns, 'cn');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const data = getData();
    if (data) {
      state.period = data.defaultPeriod || data.periodsOrder[0];
      state.split = data.defaultSplit || 'private';
    }

    document.querySelectorAll('#v22-opensource-buttons button').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.openFilter = btn.dataset.filter;
        renderAll();
      });
    });

    renderAll();
  });
})();
