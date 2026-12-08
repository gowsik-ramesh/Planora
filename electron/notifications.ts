import { BrowserWindow, Notification } from 'electron';
import type { Reminder } from '../src/types/models';
import type { SqliteDb } from './db/client';
import { RemindersRepository } from './db/repositories/reminders.repo';

/**
 * Polls SQLite for due or snoozed reminders and fires native macOS/Windows notifications.
 * Supports "Snooze 10m" and "Mark Done" actions directly from the OS notification.
 */
export class ReminderScheduler {
  private timer: NodeJS.Timeout | null = null;
  private readonly repo: RemindersRepository;
  private readonly activeNotifications = new Set<Notification>();

  constructor(
    db: SqliteDb,
    private readonly getMainWindow: () => BrowserWindow | null,
    private readonly onStateChanged?: () => void
  ) {
    this.repo = new RemindersRepository(db);
  }

  start(): void {
    this.checkDueReminders();
    if (!this.timer) {
      this.timer = setInterval(() => this.checkDueReminders(), 15_000);
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.activeNotifications.clear();
  }

  checkDueReminders(): void {
    const due = this.repo.listDue(new Date().toISOString());
    if (due.length === 0) return;

    for (const reminder of due) {
      this.repo.markFired(reminder.id);
      this.showNativeNotification(reminder);
    }
    this.notifyRenderer();
  }

  sendTestNotification(): void {
    if (!Notification.isSupported()) return;
    const notif = new Notification({
      title: 'Planora Reminders Ready',
      body: 'Native desktop notifications are active (even when minimized to the tray).',
      silent: false,
    });
    this.trackNotification(notif);
    notif.on('click', () => this.focusWindow());
    notif.show();
  }

  private showNativeNotification(reminder: Reminder): void {
    if (!Notification.isSupported()) return;

    const bodyText =
      reminder.notes ||
      (reminder.taskTitle ? `Task: ${reminder.taskTitle}` : 'Planora reminder');

    const options: Electron.NotificationConstructorOptions = {
      title: reminder.title,
      body: bodyText,
      silent: false,
      urgency: 'critical',
    };

    if (process.platform === 'darwin') {
      options.actions = [
        { type: 'button', text: 'Snooze 10m' },
        { type: 'button', text: 'Mark Done' },
      ];
      options.closeButtonText = 'Dismiss';
    } else if (process.platform === 'win32') {
      options.toastXml = buildWindowsToastXml(reminder.title, bodyText);
    }

    const notif = new Notification(options);
    this.trackNotification(notif);

    notif.on('click', () => {
      this.focusWindow();
    });

    notif.on('action', (_event, index) => {
      if (index === 0) {
        this.repo.snooze(reminder.id, 10);
      } else if (index === 1) {
        this.repo.markDone(reminder.id);
      }
      this.notifyRenderer();
    });

    notif.on('close', () => {
      this.activeNotifications.delete(notif);
    });

    notif.show();
  }

  private trackNotification(notif: Notification): void {
    // Retain reference until closed so GC doesn't drop click/action listeners
    this.activeNotifications.add(notif);
    setTimeout(() => this.activeNotifications.delete(notif), 60_000);
  }

  private focusWindow(): void {
    const win = this.getMainWindow();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    win.focus();
  }

  private notifyRenderer(): void {
    const win = this.getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('planora:reminders-changed');
    }
    this.onStateChanged?.();
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildWindowsToastXml(title: string, body: string): string {
  return `
    <toast>
      <visual>
        <binding template="ToastGeneric">
          <text>${escapeXml(title)}</text>
          <text>${escapeXml(body)}</text>
        </binding>
      </visual>
      <actions>
        <action content="Snooze 10m" activationType="background" arguments="snooze" />
        <action content="Mark Done" activationType="background" arguments="done" />
      </actions>
    </toast>
  `.trim();
}
