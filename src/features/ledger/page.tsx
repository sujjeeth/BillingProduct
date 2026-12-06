"use client";
import { configuredYears } from "@/config/settings";
import { personal } from "@/services/settings";
import { useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  BookOpen,
  CalendarDays,
  CircleAlert,
  Clock3,
  Download,
  Layers3,
  ListOrdered,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { useWorkspace } from "@/components/providers";
import {
  Button,
  Loading,
  Modal,
  Select,
  State,
  Stat,
} from "@/components/ui/primitives";
import { money, displayDate, type Student, type Year } from "@/lib/finance";
import { financialDay, readStudent } from "@/services/collections";
import { SendDialog } from "@/features/receipts/dialogs";
import { receiptDetail } from "@/services/receipt-documents";
import {
  approvalsKey,
  listApprovals,
  loadLedgerDetail,
  ledgerDetailKey,
  loadRegister,
  registerKey,
  type CorrectionKind,
  type RegisterQuery,
} from "@/services/ledger";
import { receiptFor, type Receipt } from "@/features/collections/model";
import {
  downloadReceipt,
  ReceiptPreview,
} from "@/features/collections/receipt";
import {
  emptyFilters,
  history,
  ledgerTabs,
  type Entry,
  type Filters,
  type View,
} from "./model";
import { CorrectionDialog, ExportDialog } from "./dialogs";
import { StudentDetail, TransactionDetail, type DetailTab } from "./details";
import {
  FeeTransactionTable,
  Pager,
  StudentLedgerTable,
  type Action,
} from "./table";
import { LedgerFilters } from "./filters";
const wideQuery = "(min-width: 1780px)";
const subscribe = (notify: () => void) => {
  const m = matchMedia(wideQuery);
  m.addEventListener("change", notify);
  return () => m.removeEventListener("change", notify);
};
export function FeeLedgerPage() {
  const { year } = useWorkspace(),
    params = useSearchParams();
  return (
    <Register
      key={year + params.toString()}
      initial={params.get("student") ?? ""}
      transaction={params.get("transaction") ?? ""}
    />
  );
}
function Register({
  initial,
  transaction,
}: {
  initial: string;
  transaction: string;
}) {
  const { year, setYear } = useWorkspace(),
    day = financialDay(year),
    router = useRouter(),
    wide = useSyncExternalStore(
      subscribe,
      () => matchMedia(wideQuery).matches,
      () => false,
    );
  const [view, setView] = useState<View>("students"),
    [f, setFilters] = useState<Filters>(emptyFilters),
    [page, setPage] = useState(0),
    [size, setSize] = useState(() => Number(personal().size)),
    [sorting, setSort] = useState({ order: "", descending: false });
  const [ids, setIds] = useState<string[]>([]),
    [id, setId] = useState(initial),
    [ref, setRef] = useState(transaction),
    [fromStudent, setFromStudent] = useState(!!initial),
    [approvalOnly, showApproval] = useState(false),
    [tab, setTab] = useState<DetailTab>("Ledger");
  const [exp, setExp] = useState<Student | true | null>(null),
    [preview, setPreview] = useState<Receipt | null>(null),
    [correction, setCorrection] = useState<{
      s: Student;
      ref: string;
      type: CorrectionKind;
    } | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const q: RegisterQuery = { year, filters: f, view, page, size, ...sorting };
  const query = useQuery({
      queryKey: registerKey(q),
      queryFn: () => loadRegister(q),
      staleTime: 0,
      placeholderData: keepPreviousData,
    }),
    data = query.data;
  const detail = useQuery({
    queryKey: ledgerDetailKey(year, id),
    queryFn: () => loadLedgerDetail(year, id),
    enabled: !!id,
    staleTime: 0,
  });
  const approvals = useQuery({
    queryKey: approvalsKey(year),
    queryFn: () => listApprovals(year),
    staleTime: 0,
  });
  const s = detail.data?.student,
    tx = s && ref ? history(s).find((t) => t.ref === ref) : undefined;
  function update(k: keyof Filters, v: string) {
    setPage(0);
    setFilters((prev) => ({ ...prev, [k]: v }));
  }
  function toggleView(v: View) {
    if (v === view) return;
    setView(v);
    setPage(0);
    setSort({ order: "", descending: false });
  }
  function close() {
    setId("");
    setRef("");
    requestAnimationFrame(() => opener.current?.focus());
  }
  function sort(order: string) {
    setSort((prev) => ({
      order,
      descending: prev.order === order ? !prev.descending : false,
    }));
    setPage(0);
  }
  function remember() {
    opener.current = document.activeElement as HTMLElement;
  }
  function openTransaction(e: Entry, back: boolean, a: Action = "transaction") {
    setFromStudent(back);
    setId(e.studentId);
    setRef(e.ref);
    showApproval(a === "approval");
  }
  async function studentAction(a: Action, id: string) {
    remember();
    if (a === "profile" || a === "collect") {
      router.push(
        (a === "profile" ? "/students" : "/collect-fees") +
          "?student=" +
          encodeURIComponent(id),
      );
      return;
    }
    if (a === "export") {
      try {
        setExp(await readStudent(year, id));
      } catch {
        toast.error("Student record unavailable.");
      }
      return;
    }
    setId(id);
    setRef("");
    setTab(a === "payments" ? "Payments" : "Ledger");
    setFromStudent(true);
  }
  async function txAction(a: Action, e: Entry) {
    remember();
    if (a === "transaction" || a === "approval") {
      openTransaction(e, false, a);
      return;
    }
    try {
      const s = await readStudent(year, e.studentId),
        p = s.payments.find((p) => p.ref === e.ref);
      if (!p) throw Error("Payment unavailable.");
      if (a === "Refund" || a === "Payment Reversal")
        setCorrection({ s, ref: p.ref, type: a });
      if (a === "receipt") setPreview(receiptFor(s, p));
      if (a === "download") await downloadReceipt(receiptFor(s, p));
    } catch {
      toast.error("Unable to open the requested payment document.");
    }
  }
  const selectedPayment = correction?.s.payments.find(
    (p) => p.ref === correction.ref,
  );
  const [sending, setSending] = useState(false);
  const delivery = preview ? receiptDetail(year, preview.ref) : undefined;
  return (
    <div className="ledger-page">
      <div className="page-head">
        <div>
          <h1>Fee Ledger</h1>
          <p>Track student fee balances, payments and financial history.</p>
        </div>
        <div className="actions">
          <Select
            label="Academic year"
            icon={CalendarDays}
            value={year}
            onChange={(e) => {
              if (initial) window.history.replaceState(null, "", "/fee-ledger");
              setYear(e.target.value as Year);
            }}
          >
            {configuredYears().map((y) => (
              <option key={y} value={y}>
                AY {y}
              </option>
            ))}
          </Select>
          <Button
            variant="default"
            onClick={() => setExp(true)}
            disabled={!data || query.isError}
          >
            <Download size={15} />
            Export Ledger
          </Button>
        </div>
      </div>
      {query.isError ? (
        <State
          title="Unable to load ledger"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : data ? (
        <div className="ledger-stats">
          {(
            [
              ["Net Assigned Fees", "assigned", Layers3, "blue"],
              ["Total Collected", "paid", WalletCards, "green"],
              ["Outstanding Fees", "balance", Clock3, "amber"],
              ["Overdue Fees", "overdue", CircleAlert, "red"],
            ] as const
          ).map(([label, k, icon, tone]) => (
            <Stat
              key={k}
              label={label}
              icon={icon}
              tone={tone}
              value={money(data.totals[k])}
              caption={"Academic year " + year}
            />
          ))}
        </div>
      ) : (
        <Loading />
      )}
      <div className={"ledger-workspace" + (wide && id ? " ledger-split" : "")}>
        <section className="panel ledger-register">
          <div className="ledger-viewbar">
            <div className="ledger-segment" aria-label="Ledger views">
              {(
                [
                  ["students", "Student Ledger", BookOpen],
                  ["transactions", "Transactions", ListOrdered],
                ] as const
              ).map(([v, label, Icon]) => (
                <button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => toggleView(v)}
                >
                  {view === v && (
                    <motion.span
                      layoutId="ledger-view"
                      transition={{ duration: 0.2 }}
                    />
                  )}
                  <Icon size={15} />
                  <b>{label}</b>
                </button>
              ))}
            </div>
            <small>
              <CalendarDays size={14} />
              As of {displayDate(day.date)}
            </small>
          </div>
          <div className="ledger-register-title">
            <h2>
              {view === "students" ? "Student Fee Ledger" : "Fee Transactions"}
            </h2>
            <p>
              {view === "students"
                ? "View student fee obligations, collected amounts and outstanding balances."
                : "Inspect fee entries by financial date. The totals above cover the academic year."}
            </p>
          </div>
          {view === "students" && (
            <div className="tabs ledger-tabs">
              {ledgerTabs.map((t) => (
                <button
                  aria-pressed={f.tab === t}
                  onClick={() => update("tab", t)}
                  key={t}
                >
                  {t}
                  <span>{data?.counts[t] ?? "—"}</span>
                </button>
              ))}
            </div>
          )}
          <LedgerFilters
            f={f}
            view={view}
            update={update}
            reset={() => {
              setFilters(emptyFilters);
              setPage(0);
            }}
            categories={data?.categories ?? []}
          />
          {data && !query.isError && (
            <div
              key={view}
              className="ledger-table-content"
              aria-busy={query.isFetching}
            >
              {view === "students" ? (
                <StudentLedgerTable
                  rows={data.students}
                  ids={ids}
                  toggle={(id) =>
                    setIds((prev) =>
                      prev.includes(id)
                        ? prev.filter((v) => v !== id)
                        : [...prev, id],
                    )
                  }
                  togglePage={() => {
                    const current = data.students.map((r) => r.id);
                    setIds((prev) =>
                      current.every((id) => prev.includes(id))
                        ? prev.filter((id) => !current.includes(id))
                        : [...new Set([...prev, ...current])],
                    );
                  }}
                  action={studentAction}
                  openDay={day.open}
                  q={q}
                  active={id}
                  sort={sort}
                />
              ) : (
                <>
                  <div
                    className="ledger-period"
                    aria-label="Period totals for matching students"
                  >
                    <strong>Period totals</strong>
                    {[
                      ["Payments", data.period.payments],
                      ["Net settled", money(data.period.net)],
                      ["Refunds & reversals", money(data.period.returns)],
                      ["Pending cheques", money(data.period.pending)],
                    ].map(([k, v]) => (
                      <span key={k}>
                        {k} <b>{v}</b>
                      </span>
                    ))}
                  </div>
                  <FeeTransactionTable
                    rows={data.transactions}
                    pending={(approvals.data ?? []).map((a) => a.ref)}
                    action={txAction}
                    openDay={day.open}
                    q={q}
                    active={ref}
                    sort={sort}
                  />
                </>
              )}
              <Pager
                count={data.count}
                page={data.page}
                size={size}
                change={setPage}
                resize={(n) => {
                  setSize(n);
                  setPage(0);
                }}
                selection={view === "students" ? ids.length : 0}
              />
            </div>
          )}
        </section>
        {id && (detail.isError || (!detail.isPending && ref && !tx)) ? (
          <Modal title="Ledger record unavailable" onClose={close}>
            <State
              title="Unable to load financial record"
              error={detail.error}
              retry={() => detail.refetch()}
            />
          </Modal>
        ) : (
          id &&
          s &&
          (tx ? (
            <TransactionDetail
              s={s}
              e={tx}
              requests={detail.data!.requests}
              back={fromStudent ? () => setRef("") : undefined}
              close={close}
              split={wide}
              approvalOnly={approvalOnly}
              preview={(p) => setPreview(receiptFor(s, p))}
              correct={(type) => setCorrection({ s, ref: tx.ref, type })}
            />
          ) : (
            <StudentDetail
              s={s}
              requests={detail.data!.requests}
              tab={tab}
              setTab={setTab}
              close={close}
              split={wide}
              open={(e) => openTransaction(e, true)}
              preview={(p) => setPreview(receiptFor(s, p))}
              onExport={() => setExp(s)}
            />
          ))
        )}
      </div>
      {exp && (
        <ExportDialog
          q={q}
          ids={ids}
          s={exp === true ? undefined : exp}
          close={() => setExp(null)}
        />
      )}
      {correction && selectedPayment && (
        <CorrectionDialog
          s={correction.s}
          p={selectedPayment}
          type={correction.type}
          close={() => setCorrection(null)}
          done={() => setCorrection(null)}
        />
      )}
      {preview && (
        <ReceiptPreview
          r={preview}
          close={() => setPreview(null)}
          extra={
            delivery?.consent &&
            preview.status === "Settled" &&
            !preview.currentStatus ? (
              <Button
                onClick={() => setSending(true)}
                disabled={delivery.delivery === "Queued"}
              >
                {delivery.delivery === "Queued"
                  ? "WhatsApp queued"
                  : "Send via WhatsApp"}
              </Button>
            ) : undefined
          }
        />
      )}
      {sending && delivery && (
        <SendDialog
          source="Fee Ledger"
          d={delivery}
          close={() => setSending(false)}
        />
      )}
    </div>
  );
}
