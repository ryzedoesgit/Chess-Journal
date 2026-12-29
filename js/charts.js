/* charts.js: draws the pie charts and the evaluation bars.
   A pie shows how a total splits up. A bar shows how often something went wrong, so it is used when the rows have different numbers of moves. */
const Charts = (() => {
  const FEW = 5;                                          // fewer moves than this says nothing yet, so the bar fades
  const wrap = (text, max) => text.split(' ').reduce((l, w) => { const last = l[l.length - 1]; if (last && (last + ' ' + w).length <= max) l[l.length - 1] = last + ' ' + w; else l.push(w); return l; }, []);

  // rows: [{ name, n, fixed }], biggest first. big: with room for long names. live: slices can be clicked.
  // fixed: 0 to 1, how far you have practised these. It grows as a gold edge around the slice.
  function pie(rows, { unit, big = false, live = false }) {
    const total = rows.reduce((t, r) => t + r.n, 0), W = big ? 600 : 440, H = big ? 350 : 190, R = big ? 122 : 74, IN = big ? 68 : 40, ROUND = big ? 8 : 6, GAP = big ? 2.5 : 2, cx = W / 2, cy = H / 2, step = big ? 58 : 48, out = big ? 162 : 100;
    const at = (r, a) => `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`;
    let from = 0;
    const slices = rows.map((r, i) => { const a = from, b = from += r.n / total * 2 * Math.PI, mid = (a + b) / 2; return { ...r, i, a, b, mid, right: Math.sin(mid) >= 0, y: cy - (R + 14) * Math.cos(mid) }; });
    // The labels on each side keep their distance from each other.
    for (const side of [true, false]) {
      const l = slices.filter(s => s.right === side).sort((p, q) => p.y - q.y), low = step / 2 - 4, high = H - step / 2 + 4;
      l.forEach((s, k) => { s.ly = Math.max(s.y, k ? l[k - 1].ly + step : low); });
      for (let k = l.length - 1; k >= 0; k--) l[k].ly = Math.min(l[k].ly, k === l.length - 1 ? high : l[k + 1].ly - step);
    }
    const shape = s => {
      if (rows.length === 1) return `<circle cx="${cx}" cy="${cy}" r="${(R + IN) / 2}" fill="none" stroke-width="${R - IN}"/>`;
      const o = R - ROUND, n = IN + ROUND, inset = r => Math.min((GAP + ROUND) / r, (s.b - s.a) / 2 - .004), [a1, b1, a2, b2] = [s.a + inset(o), s.b - inset(o), s.a + inset(n), s.b - inset(n)];
      return `<path stroke-width="${ROUND * 2}" stroke-linejoin="round" d="M${at(o, a1)}A${o} ${o} 0 ${b1 - a1 > Math.PI ? 1 : 0} 1 ${at(o, b1)}L${at(n, b2)}A${n} ${n} 0 ${b2 - a2 > Math.PI ? 1 : 0} 0 ${at(n, a2)}Z"/>`;
    };
    const gold = s => { if (!s.fixed) return ''; const a = s.a + .03, b = a + (s.b - s.a - .06) * Math.min(.9999, s.fixed); return `<path class="gold-edge" d="M${at(R + 8, a)}A${R + 8} ${R + 8} 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(R + 8, b)}"/>`; };
    const label = s => {
      const x = cx + (s.right ? out : -out), names = wrap(s.name, big ? 17 : 16), end = s.right ? 'start' : 'end', tx = x + (s.right ? 9 : -9);
      return `<polyline points="${at(R + (big ? 13 : 3), s.mid).replace(' ', ',')} ${cx + (R + (big ? 22 : 16)) * Math.sin(s.mid)},${s.ly} ${x},${s.ly}"/><text x="${tx}" y="${s.ly - (names.length > 1 ? 6 : 1)}" text-anchor="${end}" class="pie-v">${Math.round(s.n / total * 100)}% <tspan>· ${s.n}</tspan></text>${names.map((n, k) => `<text x="${tx}" y="${s.ly + (names.length > 1 ? 9 : 14) + k * 14}" text-anchor="${end}">${esc(n)}</text>`).join('')}`;
    };
    return `<svg class="pie ${big ? 'big' : ''} ${live ? 'live' : ''}" viewBox="0 0 ${W} ${H}" role="group" aria-label="${esc(rows.map(r => `${r.name}: ${r.n}`).join(', '))}">
      ${slices.some(s => s.fixed !== undefined) ? `<circle class="pie-track" cx="${cx}" cy="${cy}" r="${R + 8}"/>` : ''}
      ${slices.map(s => `<g class="slice" style="--c:var(--p${s.i % 8})" ${live ? `data-slice="${s.i}" role="button" tabindex="0" aria-label="${esc(s.name)}: ${s.n}"` : ''}>${label(s)}${shape(s)}${gold(s)}</g>`).join('')}
      <text x="${cx}" y="${cy + 4}" class="pie-n">${total}</text><text x="${cx}" y="${cy + (big ? 23 : 18)}" text-anchor="middle">${unit}</text></svg>`;
  }

  // rows: [{ name, wrong, n }]. Red is the share that went wrong, like the bar beside a chess board.
  function bars(rows) {
    return `<div class="evals">${rows.map((r, i) => `<button class="eval ${r.n < FEW ? 'few' : ''}" data-slice="${i}" ${r.wrong ? '' : 'disabled'} title="${r.n < FEW ? `Only ${plural(r.n, 'move')} so far` : ''}"><strong>${Math.round(r.wrong / r.n * 100)}%</strong><span class="tube"><i style="height:${r.wrong / r.n * 100}%">${r.fixed ? `<u style="height:${r.fixed * 100}%"></u>` : ''}</i></span><span class="cap"><b>${esc(r.name)}</b><small>${r.wrong} in ${r.n}</small></span></button>`).join('')}</div>`;
  }
  return { pie, bars, FEW };
})();
