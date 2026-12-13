import { useEffect } from "react";
import { startSync } from "./sync-service";

/** Starts the sync triggers for the app's lifetime. Renders nothing. */
export function SyncBootstrap() {
  useEffect(() => startSync(), []);
  return null;
}
