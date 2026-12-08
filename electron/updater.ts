import { app, BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { UpdateState } from '../src/types/models';

export class AppUpdater {
  private state: UpdateState = { status: 'idle' };

  constructor(private readonly getMainWindow: () => BrowserWindow | null) {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on('checking-for-update', () => {
      this.emit({ status: 'checking' });
    });
    autoUpdater.on('update-available', (info) => {
      this.emit({ status: 'available', version: info.version });
    });
    autoUpdater.on('update-not-available', (info) => {
      this.emit({ status: 'not-available', version: info.version });
    });
    autoUpdater.on('download-progress', (progress) => {
      this.emit({ status: 'downloading', percent: Math.round(progress.percent) });
    });
    autoUpdater.on('update-downloaded', (info) => {
      this.emit({ status: 'downloaded', version: info.version });
    });
    autoUpdater.on('error', (err) => {
      this.emit({ status: 'error', message: err.message });
    });
  }

  async checkForUpdates(): Promise<UpdateState> {
    if (!app.isPackaged) {
      this.emit({
        status: 'not-available',
        version: app.getVersion(),
        message: 'Auto-update checks run in packaged (.dmg / .exe) builds.',
      });
      return this.state;
    }

    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      this.emit({
        status: 'error',
        message: err instanceof Error ? err.message : 'Update check failed',
      });
    }
    return this.state;
  }

  installUpdate(): void {
    if (app.isPackaged) {
      autoUpdater.quitAndInstall();
    }
  }

  private emit(next: UpdateState): void {
    this.state = next;
    const win = this.getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('planora:update-state', next);
    }
  }
}
