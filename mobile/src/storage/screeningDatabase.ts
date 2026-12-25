import { Directory, File, Paths } from "expo-file-system";
import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { CLASS_NAMES, type SupportedLanguage } from "../ml/modelRegistry";

export class ScreeningStorageError extends Error {
  constructor(
    public readonly code:
      | "DATABASE_INIT_FAILED"
      | "DATABASE_OPERATION_FAILED"
      | "IMAGE_COPY_FAILED"
      | "INVALID_RECORD",
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ScreeningStorageError";
  }
}

export interface NewScreeningRecord {
  imageUri: string;
  classIndex: number;
  className: string;
  rawConfidence: number;
  calibratedConfidence: number;
  lengthMM: number;
  areaMM2: number;
  referenceObjectLabel: string;
  referenceDiameterMM: number;
  languageCode: SupportedLanguage;
  notes?: string | null;
  createdAtIso?: string;
}

export interface ScreeningRecord {
  id: string;
  createdAtIso: string;
  imageUri: string;
  classIndex: number;
  className: string;
  rawConfidence: number;
  calibratedConfidence: number;
  lengthMM: number;
  areaMM2: number;
  referenceObjectLabel: string;
  referenceDiameterMM: number;
  languageCode: SupportedLanguage;
  notes: string | null;
  followUpAtIso: string | null;
  notificationId: string | null;
}

interface ScreeningRow {
  [column: string]: unknown;
}

const DATABASE_NAME = "skinscan-screenings.db";
const DATABASE_VERSION = 1;
const IMAGE_DIRECTORY_NAME = "screening-images";

let databasePromise: Promise<SQLiteDatabase> | null = null;
let initializationPromise: Promise<void> | null = null;

function isSupportedLanguage(value: unknown): value is SupportedLanguage {
  return value === "en" || value === "si" || value === "ta";
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    Number.isFinite(Date.parse(value))
  );
}

function parseScreeningRow(row: ScreeningRow): ScreeningRecord | null {
  const nullableIso = row.follow_up_at;
  if (
    typeof row.id !== "string" ||
    row.id.trim().length === 0 ||
    !isIsoDate(row.created_at) ||
    typeof row.image_uri !== "string" ||
    row.image_uri.length === 0 ||
    typeof row.class_index !== "number" ||
    !Number.isSafeInteger(row.class_index) ||
    row.class_index < 0 ||
    row.class_index >= CLASS_NAMES.length ||
    typeof row.class_name !== "string" ||
    row.class_name.trim().length === 0 ||
    !isFiniteNumber(row.raw_confidence) ||
    row.raw_confidence < 0 ||
    row.raw_confidence > 1 ||
    !isFiniteNumber(row.calibrated_confidence) ||
    row.calibrated_confidence < 0 ||
    row.calibrated_confidence > 1 ||
    !isFiniteNumber(row.length_mm) ||
    row.length_mm < 0 ||
    !isFiniteNumber(row.area_mm2) ||
    row.area_mm2 < 0 ||
    typeof row.reference_object_label !== "string" ||
    row.reference_object_label.trim().length === 0 ||
    !isFiniteNumber(row.reference_diameter_mm) ||
    row.reference_diameter_mm <= 0 ||
    !isSupportedLanguage(row.language_code) ||
    (row.notes !== null && typeof row.notes !== "string") ||
    (nullableIso !== null && !isIsoDate(nullableIso)) ||
    (row.notification_id !== null && typeof row.notification_id !== "string")
  ) {
    return null;
  }

  return {
    id: row.id,
    createdAtIso: row.created_at,
    imageUri: row.image_uri,
    classIndex: row.class_index,
    className: row.class_name,
    rawConfidence: row.raw_confidence,
    calibratedConfidence: row.calibrated_confidence,
    lengthMM: row.length_mm,
    areaMM2: row.area_mm2,
    referenceObjectLabel: row.reference_object_label,
    referenceDiameterMM: row.reference_diameter_mm,
    languageCode: row.language_code,
    notes: row.notes,
    followUpAtIso: nullableIso,
    notificationId: row.notification_id,
  };
}

function createRecordId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function validateNewRecord(record: NewScreeningRecord): void {
  if (
    typeof record.imageUri !== "string" ||
    record.imageUri.trim().length === 0 ||
    !Number.isSafeInteger(record.classIndex) ||
    record.classIndex < 0 ||
    record.classIndex >= CLASS_NAMES.length ||
    record.className.trim().length === 0 ||
    CLASS_NAMES[record.classIndex] !== record.className ||
    !isFiniteNumber(record.rawConfidence) ||
    record.rawConfidence < 0 ||
    record.rawConfidence > 1 ||
    !isFiniteNumber(record.calibratedConfidence) ||
    record.calibratedConfidence < 0 ||
    record.calibratedConfidence > 1 ||
    !isFiniteNumber(record.lengthMM) ||
    record.lengthMM < 0 ||
    !isFiniteNumber(record.areaMM2) ||
    record.areaMM2 < 0 ||
    record.referenceObjectLabel.trim().length === 0 ||
    !isFiniteNumber(record.referenceDiameterMM) ||
    record.referenceDiameterMM <= 0 ||
    !isSupportedLanguage(record.languageCode)
  ) {
    throw new ScreeningStorageError(
      "INVALID_RECORD",
      "The screening result contains invalid or incomplete data.",
    );
  }
}

function getPersistentImageExtension(fileName: string): string {
  const extension = fileName.match(/\.(jpe?g|png|webp|heic)$/i)?.[0];
  return extension?.toLowerCase() ?? ".jpg";
}

function getManagedImagesDirectoryPrefix(): string {
  const uri = new Directory(Paths.document, IMAGE_DIRECTORY_NAME).uri;
  return uri.endsWith("/") ? uri : `${uri}/`;
}

async function copyImageToDocuments(
  imageUri: string,
  recordId: string,
): Promise<{ uri: string; copied: File | null }> {
  if (imageUri.startsWith(getManagedImagesDirectoryPrefix())) {
    return { uri: imageUri, copied: null };
  }

  try {
    const source = new File(imageUri);
    if (!source.exists) {
      throw new Error("The captured image file no longer exists.");
    }

    const directory = new Directory(Paths.document, IMAGE_DIRECTORY_NAME);
    directory.create({ idempotent: true, intermediates: true });
    const target = new File(
      directory,
      `${recordId}${getPersistentImageExtension(source.name)}`,
    );
    await source.copy(target);
    return { uri: target.uri, copied: target };
  } catch (error: unknown) {
    throw new ScreeningStorageError(
      "IMAGE_COPY_FAILED",
      "The captured image could not be copied to permanent app storage.",
      { cause: error },
    );
  }
}

export async function initDatabase(): Promise<void> {
  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    try {
      databasePromise ??= openDatabaseAsync(DATABASE_NAME);
      const database = await databasePromise;
      await database.execAsync("PRAGMA foreign_keys = ON;");
      await database.execAsync(`
        CREATE TABLE IF NOT EXISTS screenings (
          id TEXT PRIMARY KEY NOT NULL,
          created_at TEXT NOT NULL,
          image_uri TEXT NOT NULL,
          class_index INTEGER NOT NULL,
          class_name TEXT NOT NULL,
          raw_confidence REAL NOT NULL,
          calibrated_confidence REAL NOT NULL,
          length_mm REAL NOT NULL,
          area_mm2 REAL NOT NULL,
          reference_object_label TEXT NOT NULL,
          reference_diameter_mm REAL NOT NULL,
          language_code TEXT NOT NULL DEFAULT 'en',
          notes TEXT,
          follow_up_at TEXT,
          notification_id TEXT
        );
      `);

      const columns = await database.getAllAsync<{ name: string }>(
        "PRAGMA table_info(screenings);",
      );
      const existingColumns = new Set(columns.map((column) => column.name));
      if (!existingColumns.has("language_code")) {
        await database.execAsync(
          "ALTER TABLE screenings ADD COLUMN language_code TEXT NOT NULL DEFAULT 'en';",
        );
      }
      if (!existingColumns.has("notes")) {
        await database.execAsync(
          "ALTER TABLE screenings ADD COLUMN notes TEXT;",
        );
      }
      if (!existingColumns.has("follow_up_at")) {
        await database.execAsync(
          "ALTER TABLE screenings ADD COLUMN follow_up_at TEXT;",
        );
      }
      if (!existingColumns.has("notification_id")) {
        await database.execAsync(
          "ALTER TABLE screenings ADD COLUMN notification_id TEXT;",
        );
      }
      await database.execAsync(`
        CREATE INDEX IF NOT EXISTS screenings_created_at_idx
          ON screenings (created_at DESC);
        CREATE INDEX IF NOT EXISTS screenings_follow_up_at_idx
          ON screenings (follow_up_at);
      `);
      await database.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
    } catch (error: unknown) {
      databasePromise = null;
      initializationPromise = null;
      throw new ScreeningStorageError(
        "DATABASE_INIT_FAILED",
        "Local screening storage could not be initialized.",
        { cause: error },
      );
    }
  })();

  return initializationPromise;
}

async function getDatabase(): Promise<SQLiteDatabase> {
  await initDatabase();
  const pendingDatabase = databasePromise;
  if (!pendingDatabase) {
    throw new ScreeningStorageError(
      "DATABASE_INIT_FAILED",
      "Local screening storage is not available.",
    );
  }
  return pendingDatabase;
}

function wrapDatabaseError(error: unknown): ScreeningStorageError {
  if (error instanceof ScreeningStorageError) {
    return error;
  }
  return new ScreeningStorageError(
    "DATABASE_OPERATION_FAILED",
    "The local screening record could not be saved or loaded.",
    { cause: error },
  );
}

export async function saveScreeningRecord(
  record: NewScreeningRecord,
): Promise<string> {
  validateNewRecord(record);
  const id = createRecordId();
  const createdAtIso = record.createdAtIso ?? new Date().toISOString();
  if (!isIsoDate(createdAtIso)) {
    throw new ScreeningStorageError(
      "INVALID_RECORD",
      "The screening timestamp is invalid.",
    );
  }

  let copiedImage: File | null = null;
  try {
    const persistentImage = await copyImageToDocuments(record.imageUri, id);
    copiedImage = persistentImage.copied;
    const database = await getDatabase();
    await database.runAsync(
      `INSERT INTO screenings (
        id, created_at, image_uri, class_index, class_name, raw_confidence,
        calibrated_confidence, length_mm, area_mm2, reference_object_label,
        reference_diameter_mm, language_code, notes, follow_up_at, notification_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL);`,
      id,
      createdAtIso,
      persistentImage.uri,
      record.classIndex,
      record.className,
      record.rawConfidence,
      record.calibratedConfidence,
      record.lengthMM,
      record.areaMM2,
      record.referenceObjectLabel,
      record.referenceDiameterMM,
      record.languageCode,
      record.notes ?? null,
    );
    return id;
  } catch (error: unknown) {
    if (copiedImage?.exists) {
      try {
        copiedImage.delete();
      } catch (cleanupError: unknown) {
        console.warn(
          "Could not remove an unsaved screening image:",
          cleanupError,
        );
      }
    }
    throw wrapDatabaseError(error);
  }
}

export async function getAllScreenings(): Promise<ScreeningRecord[]> {
  try {
    const database = await getDatabase();
    const rows = await database.getAllAsync<ScreeningRow>(
      "SELECT * FROM screenings ORDER BY created_at DESC;",
    );
    const records: ScreeningRecord[] = [];
    for (const row of rows) {
      const parsed = parseScreeningRow(row);
      if (parsed) {
        records.push(parsed);
      } else {
        console.warn("Skipping an invalid local screening history row.");
      }
    }
    return records;
  } catch (error: unknown) {
    throw wrapDatabaseError(error);
  }
}

export async function getScreeningById(
  id: string,
): Promise<ScreeningRecord | null> {
  try {
    const database = await getDatabase();
    const row = await database.getFirstAsync<ScreeningRow>(
      "SELECT * FROM screenings WHERE id = ?;",
      id,
    );
    if (!row) {
      return null;
    }
    const record = parseScreeningRow(row);
    if (!record) {
      console.warn("A local screening detail row is invalid.");
    }
    return record;
  } catch (error: unknown) {
    throw wrapDatabaseError(error);
  }
}

export async function deleteScreeningById(id: string): Promise<void> {
  let imageUri: string | null = null;
  try {
    const database = await getDatabase();
    const row = await database.getFirstAsync<{ image_uri: string }>(
      "SELECT image_uri FROM screenings WHERE id = ?;",
      id,
    );
    imageUri = row?.image_uri ?? null;
    await database.runAsync("DELETE FROM screenings WHERE id = ?;", id);
  } catch (error: unknown) {
    throw wrapDatabaseError(error);
  }

  if (imageUri?.startsWith(getManagedImagesDirectoryPrefix())) {
    try {
      const image = new File(imageUri);
      if (image.exists) {
        image.delete();
      }
    } catch (error: unknown) {
      console.warn(
        "The screening was deleted, but its image could not be removed:",
        error,
      );
    }
  }
}

export async function updateFollowUp(
  id: string,
  followUpAtIso: string | null,
): Promise<void> {
  if (followUpAtIso !== null && !isIsoDate(followUpAtIso)) {
    throw new ScreeningStorageError(
      "INVALID_RECORD",
      "The follow-up date is invalid.",
    );
  }
  try {
    const database = await getDatabase();
    const result = await database.runAsync(
      "UPDATE screenings SET follow_up_at = ?, notification_id = NULL WHERE id = ?;",
      followUpAtIso,
      id,
    );
    if (result.changes === 0) {
      throw new ScreeningStorageError(
        "DATABASE_OPERATION_FAILED",
        "The screening record for this follow-up could not be found.",
      );
    }
  } catch (error: unknown) {
    throw wrapDatabaseError(error);
  }
}

export async function updateFollowUpNotificationId(
  id: string,
  notificationId: string | null,
): Promise<void> {
  try {
    const database = await getDatabase();
    await database.runAsync(
      "UPDATE screenings SET notification_id = ? WHERE id = ?;",
      notificationId,
      id,
    );
  } catch (error: unknown) {
    throw wrapDatabaseError(error);
  }
}
