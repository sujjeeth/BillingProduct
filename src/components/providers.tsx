"use client";
import { personal } from "@/services/settings";
import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { WorkspaceToaster } from "./theme";
import { listStudents, studentKey } from "@/services/workspace";
import { monthEnd, type Year } from "@/lib/finance";
const Context = createContext<{
  year: Year;
  month: string;
  asOf: string;
  setYear: (v: Year) => void;
  setMonth: (v: string) => void;
} | null>(null);
const prefSubscribe = (fn: () => void) => {
  window.addEventListener("gw-preferences", fn);
  return () => window.removeEventListener("gw-preferences", fn);
};
export function Providers({ children }: { children: ReactNode }) {
  const reduce = useSyncExternalStore(
    prefSubscribe,
    () => personal().reduce,
    () => false,
  );
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: Infinity, retry: 1 } },
      }),
  );
  const [month, setMonth] = useState("2026-10"),
    [year, yearState] = useState<Year>("2026–27");
  function setYear(y: Year) {
    yearState(y);
    setMonth(
      String(Number(y.slice(0, 4)) + (Number(month.slice(5)) < 4 ? 1 : 0)) +
        month.slice(4),
    );
  }
  return (
    <>
      <QueryClientProvider client={client}>
        <Context.Provider
          value={{
            month,
            year,
            setMonth,
            setYear,
            asOf: monthEnd(month),
          }}
        >
          <MotionConfig reducedMotion={reduce ? "always" : "user"}>
            {children}
          </MotionConfig>
          <WorkspaceToaster />
        </Context.Provider>
      </QueryClientProvider>
    </>
  );
}
export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw Error("Workspace provider missing");
  return value;
}
export function useStudents() {
  const { year } = useWorkspace();
  return useQuery({
    queryKey: studentKey(year),
    queryFn: () => listStudents(year),
  });
}
