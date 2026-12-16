import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  PlusCircle,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SheetConnectionConfig } from '../services/offlineStorage';
import {
  findExistingAppSpreadsheets,
  trashSpreadsheetFile,
} from '../services/googleSheetsSync';

interface DriveSheetFile {
  id: string;
  name: string;
  modifiedTime: string;
  webViewLink?: string;
}

interface GoogleSheetsModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  hasToken: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  sheetConfig: SheetConnectionConfig | null;
  pendingCount: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onCreateNewSheet: (title: string) => Promise<void>;
  onConnectExistingSheet: (idOrUrl: string) => Promise<void>;
  onRequestSyncNow: () => void;
  onDisconnectSheet: () => Promise<void> | void;
  onToggleAutoSync: (enabled: boolean) => void;
}

function getSuggestedSheetTitle(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = String(now.getFullYear() + 543).slice(-2);
  return `ฐานข้อมูลผู้ร่วมเรียนรู้_OnePlan_อ.สะเดา_${d}${m}${y}`;
}

function formatDriveDate(iso: string): string {
  if (!iso) return '-';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('th-TH', {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const GoogleSheetsModal: React.FC<GoogleSheetsModalProps> = ({
  open,
  onClose,
  user,
  hasToken,
  isOnline,
  isSyncing,
  sheetConfig,
  pendingCount,
  onSignIn,
  onSignOut,
  onCreateNewSheet,
  onConnectExistingSheet,
  onRequestSyncNow,
  onDisconnectSheet,
  onToggleAutoSync,
}) => {
  const [newTitle, setNewTitle] = useState(getSuggestedSheetTitle);
  const [existingIdOrUrl, setExistingIdOrUrl] = useState('');
  const [appSheets, setAppSheets] = useState<DriveSheetFile[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trashingId, setTrashingId] = useState<string | null>(null);
  const [confirmTrashId, setConfirmTrashId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const loadSheetsList = useCallback(async () => {
    if (!hasToken || !isOnline) return;
    setLoadingList(true);
    try {
      const files = await findExistingAppSpreadsheets();
      setAppSheets(files);
    } catch {
      setAppSheets([]);
    } finally {
      setLoadingList(false);
    }
  }, [hasToken, isOnline]);

  useEffect(() => {
    if (open) {
      setErrorMsg('');
      setInfoMsg('');
      setConfirmTrashId(null);
      setNewTitle(getSuggestedSheetTitle());
    }
  }, [open]);

  useEffect(() => {
    if (user && hasToken) {
      setErrorMsg('');
    }
  }, [user, hasToken]);

  useEffect(() => {
    if (open && hasToken && isOnline && !sheetConfig) {
      void loadSheetsList();
    }
  }, [open, hasToken, isOnline, sheetConfig, loadSheetsList]);

  if (!open) return null;

  const handleSignInClick = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'เข้าสู่ระบบ Google ไม่สำเร็จ'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onCreateNewSheet(newTitle.trim() || getSuggestedSheetTitle());
      setInfoMsg('สร้าง Google Sheet ใหม่และซิงค์ข้อมูลเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถสร้าง Google Sheet ได้'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLink = async (idOrUrl: string) => {
    if (!idOrUrl.trim()) return;
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await onConnectExistingSheet(idOrUrl);
      setExistingIdOrUrl('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเชื่อมต่อ Google Sheet นี้ได้ กรุณาตรวจสอบสิทธิ์หรือลิงก์'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleTrashFile = async (
    fileId: string,
    fileName: string,
    isCurrentlyConnected: boolean
  ) => {
    setErrorMsg('');
    setInfoMsg('');
    setTrashingId(fileId);
    try {
      await trashSpreadsheetFile(fileId);
      setAppSheets((prev) => prev.filter((f) => f.id !== fileId));
      setConfirmTrashId(null);
      if (isCurrentlyConnected) {
        await onDisconnectSheet();
        setInfoMsg(
          `ย้ายชีต "${fileName}" ไปถังขยะแล้ว ข้อมูลทั้งหมดในแอปยังอยู่ครบ สามารถกด "สร้างและเชื่อมต่อ" ชีตใหม่ด้านล่างได้เลย`
        );
      } else {
        setInfoMsg(`ย้ายชีต "${fileName}" ไปถังขยะใน Google Drive แล้ว`);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถลบ Google Sheet นี้ได้'
      );
    } finally {
      setTrashingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="h-5 w-5 text-emerald-700" />
            <h2 className="text-lg font-bold text-slate-900">
              เชื่อมต่อฐานข้อมูล Google Sheets
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-5">
          {!isOnline && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              ขณะนี้คุณกำลังใช้งานแบบออฟไลน์ (ไม่มีอินเทอร์เน็ต) ข้อมูลทั้งหมดจะถูกบันทึกในเครื่องและรอซิงค์เมื่อกลับมาออนไลน์
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              {infoMsg}
            </div>
          )}

          {/* Account Authentication Section */}
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">
                  บัญชี Google สำหรับเชื่อมต่อ Google Sheets
                </p>
                {user && hasToken ? (
                  <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    <span>{user.email || user.displayName}</span>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-700">
                    ยังไม่ได้เข้าสู่ระบบหรือสิทธิ์หมดอายุ (กรุณาเข้าสู่ระบบเพื่อซิงค์)
                  </p>
                )}
              </div>

              {user && hasToken ? (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  ออกจากระบบ
                </button>
              ) : (
                <GoogleSignInButton
                  onClick={handleSignInClick}
                  loading={busy}
                />
              )}
            </div>
          </div>

          {/* Connected Sheet Status */}
          {sheetConfig && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-emerald-800">
                    สเปรดชีตฐานข้อมูลที่เชื่อมต่ออยู่
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 break-words">
                    {sheetConfig.spreadsheetTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    รหัสชีต: ...{sheetConfig.spreadsheetId.slice(-8)} · ซิงค์ล่าสุด:{' '}
                    {sheetConfig.lastSyncedAt
                      ? new Date(sheetConfig.lastSyncedAt).toLocaleString('th-TH')
                      : 'ยังไม่เคยซิงค์'}{' '}
                    · รอซิงค์: {pendingCount} รายการ
                  </p>
                </div>

                <a
                  href={sheetConfig.spreadsheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
                >
                  เปิด Google Sheet
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200/70 pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={sheetConfig.autoSyncConsent}
                    onChange={(e) => onToggleAutoSync(e.target.checked)}
                    className="accent-[#0D5C63]"
                  />
                  เปิดซิงค์อัตโนมัติเมื่อบันทึก/แก้ไขข้อมูล หรือเมื่อกลับมาออนไลน์
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onDisconnectSheet()}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
                  >
                    เปลี่ยนชีต / จัดการชีต
                  </button>

                  {hasToken &&
                    isOnline &&
                    (confirmTrashId === sheetConfig.spreadsheetId ? (
                      <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2 py-1">
                        <span className="text-[11px] font-medium text-red-700 whitespace-nowrap">
                          ย้ายชีตนี้ไปถังขยะ?
                        </span>
                        <button
                          type="button"
                          disabled={trashingId === sheetConfig.spreadsheetId}
                          onClick={() =>
                            handleTrashFile(
                              sheetConfig.spreadsheetId,
                              sheetConfig.spreadsheetTitle,
                              true
                            )
                          }
                          className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          {trashingId === sheetConfig.spreadsheetId
                            ? 'กำลังลบ...'
                            : 'ยืนยันลบ'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmTrashId(null)}
                          className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmTrashId(sheetConfig.spreadsheetId)
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบชีตนี้เพื่อสร้างใหม่
                      </button>
                    ))}

                  <button
                    type="button"
                    disabled={!hasToken || !isOnline || isSyncing}
                    onClick={onRequestSyncNow}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#094349] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`}
                    />
                    {isSyncing ? 'กำลังซิงค์...' : 'ซิงค์ข้อมูลทันที'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Setup New or Existing Sheet when authenticated */}
          {hasToken && !sheetConfig && (
            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <PlusCircle className="h-4 w-4 text-[#0D5C63]" />
                  สร้าง Google Sheet ฐานข้อมูลใหม่อัตโนมัติ (แนะนำ)
                </h3>
                <p className="text-xs text-slate-600">
                  ระบบจะสร้างชีตใหม่พร้อม 4 แท็บอัตโนมัติ (ข้อมูลผู้ร่วมเรียนรู้, OnePlan_7ด้าน, สถานการณ์บุตรรายบุคคล, แผนพัฒนาอาชีพ) และนำข้อมูลที่มีอยู่ในแอปขึ้นชีตใหม่ให้ทันที
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="ตั้งชื่อไฟล์ Google Sheet ใหม่..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy || !isOnline}
                    onClick={handleCreate}
                    className="rounded-lg bg-[#0D5C63] px-4 py-2 text-sm font-medium text-white hover:bg-[#094349] disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    {busy ? 'กำลังสร้าง...' : 'สร้างและเชื่อมต่อ'}
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <Link2 className="h-4 w-4 text-[#0D5C63]" />
                    จัดการ / เลือกจาก Google Sheet ที่มีอยู่แล้ว
                  </h3>
                  <button
                    type="button"
                    disabled={loadingList || !isOnline}
                    onClick={() => void loadSheetsList()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${loadingList ? 'animate-spin' : ''}`}
                    />
                    รีเฟรชรายการ
                  </button>
                </div>

                {loadingList ? (
                  <p className="text-xs text-slate-500">
                    กำลังค้นหาสเปรดชีต...
                  </p>
                ) : appSheets.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-slate-600 tabular-nums">
                      ไฟล์ที่ระบบค้นพบ ({appSheets.length} ไฟล์ — สามารถกดเปิดดูหรือลบไฟล์ซ้ำที่ไม่ใช้ได้):
                    </p>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {appSheets.map((f) => {
                        const sheetUrl =
                          f.webViewLink ||
                          `https://docs.google.com/spreadsheets/d/${f.id}/edit`;
                        const isConfirming = confirmTrashId === f.id;
                        const isTrashing = trashingId === f.id;

                        return (
                          <div
                            key={f.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs hover:bg-slate-50"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-800 truncate">
                                {f.name}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                                แก้ไขล่าสุด: {formatDriveDate(f.modifiedTime)} ·
                                รหัส: ...{f.id.slice(-6)}
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <a
                                href={sheetUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="เปิดดูไฟล์นี้ใน Google Sheets"
                                className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                              >
                                <ExternalLink className="h-3 w-3" />
                                เปิดดู
                              </a>

                              {isConfirming ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isTrashing}
                                    onClick={() =>
                                      handleTrashFile(f.id, f.name, false)
                                    }
                                    className="rounded bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                                  >
                                    {isTrashing ? 'กำลังลบ...' : 'ยืนยันลบ'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTrashId(null)}
                                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap cursor-pointer"
                                  >
                                    ยกเลิก
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleLink(f.id)}
                                    className="rounded border border-[#0D5C63] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0D5C63] hover:bg-teal-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                                  >
                                    เลือกใช้ชีตนี้
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy || Boolean(trashingId)}
                                    onClick={() => setConfirmTrashId(f.id)}
                                    title="ย้ายชีตนี้ไปถังขยะ"
                                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    ลบ
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    ไม่พบสเปรดชีตเก่าที่สร้างจากระบบนี้ คุณสามารถกดสร้างชีตใหม่ด้านบนได้เลย
                  </p>
                )}

                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <input
                    type="text"
                    value={existingIdOrUrl}
                    onChange={(e) => setExistingIdOrUrl(e.target.value)}
                    placeholder="หรือวางลิงก์ URL / Spreadsheet ID ที่ต้องการเชื่อม..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#0D5C63] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busy || !existingIdOrUrl.trim() || !isOnline}
                    onClick={() => handleLink(existingIdOrUrl)}
                    className="rounded-lg border border-[#0D5C63] bg-white px-4 py-2 text-sm font-medium text-[#0D5C63] hover:bg-teal-50 disabled:opacity-50 whitespace-nowrap cursor-pointer"
                  >
                    เชื่อมต่อ
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

