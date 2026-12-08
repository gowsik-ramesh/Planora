import { BrowserWindow, globalShortcut } from 'electron';

const QUICK_ADD_ACCELERATOR = 'CommandOrControl+Shift+Space';

/**
 * Registers the global quick-add hotkey so users can capture a task from any app.
 */
export function registerGlobalShortcuts(getMainWindow: () => BrowserWindow | null): void {
  globalShortcut.unregisterAll();
  globalShortcut.register(QUICK_ADD_ACCELERATOR, () => {
    const win = getMainWindow();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
    win.webContents.send('planora:quick-add');
  });
}

export function unregisterGlobalShortcuts(): void {
  globalShortcut.unregisterAll();
}
