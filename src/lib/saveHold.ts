/**
 * Keeps a dialog open while a save it started is running or was refused, so the reason is seen.
 * `onWaiting` says when a close is waiting for a save.
 */
export function createSaveHold(onWaiting: (waiting: boolean) => void = () => {}) {
  // Value: true once refused. A save that worked is dropped.
  const saves = new Map<Promise<string | null>, boolean>();
  // A close goes on only while it is the latest thing the owner did.
  let latest = 0;
  let waiting = false;
  const setWaiting = (next: boolean) => {
    if (waiting !== next) onWaiting((waiting = next));
  };
  /** A new click or key press: a refusal already on screen no longer stops a close. */
  const forget = () => {
    for (const [save, refused] of saves) if (refused) saves.delete(save);
  };
  /** The owner went back to editing: a close still waiting is off, or it would drop what they type. */
  const cancel = () => {
    latest++;
    setWaiting(false);
  };
  return {
    forget,
    cancel,
    /** `save` gives the message to show, or null when it worked. */
    add(save: Promise<string | null>) {
      // Not before the close waits: the click that closes can itself start a save.
      if (waiting) cancel();
      saves.set(save, false);
      void save.then((message) => {
        if (message === null) saves.delete(save);
        else if (saves.has(save)) saves.set(save, true);
      });
      return save;
    },
    async canClose() {
      // Asked again while waiting: the save may never answer, so let the owner out.
      if (waiting) {
        cancel();
        return true;
      }
      const request = ++latest;
      // The click that closes can also blur a field, whose save starts a moment later.
      await new Promise((r) => setTimeout(r));
      if (request !== latest) return false;
      if ([...saves.values()].includes(false)) setWaiting(true);
      const messages = await Promise.all(saves.keys());
      if (request !== latest) return false;
      setWaiting(false);
      if (messages.every((m) => m === null)) return true;
      forget();
      return false;
    },
  };
}
