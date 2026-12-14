import { formatPoin, formatTanggal } from '../shared/format.js';
import { escapeHtml } from './ui.js';

const BULAN_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

export interface FlipCardTransaction {
  tanggal: string;
  poin_didapat: number;
}

function buildMonthlySeries(transactions: FlipCardTransaction[]): Array<{ label: string; poin: number }> {
  const now = new Date();
  const buckets: Array<{ ym: string; label: string; poin: number }> = [];

  for (let i = 11; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const ym = dt.toISOString().slice(0, 7);
    buckets.push({
      ym,
      label: BULAN_ID[dt.getUTCMonth()],
      poin: 0,
    });
  }

  const byYm = new Map(buckets.map((b) => [b.ym, b]));
  for (const tx of transactions) {
    const ym = tx.tanggal.slice(0, 7);
    const hit = byYm.get(ym);
    if (hit) {
      hit.poin += tx.poin_didapat;
    }
  }
  return buckets;
}

function buildSmoothLineSvg(series: Array<{ label: string; poin: number }>): string {
  const width = 280;
  const height = 96;
  const padL = 26;
  const padR = 10;
  const padT = 14;
  const padB = 20;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = Math.max(20, ...series.map((s) => s.poin));
  const midVal = Math.round(maxVal / 2);

  const points = series.map((s, idx) => {
    const x = padL + (idx / (series.length - 1)) * plotW;
    const y = padT + plotH - (s.poin / maxVal) * plotH;
    return { x, y, poin: s.poin, label: s.label };
  });

  // Smooth cubic bezier path
  let pathD = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    pathD += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  const areaD = `${pathD} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
  const lastPt = points[points.length - 1];

  const xLabels = [0, 2, 4, 6, 8, 11].map((idx) => {
    const pt = points[idx];
    return `<text x="${pt.x.toFixed(1)}" y="${height - 4}" text-anchor="middle" fill="rgba(255,255,255,0.75)" font-size="8.5" font-family="Inter, sans-serif">${pt.label}</text>`;
  });

  return `
    <svg viewBox="0 0 ${width} ${height}" class="w-full h-[108px] overflow-visible">
      <defs>
        <linearGradient id="zcLineArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <text x="0" y="${padT + 3}" fill="rgba(255,255,255,0.65)" font-size="8" font-family="Inter, sans-serif">${maxVal}</text>
      <text x="0" y="${padT + plotH / 2 + 3}" fill="rgba(255,255,255,0.65)" font-size="8" font-family="Inter, sans-serif">${midVal}</text>
      <text x="0" y="${padT + plotH + 3}" fill="rgba(255,255,255,0.65)" font-size="8" font-family="Inter, sans-serif">0</text>

      <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3" />
      <line x1="${padL}" y1="${padT + plotH / 2}" x2="${width - padR}" y2="${padT + plotH / 2}" stroke="rgba(255,255,255,0.16)" stroke-dasharray="3 3" />
      <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="rgba(255,255,255,0.22)" />

      <path d="${areaD}" fill="url(#zcLineArea)" />
      <path d="${pathD}" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" />

      <circle cx="${lastPt.x.toFixed(1)}" cy="${lastPt.y.toFixed(1)}" r="4" fill="#F59E0B" stroke="#ffffff" stroke-width="1.8" />
      <text x="${lastPt.x.toFixed(1)}" y="${(lastPt.y - 8).toFixed(1)}" text-anchor="end" fill="#ffffff" font-size="9" font-weight="700" font-family="Inter, sans-serif">${lastPt.poin}</text>

      ${xLabels.join('')}
    </svg>
  `;
}

export function renderFlippableMemberCard(options: {
  idPrefix: string;
  nama: string;
  kode: string;
  poinAktif: number;
  qrDataUrl: string;
  dibuatPada: string;
  transactions: FlipCardTransaction[];
}): string {
  const { idPrefix, nama, kode, poinAktif, qrDataUrl, dibuatPada, transactions } = options;
  const series = buildMonthlySeries(transactions);
  const total12 = series.reduce((s, b) => s + b.poin, 0);
  const sejakLabel = formatTanggal(dibuatPada).replace(/^\d+\s+/, '');

  return `
    <div class="card-flip-scene">
      <div id="${idPrefix}-flip-card" class="card-flip-inner" role="button" tabindex="0" aria-label="Balik kartu member untuk melihat grafik poin">
        <!-- Sisi Depan -->
        <div class="card-flip-face member-card-hero p-5 min-h-[208px] flex flex-col justify-between">
          <div class="relative z-10 flex items-center justify-between">
            <div class="flex items-center gap-2">
              <img src="/assets/logo.png" alt="ZapatoCare" class="w-7 h-7 rounded-full bg-white p-0.5 shadow-xs" />
              <span class="text-xs font-bold tracking-wider text-white/95">ZAPATOCARE</span>
            </div>
            <span class="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[10px] font-semibold tracking-wider text-white">MEMBER</span>
          </div>

          <div class="relative z-10 flex items-end justify-between gap-3 pt-4">
            <div class="space-y-2">
              <div>
                <div class="text-xl font-bold leading-tight">${escapeHtml(nama)}</div>
                <div class="font-mono-tabular text-xs text-white/80">${escapeHtml(kode)}</div>
              </div>
              <div>
                <div class="text-[10px] font-semibold tracking-wider text-white/75 uppercase">POIN AKTIF</div>
                <div class="text-2xl font-bold font-mono-tabular leading-none mt-0.5">${formatPoin(poinAktif)}</div>
              </div>
            </div>

            <div class="bg-white p-1.5 rounded-[12px] shadow-md shrink-0">
              <img src="${qrDataUrl}" alt="QR Member" class="w-16 h-16 block" />
            </div>
          </div>
        </div>

        <!-- Sisi Belakang (Line Chart 12 Bulan) -->
        <div class="card-flip-face card-flip-back member-card-hero p-5 min-h-[208px] flex flex-col justify-between">
          <div class="relative z-10 flex items-center justify-between">
            <span class="text-[10px] font-semibold tracking-wider text-white/80 uppercase">POIN DIDAPAT · 12 BULAN</span>
            <span class="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold text-white">+${total12} poin</span>
          </div>

          <div class="relative z-10 my-1">
            ${buildSmoothLineSvg(series)}
          </div>

          <div class="relative z-10 flex items-center justify-between text-[11px] text-white/80">
            <span>Sejak ${escapeHtml(sejakLabel)} · Aktif ${formatPoin(poinAktif)}</span>
            <span class="font-semibold text-white">Ketuk untuk balik</span>
          </div>
        </div>
      </div>
    </div>
  `;
}

export function wireFlippableMemberCard(root: HTMLElement, idPrefix: string): void {
  const card = root.querySelector<HTMLElement>(`#${idPrefix}-flip-card`);
  if (!card) return;
  const toggle = () => card.classList.toggle('is-flipped');
  card.addEventListener('click', toggle);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  });
}
