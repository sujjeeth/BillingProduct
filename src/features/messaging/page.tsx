"use client";
import { personal } from "@/services/settings";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarDays,
  CheckCheck,
  CircleAlert,
  Clock3,
  MessageCircle,
  Radio,
  RefreshCw,
  ArrowRight,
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
import { Pager } from "@/features/ledger/table";
import { SendDialog } from "@/features/receipts/dialogs";
import { years, displayDate, type Year } from "@/lib/finance";
import { changes, subscribeReceipts } from "@/services/receipt-documents";
import {
  blank,
  tabs,
  getMessage,
  listMessages,
  messageKey,
  messageReceipt,
  messagingHealth,
  type Filters,
  type MessageQuery,
  type Period,
  type Message,
  type MessageTab,
} from "@/services/whatsapp-logs";
import {
  MessageTable,
  Toolbar,
  receiptUrl,
  profileUrl,
  type Action,
} from "./register";
import {
  ConnectionDialog,
  MessageDrawer,
  ReviewDialog,
  type Pane,
} from "./details";

export function WhatsAppLogsPage() {
  const { year } = useWorkspace(),
    params = useSearchParams();
  return (
    <Register
      key={year + params.toString()}
      year={year}
      student={params.get("student") ?? ""}
      receipt={params.get("ref") ?? ""}
    />
  );
}
type Picked = Pick<Message, "id" | "student" | "ref">;
function Register({
  year,
  student,
  receipt,
}: {
  year: Year;
  student: string;
  receipt: string;
}) {
  const { setYear } = useWorkspace(),
    router = useRouter(),
    context = !!(student || receipt),
    yearStart = Number(year.slice(0, 4));
  const [f, setF] = useState<Filters>({
    ...blank,
    student,
    ref: receipt,
    ...(context
      ? { from: yearStart + "-04-01", through: yearStart + 1 + "-03-31" }
      : {}),
  });
  const [period, periodChange] = useState<Period>(
      context ? "Custom Range" : "This Month",
    ),
    [tab, setTab] = useState<MessageTab>("All Messages"),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(0),
    [size, setSize] = useState(() => Number(personal().size)),
    [sort, setSort] = useState({ order: "at", descending: true }),
    [connection, showConnection] = useState(false),
    [selected, select] = useState<(Picked & { pane: Pane }) | null>(null),
    [dialog, setDialog] = useState<
      (Picked & { kind: "failure" | "recipient" | "retry" | "resend" }) | null
    >(null);
  const title = useRef<HTMLHeadingElement>(null),
    opener = useRef<HTMLElement | null>(null);
  const revision = useSyncExternalStore(subscribeReceipts, changes, () => 0);
  useEffect(() => {
    if (search === f.search) return;
    const timer = setTimeout(() => {
      setF((v) => ({ ...v, search }));
      setPage(0);
    }, 220);
    return () => clearTimeout(timer);
  }, [f.search, search]);
  const q: MessageQuery = { year, f, period, tab, page, size, ...sort };
  const query = useQuery({
      queryKey: [...messageKey(year), q, revision],
      queryFn: () => listMessages(q),
      placeholderData: keepPreviousData,
      staleTime: 0,
    }),
    data = query.data;
  const health = useQuery({
    queryKey: ["greenwood-demo", "messaging-health"],
    queryFn: messagingHealth,
  });
  function resolve(m: Picked | null) {
    if (!m) return null;
    try {
      return getMessage(year, m.id, m.student, m.ref);
    } catch {
      return null;
    }
  }
  const row = resolve(selected),
    modal = resolve(dialog);
  function choose(t: MessageTab) {
    setTab(t);
    setPage(0);
  }
  function clear() {
    setSearch("");
    setF({ ...blank });
    periodChange("This Month");
    choose("All Messages");
  }
  function update(k: keyof Filters, v: string) {
    setF((x) => ({ ...x, [k]: v }));
    setPage(0);
  }
  function periodSelect(p: Period) {
    periodChange(p);
    setF((x) => ({
      ...x,
      from: p === "Custom Range" ? (data?.from ?? "") : "",
      through: p === "Custom Range" ? (data?.through ?? "") : "",
    }));
    setPage(0);
  }
  function restore() {
    requestAnimationFrame(() => {
      const el = opener.current?.isConnected ? opener.current : null;
      (el && el !== document.body ? el : title.current)?.focus({
        preventScroll: true,
      });
    });
  }
  function act(a: Action, m: Message) {
    if (a === "receipt" || a === "profile") {
      router.push(a === "receipt" ? receiptUrl(m) : profileUrl(m));
      return;
    }
    if (!selected && !dialog)
      opener.current = (document.activeElement?.closest("[data-row]") ??
        document.querySelector(
          '[data-row="' + CSS.escape(m.id) + '"]',
        )) as HTMLElement | null;
    if (a === "Message" || a === "Details" || a === "Delivery Timeline") {
      select({ id: m.id, student: m.student, ref: m.ref, pane: a });
      setDialog(null);
    } else setDialog({ id: m.id, student: m.student, ref: m.ref, kind: a });
  }
  function review(t: MessageTab) {
    setSearch("");
    setF((x) => ({
      ...blank,
      student: x.student,
      ref: x.ref,
      from: x.from,
      through: x.through,
    }));
    choose(t);
    title.current?.focus();
    title.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }
  const stats = [
    ["All Messages", "Total Messages", MessageCircle, "blue"],
    ["Delivered", "Delivered / Read", CheckCheck, "green"],
    ["In Progress", "In Progress", Clock3, "amber"],
    ["Failed", "Failed Delivery", CircleAlert, "red"],
  ] as const;
  return (
    <div className="ledger-page msg-page">
      <div className="page-head">
        <div>
          <h1>WhatsApp Logs</h1>
          <p>Track receipt notifications and manage message delivery.</p>
        </div>
        <div className="actions msg-head-tools">
          <Button onClick={() => showConnection(true)}>
            <Radio size={16} />
            Messaging Connection{" "}
            <span className="msg-health">
              {health.data?.status ?? "Status Unknown"}
            </span>
          </Button>
          <button
            className="btn btn-outline"
            aria-label="Refresh messaging status"
            disabled={health.isFetching}
            onClick={async () => {
              const r = await health.refetch();
              if (r.isError) toast.error("Unable to check connection status.");
              else toast.info("Connection status checked · " + r.data?.status);
            }}
          >
            <RefreshCw size={15} />
          </button>
          <Select
            icon={CalendarDays}
            label="Academic year"
            value={year}
            onChange={(e) => {
              if (context) router.replace("/whatsapp-logs");
              setYear(e.target.value as Year);
            }}
          >
            {years.map((y) => (
              <option key={y} value={y}>
                AY {y}
              </option>
            ))}
          </Select>
        </div>
      </div>
      {health.data?.status === "Unavailable" && (
        <p className="receipt-notice" role="status">
          The messaging service is temporarily unavailable. Recorded payments
          remain unaffected.
        </p>
      )}
      {query.isError ? (
        <State
          title="Unable to retrieve message delivery records."
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <div className="msg-period">
            <CalendarDays size={14} />
            {data.from ? displayDate(data.from) : "Any start date"} –{" "}
            {data.through ? displayDate(data.through) : "Any end date"}
            <span>Demo records · IST</span>
          </div>
          <div className="ledger-stats receipt-stats msg-stats">
            {stats.map(([t, label, icon, tone]) => (
              <Stat
                key={label}
                label={label}
                value={String(data.stats[t])}
                icon={icon}
                tone={tone}
                onClick={() => review(t)}
              />
            ))}
          </div>
          <AnimatePresence initial={false}>
            {data.actionableFailures > 0 && (
              <motion.div
                className="msg-alert-wrap"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <div className="msg-alert">
                  <CircleAlert size={18} />
                  <b>
                    {data.actionableFailures}{" "}
                    {data.actionableFailures === 1
                      ? "message requires"
                      : "messages require"}{" "}
                    attention.
                  </b>
                  <button onClick={() => review("Failed")}>
                    Review Failed Messages <ArrowRight size={14} />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <section className="panel ledger-register receipt-register msg-register">
            <header className="ledger-register-title">
              <h2 ref={title} tabIndex={-1}>
                Message Delivery Register
              </h2>
              <p>View financial notifications and their delivery history.</p>
            </header>
            <div className="tabs ledger-tabs">
              {tabs.map((t) => (
                <button
                  key={t}
                  aria-pressed={t === tab}
                  onClick={() => choose(t)}
                >
                  {t}
                  <span>{data.counts[t]}</span>
                </button>
              ))}
            </div>
            <Toolbar
              f={f}
              search={search}
              setSearch={setSearch}
              update={update}
              clear={clear}
              period={period}
              setPeriod={periodSelect}
            />
            <MessageTable
              rows={data.rows}
              q={q}
              active={selected?.id ?? ""}
              sort={(k) => {
                setSort((v) => ({
                  order: k,
                  descending: k === v.order ? !v.descending : false,
                }));
                setPage(0);
              }}
              act={act}
              empty={
                !data.stats["All Messages"]
                  ? "No WhatsApp notifications have been recorded for this period."
                  : tab === "Failed" && !data.stats.Failed
                    ? "No failed messages require attention."
                    : "No messages match your current filters."
              }
            />
            <Pager
              page={data.page}
              size={size}
              count={data.count}
              selection={0}
              change={setPage}
              resize={(n) => {
                setSize(n);
                setPage(0);
              }}
            />
          </section>
        </>
      )}
      {selected &&
        (row ? (
          <MessageDrawer
            key={row.id + selected.pane}
            m={row}
            initial={selected.pane}
            close={() => {
              select(null);
              restore();
            }}
            act={act}
          />
        ) : (
          <State
            title="Message details could not be loaded."
            retry={() => select(null)}
          />
        ))}
      {dialog &&
        modal &&
        (dialog.kind === "retry" || dialog.kind === "resend" ? (
          <SendDialog
            key={modal.id + dialog.kind}
            d={messageReceipt(modal)}
            intent={dialog.kind}
            source="WhatsApp Logs"
            target={modal.id}
            close={() => {
              setDialog(null);
              if (!selected) restore();
            }}
          />
        ) : (
          <ReviewDialog
            m={modal}
            type={dialog.kind}
            close={() => {
              setDialog(null);
              if (!selected) restore();
            }}
            act={act}
          />
        ))}
      {connection && (
        <ConnectionDialog
          health={health.data}
          close={() => showConnection(false)}
        />
      )}
    </div>
  );
}
