'use client';

import type { ReportPeriodType, ReportVersionSummary, UserListItem } from '../types';

interface ReportHeaderProps {
  users: UserListItem[];
  userId: string;
  onUserIdChange: (userId: string) => void;
  periodType: ReportPeriodType;
  onPeriodTypeChange: (periodType: ReportPeriodType) => void;
  periodStart: string;
  periodEnd: string;
  onPeriodStartChange: (date: string) => void;
  onPeriodEndChange: (date: string) => void;
  onLoadReport: () => void;
  versions: ReportVersionSummary[];
  selectedVersionId: string | null;
  onSelectVersion: (versionId: string | null) => void;
  userName?: string;
  inTrainingPeriod?: boolean;
  outsidePeriodReason?: string | null;
  isPmView?: boolean;
  loading?: boolean;
  /** True when no user is selected: the Fetch button is disabled. */
  disabled?: boolean;
}

export function ReportHeader({
  users,
  userId,
  onUserIdChange,
  periodType,
  onPeriodTypeChange,
  periodStart,
  periodEnd,
  onPeriodStartChange,
  onPeriodEndChange,
  onLoadReport,
  versions,
  selectedVersionId,
  onSelectVersion,
  userName,
  inTrainingPeriod,
  outsidePeriodReason,
  isPmView = true,
  loading = false,
  disabled = false,
}: ReportHeaderProps) {
  const isFullPeriod = periodType === 'FULL';

  const selectedVer = versions.find((ver) => ver.id === selectedVersionId);

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-5 shadow-sm space-y-4 print:shadow-none">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4 print:border-b-0 print:pb-0">
        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {isPmView ? 'Training Report Management' : 'My Training Reports'}
          </h1>
          <p className="text-sm text-gray-500">
            {userName ? `User: ${userName} (${userId})` : userId ? `Viewing report for ${userId}` : 'No user selected'}
          </p>
          <p className="hidden print:block text-xs text-gray-600 mt-1">
            Period: {periodType} ({periodStart} – {periodEnd}) ·{' '}
            {selectedVer
              ? `v${selectedVer.version} (${selectedVer.publishedAt ? 'Published' : 'Draft'})`
              : 'Working Copy / Live'}
          </p>
        </div>

        {/* Version Picker */}
        <div className="no-print flex items-center gap-2">
          <label htmlFor="version-picker" className="text-xs font-semibold text-gray-600 uppercase">
            Version:
          </label>
          <select
            id="version-picker"
            className="border border-gray-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={selectedVersionId ?? ''}
            onChange={(e) => onSelectVersion(e.target.value === '' ? null : e.target.value)}
          >
            {isPmView && <option value="">Working Copy / Live</option>}
            {versions.map((ver) => (
              <option key={ver.id} value={ver.id}>
                v{ver.version} {ver.publishedAt ? '(Published)' : '(Draft)'} -{' '}
                {new Date(ver.savedAt).toLocaleDateString()}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Query Filters */}
      <div className="no-print grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        {isPmView && (
          <div>
            <label htmlFor="report-user-select" className="block text-xs font-medium text-gray-700 mb-1">
              Select Trainee / User
            </label>
            <select
              id="report-user-select"
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              value={userId}
              onChange={(e) => onUserIdChange(e.target.value)}
            >
              {users.length === 0 ? (
                <option value={userId}>{userId || "No users"}</option>
              ) : (
                users.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.userId} - {u.name} ({u.resource})
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="report-period-type" className="block text-xs font-medium text-gray-700 mb-1">
            Period Type
          </label>
          <select
            id="report-period-type"
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            value={periodType}
            onChange={(e) => onPeriodTypeChange(e.target.value as ReportPeriodType)}
          >
            <option value="WEEKLY">Weekly</option>
            <option value="BIWEEKLY">Bi-weekly</option>
            <option value="MONTHLY">Monthly</option>
            <option value="FULL">Full Training Period</option>
          </select>
        </div>

        <div>
          <label htmlFor="report-period-start" className="block text-xs font-medium text-gray-700 mb-1">
            Period Start
          </label>
          <input
            id="report-period-start"
            type="date"
            disabled={isFullPeriod}
            className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
            value={periodStart}
            onChange={(e) => onPeriodStartChange(e.target.value)}
          />
        </div>

        <div>
          <label htmlFor="report-period-end" className="block text-xs font-medium text-gray-700 mb-1">
            Period End
          </label>
          <div className="flex gap-2">
            <input
              id="report-period-end"
              type="date"
              disabled={isFullPeriod}
              className="w-full border border-gray-300 rounded px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-500"
              value={periodEnd}
              onChange={(e) => onPeriodEndChange(e.target.value)}
            />
            <button
              type="button"
              onClick={onLoadReport}
              disabled={loading || disabled}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 text-sm font-medium rounded transition-colors disabled:opacity-50"
            >
              {loading ? 'Loading...' : 'Fetch'}
            </button>
          </div>
        </div>
      </div>

      {/* Outside Training Period Warning */}
      {inTrainingPeriod === false && outsidePeriodReason && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs px-3 py-2 rounded flex items-center justify-between">
          <span>{outsidePeriodReason}</span>
          <span className="font-semibold text-amber-900">Training Period Boundary</span>
        </div>
      )}
    </div>
  );
}
