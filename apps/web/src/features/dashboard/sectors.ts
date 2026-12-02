// How each sector looks. Which sector a user belongs to, and every figure, comes from the API.

import type { DashboardSector, DashboardSectorGrowthRow } from "@bs23/contracts";

export const SECTOR_LABEL: Record<DashboardSector, string> = {
  frontend: "Frontend",
  backend: "Backend",
  fullstack: "Full-Stack",
  sqa: "SQA",
  other: "Other",
};

export const SECTOR_COLOR: Record<DashboardSector, string> = {
  frontend: "#2f6fed",
  backend: "#8b5cf6",
  fullstack: "#10b981",
  sqa: "#f59e0b",
  other: "#64748b",
};

/** One line of the growth chart: the API's row with its name and colour. */
export type SectorGrowthRow = Omit<DashboardSectorGrowthRow, "sector"> & {
  key: DashboardSector;
  label: string;
  color: string;
};
