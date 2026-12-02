import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTRPC } from "@/lib/trpc";

/**
 * Onboard a folder: it becomes a Project (at its git toplevel, or the folder
 * itself without git) and, unless `open` is false, its page opens. `pick` asks
 * for the folder with the native picker; cancelling it does nothing.
 */
export function useOnboard({ open = true } = {}) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const onboard = useMutation(
    trpc.project.onboard.mutationOptions({
      onSuccess: (project) => {
        if (open) void navigate({ to: "/project", search: { path: project.path } });
      },
    }),
  );
  return {
    ...onboard,
    pick: async () => {
      const path = await window.darkMatter.chooseFolder("Onboard a folder as a Project");
      if (path) onboard.mutate({ path });
    },
  };
}
