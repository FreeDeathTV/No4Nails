import { getLocalDb } from '@/db';
import { isLockedBackup, lockBackup, unlockBackup } from './backup-crypto';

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
  'online_booking',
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

/** Copies the whole diary into one file, locked if a password is given. Nothing is saved yet. */
export async function prepareBackup(password: string | null): Promise<{ file: File; timestamp: string }> {
  const backup = await createBackup();
  const text = JSON.stringify(backup);
  const contents = password ? JSON.stringify(await lockBackup(text, password)) : text;
  const name = `no4nails-backup-${backup.timestamp.slice(0, 10)}.json`;
  return { file: new File([contents], name, { type: 'application/json' }), timestamp: backup.timestamp };
}

/**
 * On an iPad or phone this opens the share sheet, so the file can go to Files, iCloud or a computer.
 * Safari only allows that straight after a tap, which is why the file is prepared beforehand.
 * Returns false if the person closed the share sheet without saving.
 */
export async function saveBackup({ file, timestamp }: { file: File; timestamp: string }): Promise<boolean> {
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

  rememberBackup(timestamp);
  return true;
}

function rememberBackup(timestamp: string): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, timestamp);
  } catch {
    // Only the reminder depends on this.
  }
}

export async function needsPassword(file: File): Promise<boolean> {
  try {
    return isLockedBackup(JSON.parse(await file.text()));
  } catch {
    return false;
  }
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
export async function importData(file: File, password?: string): Promise<void> {
  let text = await file.text();
  if (password) text = await unlockBackup(JSON.parse(text), password);
  const backup = parseBackup(text);

  await getLocalDb().transaction(async (tx) => {
    for (const table of [...TABLES].reverse()) {
      // Older backups know nothing of the booking page, so leave it running.
      if (table === 'online_booking' && !backup.data[table]) continue;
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

  rememberBackup(backup.timestamp);
  window.location.reload();
}
