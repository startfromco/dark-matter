import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useTRPC } from "@/lib/trpc";

/**
 * Onboard a folder you pick: it becomes a Project (at its git toplevel, or the
 * folder itself without git) and its page opens. Cancelling the picker does nothing.
 */
export function useOnboardFolder() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const onboard = useMutation(
    trpc.project.add.mutationOptions({
      onSuccess: (project) => navigate({ to: "/project", search: { path: project.path } }),
    }),
  );
  return {
    pick: async () => {
      const path = await window.darkMatter.chooseFolder("Onboard a folder as a Project");
      if (path) onboard.mutate({ path });
    },
    pending: onboard.isPending,
    error: onboard.error,
  };
}
