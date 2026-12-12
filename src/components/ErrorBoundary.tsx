import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] p-6">
          <div className="w-full max-w-lg rounded-2xl border border-rose-200 bg-white p-6 shadow-sm space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-rose-100 p-2 text-rose-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900">
                  เกิดข้อผิดพลาดในการเชื่อมต่อหรือแสดงผลข้อมูล
                </h1>
                <p className="mt-1 text-xs text-slate-600">
                  ข้อมูลในเครื่องของคุณยังปลอดภัย กรุณารีเฟรชหน้าเว็บหรือตรวจสอบการเข้าสู่ระบบด้วยบัญชี Google
                </p>
              </div>
            </div>
            <pre className="max-h-40 overflow-auto rounded-lg bg-slate-50 p-3 text-[11px] text-slate-700">
              {this.state.errorMessage}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0D5C63] px-4 py-2 text-sm font-semibold text-white hover:bg-[#094349] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
