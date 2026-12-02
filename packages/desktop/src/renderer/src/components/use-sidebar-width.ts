import type { SidebarWidth } from "@dark-matter/contracts";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTRPC } from "@/lib/trpc";

/** The sidebar's width and the two ways to change it: `preview` follows a drag without saving, `commit` saves. */
export interface SidebarWidthControl {
  width: SidebarWidth;
  preview: (width: SidebarWidth) => void;
  commit: (width: SidebarWidth) => void;
}

/** A width shown ahead of settings.json: mid-drag, or while its saves are in flight (`saving` of them). */
interface LocalWidth {
  width: SidebarWidth;
  saving: number;
}

/**
 * The sidebar's width: the saved `sidebarWidth` preference, unless a drag or a
 * save in flight is ahead of it. The local width wins until settings.json
 * catches up, so a refetch landing between two arrow-key saves can't step it back.
 */
export const useSidebarWidth = (saved: SidebarWidth): SidebarWidthControl => {
  const trpc = useTRPC();
  const [local, setLocal] = useState<LocalWidth | null>(null);
  const save = useMutation(
    trpc.settings.updatePreferences.mutationOptions({
      onSuccess: () => setLocal((current) => current && { ...current, saving: current.saving - 1 }),
      // Back to what's saved, so the sidebar never shows a width that wasn't kept.
      onError: () => setLocal(null),
    }),
  );

  // Nothing in flight and settings.json caught up: it is the width again.
  if (local && local.saving === 0 && local.width === saved) setLocal(null);

  return {
    width: local?.width ?? saved,
    preview: (width) => setLocal((current) => ({ width, saving: current?.saving ?? 0 })),
    commit: (width) => {
      setLocal((current) => ({ width, saving: (current?.saving ?? 0) + 1 }));
      save.mutate({ sidebarWidth: width });
    },
  };
};
