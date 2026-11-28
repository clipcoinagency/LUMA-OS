// Opens the "Plan my day" dialog from anywhere (Home timeline, command palette, the P shortcut).
export const planDay = $state<{ open: boolean }>({ open: false });
export const openPlanDay = () => { planDay.open = true; };
