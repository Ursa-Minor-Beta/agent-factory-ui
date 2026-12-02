export const PALETTE_STORAGE_KEY = 'agent-editor-palette-open';
export const TAB_STORAGE_KEY = 'agent-editor-active-tab';
// Canvas defaults for agents without saved canvas settings (last choice in the editor)
export const DEFAULT_EDGE_TYPE_KEY = 'agent-editor-default-edge-type';
export const DEFAULT_LAYOUT_DIRECTION_KEY = 'agent-editor-default-layout-direction';

// Assistant run: how long to wait for the Run tab to be able to start (just-saved agent / other run)
export const RUN_START_ATTEMPTS = 20;
export const RUN_START_RETRY_MS = 100;

// Single node click waits this long so a double-click can cancel it
export const DOUBLE_CLICK_MS = 250;
