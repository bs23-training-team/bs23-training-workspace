/** The PM assessment inbox shows the newest notice first, whatever kind it is (retake request or About you). */
export function newestFirst<T extends { createdAt: Date }>(notices: T[]): T[] {
  return [...notices].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}
