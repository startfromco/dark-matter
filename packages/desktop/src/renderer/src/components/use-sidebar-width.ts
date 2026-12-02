import { SidebarWidth, sidebarWidthLimits } from "@dark-matter/contracts";
import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTRPC } from "@/lib/trpc";

const storageKey = "dark-matter:sidebar-width";

/** Clamps a width to the sidebar's limits, in whole pixels. */
export const clampSidebarWidth = (width: number) =>
  Math.min(sidebarWidthLimits.max, Math.max(sidebarWidthLimits.min, Math.round(width)));

/** The width remembered from the last launch, a first-paint hint only: settings.json stays the truth. */
const rememberedWidth = (): number => {
  try {
    const parsed = SidebarWidth.safeParse(Number(localStorage.getItem(storageKey)));
    if (parsed.success) return parsed.data;
  } catch {
    // Storage can be unavailable; the saved preference applies once settings load.
  }
  return sidebarWidthLimits.default;
};

const remember = (width: number) => {
  try {
    localStorage.setItem(storageKey, String(width));
  } catch {
    // Only a hint; nothing to do.
  }
};

/**
 * The sidebar's width: `preview` follows a drag without saving, `commit` saves
 * the `sidebarWidth` preference. Starts at the remembered width, then follows `saved`.
 */
export const useSidebarWidth = (saved: number | undefined) => {
  const trpc = useTRPC();
  const save = useMutation(trpc.settings.updatePreferences.mutationOptions());
  const [width, setWidth] = useState(rememberedWidth);

  useEffect(() => {
    if (saved === undefined) return;
    setWidth(saved);
    remember(saved);
  }, [saved]);

  const commit = (next: number) => {
    const clamped = clampSidebarWidth(next);
    setWidth(clamped);
    remember(clamped);
    save.mutate(
      { sidebarWidth: clamped },
      // Back to what's saved, so the sidebar never shows a width that wasn't kept.
      { onError: () => saved !== undefined && setWidth(saved) },
    );
  };

  return { width, preview: (next: number) => setWidth(clampSidebarWidth(next)), commit };
};
