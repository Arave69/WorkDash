/** A step action's error message, or null. A request that never arrives counts as an error too. */
export const stepError = (action: Promise<string | null>) => action.catch(() => "That didn't save. Try again.");
