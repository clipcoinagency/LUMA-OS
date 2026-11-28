// Opens the triage dialog from anywhere (Tasks page, command palette).
export const triageState = $state<{ open: boolean }>({ open: false });
export const openTriage = () => { triageState.open = true; };
