import {
  normalizeStaffDirectory,
  StaffDirectory,
  SurveyRecord,
} from '../types/survey';

const DB_NAME = 'oneplan_sadao_db';
const DB_VERSION = 1;
const STORE_SURVEYS = 'surveys';
const STORE_META = 'meta';
const LOCAL_FALLBACK_KEY = 'oneplan_sadao_surveys_v1';
const META_FALLBACK_KEY = 'oneplan_sadao_sheet_config_v1';
const STAFF_FALLBACK_KEY = 'oneplan_sadao_staff_directory_v1';

export interface SheetConnectionConfig {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  autoSyncConsent: boolean;
  lastSyncedAt?: string;
}

let cachedDbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      cachedDbPromise = null;
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SURVEYS)) {
        db.createObjectStore(STORE_SURVEYS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        cachedDbPromise = null;
      };
      db.onclose = () => {
        cachedDbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      cachedDbPromise = null;
      reject(req.error);
    };
  });
  return cachedDbPromise;
}

export async function loadAllSurveysLocal(): Promise<SurveyRecord[]> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SURVEYS, 'readonly');
      const store = tx.objectStore(STORE_SURVEYS);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as SurveyRecord[]) || [];
        if (rows.length > 0) {
          resolve(rows);
        } else {
          // Check localStorage fallback
          const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
          resolve(raw ? (JSON.parse(raw) as SurveyRecord[]) : []);
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as SurveyRecord[]) : [];
    } catch {
      return [];
    }
  }
}

export async function saveAllSurveysLocal(records: SurveyRecord[]): Promise<void> {
  try {
    localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(records));
  } catch {
    // Ignore quota errors on fallback
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_SURVEYS, 'readwrite');
      const store = tx.objectStore(STORE_SURVEYS);
      store.clear();
      records.forEach((rec) => store.put(rec));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback already saved in localStorage
  }
}

export async function loadSheetConfigLocal(): Promise<SheetConnectionConfig | null> {
  try {
    const db = await openDatabase();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('sheet_config');
      req.onsuccess = () => {
        if (req.result?.value) {
          resolve(req.result.value as SheetConnectionConfig);
        } else {
          const raw = localStorage.getItem(META_FALLBACK_KEY);
          resolve(raw ? (JSON.parse(raw) as SheetConnectionConfig) : null);
        }
      };
      req.onerror = () => {
        const raw = localStorage.getItem(META_FALLBACK_KEY);
        resolve(raw ? (JSON.parse(raw) as SheetConnectionConfig) : null);
      };
    });
  } catch {
    try {
      const raw = localStorage.getItem(META_FALLBACK_KEY);
      return raw ? (JSON.parse(raw) as SheetConnectionConfig) : null;
    } catch {
      return null;
    }
  }
}

export async function saveSheetConfigLocal(
  config: SheetConnectionConfig | null
): Promise<void> {
  try {
    if (config) {
      localStorage.setItem(META_FALLBACK_KEY, JSON.stringify(config));
    } else {
      localStorage.removeItem(META_FALLBACK_KEY);
    }
  } catch {
    // ignore
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      if (config) {
        store.put({ key: 'sheet_config', value: config });
      } else {
        store.delete('sheet_config');
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export type DraftSource = 'survey' | 'careerplan';

export interface SurveyDraft {
  record: SurveyRecord;
  isEditingExisting: boolean;
  savedAt: string;
  draftSource?: DraftSource;
}

const DRAFTS_STORAGE_KEY = 'oneplan_sadao_survey_drafts_v1';
const ACTIVE_DRAFT_ID_KEY = 'oneplan_sadao_active_draft_id_v1';

let memoryDraftsCache: SurveyDraft[] | null = null;

export function loadSurveyDraftsSync(): SurveyDraft[] {
  if (memoryDraftsCache) return memoryDraftsCache;
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const filtered = parsed.filter(
      (d): d is SurveyDraft =>
        Boolean(d && d.record && typeof d.record.id === 'string' && d.savedAt)
    );
    memoryDraftsCache = filtered;
    return filtered;
  } catch {
    return [];
  }
}

export async function loadSurveyDraftsLocal(): Promise<SurveyDraft[]> {
  try {
    const db = await openDatabase();
    const idbDrafts = await new Promise<SurveyDraft[]>((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('survey_drafts');
      req.onsuccess = () => {
        const val = req.result?.value;
        resolve(Array.isArray(val) ? (val as SurveyDraft[]) : []);
      };
      req.onerror = () => resolve([]);
    });
    if (idbDrafts.length > 0) {
      memoryDraftsCache = idbDrafts;
      return idbDrafts;
    }
  } catch {
    // fallback to sync drafts
  }

  return loadSurveyDraftsSync();
}

function persistDraftsToIDB(drafts: SurveyDraft[]): void {
  openDatabase()
    .then(
      (db) =>
        new Promise<void>((resolve, reject) => {
          const tx = db.transaction(STORE_META, 'readwrite');
          const store = tx.objectStore(STORE_META);
          store.put({ key: 'survey_drafts', value: drafts });
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        })
    )
    .catch(() => {
      // ignore
    });
}

function persistDraftsLocalStorageFallback(drafts: SurveyDraft[]): void {
  try {
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    try {
      // If quota exceeded due to multiple base64 photos, strip photos from localStorage copy (full copies stay in memory & IndexedDB)
      const lightDrafts = drafts.map((d) => ({
        ...d,
        record: { ...d.record, photoDataUrl: '' },
      }));
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(lightDrafts));
    } catch {
      // ignore storage quota errors
    }
  }
}

export function upsertSurveyDraftLocal(draft: SurveyDraft): SurveyDraft[] {
  const current = loadSurveyDraftsSync();
  const next = [
    draft,
    ...current.filter((d) => d.record.id !== draft.record.id),
  ].slice(0, 20);

  memoryDraftsCache = next;
  persistDraftsLocalStorageFallback(next);
  persistDraftsToIDB(next);
  return next;
}

export function removeSurveyDraftLocal(recordId: string): SurveyDraft[] {
  const current = loadSurveyDraftsSync();
  const next = current.filter((d) => d.record.id !== recordId);
  memoryDraftsCache = next;
  try {
    if (next.length > 0) {
      persistDraftsLocalStorageFallback(next);
    } else {
      localStorage.removeItem(DRAFTS_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
  persistDraftsToIDB(next);
  return next;
}

export function getActiveDraftIdLocal(): string | null {
  try {
    return localStorage.getItem(ACTIVE_DRAFT_ID_KEY);
  } catch {
    return null;
  }
}

export function setActiveDraftIdLocal(recordId: string | null): void {
  try {
    if (recordId) {
      localStorage.setItem(ACTIVE_DRAFT_ID_KEY, recordId);
    } else {
      localStorage.removeItem(ACTIVE_DRAFT_ID_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadStaffDirectorySync(): StaffDirectory {
  try {
    const raw = localStorage.getItem(STAFF_FALLBACK_KEY);
    return normalizeStaffDirectory(raw ? (JSON.parse(raw) as Partial<StaffDirectory>) : null);
  } catch {
    return normalizeStaffDirectory(null);
  }
}

export async function loadStaffDirectoryLocal(): Promise<StaffDirectory> {
  const syncVal = loadStaffDirectorySync();
  try {
    const db = await openDatabase();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('staff_directory');
      req.onsuccess = () => {
        if (req.result?.value) {
          resolve(normalizeStaffDirectory(req.result.value as Partial<StaffDirectory>));
        } else {
          resolve(syncVal);
        }
      };
      req.onerror = () => resolve(syncVal);
    });
  } catch {
    return syncVal;
  }
}

export async function saveStaffDirectoryLocal(directory: StaffDirectory): Promise<void> {
  const normalized = normalizeStaffDirectory(directory);
  try {
    localStorage.setItem(STAFF_FALLBACK_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }

  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readwrite');
      const store = tx.objectStore(STORE_META);
      store.put({ key: 'staff_directory', value: normalized });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

