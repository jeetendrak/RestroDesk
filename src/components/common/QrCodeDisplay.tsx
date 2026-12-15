import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { Button } from './UiPrimitives';

export function QrCodeDisplay({
  value,
  title,
  subtitle,
  size = 220,
  showActions = false,
  downloadFilename = 'table-qr.png',
}: {
  value: string;
  title?: string;
  subtitle?: string;
  size?: number;
  showActions?: boolean;
  downloadFilename?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dataUrl, setDataUrl] = useState<string>('');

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

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = downloadFilename;
    link.click();
  };

  const handlePrint = () => {
    if (!dataUrl) return;
    const printWin = window.open('', '_blank', 'width=480,height=640');
    if (!printWin) {
      window.print();
      return;
    }
    printWin.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>${title || 'Table QR Code'}</title>
          <style>
            body { font-family: Georgia, serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #fff; }
            .card { border: 2px solid #1C1610; border-radius: 16px; padding: 36px; text-align: center; max-width: 320px; }
            h1 { margin: 0 0 6px; font-size: 24px; color: #1C1610; }
            p { margin: 0 0 18px; font-family: sans-serif; font-size: 13px; color: #666; }
            img { width: 220px; height: 220px; }
            .foot { margin-top: 16px; font-family: sans-serif; font-size: 11px; color: #8E671F; letter-spacing: 0.08em; text-transform: uppercase; }
          </style>
        </head>
        <body>
          <div class="card">
            <h1>${title || 'Scan to Order'}</h1>
            <p>${subtitle || 'Open menu, call waiter & pay from your phone'}</p>
            <img src="${dataUrl}" alt="Table QR Code" />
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
          <Button type="button" variant="outline" size="sm" onClick={handleDownload}>
            <Download className="h-3.5 w-3.5" />
            PNG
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
