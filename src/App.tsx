import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Cloud,
  CloudOff,
  Download,
  FileCheck2,
  FileSpreadsheet,
  Home,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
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
  mergeStaffDirectories,
  normalizeStaffDirectory,
  OperationalUnit,
  StaffDirectory,
  SurveyListPreset,
  SurveyRecord,
} from './types/survey';
import { detectAllAnomalies } from './utils/anomalies';
import { exportHouseholdsToExcel, exportSurveysToExcel } from './utils/excelExport';
import {
  getActiveDraftIdLocal,
  loadAllSurveysLocal,
  loadSheetConfigLocal,
  loadStaffDirectoryLocal,
  loadStaffDirectorySync,
  loadSurveyDraftsLocal,
  loadSurveyDraftsSync,
  removeSurveyDraftLocal,
  saveAllSurveysLocal,
  saveSheetConfigLocal,
  saveStaffDirectoryLocal,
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
  saveStaffDirectoryInFirestore,
  subscribeSharedSurveys,
  subscribeStaffDirectory,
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
import { FormSectionTabId, SurveyForm } from './components/SurveyForm';
import { OnePlanReportView } from './components/OnePlanReportView';
import { CareerPlanView } from './components/CareerPlanView';
import { HouseholdReportView } from './components/HouseholdReportView';
import { HouseholdLinkModal } from './components/HouseholdLinkModal';
import { AnomalyPanel } from './components/AnomalyPanel';
import { GoogleSheetsModal } from './components/GoogleSheetsModal';
import { ConfirmModal } from './components/ConfirmModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { OccupationIncomeDashboard } from './components/OccupationIncomeDashboard';

type ActiveTab =
  | 'dashboard'
  | 'career-dashboard'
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
  const [formInitialTab, setFormInitialTab] = useState<FormSectionTabId>('general');
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [drafts, setDrafts] = useState<SurveyDraft[]>(() => loadSurveyDraftsSync());
  const [restoredDraftAt, setRestoredDraftAt] = useState<string | null>(null);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectory>(() =>
    loadStaffDirectorySync()
  );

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
  const staffDirectoryRef = useRef<StaffDirectory>(staffDirectory);
  staffDirectoryRef.current = staffDirectory;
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
      loadStaffDirectoryLocal(),
    ])
      .then(([loadedRecords, loadedConfig, loadedDrafts, loadedStaffDir]) => {
        setRecords(loadedRecords);
        setSheetConfig(loadedConfig);
        setDrafts(loadedDrafts);
        setStaffDirectory((prev) => mergeStaffDirectories(prev, loadedStaffDir));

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

    const unsubStaff = subscribeStaffDirectory(
      (cloudDir) => {
        setStaffDirectory(cloudDir);
        void saveStaffDirectoryLocal(cloudDir);
      },
      (err) => {
        console.warn('Staff directory sync warning:', err);
      }
    );

    return () => {
      unsubscribe();
      unsubStaff();
    };
  }, [authReady, user?.uid, user?.emailVerified, loadingLocal]);

  const handleUpdateStaffDirectory = useCallback(
    async (updater: (prev: StaffDirectory) => StaffDirectory) => {
      const next = normalizeStaffDirectory(updater(staffDirectoryRef.current));
      staffDirectoryRef.current = next;
      setStaffDirectory(next);
      await saveStaffDirectoryLocal(next);
      if (isOnline && user && user.emailVerified) {
        try {
          await saveStaffDirectoryInFirestore(next);
        } catch (err) {
          console.warn('Firestore staff directory save error:', err);
        }
      }
    },
    [isOnline, user]
  );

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

    const mentorToRemember = recordToSave.mentorName.trim();
    const surveyorToRemember = recordToSave.surveyedBy.trim();
    const currentDir = staffDirectoryRef.current;
    const unitMentors = currentDir.mentorsByUnit[recordToSave.operationalUnit] || [];
    const needsMentorSave =
      Boolean(mentorToRemember) && !unitMentors.includes(mentorToRemember);
    const needsSurveyorSave =
      Boolean(surveyorToRemember) && !currentDir.surveyors.includes(surveyorToRemember);

    if (needsMentorSave || needsSurveyorSave) {
      void handleUpdateStaffDirectory((prev) => ({
        mentorsByUnit: {
          ...prev.mentorsByUnit,
          [recordToSave.operationalUnit]: needsMentorSave
            ? [...(prev.mentorsByUnit[recordToSave.operationalUnit] || []), mentorToRemember]
            : prev.mentorsByUnit[recordToSave.operationalUnit] || [],
        },
        surveyors: needsSurveyorSave
          ? [...prev.surveyors, surveyorToRemember]
          : prev.surveyors,
      }));
    }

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
    setFormInitialTab('general');
    setIsEditingExisting(false);
    setRestoredDraftAt(null);
    setActiveDraftIdLocal(fresh.id);
    setActiveTab('form');
  };

  const startEditSurvey = (
    record: SurveyRecord,
    initialTab: FormSectionTabId = 'general'
  ) => {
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
    setFormInitialTab(initialTab);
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
    setFormInitialTab('general');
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
    <div className="min-h-screen bg-[#F4F7F3] print:bg-none print:bg-white text-slate-900 flex flex-col">
      {/* Primary Top Bar Contract: EEF Brand — Clean Actions */}
      <header className="sticky top-0 z-30 border-b border-[#DCE7DD] bg-[#FBFDF9]/95 backdrop-blur-xs no-print">
        <div className="flex items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => navigateToTab('dashboard')}
            className="flex items-center gap-3 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            {/* EEF Botanical Leaf-Loop Emblem */}
            <svg
              viewBox="0 0 44 28"
              className="h-7 w-11 shrink-0"
              aria-hidden="true"
            >
              <path
                d="M11 22C6 22 3 18 3 13C3 8 8 5 13 8C17 10.5 19 16 22 20C25 16 27 10.5 31 8C36 5 41 8 41 13C41 18 38 22 33 22C28 22 25 18 22 14C19 18 16 22 11 22Z"
                fill="none"
                stroke="#2E8B57"
                strokeWidth="2.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15 7C17 3.5 21 2.5 22 6C23 2.5 27 3.5 29 7"
                fill="none"
                stroke="#4CA873"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-xl font-bold tracking-tight text-[#1E6B4B]">
              กสศ.
            </span>
            <span
              className="hidden h-5 w-px bg-[#CBDACF] sm:inline-block"
              aria-hidden="true"
            />
            <span className="hidden text-xs font-medium leading-tight text-slate-600 sm:inline-block">
              โอกาสทางการศึกษาเพื่อความเสมอภาค ·{' '}
              <strong className="font-semibold text-[#18533B]">
                หน่วยจัดการเรียนรู้ มูลนิธิชุมชนสงขลา
              </strong>
            </span>
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            {anomalies.length > 0 && (
              <button
                type="button"
                onClick={() => navigateToTab('anomalies')}
                title="เปิดดูรายการแจ้งเตือนข้อมูล"
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-[#FEF3DC] px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-[#FDE6BC] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                <span className="hidden sm:inline">แจ้งเตือน</span>
                <span className="font-mono tabular-nums">{anomalies.length}</span>
              </button>
            )}

            {user?.email && (
              <span className="hidden xl:inline-flex items-center gap-1.5 rounded-lg border border-[#D4E2D6] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                <span className="h-2 w-2 rounded-full bg-emerald-600" />
                {user.email}
              </span>
            )}

            <button
              type="button"
              onClick={startNewSurvey}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B6B4F] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#14533C] whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="h-4 w-4" />
              บันทึกสำรวจ
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Horizontal Navigation Row */}
        <div className="flex items-center gap-3 overflow-x-auto border-t border-[#E3ECE4] px-4 py-2 text-xs font-medium text-slate-600 lg:hidden">
          {[
            { id: 'dashboard' as const, label: 'หน้าหลัก' },
            { id: 'career-dashboard' as const, label: 'ข้อมูลอาชีพและรายได้' },
            { id: 'list' as const, label: `แบบสำรวจ (${activeRecords.length})` },
            { id: 'households' as const, label: 'รายงานครัวเรือน' },
            { id: 'oneplan' as const, label: 'One Plan 7 ด้าน' },
            { id: 'careerplan' as const, label: 'แผนพัฒนาอาชีพ' },
            { id: 'anomalies' as const, label: `แจ้งเตือน (${anomalies.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToTab(item.id)}
              className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 transition-colors ${
                activeTab === item.id
                  ? 'bg-[#D7ECE0] font-bold text-[#14533B]'
                  : 'hover:bg-[#EDF5EF]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Botanical Sidebar Navigation (matches EEF reference layout) */}
        <aside className="hidden lg:flex w-56 shrink-0 flex-col justify-between border-r border-[#DCE7DD] bg-[#FBFDF9] px-3 py-4 no-print">
          <nav className="space-y-1" aria-label="เมนูหลัก">
            {[
              {
                id: 'dashboard' as const,
                label: 'หน้าหลัก',
                icon: Home,
              },
              {
                id: 'career-dashboard' as const,
                label: 'ข้อมูลอาชีพและรายได้',
                icon: TrendingUp,
              },
              {
                id: 'list' as const,
                label: `ข้อมูลแบบสำรวจ (${activeRecords.length})`,
                icon: ClipboardList,
              },
              {
                id: 'households' as const,
                label: 'รายงานครัวเรือน',
                icon: Users,
              },
              {
                id: 'oneplan' as const,
                label: 'แผน One Plan 7 ด้าน',
                icon: CheckSquare,
              },
              {
                id: 'careerplan' as const,
                label: 'แผนพัฒนาอาชีพ',
                icon: Briefcase,
              },
              {
                id: 'anomalies' as const,
                label: `แจ้งเตือนข้อมูล (${anomalies.length})`,
                icon: AlertTriangle,
              },
            ].map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#D7ECE0] font-bold text-[#14533B]'
                      : 'font-medium text-slate-700 hover:bg-[#EDF5EF] hover:text-[#14533B]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-[#1B6B4F]' : 'text-slate-500'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            <div className="my-3 border-t border-[#E3ECE4]" />

            <button
              type="button"
              onClick={() => setSheetsModalOpen(true)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-700 hover:bg-[#EDF5EF] hover:text-[#14533B] transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-700" />
              <span className="truncate">ซิงค์ Google Sheet</span>
            </button>
          </nav>

          {/* Subtle Botanical Sidebar Footer */}
          <div className="mt-6 rounded-xl border border-[#DCE7DD] bg-[#F3F8F3] p-3.5 text-center">
            <svg
              viewBox="0 0 80 32"
              className="mx-auto h-7 w-16 text-[#3E8E63]"
              aria-hidden="true"
            >
              <path
                d="M12 24C22 10 38 14 40 24C42 14 58 10 68 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d="M28 16C26 9 32 5 38 10C34 14 31 15 28 16Z"
                fill="#A8D5BA"
              />
              <path
                d="M52 16C54 9 48 5 42 10C46 14 49 15 52 16Z"
                fill="#7EC199"
              />
            </svg>
            <p className="mt-1.5 text-xs font-semibold text-[#1E6B4B]">
              เรียนรู้ เติบโต ไปด้วยกัน
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              มูลนิธิชุมชนสงขลา · อ.สะเดา
            </p>
          </div>
        </aside>

        {/* Right Content Column */}
        <div className="flex-1 min-w-0 flex flex-col">
          {/* Secondary Workspace Toolbar: Connectivity, Google Sheets Sync & PWA Install */}
          <div className="border-b border-[#DCE7DD] bg-[#EDF5EE]/80 no-print">
            <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs sm:px-6">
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
                        cloudSynced ? 'text-emerald-700' : 'text-amber-600'
                      }`}
                    />
                    <span>
                      {cloudSynced
                        ? 'ฐานข้อมูลกลางเรียลไทม์ (ซิงค์ทุกเครื่องอัตโนมัติ)'
                        : 'กำลังเชื่อมต่อฐานข้อมูลกลาง...'}
                    </span>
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
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                    <span>ชีต: {sheetConfig.spreadsheetTitle}</span>
                    {pendingRecords.length > 0 ? (
                      <span className="font-semibold text-amber-800 tabular-nums">
                        · รอซิงค์ {pendingRecords.length} รายการ
                      </span>
                    ) : (
                      <span className="text-emerald-800">· ข้อมูลล่าสุดตรงกัน</span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-slate-600">
                    <CloudOff className="h-3.5 w-3.5 text-slate-400" />
                    ยังไม่ได้เชื่อมต่อ Google Sheets
                  </span>
                )}

                {syncNotice && (
                  <span className="inline-flex items-center gap-1 font-medium text-[#185A40]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                    {syncNotice}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={install}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6DEC9] bg-white px-3 py-1.5 text-xs font-semibold text-[#18533B] hover:bg-[#E7F3EA] whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[#1B6B4F]" />
                    ติดตั้งแอปใช้งานออฟไลน์
                  </button>
                )}

                {!isInstalled && !isInstallable && isIOS && (
                  <button
                    type="button"
                    onClick={() => setShowIOSGuide(true)}
                    className="rounded-lg border border-[#C6DEC9] bg-white px-3 py-1.5 text-xs font-semibold text-[#18533B] hover:bg-[#E7F3EA] whitespace-nowrap cursor-pointer"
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#BCE0C9] bg-white px-3 py-1.5 text-xs font-semibold text-[#18533B] hover:bg-[#E1F3E7] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-[#1B6B4F] ${isSyncing ? 'animate-spin' : ''}`}
                    />
                    {isSyncing ? 'กำลังซิงค์...' : 'ซิงค์ Google Sheet'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSheetsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#C6DEC9] bg-white px-3 py-1.5 text-xs font-semibold text-[#18533B] hover:bg-[#E7F3EA] whitespace-nowrap cursor-pointer lg:hidden"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-700" />
                  ตั้งค่า Google Sheet
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="ออกจากระบบบัญชี Google"
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-50 whitespace-nowrap cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    ออก
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Main Content */}
          <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-3 sm:px-5 lg:py-4 print:max-w-none print:p-0">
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
            onOpenOccupationDashboard={() => navigateToTab('career-dashboard')}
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
        ) : activeTab === 'career-dashboard' ? (
          <OccupationIncomeDashboard
            records={records}
            selectedUnit={selectedUnit}
            onSelectUnit={setSelectedUnit}
            onBackHome={() => navigateToTab('dashboard')}
            onCreateNew={startNewSurvey}
            onDrillToList={(preset) => {
              const nonce = (presetNonceRef.current += 1);
              setListDrillPreset({ ...preset, nonce });
              navigateToTab('list');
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
            onOpenOnePlan={(rec) => {
              setOnePlanSelectedId(rec.id);
              navigateToTab('oneplan');
            }}
            onOpenCareerPlan={(rec) => {
              setCareerDrillPreset(null);
              setCareerPlanSelectedId(rec.id);
              navigateToTab('careerplan');
            }}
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
            onOpenCareerPlan={(rec) => {
              setCareerDrillPreset(null);
              setCareerPlanSelectedId(rec.id);
              navigateToTab('careerplan');
            }}
            onOpenHousehold={(rec) => {
              const nonce = (presetNonceRef.current += 1);
              setHouseholdDrillPreset({
                nonce,
                searchText: rec.fullName.trim() || rec.phone.trim(),
              });
              navigateToTab('households');
            }}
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
            onEditRecord={startEditSurvey}
            onOpenOnePlan={(rec) => {
              setOnePlanSelectedId(rec.id);
              navigateToTab('oneplan');
            }}
            onOpenHousehold={(rec) => {
              const nonce = (presetNonceRef.current += 1);
              setHouseholdDrillPreset({
                nonce,
                searchText: rec.fullName.trim() || rec.phone.trim(),
              });
              navigateToTab('households');
            }}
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
            initialSectionTab={formInitialTab}
            allRecords={records}
            staffDirectory={staffDirectory}
            onUpdateStaffDirectory={handleUpdateStaffDirectory}
            isEditing={isEditingExisting}
            canOpenExternalReports={records.some(
              (r) => !r.deleted && r.id === editingRecord.id
            )}
            restoredFromDraftAt={restoredDraftAt}
            onAutoSaveDraft={(rec) => saveDraftRecord(rec, isEditingExisting)}
            onManualSaveDraft={(rec) => {
              const savedAt = saveDraftRecord(rec, isEditingExisting);
              setSyncNotice('บันทึกร่างแบบสำรวจลงเครื่องแล้ว');
              return savedAt;
            }}
            onOpenOnePlanView={(rec, hasChanges) => {
              if (hasChanges) {
                saveDraftRecord(rec, isEditingExisting);
                setSyncNotice('บันทึกร่างที่แก้ไขค้างไว้ในเครื่องแล้ว');
              }
              setRestoredDraftAt(null);
              setEditingRecord(null);
              setOnePlanSelectedId(rec.id);
              navigateToTab('oneplan');
            }}
            onOpenCareerPlanView={(rec, hasChanges) => {
              if (hasChanges) {
                saveDraftRecord(rec, isEditingExisting);
                setSyncNotice('บันทึกร่างที่แก้ไขค้างไว้ในเครื่องแล้ว');
              }
              setRestoredDraftAt(null);
              setEditingRecord(null);
              setCareerDrillPreset(null);
              setCareerPlanSelectedId(rec.id);
              navigateToTab('careerplan');
            }}
            onOpenHouseholdView={(rec, hasChanges) => {
              if (hasChanges) {
                saveDraftRecord(rec, isEditingExisting);
                setSyncNotice('บันทึกร่างที่แก้ไขค้างไว้ในเครื่องแล้ว');
              }
              setRestoredDraftAt(null);
              setEditingRecord(null);
              const nonce = (presetNonceRef.current += 1);
              setHouseholdDrillPreset({
                nonce,
                searchText: rec.fullName.trim() || rec.phone.trim(),
              });
              navigateToTab('households');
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
        </div>
      </div>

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
