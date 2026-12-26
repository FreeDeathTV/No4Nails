import { getLocalDb } from '@/db';

const BACKUP_VERSION = 1;
const LAST_BACKUP_KEY = 'no4nails-last-backup';

/** Parents before children, so links between records are valid as rows go in. */
const TABLES = [
  'clients',
  'treatments',
  'colours',
  'settings',
  'appointments',
  'appointment_treatments',
  'appointment_notes',
  'client_notes',
  'appointment_colours',
] as const;

export interface BackupData {
  version: number;
  timestamp: string;
  data: Record<string, any[]>;
}

export function getLastBackup(): Date | null {
  try {
    const saved = localStorage.getItem(LAST_BACKUP_KEY);
    return saved ? new Date(saved) : null;
  } catch {
    return null;
  }
}

async function createBackup(): Promise<BackupData> {
  const data: Record<string, any[]> = {};
  await getLocalDb().transaction(async (tx) => {
    for (const table of TABLES) {
      data[table] = (await tx.query(`SELECT * FROM ${table}`)).rows;
    }
  });
  return { version: BACKUP_VERSION, timestamp: new Date().toISOString(), data };
}

function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Saves the whole diary to one file. On an iPad or phone this opens the share
 * sheet, so the file can go to Files, iCloud or a computer.
 * Returns false if the person closed the share sheet without saving.
 */
export async function exportData(): Promise<boolean> {
  const backup = await createBackup();
  const name = `no4nails-backup-${backup.timestamp.slice(0, 10)}.json`;
  const file = new File([JSON.stringify(backup, null, 2)], name, { type: 'application/json' });

  const isTouchDevice = navigator.maxTouchPoints > 1;
  if (isTouchDevice && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false;
      downloadFile(file);
    }
  } else {
    downloadFile(file);
  }

  localStorage.setItem(LAST_BACKUP_KEY, backup.timestamp);
  return true;
}

function parseBackup(text: string): BackupData {
  let backup: BackupData;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error('This file is not a No4Nails backup.');
  }
  if (!backup?.data || !Array.isArray(backup.data.clients) || !Array.isArray(backup.data.appointments)) {
    throw new Error('This file is not a No4Nails backup.');
  }
  if (backup.version > BACKUP_VERSION) {
    throw new Error('This backup was made by a newer version of the app. Update the app first.');
  }
  return backup;
}

/**
 * Replaces everything on this device with a backup file.
 * It all happens in one transaction: if any part fails, the current diary is kept.
 */
export async function importData(file: File): Promise<void> {
  const backup = parseBackup(await file.text());

  await getLocalDb().transaction(async (tx) => {
    for (const table of [...TABLES].reverse()) {
      await tx.exec(`DELETE FROM ${table}`);
    }

    for (const table of TABLES) {
      const rows = backup.data[table] ?? [];
      if (rows.length === 0) continue;

      const known = await tx.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1`,
        [table]
      );
      const columns = known.rows
        .map((row) => row.column_name as string)
        .filter((column) => column in rows[0])
        .join(', ');

      await tx.query(
        `INSERT INTO ${table} (${columns})
         SELECT ${columns} FROM json_populate_recordset(NULL::${table}, $1::json)`,
        [JSON.stringify(rows)]
      );
    }
  });

  window.location.reload();
}
