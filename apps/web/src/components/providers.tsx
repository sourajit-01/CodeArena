"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { create } from "zustand";
import { CheckCircle2, X } from "lucide-react";

type Notice = { detail: string; error?: boolean };
export const useNotice = create<{
  notice: Notice | null;
  show: (notice: Notice | null) => void;
}>((set) => ({
  notice: null,
  show: (notice) => set({ notice }),
}));

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, retry: false } },
      }),
  );
  const notice = useNotice((s) => s.notice);
  const show = useNotice((s) => s.show);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => show(null), 4500);
    return () => clearTimeout(timer);
  }, [notice, show]);
  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {notice && (
        <div className="toast" role={notice.error ? "alert" : "status"}>
          {!notice.error && <CheckCircle2 size={18} />} {notice.detail}
          <button
            className="icon-button"
            onClick={() => show(null)}
            aria-label="Dismiss notification"
          >
            <X size={17} />
          </button>
        </div>
      )}
    </QueryClientProvider>
  );
}
