import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  LogOut,
  PlusCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { GoogleSignInButton } from './GoogleSignInButton';
import { SheetConnectionConfig } from '../services/offlineStorage';
import { findExistingAppSpreadsheets } from '../services/googleSheetsSync';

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
  onDisconnectSheet: () => void;
  onToggleAutoSync: (enabled: boolean) => void;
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
  const [newTitle, setNewTitle] = useState(
    'ฐานข้อมูลผู้ร่วมเรียนรู้_OnePlan_อ.สะเดา_2569'
  );
  const [existingIdOrUrl, setExistingIdOrUrl] = useState('');
  const [appSheets, setAppSheets] = useState<
    Array<{ id: string; name: string; modifiedTime: string }>
  >([]);
  const [loadingList, setLoadingList] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open && hasToken && isOnline) {
      setLoadingList(true);
      findExistingAppSpreadsheets()
        .then((files) => setAppSheets(files))
        .catch(() => setAppSheets([]))
        .finally(() => setLoadingList(false));
    }
  }, [open, hasToken, isOnline]);

  if (!open) return null;

  const handleSignInClick = async () => {
    setErrorMsg('');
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
    setBusy(true);
    try {
      await onCreateNewSheet(newTitle);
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs no-print"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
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
                <div>
                  <span className="text-xs font-semibold text-emerald-800">
                    สเปรดชีตฐานข้อมูลที่เชื่อมต่ออยู่
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">
                    {sheetConfig.spreadsheetTitle}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                    ซิงค์ล่าสุด:{' '}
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
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-white px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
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

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onDisconnectSheet}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    เปลี่ยนชีต
                  </button>
                  <button
                    type="button"
                    disabled={!hasToken || !isOnline || isSyncing}
                    onClick={onRequestSyncNow}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0D5C63] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#094349] disabled:opacity-50 cursor-pointer"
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
                  ระบบจะสร้างชีตพร้อมแท็บ 3 หน้าอัตโนมัติ: ข้อมูลผู้ร่วมเรียนรู้, OnePlan_7ด้าน และ สถานการณ์บุตรรายบุคคล
                </p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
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
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Link2 className="h-4 w-4 text-[#0D5C63]" />
                  หรือเชื่อมต่อกับ Google Sheet ที่มีอยู่แล้ว
                </h3>

                {loadingList ? (
                  <p className="text-xs text-slate-500">กำลังค้นหาสเปรดชีต...</p>
                ) : (
                  appSheets.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-slate-600">
                        ไฟล์ที่สร้างจากระบบนี้:
                      </p>
                      <div className="max-h-32 space-y-1 overflow-y-auto">
                        {appSheets.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => handleLink(f.id)}
                            className="flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-1.5 text-left text-xs hover:bg-teal-50 cursor-pointer"
                          >
                            <span className="font-medium text-slate-800 truncate">
                              {f.name}
                            </span>
                            <span className="text-[11px] text-[#0D5C63] shrink-0 ml-2">
                              เลือกไฟล์นี้
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={existingIdOrUrl}
                    onChange={(e) => setExistingIdOrUrl(e.target.value)}
                    placeholder="วางลิงก์ URL หรือ Spreadsheet ID..."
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
