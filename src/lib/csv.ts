import type { Project, Task, TaskDetail } from '../types/models';

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(escapeCsvCell).join(',');
}

/**
 * Generates an RFC 4180 CSV string with UTF-8 BOM for clean Excel compatibility.
 */
export function generateTasksCsv(tasks: Task[], project?: Project | null): string {
  const header = [
    'Title',
    'Project',
    'Status',
    'Priority',
    'Label',
    'Tags',
    'Start Date',
    'Due Date',
    'Completed At',
    'Subtasks',
    'Checklist',
    'Description',
  ];

  const rows = tasks.map((t) =>
    toCsvRow([
      t.title,
      project?.name ?? t.projectName ?? 'Inbox',
      t.status,
      t.priority,
      t.labelName ?? '',
      t.tags.map((tg) => `#${tg.name}`).join(' '),
      t.startAt ?? '',
      t.dueAt ?? '',
      t.completedAt ?? '',
      `${t.completedSubtaskCount}/${t.subtaskCount}`,
      `${t.completedChecklistCount}/${t.checklistCount}`,
      t.description,
    ])
  );

  return `\uFEFF${[toCsvRow(header), ...rows].join('\r\n')}\r\n`;
}

export function generateTaskDetailCsv(task: TaskDetail): string {
  const rows: Task[] = [task, ...task.subtasks];
  return generateTasksCsv(rows);
}
