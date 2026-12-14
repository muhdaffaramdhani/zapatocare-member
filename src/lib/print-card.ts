import QRCode from 'qrcode';

export type PrintOrientation = 'horizontal' | 'vertical';

export const PRINT_DIMENSIONS: Record<PrintOrientation, { width: number; height: number }> = {
  horizontal: { width: 1082, height: 708 },
  vertical: { width: 708, height: 1082 },
};

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Merender kanvas PNG 300 dpi (tanpa garis panduan):
 * - Horizontal: 1082x708 px
 * - Vertikal: 708x1082 px
 */
export async function renderPrintableCardCanvas(options: {
  kode: string;
  nama: string;
  qrPayload: string;
  orientation: PrintOrientation;
}): Promise<HTMLCanvasElement> {
  const { kode, nama, qrPayload, orientation } = options;
  const { width, height } = PRINT_DIMENSIONS[orientation];

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  // Latar belakang gradien biru merek Zapatocare
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#00386F');
  grad.addColorStop(0.55, '#0057AD');
  grad.addColorStop(1, '#0066CC');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const [bgImg, logoImg] = await Promise.all([
    loadImage('/assets/card-bg.png'),
    loadImage('/assets/logo.png'),
  ]);

  if (bgImg) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.drawImage(bgImg, 0, 0, width, height);
    ctx.restore();
  }

  // QR Canvas
  const qrSize = orientation === 'horizontal' ? 320 : 380;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#18181B', light: '#FFFFFF' },
  });

  if (orientation === 'horizontal') {
    // Logo & Brand Header (kiri atas)
    if (logoImg) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(108, 108, 48, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(108, 108, 44, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoImg, 64, 64, 88, 88);
      ctx.restore();
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 38px Inter, sans-serif';
    ctx.fillText('ZapatoCare', 176, 104);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 22px Inter, sans-serif';
    ctx.fillText('Sneaker & Shoe Laundry', 176, 138);

    // Info Member (kiri bawah)
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 20px Inter, sans-serif';
    ctx.fillText('MEMBER CARD', 64, 480);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 48px Inter, sans-serif';
    ctx.fillText(nama.slice(0, 22), 64, 542);

    ctx.fillStyle = '#E5EEF9';
    ctx.font = '700 36px "JetBrains Mono", monospace';
    ctx.fillText(kode, 64, 610);

    // Kotak QR (kanan)
    const boxSize = qrSize + 40;
    const boxX = width - boxSize - 64;
    const boxY = Math.round((height - boxSize) / 2);
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 28);
    ctx.fill();
    ctx.drawImage(qrCanvas, boxX + 20, boxY + 20, qrSize, qrSize);
  } else {
    // Vertikal (708x1082 — Tag Lanyard)
    if (logoImg) {
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(width / 2, 148, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(width / 2, 148, 54, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(logoImg, width / 2 - 54, 94, 108, 108);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 42px Inter, sans-serif';
    ctx.fillText('ZapatoCare', width / 2, 266);
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '500 24px Inter, sans-serif';
    ctx.fillText('Sneaker & Shoe Laundry', width / 2, 306);

    const boxSize = qrSize + 44;
    const boxX = Math.round((width - boxSize) / 2);
    const boxY = 380;
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 32);
    ctx.fill();
    ctx.drawImage(qrCanvas, boxX + 22, boxY + 22, qrSize, qrSize);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 44px Inter, sans-serif';
    ctx.fillText(nama.slice(0, 22), width / 2, 890);

    ctx.fillStyle = '#E5EEF9';
    ctx.font = '700 36px "JetBrains Mono", monospace';
    ctx.fillText(kode, width / 2, 956);
    ctx.textAlign = 'left';
  }

  return canvas;
}

export async function downloadPrintableCardPng(options: {
  kode: string;
  nama: string;
  qrPayload: string;
  orientation: PrintOrientation;
}): Promise<void> {
  const canvas = await renderPrintableCardCanvas(options);
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `zapatocare-${options.kode}-${options.orientation}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
