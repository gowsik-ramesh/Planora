import { BrowserWindow, dialog } from 'electron';
import fs from 'node:fs';
import { generateTaskDetailCsv, generateTasksCsv } from '../src/lib/csv';
import { generateIcsCalendar } from '../src/lib/ics';
import type { Project, ShareResourceType, Task, TaskDetail } from '../src/types/models';
import type { SqliteDb } from './db/client';
import { CalendarRepository } from './db/repositories/calendar.repo';
import { ProjectsRepository } from './db/repositories/projects.repo';
import { TasksRepository } from './db/repositories/tasks.repo';

export async function exportCalendarToIcsFile(
  db: SqliteDb,
  getMainWindow: () => BrowserWindow | null,
  options?: { rangeStart?: string; rangeEnd?: string; workspaceId?: string }
): Promise<{ filePath: string | null; eventCount: number }> {
  const calendarRepo = new CalendarRepository(db);
  const start = options?.rangeStart ?? new Date(Date.now() - 30 * 86_400_000).toISOString();
  const end = options?.rangeEnd ?? new Date(Date.now() + 365 * 86_400_000).toISOString();

  const items = calendarRepo.listItems(start, end, options?.workspaceId);
  const icsContent = generateIcsCalendar(items, 'Planora Calendar');

  const win = getMainWindow();
  const saveOpts: Electron.SaveDialogOptions = {
    title: 'Export Calendar (.ics)',
    defaultPath: 'planora-calendar.ics',
    filters: [{ name: 'iCalendar', extensions: ['ics'] }],
  };
  const result = win
    ? await dialog.showSaveDialog(win, saveOpts)
    : await dialog.showSaveDialog(saveOpts);

  if (result.canceled || !result.filePath) {
    return { filePath: null, eventCount: 0 };
  }

  fs.writeFileSync(result.filePath, icsContent, 'utf8');
  return { filePath: result.filePath, eventCount: items.length };
}

export async function exportResourceToCsvFile(
  db: SqliteDb,
  getMainWindow: () => BrowserWindow | null,
  options: { resourceType: ShareResourceType; resourceId: string }
): Promise<{ filePath: string | null; rowCount: number }> {
  const projectsRepo = new ProjectsRepository(db);
  const tasksRepo = new TasksRepository(db);

  let csv = '';
  let rowCount = 0;
  let defaultName = 'planora-export.csv';

  if (options.resourceType === 'project') {
    const project = projectsRepo.getById(options.resourceId);
    if (!project) throw new Error('Project not found');
    const tasks = tasksRepo.list({
      workspaceId: project.workspaceId,
      projectId: project.id,
    });
    csv = generateTasksCsv(tasks, project);
    rowCount = tasks.length;
    defaultName = `${slugify(project.name)}.csv`;
  } else {
    const task = tasksRepo.getDetail(options.resourceId);
    if (!task) throw new Error('Task not found');
    csv = generateTaskDetailCsv(task);
    rowCount = 1 + task.subtasks.length;
    defaultName = `${slugify(task.title)}.csv`;
  }

  const win = getMainWindow();
  const saveOpts: Electron.SaveDialogOptions = {
    title: 'Export to CSV',
    defaultPath: defaultName,
    filters: [{ name: 'CSV Spreadsheet', extensions: ['csv'] }],
  };
  const result = win
    ? await dialog.showSaveDialog(win, saveOpts)
    : await dialog.showSaveDialog(saveOpts);

  if (result.canceled || !result.filePath) {
    return { filePath: null, rowCount: 0 };
  }

  fs.writeFileSync(result.filePath, csv, 'utf8');
  return { filePath: result.filePath, rowCount };
}

export async function exportResourceToPdfFile(
  db: SqliteDb,
  getMainWindow: () => BrowserWindow | null,
  options: { resourceType: ShareResourceType; resourceId: string }
): Promise<{ filePath: string | null }> {
  const projectsRepo = new ProjectsRepository(db);
  const tasksRepo = new TasksRepository(db);

  let html = '';
  let defaultName = 'planora-report.pdf';

  if (options.resourceType === 'project') {
    const project = projectsRepo.getById(options.resourceId);
    if (!project) throw new Error('Project not found');
    const tasks = tasksRepo.list({
      workspaceId: project.workspaceId,
      projectId: project.id,
    });
    html = buildProjectPdfHtml(project, tasks);
    defaultName = `${slugify(project.name)}.pdf`;
  } else {
    const task = tasksRepo.getDetail(options.resourceId);
    if (!task) throw new Error('Task not found');
    html = buildTaskPdfHtml(task);
    defaultName = `${slugify(task.title)}.pdf`;
  }

  const win = getMainWindow();
  const saveOpts: Electron.SaveDialogOptions = {
    title: 'Export to PDF',
    defaultPath: defaultName,
    filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
  };
  const result = win
    ? await dialog.showSaveDialog(win, saveOpts)
    : await dialog.showSaveDialog(saveOpts);

  if (result.canceled || !result.filePath) {
    return { filePath: null };
  }

  const pdfWin = new BrowserWindow({
    show: false,
    webPreferences: { offscreen: true },
  });

  try {
    await pdfWin.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
    const pdfBuffer = await pdfWin.webContents.printToPDF({
      printBackground: true,
      margins: { marginType: 'default' },
    });
    fs.writeFileSync(result.filePath, pdfBuffer);
  } finally {
    pdfWin.destroy();
  }

  return { filePath: result.filePath };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'planora-export'
  );
}

function buildProjectPdfHtml(project: Project, tasks: Task[]): string {
  const rows = tasks
    .map(
      (t) => `
      <tr>
        <td>${escapeHtml(t.title)}</td>
        <td>${escapeHtml(t.status)}</td>
        <td>${escapeHtml(t.priority)}</td>
        <td>${t.dueAt ? escapeHtml(new Date(t.dueAt).toLocaleDateString()) : '—'}</td>
      </tr>`
    )
    .join('');

  return `<!doctype html>
  <html>
    <head>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 28px; }
        h1 { margin: 0 0 6px; font-size: 22px; }
        .meta { color: #64748b; font-size: 12px; margin-bottom: 18px; }
        .desc { font-size: 13px; margin-bottom: 20px; color: #334155; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border-bottom: 1px solid #e2e8f0; text-align: left; padding: 8px 6px; }
        th { background: #f8fafc; font-weight: 600; color: #475569; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(project.name)}</h1>
      <div class="meta">Status: ${escapeHtml(project.status)} · Progress: ${project.progress}% (${project.completedTasks}/${project.totalTasks} tasks)</div>
      ${project.description ? `<div class="desc">${escapeHtml(project.description)}</div>` : ''}
      <table>
        <thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Due Date</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="4">No tasks</td></tr>'}</tbody>
      </table>
    </body>
  </html>`;
}

function buildTaskPdfHtml(task: TaskDetail): string {
  const subtasks = task.subtasks
    .map((s) => `<li>[${s.status === 'done' ? 'x' : ' '}] ${escapeHtml(s.title)}</li>`)
    .join('');
  const checklist = task.checklist
    .map((c) => `<li>[${c.isCompleted ? 'x' : ' '}] ${escapeHtml(c.title)}</li>`)
    .join('');

  return `<!doctype html>
  <html>
    <head>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #0f172a; padding: 28px; }
        h1 { margin: 0 0 8px; font-size: 20px; }
        .meta { color: #64748b; font-size: 12px; margin-bottom: 16px; }
        h2 { font-size: 14px; margin: 18px 0 8px; }
        ul { font-size: 12px; padding-left: 18px; }
      </style>
    </head>
    <body>
      <h1>${escapeHtml(task.title)}</h1>
      <div class="meta">Status: ${escapeHtml(task.status)} · Priority: ${escapeHtml(task.priority)} · Due: ${task.dueAt ? escapeHtml(new Date(task.dueAt).toLocaleString()) : 'None'}</div>
      ${task.description ? `<p style="font-size:13px">${escapeHtml(task.description)}</p>` : ''}
      ${subtasks ? `<h2>Subtasks</h2><ul>${subtasks}</ul>` : ''}
      ${checklist ? `<h2>Checklist</h2><ul>${checklist}</ul>` : ''}
    </body>
  </html>`;
}
