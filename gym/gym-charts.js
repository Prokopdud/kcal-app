(function (root) {
  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function smooth(pts) {
    if (pts.length < 2) return '';
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    }
    return d;
  }

  function spark(opts) {
    const data = (opts.data || []).map(Number).filter((n) => Number.isFinite(n));
    if (data.length < 2) return '';
    const avg = opts.avg && opts.avg.length === opts.data.length
      ? opts.avg.map(Number)
      : null;
    const w = opts.w || 320;
    const h = opts.h || 84;
    const pad = 8;
    const all = avg ? data.concat(avg) : data;
    const mn = Math.min.apply(null, all);
    const mx = Math.max.apply(null, all);
    const X = (i, n) => pad + (i * (w - 2 * pad)) / Math.max(1, n - 1);
    const Y = (v) => h - pad - 10 - ((v - mn) / Math.max(0.0001, mx - mn)) * (h - 2 * pad - 16);
    const pts = (arr) => arr.map((v, i) => [X(i, arr.length), Y(v)]);
    const main = pts(avg || data);
    const d = smooth(main);
    const gid = `fk${Math.round(Math.random() * 1e9)}`;
    const last = main[main.length - 1];
    const dots = avg
      ? pts(data).map((q) => `<circle class="fk-dot" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="2.2" opacity="0.75"></circle>`).join('')
      : '';
    let pr = '';
    if (!avg && opts.prIndex != null && pts(data)[opts.prIndex]) {
      const q = pts(data)[opts.prIndex];
      pr = `<circle class="fk-pr" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4.5" stroke="var(--fk-surface)" stroke-width="2"></circle>`;
    }
    const labels = opts.labels
      ? `<text x="${pad}" y="${h - 1}" font-size="10">${esc(opts.labels[0])}</text><text x="${w - pad}" y="${h - 1}" font-size="10" text-anchor="end">${esc(opts.labels[1])}</text>`
      : '';
    const grid = [0.3, 0.6, 0.9].map((f) => {
      const y = (pad + f * (h - 2 * pad)).toFixed(1);
      return `<line class="fk-grid" x1="${pad}" x2="${w - pad}" y1="${y}" y2="${y}" stroke-width="1"></line>`;
    }).join('');
    return `<svg class="fk-spark" viewBox="0 0 ${w} ${h}" width="100%" role="img" aria-label="${esc(opts.label || 'Graf')}">
      <defs><linearGradient class="fk-fill" id="${gid}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-opacity="0.28"></stop>
        <stop offset="100%" stop-opacity="0"></stop>
      </linearGradient></defs>
      ${grid}
      <path d="${d} L ${last[0].toFixed(1)} ${(h - pad).toFixed(1)} L ${pad} ${(h - pad).toFixed(1)} Z" fill="url(#${gid})"></path>
      ${dots}
      <path class="fk-line" pathLength="100" d="${d}"></path>
      ${pr}
      <circle class="fk-end" cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="3.5" stroke="var(--fk-surface)" stroke-width="1.5"></circle>
      ${labels}
    </svg>`;
  }

  root.FitkoCharts = { spark };
})(typeof globalThis !== 'undefined' ? globalThis : this);
