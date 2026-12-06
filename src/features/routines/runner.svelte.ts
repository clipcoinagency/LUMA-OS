// Which routine (if any) is being run in the full-screen guided view. Opened from the Routines page, Home, or a notification.
export const runner = $state<{ id: string | null }>({ id: null });
export const openRunner = (id: string) => { runner.id = id; };
export const closeRunner = () => { runner.id = null; };
