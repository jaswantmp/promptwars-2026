import { UserRound } from "lucide-react";
import type { DemoRole } from "@/lib/types";
import { useDemo } from "@/state/DemoStore";
import { Button } from "@/components/ui/button";

/** Returns true if the current demo view matches; otherwise shows a switch prompt. Not access control. */
export function useRoleAllowed(required: DemoRole): boolean {
  return useDemo().state.role === required;
}

export function RoleNotice({ required, action }: { required: DemoRole; action: string }) {
  const { state, dispatch } = useDemo();
  if (state.role === required) return null;
  return (
    <div data-testid="role-notice" className="flex flex-col gap-3 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2">
        <UserRound className="mt-0.5 size-4 shrink-0" />
        <span>
          You are in the <strong>{state.role}</strong> demo view. Switch to <strong>{required}</strong> to {action}. Demo views are not real access control.
        </span>
      </p>
      <Button size="sm" variant="outline" className="shrink-0 bg-white" data-testid="role-notice-switch" onClick={() => dispatch({ type: "SET_ROLE", role: required })}>
        Switch to {required}
      </Button>
    </div>
  );
}
