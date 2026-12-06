"use client";
import { personal } from "@/services/settings";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  CalendarCheck,
  CalendarDays,
  Download,
  FileClock,
  MessageCircleWarning,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/providers";
import {
  Button,
  Loading,
  Select,
  Stat,
  State,
} from "@/components/ui/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { displayDate, monthLabel, years, type Year } from "@/lib/finance";
import { financialDay } from "@/services/collections";
import {
  changes,
  prepareOne,
  receiptDetail,
  subscribeReceipts,
} from "@/services/receipt-documents";
import {
  filtersBlank,
  loadReceipts,
  receiptKey,
  receiptTabs,
  type ReceiptFilters,
  type ReceiptQuery,
} from "@/services/receipts";
import { downloadReceipt, printReceipt } from "@/features/collections/receipt";
import { Sheet } from "@/features/ledger/details";
import { Pager } from "@/features/ledger/table";
import { ReceiptFiltersBar, ReceiptTable } from "./register";
import { ReceiptDrawer, type Action, type Tab } from "./detail";
import { ExportDialog, PrintDialog, RetryDialog, SendDialog } from "./dialogs";

const wideQuery = "(min-width: 1840px)";
function subscribeWide(fn: () => void) {
  const m = matchMedia(wideQuery);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
}
export function ReceiptsPage() {
  const params = useSearchParams(),
    { year } = useWorkspace();
  return (
    <Register
      key={year + params.toString()}
      year={year}
      initialRef={params.get("ref") ?? ""}
      studentId={params.get("student") ?? ""}
    />
  );
}
function Register({
  year,
  initialRef,
  studentId,
}: {
  year: Year;
  initialRef: string;
  studentId: string;
}) {
  const { setYear } = useWorkspace(),
    router = useRouter(),
    day = financialDay(year).date,
    month = day.slice(0, 7);
  const [f, setFilters] = useState({ ...filtersBlank, student: studentId }),
    [search, setSearch] = useState(""),
    [tab, setTab] = useState<ReceiptQuery["tab"]>("All Receipts"),
    [page, setPage] = useState(0),
    [size, setSize] = useState(() => Number(personal().size)),
    [sort, setSort] = useState({ order: "", desc: true }),
    [ids, setIds] = useState<string[]>([]);
  const [ref, setRef] = useState(initialRef),
    [panelTab, setPanelTab] = useState<Tab>("Receipt"),
    [modal, setModal] = useState<{
      type: "send" | "retry" | "settings";
      ref: string;
    } | null>(null),
    [exp, setExp] = useState(false),
    [busy, setBusy] = useState("");
  const opener = useRef<HTMLElement | null>(null),
    wide = useSyncExternalStore(
      subscribeWide,
      () => matchMedia(wideQuery).matches,
      () => false,
    ),
    rev = useSyncExternalStore(subscribeReceipts, changes, () => 0);
  useEffect(() => {
    if (f.search === search) return;
    const timer = setTimeout(() => {
      setFilters((prev) =>
        prev.search === search ? prev : { ...prev, search },
      );
      setPage(0);
    }, 220);
    return () => clearTimeout(timer);
  }, [search, f.search]);
  const q: ReceiptQuery = { year, f, tab, page, size, ...sort },
    query = useQuery({
      queryKey: [...receiptKey(year), q, rev],
      queryFn: () => loadReceipts(q),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
    data = query.data;
  const detail = useQuery({
    queryKey: [...receiptKey(year), "document", ref, studentId],
    queryFn: async () => {
      await prepareOne(year, ref);
      return receiptDetail(
        year,
        ref,
        studentId && ref === initialRef ? studentId : undefined,
      );
    },
    enabled: !!ref,
    staleTime: 0,
  });
  const modalDetail = modal ? receiptDetail(year, modal.ref) : null;
  function update(k: keyof ReceiptFilters, v: string) {
    setFilters((p) => ({ ...p, [k]: v }));
    setPage(0);
  }
  function clear() {
    setFilters(filtersBlank);
    setSearch("");
    setPage(0);
    setTab("All Receipts");
  }
  function close() {
    setRef("");
    requestAnimationFrame(() => {
      const trigger = opener.current?.isConnected ? opener.current : null;
      const receiptButton = document.querySelector<HTMLButtonElement>(
        '.receipt-ref[data-document="' + CSS.escape(ref) + '"]',
      );
      (trigger && trigger !== document.body
        ? trigger
        : (receiptButton ??
          document.querySelector<HTMLInputElement>(
            '[aria-label="Search receipts"]',
          ))
      )?.focus({ preventScroll: true });
    });
  }
  async function act(a: Action, id: string) {
    try {
      if (a === "view" || a === "payment") {
        opener.current = document.activeElement as HTMLElement;
        setPanelTab(a === "payment" ? "Payment Details" : "Receipt");
        setRef(id);
        return;
      }
      const d = receiptDetail(year, id);
      if (a === "settings" || a === "retry" || a === "send") {
        setModal({ type: a, ref: id });
        return;
      }
      if (a === "ledger" || a === "correction") {
        const target =
          a === "correction" ? (d.corrections.at(-1)?.ref ?? id) : id;
        router.push(
          "/fee-ledger?student=" +
            encodeURIComponent(d.r.studentId) +
            "&transaction=" +
            encodeURIComponent(target),
        );
        return;
      }
      if (a === "print") {
        printReceipt(d.r);
        return;
      }
      setBusy(id);
      await downloadReceipt(d.r, a === "original" ? "original" : "current");
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Unable to retrieve receipt.",
      );
    } finally {
      setBusy("");
    }
  }
  function card(k: "today" | "month" | "pending" | "failed") {
    setSearch("");
    setPage(0);
    setTab(k === "pending" ? "PDF Pending" : "All Receipts");
    setFilters({
      ...filtersBlank,
      ...(k === "failed"
        ? { delivery: "Failed" }
        : k === "today" || k === "month"
          ? {
              from: k === "today" ? day : month + "-01",
              through: day,
              financial: "Issued receipt",
            }
          : {}),
    });
  }
  return (
    <div className="ledger-page receipts-page">
      <div className="page-head">
        <div>
          <h1>Receipts</h1>
          <p>Find, print, download and manage student fee receipts.</p>
        </div>
        <div className="actions">
          <Select
            icon={CalendarDays}
            label="Academic year"
            value={year}
            onChange={(e) => {
              if (studentId || initialRef)
                window.history.replaceState(null, "", "/receipts");
              setYear(e.target.value as Year);
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                AY {y}
              </option>
            ))}
          </Select>
          <Button
            variant="default"
            disabled={!data || query.isError}
            onClick={() => setExp(true)}
          >
            <Download size={15} />
            Export Register
          </Button>
        </div>
      </div>
      {query.isError ? (
        <State
          title="Unable to load receipt register"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="ledger-stats receipt-stats">
            {(
              [
                [
                  "today",
                  "Receipts Issued Today",
                  CalendarCheck,
                  "blue",
                  displayDate(day),
                ],
                [
                  "month",
                  "Receipts Issued This Month",
                  CalendarDays,
                  "green",
                  monthLabel(month),
                ],
                [
                  "pending",
                  "PDF Generation Pending",
                  FileClock,
                  "amber",
                  "Academic year " + year,
                ],
                [
                  "failed",
                  "WhatsApp Delivery Failed",
                  MessageCircleWarning,
                  "red",
                  "Academic year " + year,
                ],
              ] as const
            ).map(([key, label, icon, tone, caption]) => (
              <Stat
                key={key}
                label={label}
                icon={icon}
                value={String(data.stats[key])}
                tone={tone}
                caption={caption}
                onClick={() => card(key)}
              />
            ))}
          </div>
        </>
      )}
      <div
        className={"ledger-workspace" + (wide && ref ? " ledger-split" : "")}
      >
        <section className="panel ledger-register receipt-register">
          <header className="ledger-register-title">
            <h2>Receipt Register</h2>
            <p>
              View generated receipts, payment information and delivery status.
            </p>
          </header>
          <div className="tabs ledger-tabs">
            {receiptTabs.map((t) => (
              <button
                aria-pressed={t === tab}
                key={t}
                onClick={() => {
                  setTab(t);
                  setPage(0);
                }}
              >
                {t}
                <span>{data?.counts[t] ?? "—"}</span>
              </button>
            ))}
          </div>
          <ReceiptFiltersBar
            f={f}
            search={search}
            setSearch={setSearch}
            update={update}
            clear={clear}
          />
          {tab === "PDF Pending" && (
            <div className="receipt-chips">
              <button
                className="badge amber"
                onClick={() => setTab("All Receipts")}
              >
                PDF · Pending or generating ×
              </button>
            </div>
          )}
          {data && !query.isError && (
            <>
              <ReceiptTable
                rows={data.rows}
                q={q}
                active={ref}
                ids={ids}
                toggle={(id) =>
                  setIds((prev) =>
                    prev.includes(id)
                      ? prev.filter((v) => v !== id)
                      : [...prev, id],
                  )
                }
                togglePage={() => {
                  const group = data.rows.map((r) => r.ref);
                  setIds((prev) =>
                    group.every((x) => prev.includes(x))
                      ? prev.filter((x) => !group.includes(x))
                      : [...new Set([...prev, ...group])],
                  );
                }}
                sort={(order) => {
                  setSort((prev) => ({
                    order,
                    desc: order === prev.order ? !prev.desc : false,
                  }));
                  setPage(0);
                }}
                act={act}
                busy={busy}
                empty={
                  data.total ? "No matching receipts" : "No receipts issued"
                }
              />
              <Pager
                count={data.count}
                size={size}
                page={data.page}
                change={setPage}
                resize={(n) => {
                  setSize(n);
                  setPage(0);
                }}
                selection={ids.length}
              />
            </>
          )}
        </section>
        {ref && (
          <Sheet title={"Receipt preview · " + ref} close={close} split={wide}>
            {detail.isError ? (
              <>
                <State
                  title="Receipt could not be retrieved"
                  error={detail.error}
                  retry={() => detail.refetch()}
                />
                <Button onClick={close}>Close</Button>
              </>
            ) : detail.data ? (
              <ReceiptDrawer
                key={ref + panelTab}
                d={receiptDetail(year, ref)}
                initial={panelTab}
                close={close}
                act={act}
                busy={busy === ref}
              />
            ) : (
              <div
                role="status"
                aria-label="Loading receipt document"
                className="receipt-loading"
              >
                <Skeleton className="receipt-skeleton" />
              </div>
            )}
          </Sheet>
        )}
      </div>
      {exp && <ExportDialog q={q} selected={ids} close={() => setExp(false)} />}
      {modalDetail && modal?.type === "retry" && (
        <RetryDialog d={modalDetail} close={() => setModal(null)} />
      )}
      {modalDetail && modal?.type === "send" && (
        <SendDialog d={modalDetail} close={() => setModal(null)} />
      )}
      {modalDetail && modal?.type === "settings" && (
        <PrintDialog d={modalDetail} close={() => setModal(null)} />
      )}
    </div>
  );
}
