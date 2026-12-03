'use client';

import React, { useEffect, useState } from 'react';
import type { MyLiveReport } from '../types';
import { getMyLiveReport } from '../api';
import { ReportSectionItem } from './ReportSectionItem';

/**
 * The user's own report: only their own data, live. The skill result, the course and assessment results
 * (which course, which result) and their XP and level. No PM notes, no drafts.
 */
export function TraineeReportView() {
  const [report, setReport] = useState<MyLiveReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    let active = true;
    getMyLiveReport()
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load your report.');
      })
      .finally(() => {
        if (active) setSettled(true);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6 print:max-w-none print:p-0">
      <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm flex flex-wrap items-center justify-between gap-4 print:shadow-none">
        <div>
          <h1 className="text-xl font-bold text-gray-900">My Report</h1>
          <p className="text-sm text-gray-500">
            {report
              ? `Your skill result, course results and XP · ${report.periodStart} to ${report.periodEnd}`
              : 'Your skill result, course results and XP.'}
          </p>
        </div>
        {report && (
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print border border-gray-300 hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded transition-colors"
          >
            Print / Save PDF
          </button>
        )}
      </div>

      {error && <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded">{error}</div>}
      {!settled && (
        <div className="p-8 text-center text-sm text-gray-500 bg-white rounded-lg border border-gray-100">Loading your report...</div>
      )}

      {report && (
        <main className="space-y-6">
          {report.sections.map((section, idx) => (
            <ReportSectionItem key={section.name} sectionIndex={idx} section={section} isEditable={false} showPmNote={false} />
          ))}
        </main>
      )}
    </div>
  );
}
