import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileCheck2,
  FileSpreadsheet,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  CareerPlanData,
  CareerPlanPreset,
  createEmptySurvey,
  HouseholdReportPreset,
  OperationalUnit,
  SurveyListPreset,
  SurveyRecord,
} from './types/survey';
import { detectAllAnomalies } from './utils/anomalies';
import { exportHouseholdsToExcel, exportSurveysToExcel } from './utils/excelExport';
import {
  getActiveDraftIdLocal,
  loadAllSurveysLocal,
  loadSheetConfigLocal,
  loadSurveyDraftsLocal,
  loadSurveyDraftsSync,
  removeSurveyDraftLocal,
  saveAllSurveysLocal,
  saveSheetConfigLocal,
  setActiveDraftIdLocal,
  SheetConnectionConfig,
  DraftSource,
  SurveyDraft,
  upsertSurveyDraftLocal,
} from './services/offlineStorage';
import {
  getAccessToken,
  googleSignIn,
  googleSignInWorkspace,
  initAuth,
  logout,
} from './services/googleAuth';
import {
  hardDeleteSurveyInFirestore,
  mergeCloudAndLocalRecords,
  subscribeSharedSurveys,
  updateSheetSyncStatusInFirestore,
  upsertSurveyInFirestore,
} from './services/firestoreSync';
import {
  createDatabaseSpreadsheet,
  syncSurveysWithGoogleSheet,
  verifyAndEnsureSpreadsheetTabs,
} from './services/googleSheetsSync';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import { DashboardView } from './components/DashboardView';
import { SurveyListView } from './components/SurveyListView';
import { SurveyForm } from './components/SurveyForm';
import { OnePlanReportView } from './components/OnePlanReportView';
import { CareerPlanView } from './components/CareerPlanView';
import { HouseholdReportView } from './components/HouseholdReportView';
import { HouseholdLinkModal } from './components/HouseholdLinkModal';
import { AnomalyPanel } from './components/AnomalyPanel';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';

type ActiveTab =
  | 'dashboard'
  | 'list'
  | 'households'
  | 'oneplan'
  | 'careerplan'
  | 'anomalies'
  | 'form';

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [records, setRecords] = useState<SurveyRecord[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [selectedUnit, setSelectedUnit] = useState<OperationalUnit | 'ทั้งหมด'>('ทั้งหมด');
  const [onePlanSelectedId, setOnePlanSelectedId] = useState<string>('ALL');
  const [careerPlanSelectedId, setCareerPlanSelectedId] = useState<string>('');
  const [listDrillPreset, setListDrillPreset] = useState<SurveyListPreset | null>(null);
  const [householdDrillPreset, setHouseholdDrillPreset] =
    useState<HouseholdReportPreset | null>(null);
  const [careerDrillPreset, setCareerDrillPreset] =
    useState<CareerPlanPreset | null>(null);
  const presetNonceRef = useRef<number>(1);
  const [linkModalState, setLinkModalState] = useState<{
    open: boolean;
    learnerId?: string;
  }>({ open: false });

  const [editingRecord, setEditingRecord] = useState<SurveyRecord | null>(null);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [drafts, setDrafts] = useState<SurveyDraft[]>(() => loadSurveyDraftsSync());
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);

  // Google Auth, Shared Firestore & Sheets state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [hasToken, setHasToken] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudError, setCloudError] = useState<string>('');
  const [pendingCloudPush, setPendingCloudPush] = useState<SurveyRecord[]>([]);
  const [sheetConfig, setSheetConfig] = useState<SheetConnectionConfig | null>(
    null
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string>('');
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const recordsRef = useRef<SurveyRecord[]>(records);
  recordsRef.current = records;
  const isPushingCloudRef = useRef(false);
  const isSyncingRef = useRef(false);
  const autoSyncPausedRef = useRef(false);
  const lastAutoSyncAtRef = useRef(0);

  // Confirmation modal state (mandatory for mutating/destructive operations)
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    details?: string[];
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  }>({
    open: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  // Load offline IndexedDB data & recover active interrupted draft on startup
  useEffect(() => {
    Promise.all([
      loadAllSurveysLocal(),
      loadSheetConfigLocal(),
      loadSurveyDraftsLocal(),
    ])
      .then(([loadedRecords, loadedConfig, loadedDrafts]) => {
        setRecords(loadedRecords);
        setSheetConfig(loadedConfig);
        setDrafts(loadedDrafts);

        const activeId = getActiveDraftIdLocal();
        if (activeId) {
          const interrupted = loadedDrafts.find(
            (d) => d.record.id === activeId
          );
          if (interrupted) {
            if (interrupted.draftSource === 'careerplan') {
              setCareerPlanSelectedId(interrupted.record.id);
              setActiveTab('careerplan');
            } else {
              setEditingRecord(interrupted.record);
              setIsEditingExisting(interrupted.isEditingExisting);
              setRestoredDraftAt(interrupted.savedAt);
              setActiveTab('form');
            }
          }
        }
      })
      .finally(() => setLoadingLocal(false));
  }, []);

  // Auth listener (persists Firebase user across reloads)
  useEffect(() => {
    const unsub = initAuth(({ user: authUser, accessToken, authReady: ready }) => {
      setUser(authUser);
      setHasToken(Boolean(accessToken));
      setAuthReady(ready);
      if (!authUser) {
        setCloudSynced(false);
      }
    });
    return () => unsub();
  }, []);

  // Real-time shared Firestore database listener across all devices
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || loadingLocal) {
      return;
    }

    const unsubscribe = subscribeSharedSurveys(
      (cloudRecords) => {
        const { merged, localUnsyncedToPush } = mergeCloudAndLocalRecords(
          cloudRecords,
          recordsRef.current
        );
        setRecords(merged);
        void saveAllSurveysLocal(merged);
        setCloudSynced(true);
        setCloudError('');
        if (localUnsyncedToPush.length > 0) {
          setPendingCloudPush(localUnsyncedToPush);
        }
      },
      (err) => {
        const msg = err.message || '';
        if (msg.includes('Quota exceeded')) {
          setCloudError(
            'โควต้าฐานข้อมูลกลางรายวันเต็มชั่วคราว (รีเซ็ตวันถัดไป) ข้อมูลยังบันทึกในเครื่องได้ตามปกติ'
          );
        } else {
          setCloudError('ไม่สามารถซิงค์ฐานข้อมูลกลางได้ชั่วคราว กรุณาตรวจสอบการเข้าสู่ระบบด้วย Google');
        }
      }
    );

    return () => unsubscribe();
  }, [authReady, user?.uid, user?.emailVerified, loadingLocal]);

  // Flush any offline-created/edited records to Firestore outside onSnapshot
  useEffect(() => {
    if (
      !isOnline ||
      !user ||
      !user.emailVerified ||
      pendingCloudPush.length === 0 ||
      isPushingCloudRef.current
    ) {
      return;
    }

    isPushingCloudRef.current = true;
    const toPush = [...pendingCloudPush];
    setPendingCloudPush([]);

    Promise.all(toPush.map((rec) => upsertSurveyInFirestore(rec)))
      .then(() => {
        setCloudError('');
      })
      .catch((err) => {
        console.error('Failed to flush offline records to Firestore:', err);
        setCloudError('ไม่สามารถซิงค์ข้อมูลที่ค้างอยู่ในเครื่องไปยังฐานข้อมูลกลางได้ชั่วคราว');
      })
      .finally(() => {
        isPushingCloudRef.current = false;
      });
  }, [pendingCloudPush, isOnline, user?.uid, user?.emailVerified]);

  const anomalies = useMemo(() => detectAllAnomalies(records), [records]);

  const activeRecords = useMemo(
    () => records.filter((r) => !r.deleted),
    [records]
  );

  const pendingRecords = useMemo(
    () => records.filter((r) => r.syncStatus !== 'synced' || r.deleted),
    [records]
  );

  const runSync = useCallback(
    async (
      currentRecords: SurveyRecord[],
      config: SheetConnectionConfig,
      options?: { manual?: boolean }
    ) => {
      if (isSyncingRef.current) return;
      if (options?.manual) {
        autoSyncPausedRef.current = false;
      }

      isSyncingRef.current = true;
      setIsSyncing(true);
      setSyncNotice('');
      try {
        const token = await getAccessToken();
        if (!token || !navigator.onLine) {
          return;
        }

        const deletedTombstones = currentRecords.filter((r) => r.deleted);
        const synced = await syncSurveysWithGoogleSheet(
          config.spreadsheetId,
          currentRecords
        );
        const updatedConfig: SheetConnectionConfig = {
          ...config,
          lastSyncedAt: new Date().toISOString(),
        };
        lastAutoSyncAtRef.current = Date.now();
        autoSyncPausedRef.current = false;
        setRecords(synced);
        setSheetConfig(updatedConfig);
        await saveAllSurveysLocal(synced);
        await saveSheetConfigLocal(updatedConfig);
        void Promise.all([
          updateSheetSyncStatusInFirestore(synced, currentRecords),
          ...deletedTombstones.map((tomb) => hardDeleteSurveyInFirestore(tomb.id)),
        ]).catch((fsErr) => {
          console.warn('Non-fatal Firestore syncStatus update skipped:', fsErr);
        });
        setSyncNotice(
          `ซิงค์ข้อมูลกับ "${updatedConfig.spreadsheetTitle}" สำเร็จ (${synced.length} รายการ)`
        );
      } catch (err) {
        autoSyncPausedRef.current = true;
        const msg = err instanceof Error ? err.message : 'ซิงค์ไม่สำเร็จ';
        if (msg === 'AUTH_REQUIRED' || msg === 'AUTH_EXPIRED') {
          setHasToken(false);
          setSyncNotice('สิทธิ์เชื่อมต่อ Google หมดอายุ กรุณาเข้าสู่ระบบอีกครั้งเพื่อซิงค์');
        } else {
          setSyncNotice(`เกิดข้อผิดพลาดระหว่างซิงค์: ${msg}`);
        }
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    []
  );

  // Auto-sync when connectivity returns or edits are pending (debounced + cooldown to prevent loops)
  useEffect(() => {
    if (
      !isOnline ||
      !hasToken ||
      !sheetConfig?.autoSyncConsent ||
      pendingRecords.length === 0 ||
      isSyncing ||
      isSyncingRef.current ||
      autoSyncPausedRef.current
    ) {
      return;
    }

    const elapsed = Date.now() - lastAutoSyncAtRef.current;
    const delayMs = elapsed >= 15000 ? 1200 : 15000 - elapsed;
    const timer = window.setTimeout(() => {
      if (
        !isSyncingRef.current &&
        !autoSyncPausedRef.current &&
        navigator.onLine &&
        sheetConfig
      ) {
        void runSync(recordsRef.current, sheetConfig);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    isOnline,
    hasToken,
    sheetConfig,
    pendingRecords.length,
    isSyncing,
    runSync,
  ]);

  const applySymmetricHouseholdLink = useCallback(
    (
      baseRecords: SurveyRecord[],
      primaryId: string,
      hasLink: boolean,
      partnerId: string,
      relationLabel: string
    ): { updatedRecords: SurveyRecord[]; changedRecords: SurveyRecord[] } => {
      const nowIso = new Date().toISOString();
      const targetSyncStatus = sheetConfig
        ? ('pending' as const)
        : isOnline && user
          ? ('synced' as const)
          : ('pending' as const);

      const cleanPartnerId =
        hasLink && partnerId && partnerId !== primaryId ? partnerId : '';
      const validLink = Boolean(hasLink && cleanPartnerId);
      const changedIds = new Set<string>();

      const updatedRecords = baseRecords.map((rec) => {
        if (rec.id === primaryId) {
          const nextRec: SurveyRecord = {
            ...rec,
            hasHouseholdLink: validLink,
            linkedLearnerId: validLink ? cleanPartnerId : '',
            householdLinkRelation: validLink ? relationLabel : '',
            updatedAt: nowIso,
            syncStatus: targetSyncStatus,
          };
          changedIds.add(rec.id);
          return nextRec;
        }

        // New partner: link symmetrically to primaryId
        if (validLink && rec.id === cleanPartnerId) {
          changedIds.add(rec.id);
          return {
            ...rec,
            hasHouseholdLink: true,
            linkedLearnerId: primaryId,
            householdLinkRelation: relationLabel,
            updatedAt: nowIso,
            syncStatus: targetSyncStatus,
          };
        }

        // Any previous partner of primaryId OR previous partner of cleanPartnerId must be cleanly unlinked (max 2 per household)
        const wasPairedWithPrimary =
          rec.hasHouseholdLink && rec.linkedLearnerId === primaryId;
        const wasPairedWithNewPartner =
          validLink && rec.hasHouseholdLink && rec.linkedLearnerId === cleanPartnerId;
        if (wasPairedWithPrimary || wasPairedWithNewPartner) {
          changedIds.add(rec.id);
          return {
            ...rec,
            hasHouseholdLink: false,
            linkedLearnerId: '',
            householdLinkRelation: '',
            updatedAt: nowIso,
            syncStatus: targetSyncStatus,
          };
        }

        return rec;
      });

      return {
        updatedRecords,
        changedRecords: updatedRecords.filter((r) => changedIds.has(r.id)),
      };
    },
    [sheetConfig, isOnline, user]
  );

  const handleSaveHouseholdLink = async (
    primaryLearnerId: string,
    hasLink: boolean,
    partnerLearnerId: string,
    relationLabel: string
  ) => {
    const { updatedRecords, changedRecords } = applySymmetricHouseholdLink(
      records,
      primaryLearnerId,
      hasLink,
      partnerLearnerId,
      relationLabel
    );
    setRecords(updatedRecords);
    await saveAllSurveysLocal(updatedRecords);

    if (isOnline && user && user.emailVerified && changedRecords.length > 0) {
      try {
        await Promise.all(changedRecords.map((r) => upsertSurveyInFirestore(r)));
      } catch (err) {
        console.error('Firestore household link sync error:', err);
      }
    }

    if (isOnline && hasToken && sheetConfig?.autoSyncConsent) {
      await runSync(updatedRecords, sheetConfig, { manual: true });
    } else {
      setSyncNotice(
        hasLink && partnerLearnerId
          ? 'เชื่อมโยงข้อมูลครัวเรือนเรียบร้อยแล้ว'
          : 'ยกเลิกการเชื่อมโยงครัวเรือนเรียบร้อยแล้ว'
      );
    }
  };

  const handleSaveSurvey = async (saved: SurveyRecord) => {
    const recordToSave: SurveyRecord = {
      ...saved,
      hasHouseholdLink: Boolean(saved.hasHouseholdLink && saved.linkedLearnerId),
      linkedLearnerId:
        saved.hasHouseholdLink && saved.linkedLearnerId
          ? saved.linkedLearnerId
          : '',
      householdLinkRelation:
        saved.hasHouseholdLink && saved.linkedLearnerId
          ? saved.householdLinkRelation || ''
          : '',
      syncStatus: sheetConfig ? 'pending' : isOnline && user ? 'synced' : 'pending',
    };
    const exists = records.some((r) => r.id === recordToSave.id);
    const mergedList = exists
      ? records.map((r) => (r.id === recordToSave.id ? recordToSave : r))
      : [recordToSave, ...records];

    const { updatedRecords: nextRecords, changedRecords } =
      applySymmetricHouseholdLink(
        mergedList,
        recordToSave.id,
        Boolean(recordToSave.hasHouseholdLink),
        recordToSave.linkedLearnerId || '',
        recordToSave.householdLinkRelation || ''
      );

    setRecords(nextRecords);
    await saveAllSurveysLocal(nextRecords);
    const remainingDrafts = removeSurveyDraftLocal(recordToSave.id);
    setDrafts(remainingDrafts);
    setActiveDraftIdLocal(null);
    setRestoredDraftAt(null);
    setEditingRecord(null);
    setActiveTab('list');

    if (isOnline && user && user.emailVerified) {
      try {
        const toPush = changedRecords.some((r) => r.id === recordToSave.id)
          ? changedRecords
          : [recordToSave, ...changedRecords];
        await Promise.all(toPush.map((r) => upsertSurveyInFirestore(r)));
      } catch (err) {
        console.error('Firestore save error:', err);
      }
    }

    if (isOnline && hasToken && sheetConfig?.autoSyncConsent) {
      await runSync(nextRecords, sheetConfig, { manual: true });
    } else if (isOnline && user && user.emailVerified) {
      setSyncNotice('บันทึกและอัปเดตไปยังฐานข้อมูลกลางเรียลไทม์แล้ว (ดูและแก้ไขได้จากทุกเครื่อง)');
    } else {
      setSyncNotice(
        isOnline
          ? 'บันทึกข้อมูลลงเครื่องแล้ว (เข้าสู่ระบบด้วย Google เพื่ออัปเดตขึ้นฐานข้อมูลกลางทุกเครื่อง)'
          : 'บันทึกข้อมูลแบบออฟไลน์แล้ว ระบบจะซิงค์ให้อัตโนมัติเมื่อมีอินเทอร์เน็ต'
      );
    }
  };

  const handleSaveCareerPlan = async (
    recordId: string,
    careerPlan: CareerPlanData
  ) => {
    const existing = records.find((r) => r.id === recordId);
    if (!existing) return;
    const updatedRecord: SurveyRecord = {
      ...existing,
      careerPlan,
      updatedAt: new Date().toISOString(),
      syncStatus: sheetConfig ? 'pending' : isOnline && user ? 'synced' : 'pending',
    };
    const nextRecords = records.map((r) =>
      r.id === recordId ? updatedRecord : r
    );
    setRecords(nextRecords);
    await saveAllSurveysLocal(nextRecords);
    const remainingDrafts = removeSurveyDraftLocal(recordId);
    setDrafts(remainingDrafts);
    if (getActiveDraftIdLocal() === recordId) {
      setActiveDraftIdLocal(null);
    }

    if (isOnline && user && user.emailVerified) {
      try {
        await upsertSurveyInFirestore(updatedRecord);
      } catch (err) {
        console.error('Firestore careerPlan save error:', err);
      }
    }

    if (isOnline && hasToken && sheetConfig?.autoSyncConsent) {
      await runSync(nextRecords, sheetConfig, { manual: true });
    } else if (isOnline && user && user.emailVerified) {
      setSyncNotice('อัปเดตแผนพัฒนาอาชีพไปยังฐานข้อมูลกลางเรียลไทม์แล้ว');
    } else {
      setSyncNotice('บันทึกแผนพัฒนาอาชีพลงเครื่องแล้ว');
    }
  };

  const handleRequestDelete = (record: SurveyRecord) => {
    const prefix =
      record.titlePrefix === 'อื่นๆ'
        ? record.customTitlePrefix
        : record.titlePrefix;
    const displayName = `${prefix} ${record.fullName || '(ไม่ระบุชื่อ)'}`;
    const willMutateSheet = Boolean(
      sheetConfig && sheetConfig.autoSyncConsent && hasToken && isOnline
    );

    setConfirmState({
      open: true,
      title: 'ยืนยันการลบข้อมูลแบบสำรวจ',
      description: willMutateSheet
        ? `คุณต้องการลบข้อมูลของ "${displayName}" ใช่หรือไม่? ระบบจะลบออกจากฐานข้อมูลกลางทุกเครื่องและอัปเดตลบออกจาก Google Sheet ("${sheetConfig?.spreadsheetTitle}") ด้วย`
        : `คุณต้องการลบข้อมูลของ "${displayName}" ออกจากฐานข้อมูลกลางทุกเครื่องใช่หรือไม่? การลบไม่สามารถย้อนกลับได้`,
      details: [
        `ผู้ร่วมเรียนรู้: ${displayName}`,
        `พื้นที่: ${record.operationalUnit}`,
        `สมาชิกครอบครัว: ${record.householdMemberCount} คน`,
      ],
      confirmLabel: 'ยืนยันการลบ',
      danger: true,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        const useTombstone = record.syncStatus === 'synced' || Boolean(sheetConfig);
        let nextRecords: SurveyRecord[];
        let updatedDeletedRecord: SurveyRecord | null = null;
        const nowIso = new Date().toISOString();
        const unlinkedPartners: SurveyRecord[] = [];
        const cleanUnlink = (arr: SurveyRecord[]) =>
          arr.map((r) => {
            if (r.id !== record.id && r.hasHouseholdLink && r.linkedLearnerId === record.id) {
              const updatedPartner: SurveyRecord = {
                ...r,
                hasHouseholdLink: false,
                linkedLearnerId: '',
                householdLinkRelation: '',
                updatedAt: nowIso,
                syncStatus: 'pending' as const,
              };
              unlinkedPartners.push(updatedPartner);
              return updatedPartner;
            }
            return r;
          });

        if (useTombstone) {
          updatedDeletedRecord = {
            ...record,
            hasHouseholdLink: false,
            linkedLearnerId: '',
            householdLinkRelation: '',
            deleted: true,
            syncStatus: 'pending' as const,
            updatedAt: nowIso,
          };
          nextRecords = cleanUnlink(
            records.map((r) =>
              r.id === record.id ? updatedDeletedRecord! : r
            )
          );
        } else {
          nextRecords = cleanUnlink(records.filter((r) => r.id !== record.id));
        }
        setRecords(nextRecords);
        await saveAllSurveysLocal(nextRecords);
        setDrafts(removeSurveyDraftLocal(record.id));

        if (isOnline && user && user.emailVerified) {
          try {
            if (updatedDeletedRecord) {
              await upsertSurveyInFirestore(updatedDeletedRecord);
            } else {
              await hardDeleteSurveyInFirestore(record.id);
            }
            if (unlinkedPartners.length > 0) {
              await Promise.all(
                unlinkedPartners.map((p) => upsertSurveyInFirestore(p))
              );
            }
          } catch (err) {
            console.error('Firestore delete error:', err);
          }
        }

        if (isOnline && hasToken && sheetConfig?.autoSyncConsent) {
          await runSync(nextRecords, sheetConfig, { manual: true });
        }
      },
    });
  };

  const handleRequestSyncNow = () => {
    if (!sheetConfig) return;
    const deletedCount = records.filter((r) => r.deleted).length;
    setConfirmState({
      open: true,
      title: 'ยืนยันการซิงค์ข้อมูลไปยัง Google Sheets',
      description: `ระบบจะอัปเดตข้อมูลแบบสำรวจ รายงาน One Plan 7 ด้าน ข้อมูลบุตร และแผนพัฒนาอาชีพ ไปยังสเปรดชีต "${sheetConfig.spreadsheetTitle}"`,
      details: [
        `รายการแบบสำรวจปัจจุบัน: ${activeRecords.length} ครัวเรือน`,
        `รายการที่รออัปเดต/ซิงค์: ${pendingRecords.length} รายการ`,
        ...(deletedCount > 0
          ? [`รายการที่จะลบออกจาก Google Sheet: ${deletedCount} รายการ`]
          : []),
      ],
      confirmLabel: 'ยืนยันซิงค์ข้อมูล',
      danger: false,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        await runSync(recordsRef.current, sheetConfig, { manual: true });
      },
    });
  };

  const handleSignInWorkspace = async () => {
    try {
      const signedUser = await googleSignInWorkspace();
      if (signedUser) {
        setUser(signedUser);
        setCloudError('');
      }
    } catch (err) {
      console.error('Workspace Google Sign-In error:', err);
    }
  };

  const handleSignIn = async () => {
    const res = await googleSignIn();
    if (res) {
      autoSyncPausedRef.current = false;
      setUser(res.user);
      setHasToken(true);
      setCloudError('');
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setHasToken(false);
    setCloudSynced(false);
  };

  const handleCreateNewSheet = async (title: string) => {
    autoSyncPausedRef.current = false;
    lastAutoSyncAtRef.current = 0;
    const cfg = await createDatabaseSpreadsheet(title);
    setSheetConfig(cfg);
    await saveSheetConfigLocal(cfg);
    await runSync(recordsRef.current, cfg, { manual: true });
  };

  const handleConnectExistingSheet = async (idOrUrl: string) => {
    const cfg = await verifyAndEnsureSpreadsheetTabs(idOrUrl);
    setConfirmState({
      open: true,
      title: 'ยืนยันเชื่อมต่อและผสานข้อมูล Google Sheet',
      description: `ต้องการเชื่อมต่อสเปรดชีต "${cfg.spreadsheetTitle}" และเปิดซิงค์ข้อมูลแบบอัตโนมัติใช่หรือไม่?`,
      details: [
        `ข้อมูลในเครื่อง (${activeRecords.length} รายการ) จะถูกผสานกับข้อมูลใน Google Sheet โดยยึดรายการที่แก้ไขล่าสุด`,
      ],
      confirmLabel: 'ยืนยันเชื่อมต่อและซิงค์',
      danger: false,
      onConfirm: async () => {
        setConfirmState((s) => ({ ...s, open: false }));
        autoSyncPausedRef.current = false;
        lastAutoSyncAtRef.current = 0;
        setSheetConfig(cfg);
        await saveSheetConfigLocal(cfg);
        await runSync(recordsRef.current, cfg, { manual: true });
      },
    });
  };

  const handleToggleAutoSync = (enabled: boolean) => {
    if (!sheetConfig) return;
    if (enabled) {
      setConfirmState({
        open: true,
        title: 'เปิดใช้งานการซิงค์อัตโนมัติ',
        description: `อนุญาตให้ระบบอัปเดตสเปรดชีต "${sheetConfig.spreadsheetTitle}" โดยอัตโนมัติทุกครั้งที่มีการเพิ่ม/แก้ไขข้อมูล หรือเมื่ออุปกรณ์กลับมาออนไลน์`,
        confirmLabel: 'อนุญาตและเปิดใช้งาน',
        onConfirm: async () => {
          setConfirmState((s) => ({ ...s, open: false }));
          autoSyncPausedRef.current = false;
          const updated = { ...sheetConfig, autoSyncConsent: true };
          setSheetConfig(updated);
          await saveSheetConfigLocal(updated);
        },
      });
    } else {
      const updated = { ...sheetConfig, autoSyncConsent: false };
      setSheetConfig(updated);
      saveSheetConfigLocal(updated);
    }
  };

  const saveDraftRecord = useCallback(
    (
      rec: SurveyRecord,
      editingExistingFlag: boolean,
      draftSource: DraftSource = 'survey'
    ): string => {
      const savedAt = new Date().toISOString();
      const nextDrafts = upsertSurveyDraftLocal({
        record: rec,
        isEditingExisting: editingExistingFlag,
        savedAt,
        draftSource,
      });
      setDrafts(nextDrafts);
      return savedAt;
    },
    []
  );

  const saveCareerPlanDraft = useCallback(
    (rec: SurveyRecord, careerPlan: CareerPlanData, markActiveTab = true): string => {
      const existingDraft = drafts.find((d) => d.record.id === rec.id);
      const baseRecord = existingDraft ? existingDraft.record : rec;
      const mergedRecord: SurveyRecord = {
        ...baseRecord,
        careerPlan,
      };
      const source: DraftSource =
        existingDraft?.draftSource === 'survey' ? 'survey' : 'careerplan';
      if (markActiveTab) {
        setActiveDraftIdLocal(rec.id);
      }
      return saveDraftRecord(
        mergedRecord,
        existingDraft ? existingDraft.isEditingExisting : true,
        source
      );
    },
    [drafts, saveDraftRecord]
  );

  const navigateToTab = (tab: ActiveTab) => {
    if (tab !== 'form' && tab !== 'careerplan') {
      setActiveDraftIdLocal(null);
    }
    setActiveTab(tab);
  };

  const startNewSurvey = () => {
    const fresh = createEmptySurvey();
    setEditingRecord(fresh);
    setIsEditingExisting(false);
    setRestoredDraftAt(null);
    setActiveDraftIdLocal(fresh.id);
    setActiveTab('form');
  };

  const startEditSurvey = (record: SurveyRecord) => {
    const existingDraft = drafts.find((d) => d.record.id === record.id);
    if (existingDraft) {
      setEditingRecord(existingDraft.record);
      setIsEditingExisting(true);
      setRestoredDraftAt(existingDraft.savedAt);
    } else {
      setEditingRecord(record);
      setIsEditingExisting(true);
      setRestoredDraftAt(null);
    }
    setActiveDraftIdLocal(record.id);
    setActiveTab('form');
  };

  const handleResumeDraft = (draft: SurveyDraft) => {
    if (draft.draftSource === 'careerplan') {
      setCareerDrillPreset(null);
      setCareerPlanSelectedId(draft.record.id);
      setActiveDraftIdLocal(draft.record.id);
      setActiveTab('careerplan');
      return;
    }
    setEditingRecord(draft.record);
    setIsEditingExisting(draft.isEditingExisting);
    setRestoredDraftAt(draft.savedAt);
    setActiveDraftIdLocal(draft.record.id);
    setActiveTab('form');
  };

  const handleDeleteDraftWithConfirm = (draft: SurveyDraft) => {
    const titleName =
      draft.record.fullName.trim() || 'แบบสำรวจใหม่ (ยังไม่ระบุชื่อ)';
    setConfirmState({
      open: true,
      title: 'ยืนยันการลบร่างแบบสำรวจ',
      description: `คุณต้องการลบข้อมูลร่างของ "${titleName}" ใช่หรือไม่? ข้อมูลที่กรอกค้างไว้ในร่างนี้จะถูกลบออกทั้งหมด`,
      details: [
        `ผู้ร่วมเรียนรู้: ${titleName}`,
        `พื้นที่: ${draft.record.operationalUnit}`,
      ],
      confirmLabel: 'ยืนยันลบร่าง',
      danger: true,
      onConfirm: () => {
        setConfirmState((s) => ({ ...s, open: false }));
        const next = removeSurveyDraftLocal(draft.record.id);
        setDrafts(next);
        if (editingRecord?.id === draft.record.id) {
          setActiveDraftIdLocal(null);
          setEditingRecord(null);
          setRestoredDraftAt(null);
        }
      },
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#C8E4DF] via-[#D8D3EE] to-[#C6DCF5] print:bg-none print:bg-white text-slate-950">
      {/* Primary Top Bar Contract: Brand — Nav Links — 1 Primary Action */}
      <header className="border-b-2 border-teal-300 bg-[#F2FAF8]/95 backdrop-blur-xs no-print">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigateToTab('dashboard')}
            className="text-left text-lg font-bold tracking-tight text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            OnePlan สะเดา
          </button>

          <nav className="hidden items-center gap-5 text-sm font-medium text-slate-600 md:flex">
            <button
              type="button"
              onClick={() => navigateToTab('dashboard')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'dashboard'
                  ? 'border-b-2 border-teal-500 font-semibold text-teal-800'
                  : 'hover:text-teal-800'
              }`}
            >
              แดชบอร์ด
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('list')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'list'
                  ? 'border-b-2 border-sky-500 font-semibold text-sky-800'
                  : 'hover:text-sky-800'
              }`}
            >
              แบบสำรวจ ({activeRecords.length})
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('households')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'households'
                  ? 'border-b-2 border-indigo-500 font-semibold text-indigo-800'
                  : 'hover:text-indigo-800'
              }`}
            >
              รายงานครัวเรือน
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('oneplan')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'oneplan'
                  ? 'border-b-2 border-emerald-500 font-semibold text-emerald-800'
                  : 'hover:text-emerald-800'
              }`}
            >
              One Plan 7 ด้าน
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('careerplan')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'careerplan'
                  ? 'border-b-2 border-violet-500 font-semibold text-violet-800'
                  : 'hover:text-violet-800'
              }`}
            >
              แผนพัฒนาอาชีพ
            </button>
            <button
              type="button"
              onClick={() => navigateToTab('anomalies')}
              className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors cursor-pointer ${
                activeTab === 'anomalies'
                  ? 'border-b-2 border-amber-500 font-semibold text-amber-800'
                  : anomalies.length > 0
                    ? 'font-semibold text-amber-700 hover:text-amber-900'
                    : 'hover:text-amber-800'
              }`}
            >
              แจ้งเตือน ({anomalies.length})
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={startNewSurvey}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              บันทึกสำรวจ
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="flex items-center gap-4 overflow-x-auto border-t border-teal-100/70 px-4 py-2 text-xs font-medium text-slate-600 md:hidden">
          <button
            type="button"
            onClick={() => navigateToTab('dashboard')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'dashboard' ? 'font-bold text-teal-800' : ''
            }`}
          >
            แดชบอร์ด
          </button>
          <button
            type="button"
            onClick={() => navigateToTab('list')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'list' ? 'font-bold text-sky-800' : ''
            }`}
          >
            แบบสำรวจ ({activeRecords.length})
          </button>
          <button
            type="button"
            onClick={() => navigateToTab('households')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'households' ? 'font-bold text-indigo-800' : ''
            }`}
          >
            รายงานครัวเรือน
          </button>
          <button
            type="button"
            onClick={() => navigateToTab('oneplan')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'oneplan' ? 'font-bold text-emerald-800' : ''
            }`}
          >
            One Plan 7 ด้าน
          </button>
          <button
            type="button"
            onClick={() => navigateToTab('careerplan')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'careerplan' ? 'font-bold text-violet-800' : ''
            }`}
          >
            แผนพัฒนาอาชีพ
          </button>
          <button
            type="button"
            onClick={() => navigateToTab('anomalies')}
            className={`whitespace-nowrap shrink-0 ${
              activeTab === 'anomalies'
                ? 'font-bold text-amber-800'
                : anomalies.length > 0
                  ? 'font-semibold text-amber-700'
                  : ''
            }`}
          >
            แจ้งเตือน ({anomalies.length})
          </button>
        </div>
      </header>

      {/* Secondary Workspace Toolbar: Connectivity, Google Sheets Sync & PWA Install */}
      <div className="border-b border-indigo-200 bg-gradient-to-r from-[#D5EFE8] via-[#E3DBF5] to-[#D4E6FA] no-print">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            {isOnline ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-emerald-800">
                <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                ออนไลน์
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                โหมดออฟไลน์ — บันทึกในเครื่องอัตโนมัติ
              </span>
            )}

            <span className="text-slate-300" aria-hidden="true">
              |
            </span>

            {user ? (
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Cloud
                  className={`h-3.5 w-3.5 ${
                    cloudSynced ? 'text-sky-600' : 'text-amber-600'
                  }`}
                />
                <span>
                  {cloudSynced
                    ? 'ฐานข้อมูลกลางเรียลไทม์ (ซิงค์ทุกเครื่องอัตโนมัติ)'
                    : 'กำลังเชื่อมต่อฐานข้อมูลกลาง...'}
                </span>
                {user.email && (
                  <span className="text-slate-500">· {user.email}</span>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-800">
                <Users className="h-3.5 w-3.5" />
                เข้าสู่ระบบด้วย Google เพื่อซิงค์และแก้ไขข้อมูลร่วมกันทุกเครื่อง
              </span>
            )}

            <span className="text-slate-300" aria-hidden="true">
              |
            </span>

            {sheetConfig ? (
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                <span>ชีต: {sheetConfig.spreadsheetTitle}</span>
                {pendingRecords.length > 0 ? (
                  <span className="font-semibold text-amber-800 tabular-nums">
                    · รอซิงค์ {pendingRecords.length} รายการ
                  </span>
                ) : (
                  <span className="text-emerald-700">· ข้อมูลล่าสุดตรงกัน</span>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-slate-600">
                <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                ยังไม่ได้เชื่อมต่อ Google Sheets
              </span>
            )}

            {syncNotice && (
              <span className="inline-flex items-center gap-1 font-medium text-teal-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600" />
                {syncNotice}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-[#F1EEFF] px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 whitespace-nowrap cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 text-indigo-600" />
                ติดตั้งแอปใช้งานออฟไลน์
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="rounded-lg border border-indigo-200 bg-[#F1EEFF] px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-100 whitespace-nowrap cursor-pointer"
              >
                วิธีติดตั้งบน iOS
              </button>
            )}

            {!user && authReady && isOnline && (
              <GoogleSignInButton
                onClick={handleSignInWorkspace}
                label="เข้าสู่ระบบซิงค์ทุกเครื่อง"
              />
            )}

            {!hasToken && isOnline && (
              <GoogleSignInButton
                onClick={handleSignIn}
                label="เชื่อมต่อ Google Sheets"
              />
            )}

            {hasToken && sheetConfig && isOnline && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={handleRequestSyncNow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-[#E6F8F4] px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-teal-700 ${isSyncing ? 'animate-spin' : ''}`}
                />
                {isSyncing ? 'กำลังซิงค์...' : 'ซิงค์ Google Sheet'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setSheetsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-[#EBFAF0] px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
              ตั้งค่า Google Sheet
            </button>

            {user && (
              <button
                type="button"
                onClick={handleSignOut}
                title="ออกจากระบบบัญชี Google"
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-[#FFF2F4] px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 whitespace-nowrap cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                ออก
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 print:max-w-none print:p-0">
        {/* Shared Cross-Device Sign-In Prompt */}
        {authReady && !user && isOnline && activeTab !== 'form' && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sky-300 bg-[#D6EAFE] px-4 py-3.5 shadow-xs no-print">
            <div className="flex items-start gap-2.5">
              <Users className="mt-0.5 h-5 w-5 shrink-0 text-sky-800" />
              <div>
                <p className="text-sm font-bold text-slate-950">
                  เชื่อมต่อฐานข้อมูลกลางเพื่อดูและแก้ไขข้อมูลล่าสุดร่วมกันจากทุกเครื่อง
                </p>
                <p className="mt-0.5 text-xs text-slate-800">
                  เข้าสู่ระบบด้วยบัญชี Google เพียงครั้งเดียวบนอุปกรณ์นี้ เพื่อดึงข้อมูลล่าสุดจากทีมงานและซิงค์การแก้ไขแบบเรียลไทม์ข้ามเครื่องอัตโนมัติ (ระหว่างออฟไลน์ยังบันทึกในเครื่องได้ตามปกติ)
                </p>
              </div>
            </div>
            <GoogleSignInButton
              onClick={handleSignInWorkspace}
              label="เข้าสู่ระบบด้วย Google"
            />
          </div>
        )}

        {cloudError && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-amber-400 bg-[#FDE8C4] px-4 py-3 text-xs font-medium text-amber-950 shadow-xs no-print">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-800" />
            <span>{cloudError}</span>
          </div>
        )}
        {/* Saved Drafts Recovery Banner (Unified across Survey & Career Plan) */}
        {(() => {
          const visibleDrafts =
            activeTab === 'form'
              ? []
              : activeTab === 'careerplan'
                ? drafts.filter((d) => d.draftSource !== 'careerplan')
                : drafts;
          if (loadingLocal || visibleDrafts.length === 0) return null;
          return (
            <div className="mb-5 rounded-xl border border-amber-300 bg-[#FCEBCE] p-4 shadow-xs no-print">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                  <FileCheck2 className="h-4 w-4 shrink-0 text-amber-700" />
                  <span>
                    มีร่างข้อมูลที่ยังไม่ได้บันทึกยืนยันในเครื่อง ({visibleDrafts.length} รายการ)
                  </span>
                </div>
                <span className="text-xs text-amber-800">
                  สามารถกด "กรอกต่อ" เพื่อทำต่อจากจุดเดิมในหน้านั้นได้ทันที
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {visibleDrafts.map((draft) => {
                  const name =
                    draft.record.fullName.trim() || 'แบบสำรวจใหม่ (ยังไม่ระบุชื่อ)';
                  const savedTime = new Date(draft.savedAt).toLocaleString(
                    'th-TH',
                    {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    }
                  );
                  const sourceLabel =
                    draft.draftSource === 'careerplan'
                      ? 'ร่างแผนพัฒนาอาชีพ'
                      : draft.isEditingExisting
                        ? 'ร่างการแก้ไขแบบสำรวจ'
                        : 'ร่างแบบสำรวจใหม่';
                  return (
                    <div
                      key={draft.record.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200/90 bg-white px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {name}
                        </p>
                        <p className="text-xs text-slate-500">
                          <span
                            className={`font-semibold ${
                              draft.draftSource === 'careerplan'
                                ? 'text-violet-800'
                                : 'text-amber-800'
                            }`}
                          >
                            {sourceLabel}
                          </span>{' '}
                          · {draft.record.operationalUnit} · บันทึกร่าง {savedTime}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleResumeDraft(draft)}
                          className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
                        >
                          กรอกต่อ
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDraftWithConfirm(draft)}
                          aria-label={`ลบร่าง ${name}`}
                          className="rounded-lg border border-rose-200 bg-[#FFF5F6] p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {loadingLocal ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-64 animate-pulse rounded-xl bg-slate-200" />
          </div>
        ) : activeTab === 'dashboard' ? (
          <DashboardView
            records={records}
            anomalies={anomalies}
            selectedUnit={selectedUnit}
            onSelectUnit={setSelectedUnit}
            onCreateNew={startNewSurvey}
            onExportExcel={() => {
              const subset =
                selectedUnit === 'ทั้งหมด'
                  ? activeRecords
                  : activeRecords.filter(
                      (r) => r.operationalUnit === selectedUnit
                    );
              exportSurveysToExcel(subset);
            }}
            onPrintPDF={() => window.print()}
            onOpenOnePlan={() => navigateToTab('oneplan')}
            onOpenAnomalies={() => navigateToTab('anomalies')}
            onDrillToList={(preset) => {
              const nonce = (presetNonceRef.current += 1);
              setListDrillPreset({ ...preset, nonce });
              navigateToTab('list');
            }}
            onDrillToHouseholds={(preset) => {
              const nonce = (presetNonceRef.current += 1);
              setHouseholdDrillPreset({ ...preset, nonce });
              navigateToTab('households');
            }}
            onDrillToCareerPlan={(preset) => {
              const nonce = (presetNonceRef.current += 1);
              setCareerPlanSelectedId('');
              setCareerDrillPreset({ ...preset, nonce });
              navigateToTab('careerplan');
            }}
          />
        ) : activeTab === 'list' ? (
          <SurveyListView
            records={records}
            drillPreset={listDrillPreset}
            onEdit={startEditSurvey}
            onDelete={handleRequestDelete}
            onCreateNew={startNewSurvey}
            onViewOnePlan={(rec) => {
              setOnePlanSelectedId(rec.id);
              navigateToTab('oneplan');
            }}
            onViewCareerPlan={(rec) => {
              setCareerDrillPreset(null);
              setCareerPlanSelectedId(rec.id);
              navigateToTab('careerplan');
            }}
            onOpenLinkModal={(learnerId) =>
              setLinkModalState({ open: true, learnerId })
            }
            onExportExcel={(filtered) => exportSurveysToExcel(filtered)}
          />
        ) : activeTab === 'households' ? (
          <HouseholdReportView
            records={records}
            drillPreset={householdDrillPreset}
            onEditRecord={startEditSurvey}
            onOpenLinkModal={(learnerId) =>
              setLinkModalState({ open: true, learnerId })
            }
            onExportExcel={(households) => exportHouseholdsToExcel(households)}
          />
        ) : activeTab === 'oneplan' ? (
          <OnePlanReportView
            records={records}
            initialSelectedRecordId={onePlanSelectedId}
            onEditRecord={startEditSurvey}
            onExportExcel={(filtered) =>
              exportSurveysToExcel(filtered, 'รายงาน_OnePlan_7ด้าน_อ.สะเดา')
            }
          />
        ) : activeTab === 'careerplan' ? (
          <CareerPlanView
            records={records}
            drafts={drafts}
            initialSelectedRecordId={careerPlanSelectedId}
            drillPreset={careerDrillPreset}
            onAutoSaveCareerDraft={(rec, careerPlan, markActive = true) =>
              saveCareerPlanDraft(rec, careerPlan, markActive)
            }
            onManualSaveCareerDraft={(rec, careerPlan) => {
              const savedAt = saveCareerPlanDraft(rec, careerPlan, true);
              setSyncNotice('บันทึกร่างแผนพัฒนาอาชีพลงเครื่องแล้ว');
              return savedAt;
            }}
            onDiscardCareerDraft={(recordId, onResetConfirmed) => {
              const hasStoredDraft = drafts.some((d) => d.record.id === recordId);
              if (!hasStoredDraft) {
                onResetConfirmed();
                return;
              }
              setConfirmState({
                open: true,
                title: 'ยืนยันการลบร่างแผนพัฒนาอาชีพ',
                description:
                  'หากกดยืนยัน ระบบจะลบร่างแผนพัฒนาอาชีพที่กรอกค้างไว้ในเครื่อง และย้อนกลับเป็นข้อมูลล่าสุดที่บันทึกไว้ในระบบ',
                confirmLabel: 'ยืนยันลบร่าง',
                danger: true,
                onConfirm: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  const next = removeSurveyDraftLocal(recordId);
                  setDrafts(next);
                  if (getActiveDraftIdLocal() === recordId) {
                    setActiveDraftIdLocal(null);
                  }
                  onResetConfirmed();
                },
              });
            }}
            onSaveCareerPlan={handleSaveCareerPlan}
            onExportExcel={(filtered) =>
              exportSurveysToExcel(filtered, 'แผนพัฒนาอาชีพ_ธุรกิจ_อ.สะเดา')
            }
          />
        ) : activeTab === 'anomalies' ? (
          <AnomalyPanel
            anomalies={anomalies}
            records={records}
            onEditRecord={startEditSurvey}
          />
        ) : editingRecord ? (
          <SurveyForm
            key={editingRecord.id}
            initialRecord={editingRecord}
            allRecords={records}
            isEditing={isEditingExisting}
            restoredFromDraftAt={restoredDraftAt}
            onAutoSaveDraft={(rec) => saveDraftRecord(rec, isEditingExisting)}
            onManualSaveDraft={(rec) => {
              const savedAt = saveDraftRecord(rec, isEditingExisting);
              setSyncNotice('บันทึกร่างแบบสำรวจลงเครื่องแล้ว');
              return savedAt;
            }}
            onPauseAndBack={(rec, hasChanges) => {
              if (hasChanges) {
                saveDraftRecord(rec, isEditingExisting);
                setSyncNotice('บันทึกร่างไว้ในเครื่องแล้ว สามารถกด "กรอกต่อ" ได้ตลอดเวลา');
              }
              setActiveDraftIdLocal(null);
              setRestoredDraftAt(null);
              setEditingRecord(null);
              setActiveTab('list');
            }}
            onDiscardDraft={(recordId, hasChanges) => {
              if (!hasChanges) {
                setActiveDraftIdLocal(null);
                setRestoredDraftAt(null);
                setEditingRecord(null);
                setActiveTab('list');
                return;
              }
              setConfirmState({
                open: true,
                title: 'ยืนยันการยกเลิกและลบร่างแบบสำรวจ',
                description:
                  'หากกด "ยืนยันลบร่างและออก" ข้อมูลที่กรอกค้างไว้จะถูกลบออกทั้งหมด (หากต้องการเก็บไว้กรอกต่อภายหลัง ให้กด "กลับไปกรอกต่อ" แล้วกดปุ่ม "กลับ" หรือ "บันทึกร่าง" แทน)',
                confirmLabel: 'ยืนยันลบร่างและออก',
                danger: true,
                onConfirm: () => {
                  setConfirmState((s) => ({ ...s, open: false }));
                  const next = removeSurveyDraftLocal(recordId);
                  setDrafts(next);
                  setActiveDraftIdLocal(null);
                  setRestoredDraftAt(null);
                  setEditingRecord(null);
                  setActiveTab('list');
                },
              });
            }}
            onSave={handleSaveSurvey}
          />
        ) : null}
      </main>

      {/* Modals */}
      <HouseholdLinkModal
        open={linkModalState.open}
        records={records}
        initialLearnerId={linkModalState.learnerId}
        onClose={() => setLinkModalState({ open: false })}
        onSaveLink={handleSaveHouseholdLink}
      />

      <GoogleSheetsModal
        open={sheetsModalOpen}
        onClose={() => setSheetsModalOpen(false)}
        user={user}
        hasToken={hasToken}
        isOnline={isOnline}
        isSyncing={isSyncing}
        sheetConfig={sheetConfig}
        pendingCount={pendingRecords.length}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onCreateNewSheet={handleCreateNewSheet}
        onConnectExistingSheet={handleConnectExistingSheet}
        onRequestSyncNow={handleRequestSyncNow}
        onDisconnectSheet={async () => {
          isSyncingRef.current = false;
          autoSyncPausedRef.current = false;
          setIsSyncing(false);
          setSheetConfig(null);
          await saveSheetConfigLocal(null);
        }}
        onToggleAutoSync={handleToggleAutoSync}
      />

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        details={confirmState.details}
        confirmLabel={confirmState.confirmLabel}
        danger={confirmState.danger}
        onConfirm={confirmState.onConfirm}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
      />

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              ติดตั้งแอปบน iPhone / iPad
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              1. แตะปุ่ม <strong>แชร์ (Share)</strong> ในแถบเครื่องมือ Safari
              <br />
              2. เลื่อนลงแล้วแตะ <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-lg bg-[#0D5C63] py-2 text-sm font-medium text-white cursor-pointer"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      )}

      {/* Subtle Offline Toast if offline */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg no-print">
          <AlertTriangle className="h-3.5 w-3.5" />
          โหมดออฟไลน์ — ข้อมูลที่บันทึกจะถูกเก็บในเครื่องและซิงค์เมื่อออนไลน์
        </div>
      )}
    </div>
  );
}
