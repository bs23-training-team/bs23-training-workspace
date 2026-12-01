export function getWorkspaceId(): string {
  // TODO: use the signed-in user's workspaceId instead of the environment variable.
  return (process.env.NEXT_PUBLIC_DEV_WORKSPACE_ID ?? "").trim();
}

/** True when no workspace id is configured, so the page can say so instead of asking for nothing. */
export function hasWorkspaceId(): boolean {
  return getWorkspaceId() !== "";
}
