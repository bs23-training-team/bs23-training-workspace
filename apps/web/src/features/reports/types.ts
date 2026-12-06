/**
 * Frontend types for E08 (Reports) feature.
 * Re-exports the canonical shared contracts from @bs23/contracts.
 */

export {
  REPORT_SECTION_NAMES,
  type MailAttemptDto,
  type MailDeliveryDto,
  type MailPurposeDto,
  type MyLiveReport,
  type MailStatusDto,
  type PmReportRecord,
  type PmReportResponse,
  type PrepareReportInput,
  type PublishReportInput,
  type ReportDailyLatePoint,
  type ReportEvidenceLine,
  type ReportEvidenceLine as ReportLineData,
  type ReportFileDto,
  type ReportPeriodInfo,
  type ReportPeriodTypeDto,
  type ReportPeriodTypeDto as ReportPeriodType,
  type ReportSectionData,
  type ReportSectionName,
  type ReportSourceStatus,
  type ReportSourceStatus as ReportLineSource,
  type ReportUserSummary,
  type ReportVersionDetail,
  type ReportVersionSummary,
  type ReportVisualSummary,
  type SaveReportVersionInput,
  type SendReportEmailInput,
  type SendReportEmailInput as SendEmailPayload,
  type TraineePublishedReportDetail,
  type TraineePublishedReportItem,
  type UserListItem,
  type UserListResponse,
} from '@bs23/contracts';
