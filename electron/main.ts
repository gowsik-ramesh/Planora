import { app, BrowserWindow, nativeTheme } from 'electron';
import path from 'node:path';
import { openDatabase, type SqliteDb } from './db/client';
import { runMigrations } from './db/migrator';
import { registerIpcHandlers } from './ipc';
import { ReminderScheduler } from './notifications';
import { registerGlobalShortcuts, unregisterGlobalShortcuts } from './shortcuts';
import { SyncEngine } from './sync/engine';
import { TrayManager } from './tray';
import { AppUpdater } from './updater';

let mainWindow: BrowserWindow | null = null;
let db: SqliteDb | null = null;
let scheduler: ReminderScheduler | null = null;
let trayManager: TrayManager | null = null;
let syncEngine: SyncEngine | null = null;
let updater: AppUpdater | null = null;
let isQuitting = false;

function showOrCreateWindow(): BrowserWindow {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    return mainWindow;
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 940,
    minHeight: 640,
    show: false,
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 16, y: 16 } : undefined,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#020617' : '#f8fafc',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  if (!app.isPackaged) {
    const devUrl = process.env.VITE_DEV_SERVER_URL ?? 'http://localhost:5173';
    win.loadURL(devUrl).catch(() => {
      win.loadFile(path.join(__dirname, '../../dist/index.html'));
    });
  } else {
    win.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  // Keep Planora alive in the menu bar / system tray when closing the window
  win.on('close', (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  mainWindow = win;
  return win;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    showOrCreateWindow();
  });

  app.whenReady().then(() => {
    const dbPath = path.join(app.getPath('userData'), 'planora.db');
    db = openDatabase(dbPath);
    runMigrations(db, path.join(__dirname, 'db/migrations'));

    const themeRow = db
      .prepare('SELECT value FROM app_preferences WHERE key = ?')
      .get('theme') as { value: 'light' | 'dark' | 'system' } | undefined;
    if (themeRow?.value) {
      nativeTheme.themeSource = themeRow.value;
    }

    trayManager = new TrayManager(
      db,
      () => mainWindow,
      () => {
        showOrCreateWindow();
      },
      () => {
        const win = showOrCreateWindow();
        win.webContents.send('planora:quick-add');
      },
      () => {
        isQuitting = true;
        app.quit();
      }
    );

    scheduler = new ReminderScheduler(
      db,
      () => mainWindow,
      () => trayManager?.refreshMenu()
    );

    syncEngine = new SyncEngine(db, (status) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('planora:sync-status', status);
      }
    });

    updater = new AppUpdater(() => mainWindow);

    registerIpcHandlers(
      db,
      dbPath,
      () => mainWindow,
      scheduler,
      () => trayManager?.refreshMenu(),
      syncEngine,
      updater
    );

    mainWindow = showOrCreateWindow();
    trayManager.init();
    scheduler.start();
    syncEngine.start();
    registerGlobalShortcuts(() => showOrCreateWindow());
    if (app.isPackaged) {
      void updater.checkForUpdates();
    }

    app.on('activate', () => {
      showOrCreateWindow();
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
  });

  app.on('will-quit', () => {
    unregisterGlobalShortcuts();
    scheduler?.stop();
    syncEngine?.stop();
    trayManager?.destroy();
    db?.close();
  });

  app.on('window-all-closed', () => {
    // Keep running in menu bar / system tray until explicit Quit
  });
}
