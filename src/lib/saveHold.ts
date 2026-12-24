/** Keeps a dialog open while a save it started is running or was refused, so the reason is seen. */
export function createSaveHold() {
  // Value: true once refused. A save that worked is dropped.
  const saves = new Map<Promise<string | null>, boolean>();
  /** A new click or key press: a refusal already on screen no longer stops a close. */
  const forget = () => {
    for (const [save, refused] of saves) if (refused) saves.delete(save);
  };
  return {
    forget,
    /** `save` gives the message to show, or null when it worked. */
    add(save: Promise<string | null>) {
      saves.set(save, false);
      void save.then((message) => {
        if (message === null) saves.delete(save);
        else if (saves.has(save)) saves.set(save, true);
      });
      return save;
    },
    async canClose() {
      // The click that closes can also blur a field, whose save starts a moment later.
      await new Promise((r) => setTimeout(r));
      const messages = await Promise.all(saves.keys());
      if (messages.every((m) => m === null)) return true;
      forget();
      return false;
    },
  };
}
