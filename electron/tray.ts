import { app, BrowserWindow, Menu, nativeImage, Tray } from 'electron';
import zlib from 'node:zlib';
import type { SqliteDb } from './db/client';
import { RemindersRepository } from './db/repositories/reminders.repo';

/**
 * Manages the macOS menu bar / Windows system tray icon and context menu so
 * Planora keeps running and firing reminders when the window is closed.
 */
export class TrayManager {
  private tray: Tray | null = null;
  private readonly remindersRepo: RemindersRepository;

  constructor(
    db: SqliteDb,
    private readonly getMainWindow: () => BrowserWindow | null,
    private readonly onShowWindow: () => void,
    private readonly onQuickAdd: () => void,
    private readonly onQuit: () => void
  ) {
    this.remindersRepo = new RemindersRepository(db);
  }

  init(): void {
    if (this.tray) return;
    const icon = createProgrammaticTrayIcon();
    if (process.platform === 'darwin') {
      icon.setTemplateImage(true);
    }

    this.tray = new Tray(icon);
    this.tray.setToolTip('Planora — Running in background for reminders');
    this.tray.on('click', () => {
      if (process.platform !== 'darwin') {
        this.onShowWindow();
      }
    });
    this.tray.on('double-click', () => this.onShowWindow());

    this.refreshMenu();
  }

  refreshMenu(): void {
    if (!this.tray) return;

    const pending = this.remindersRepo.list({ includeCompleted: false });
    const nextReminder = pending[0];

    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: 'Open Planora',
        click: () => this.onShowWindow(),
      },
      {
        label: 'Quick Add Task',
        accelerator: 'CommandOrControl+Shift+Space',
        click: () => this.onQuickAdd(),
      },
      { type: 'separator' },
      {
        label:
          pending.length > 0
            ? `Active Reminders (${pending.length})`
            : 'No upcoming reminders',
        enabled: false,
      },
      ...(nextReminder
        ? [
            {
              label: `Next: ${nextReminder.title}`,
              enabled: false,
            },
          ]
        : []),
      { type: 'separator' },
      {
        label: 'Quit Planora',
        click: () => this.onQuit(),
      },
    ];

    this.tray.setContextMenu(Menu.buildFromTemplate(template));

    if (process.platform === 'darwin' && this.tray) {
      this.tray.setTitle(pending.length > 0 ? ` ${pending.length}` : '');
    }
  }

  destroy(): void {
    this.tray?.destroy();
    this.tray = null;
  }

  showOrCreateWindow(): void {
    const win = this.getMainWindow();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    } else {
      this.onShowWindow();
    }
  }
}

/**
 * Generates a crisp 16x16 rounded-square "P" PNG icon in memory using zlib,
 * avoiding external asset path failures in dev vs packaged builds.
 */
function createProgrammaticTrayIcon(): Electron.NativeImage {
  const size = 16;
  const rgba = Buffer.alloc(size * size * 4, 0);

  const setPixel = (x: number, y: number, r: number, g: number, b: number, a: number) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const idx = (y * size + x) * 4;
    rgba[idx] = r;
    rgba[idx + 1] = g;
    rgba[idx + 2] = b;
    rgba[idx + 3] = a;
  };

  // Draw a clean rounded outline + inner checkmark/dot
  const isDarkTemplate = process.platform === 'darwin';
  const [cr, cg, cb] = isDarkTemplate ? [0, 0, 0] : [99, 102, 241];

  for (let y = 2; y < 14; y++) {
    for (let x = 2; x < 14; x++) {
      const isCorner =
        (x === 2 || x === 13) && (y === 2 || y === 13);
      if (isCorner) continue;

      const isBorder = x === 2 || x === 13 || y === 2 || y === 13;
      const isCheck =
        (x === 5 && y === 8) ||
        (x === 6 && y === 9) ||
        (x === 7 && y === 10) ||
        (x === 8 && y === 9) ||
        (x === 9 && y === 8) ||
        (x === 10 && y === 7);

      if (isBorder || isCheck) {
        setPixel(x, y, cr, cg, cb, 255);
      }
    }
  }

  const png = encodeRgbaPng(size, size, rgba);
  return nativeImage.createFromBuffer(png);
}

function encodeRgbaPng(width: number, height: number, rgba: Buffer): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = crc32(Buffer.concat([typeBuf, data]));
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc >>> 0, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

void app;
