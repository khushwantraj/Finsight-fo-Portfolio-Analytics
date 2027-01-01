import { createInitialResearchState } from '../data/researchSeed';
import type { ResearchPersistenceStatus, ResearchWorkspaceState } from '../types/research';

const DB_NAME = 'finsight_research_db_v1';
const DB_VERSION = 1;
const STORE_NAME = 'workspaces';
const LOCAL_KEY = 'default_local_workspace';
const LS_FALLBACK_KEY = 'finsight_research_local_v1';

function openResearchDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

export async function loadLocalResearchState(): Promise<{
  state: ResearchWorkspaceState;
  status: ResearchPersistenceStatus;
  backend: 'indexeddb' | 'localstorage';
}> {
  // Try IndexedDB first
  try {
    const db = await openResearchDb();
    const record = await new Promise<ResearchWorkspaceState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(LOCAL_KEY);
      req.onsuccess = () => resolve(req.result as ResearchWorkspaceState | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (record && Array.isArray(record.strategies) && Array.isArray(record.mandates)) {
      return { state: record, status: 'saved_local', backend: 'indexeddb' };
    }
  } catch {
    // Fall through to localStorage fallback
  }

  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ResearchWorkspaceState;
      if (parsed && Array.isArray(parsed.strategies) && Array.isArray(parsed.mandates)) {
        return { state: parsed, status: 'saved_local', backend: 'localstorage' };
      }
    }
  } catch {
    // ignore corrupted storage
  }

  return {
    state: createInitialResearchState(),
    status: 'saved_local',
    backend: typeof indexedDB !== 'undefined' ? 'indexeddb' : 'localstorage',
  };
}

export async function saveLocalResearchState(
  state: ResearchWorkspaceState
): Promise<{ ok: boolean; status: ResearchPersistenceStatus; backend: 'indexeddb' | 'localstorage'; error?: string }> {
  try {
    const db = await openResearchDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(state, LOCAL_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
    return { ok: true, status: 'saved_local', backend: 'indexeddb' };
  } catch {
    // Fallback to localStorage (keep slim copy if NAV series is large)
    try {
      localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(state));
      return { ok: true, status: 'saved_local', backend: 'localstorage' };
    } catch (err) {
      return {
        ok: false,
        status: 'sync_error',
        backend: 'localstorage',
        error: err instanceof Error ? err.message : 'Unable to persist local research workspace.',
      };
    }
  }
}

export async function clearLocalResearchState(): Promise<void> {
  try {
    const db = await openResearchDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const req = tx.objectStore(STORE_NAME).delete(LOCAL_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    db.close();
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(LS_FALLBACK_KEY);
  } catch {
    // ignore
  }
}
