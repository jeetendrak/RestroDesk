import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { isValidLogoSource } from '../../lib/utils/logoImage';
import { Button } from './UiPrimitives';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function loadCorsSafeImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const trimmed = src.trim();
    if (!trimmed || !isValidLogoSource(trimmed)) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!trimmed.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = trimmed;
  });
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        // Fit remaining words into last line with ellipsis if needed
        const rest = [current, ...words.slice(i + 1)].join(' ');
        let clipped = rest;
        while (clipped.length > 1 && ctx.measureText(`${clipped}...`).width > maxWidth) {
          clipped = clipped.slice(0, -1);
        }
        lines.push(clipped === rest ? rest : `${clipped.trimEnd()}...`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

async function generateBrandedQrCardDataUrl(params: {
  value: string;
  restaurantName?: string;
  tableLabel?: string;
  locationLabel?: string;
  title?: string;
  subtitle?: string;
  logoUrl?: string;
}): Promise<string> {
  const width = 760;
  const height = 1000;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Outer warm ivory backdrop
  ctx.fillStyle = '#FAF7F0';
  ctx.fillRect(0, 0, width, height);

  // Inner crisp white card
  const cardX = 36;
  const cardY = 36;
  const cardW = width - 72;
  const cardH = height - 72;
  traceRoundedRect(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#131D18';
  ctx.stroke();

  // Inner champagne gold frame
  traceRoundedRect(ctx, cardX + 14, cardY + 14, cardW - 28, cardH - 28, 22);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#D4AF5A';
  ctx.stroke();

  const centerX = width / 2;
  const displayRestaurantName = (params.restaurantName || params.title || 'RestroDesk').trim();
  const displayTable = [params.tableLabel?.trim(), params.locationLabel?.trim()]
    .filter(Boolean)
    .join(' · ');

  // 1. Designated 1:1 square logo container (132 x 132 px)
  const logoSize = 132;
  const logoX = centerX - logoSize / 2;
  const logoY = 72;
  const loadedLogo = params.logoUrl ? await loadCorsSafeImage(params.logoUrl) : null;

  if (loadedLogo) {
    traceRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 26);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#D4AF5A';
    ctx.stroke();

    const innerPad = 4;
    const avail = logoSize - innerPad * 2;
    const natW = loadedLogo.naturalWidth || avail;
    const natH = loadedLogo.naturalHeight || avail;
    const scale = Math.min(avail / natW, avail / natH);
    const drawW = natW * scale;
    const drawH = natH * scale;
    const drawX = logoX + (logoSize - drawW) / 2;
    const drawY = logoY + (logoSize - drawH) / 2;

    ctx.save();
    traceRoundedRect(ctx, logoX + 3, logoY + 3, logoSize - 6, logoSize - 6, 22);
    ctx.clip();
    ctx.drawImage(loadedLogo, drawX, drawY, drawW, drawH);
    ctx.restore();
  } else {
    traceRoundedRect(ctx, logoX, logoY, logoSize, logoSize, 26);
    ctx.fillStyle = '#131D18';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#D4AF5A';
    ctx.stroke();

    const initials = displayRestaurantName.slice(0, 2).toUpperCase();
    ctx.fillStyle = '#D4AF5A';
    ctx.font = 'bold 46px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, centerX, logoY + logoSize / 2 + 2);
  }

  // 2. Restaurant Name
  ctx.fillStyle = '#1C1610';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const nameLines = wrapTextLines(ctx, displayRestaurantName, cardW - 100, 2);
  let cursorY = logoY + logoSize + 48;
  for (const line of nameLines) {
    ctx.fillText(line, centerX, cursorY);
    cursorY += 40;
  }

  // 3. Table Number / Badge
  if (displayTable) {
    ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
    const textWidth = ctx.measureText(displayTable).width;
    const pillW = Math.min(cardW - 100, Math.max(190, textWidth + 52));
    const pillH = 44;
    const pillX = centerX - pillW / 2;
    const pillY = cursorY - 12;

    traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 22);
    ctx.fillStyle = '#131D18';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#D4AF5A';
    ctx.stroke();

    ctx.fillStyle = '#F7E7BE';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayTable, centerX, pillY + pillH / 2 + 1, pillW - 28);
    cursorY = pillY + pillH + 34;
  } else {
    cursorY += 12;
  }

  // 4. High-Resolution QR Code Box
  const qrRenderSize = 440;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, params.value, {
    width: qrRenderSize,
    margin: 2,
    color: {
      dark: '#1C1610',
      light: '#FFFFFF',
    },
  });

  const qrBoxSize = qrRenderSize + 32;
  const qrBoxX = centerX - qrBoxSize / 2;
  const qrBoxY = Math.max(cursorY, 340);

  traceRoundedRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E6DEC8';
  ctx.stroke();

  ctx.drawImage(qrCanvas, qrBoxX + 16, qrBoxY + 16, qrRenderSize, qrRenderSize);

  // 5. Subtitle & Branded Footer
  const subtitleText = params.subtitle || 'Scan to view menu, order & pay via UPI';
  ctx.fillStyle = '#57534E';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(subtitleText, centerX, qrBoxY + qrBoxSize + 44, cardW - 96);

  ctx.strokeStyle = '#E6DEC8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(centerX - 110, height - 102);
  ctx.lineTo(centerX + 110, height - 102);
  ctx.stroke();

  ctx.fillStyle = '#8E671F';
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('POWERED BY RESTRODESK', centerX, height - 74);

  return canvas.toDataURL('image/png');
}

export function QrCodeDisplay({
  value,
  restaurantName,
  tableLabel,
  locationLabel,
  title,
  subtitle,
  logoUrl,
  size = 220,
  showActions = false,
  downloadFilename = 'table-qr.png',
}: {
  value: string;
  restaurantName?: string;
  tableLabel?: string;
  locationLabel?: string;
  title?: string;
  subtitle?: string;
  logoUrl?: string;
  size?: number;
  showActions?: boolean;
  downloadFilename?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!value) return;
    let active = true;
    QRCode.toDataURL(
      value,
      {
        width: size,
        margin: 2,
        color: {
          dark: '#1C1610',
          light: '#FFFFFF',
        },
      },
      (err, url) => {
        if (!err && active) setDataUrl(url);
      },
    );
    if (canvasRef.current) {
      void QRCode.toCanvas(canvasRef.current, value, {
        width: size,
        margin: 2,
        color: {
          dark: '#1C1610',
          light: '#FFFFFF',
        },
      });
    }
    return () => {
      active = false;
    };
  }, [value, size]);

  const handleDownload = async () => {
    if (!value || downloading) return;
    setDownloading(true);
    try {
      const cardDataUrl = await generateBrandedQrCardDataUrl({
        value,
        restaurantName,
        tableLabel,
        locationLabel,
        title,
        subtitle,
        logoUrl,
      });
      const link = document.createElement('a');
      link.href = cardDataUrl;
      link.download = downloadFilename;
      link.click();
    } catch {
      if (dataUrl) {
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = downloadFilename;
        link.click();
      }
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    if (!dataUrl) return;
    const printWin = window.open('', '_blank', 'width=500,height=700');
    if (!printWin) {
      window.print();
      return;
    }
    const displayRestaurant = restaurantName || title || 'RestroDesk';
    const safeRestaurant = escapeHtml(displayRestaurant);
    const displayTable = [tableLabel?.trim(), locationLabel?.trim()].filter(Boolean).join(' · ');
    const safeTable = escapeHtml(displayTable);
    const safeSubtitle = escapeHtml(subtitle || 'Scan to view menu, order & pay via UPI');
    const safeLogo = logoUrl && isValidLogoSource(logoUrl) ? logoUrl.trim() : '';
    const initials = escapeHtml(displayRestaurant.trim().slice(0, 2).toUpperCase() || 'RD');
    const logoMarkup = safeLogo
      ? `<div class="logo-wrap"><img src="${escapeHtml(safeLogo)}" alt="Restaurant logo" class="logo-img" /></div>`
      : `<div class="logo-fallback">${initials}</div>`;

    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${safeRestaurant}${safeTable ? ` · ${safeTable}` : ''}</title>
          <style>
            body { font-family: Georgia, serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #FAF7F0; }
            .card { border: 2px solid #131D18; outline: 1px solid #D4AF5A; outline-offset: -10px; border-radius: 20px; padding: 36px 32px; text-align: center; max-width: 340px; background: #fff; }
            .logo-wrap { width: 84px; height: 84px; margin: 0 auto 14px; border: 1.5px solid #D4AF5A; border-radius: 16px; padding: 2px; display: flex; align-items: center; justify-content: center; background: #fff; overflow: hidden; }
            .logo-img { width: 100%; height: 100%; object-fit: contain; display: block; border-radius: 12px; }
            .logo-fallback { width: 84px; height: 84px; margin: 0 auto 14px; border: 1.5px solid #D4AF5A; border-radius: 16px; display: flex; align-items: center; justify-content: center; background: #131D18; color: #D4AF5A; font-size: 28px; font-weight: 700; }
            h1 { margin: 0 0 10px; font-size: 24px; color: #1C1610; line-height: 1.2; }
            .table-pill { display: inline-block; margin-bottom: 16px; padding: 6px 16px; border-radius: 999px; background: #131D18; border: 1px solid #D4AF5A; color: #F7E7BE; font-family: sans-serif; font-size: 13px; font-weight: 700; letter-spacing: 0.03em; }
            .qr-box { display: inline-block; padding: 10px; border: 1px solid #E6DEC8; border-radius: 14px; background: #fff; }
            .qr-img { width: 220px; height: 220px; display: block; }
            p { margin: 14px 0 0; font-family: sans-serif; font-size: 13px; color: #57534E; }
            .foot { margin-top: 16px; padding-top: 12px; border-top: 1px solid #E6DEC8; font-family: sans-serif; font-size: 11px; font-weight: 700; color: #8E671F; letter-spacing: 0.08em; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <div class="card">
            ${logoMarkup}
            <h1>${safeRestaurant}</h1>
            ${safeTable ? `<div class="table-pill">${safeTable}</div>` : ''}
            <div class="qr-box"><img src="${dataUrl}" alt="Table QR Code" class="qr-img" /></div>
            <p>${safeSubtitle}</p>
            <div class="foot">Powered by RestroDesk</div>
          </div>
          <script>window.onload = function() { window.print(); }</script>
        </body>
      </html>
    `);
    printWin.document.close();
  };

  return (
    <div className="flex flex-col items-center">
      <div className="rounded-xl border border-stone-200 bg-white p-3">
        <canvas ref={canvasRef} className="block" />
      </div>
      {showActions && (
        <div className="mt-3 flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleDownload()}
            disabled={downloading}
          >
            <Download className="h-3.5 w-3.5" />
            {downloading ? 'Preparing...' : 'PNG'}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={handlePrint}>
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      )}
    </div>
  );
}
