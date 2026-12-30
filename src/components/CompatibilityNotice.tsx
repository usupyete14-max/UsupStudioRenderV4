import { AlertTriangle } from 'lucide-react';
import type { CapabilityReport } from '../types/story';

interface CompatibilityNoticeProps {
  report: CapabilityReport | null;
}

export function CompatibilityNotice({ report }: CompatibilityNoticeProps) {
  if (!report || (report.blockingErrors.length === 0 && report.warnings.length === 0)) {
    return null;
  }

  const isBlocking = report.blockingErrors.length > 0;
  const messages = isBlocking ? report.blockingErrors : report.warnings;

  return (
    <div
      role={isBlocking ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3.5 flex items-start gap-3 ${
        isBlocking
          ? 'bg-[#2a1517] border-[#7f2d32] text-[#fecaca]'
          : 'bg-[#251f11] border-[#6b531b] text-[#fde68a]'
      }`}
    >
      <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-1 text-sm leading-relaxed">
        <p className="font-semibold">
          {isBlocking ? 'Browser belum mendukung' : 'Peringatan kompatibilitas'}
        </p>
        {messages.map((msg) => (
          <p key={msg} className="text-xs opacity-90">
            {msg}
          </p>
        ))}
      </div>
    </div>
  );
}
