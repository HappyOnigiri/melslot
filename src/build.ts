declare global {
  const SLOT_LOCAL_DEBUG: boolean;
  const SLOT_VERSION: string;
}

// Vite replaces the constant with a literal. The Node CLI runs without
// Vite and needs the full engine to simulate all settings.
export const debugBuild =
  typeof SLOT_LOCAL_DEBUG === "boolean"
    ? SLOT_LOCAL_DEBUG
    : typeof window === "undefined";

// The pass enables the controls, never the local file format or test hooks.
export let backstage: true | undefined;
export let debugEnabled = debugBuild;
export function activateBackstage() {
  backstage = true;
  debugEnabled = true;
}
