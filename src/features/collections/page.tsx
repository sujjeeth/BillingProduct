"use client";
import { useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarCheck2,
  Clock3,
  Search,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import {
  Badge,
  Button,
  Modal,
  Select,
  State,
} from "@/components/ui/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { useWorkspace } from "@/components/providers";
import { years, money, displayDate, type Year } from "@/lib/finance";
import {
  collectionKey,
  financialDay,
  readStudent,
  recentReceipts,
} from "@/services/collections";
import { CollectionWorkspace } from "./workspace";
import { StudentSearch } from "./search";
import { usePaymentGuard } from "./guard";
import { ReceiptPreview } from "./receipt";
import type { Receipt } from "./model";
export function CollectFeesPage() {
  const { year, setYear } = useWorkspace(),
    params = useSearchParams(),
    id = params.get("student") ?? "",
    day = financialDay(year),
    input = useRef<HTMLInputElement>(null),
    guard = usePaymentGuard(),
    [recent, setRecent] = useState(false),
    [preview, setPreview] = useState<Receipt | null>(null),
    [generation, reset] = useState(0);
  const query = useQuery({
    queryKey: collectionKey(year, id),
    queryFn: () => readStudent(year, id),
    enabled: !!id,
    staleTime: 0,
  });
  function change(id: string) {
    const url = new URL(location.href);
    if (id) url.searchParams.set("student", id);
    else url.searchParams.delete("student");
    window.history.replaceState(null, "", url.pathname + url.search);
    reset((n) => n + 1);
    if (!id) requestAnimationFrame(() => input.current?.focus());
  }
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Collect Fees</h1>
          <p>Record student payments and generate receipts.</p>
        </div>
        <div className="actions">
          <Badge tone={day.open ? "green" : "amber"}>
            <CalendarCheck2 size={13} />
            {day.open ? "Financial day open" : "Financial day closed"}
          </Badge>
          <Select
            label="Academic year"
            value={year}
            onChange={(e) => {
              const y = e.target.value as Year;
              guard.attempt(() => {
                change("");
                setYear(y);
              });
            }}
          >
            {years.map((y) => (
              <option value={y} key={y}>
                AY {y}
              </option>
            ))}
          </Select>
          <Button onClick={() => setRecent(true)}>
            <Clock3 size={15} />
            Recent collections
          </Button>
        </div>
      </div>
      {!day.open && (
        <div className="collection-warning">
          <TriangleAlert size={16} />
          This academic year is closed for collection.
          <Link href="/daily-closing" className="text-link">
            View daily operations
          </Link>
        </div>
      )}
      <StudentSearch
        key={year}
        year={year}
        input={input}
        select={(sid) => {
          if (sid !== id) guard.attempt(() => change(sid));
        }}
      />
      {!id ? (
        <section className="panel collection-empty">
          <span className="empty-search-icon">
            <Search size={25} />
          </span>
          <h2>Find a student to collect fees</h2>
          <p>
            Search using a student name or admission number to view outstanding
            fees and record a payment.
          </p>
          <Button onClick={() => input.current?.focus()}>
            Search students
          </Button>
        </section>
      ) : query.isPending ? (
        <div
          className="collection-loading"
          role="status"
          aria-label="Loading student financial information"
        >
          <Skeleton />
          <Skeleton />
        </div>
      ) : query.isError ? (
        <State
          title="Unable to load student finances"
          error={query.error}
          retry={() => query.refetch()}
        />
      ) : (
        <CollectionWorkspace
          key={year + id + generation}
          s={query.data}
          day={day}
          guard={guard}
          change={() => guard.attempt(() => change(""))}
          next={() => change("")}
        />
      )}
      <footer className="workspace-note">
        <ShieldCheck size={14} />
        Greenwood demo workspace
        <span>Financial date · {displayDate(day.date)}</span>
      </footer>
      {recent && (
        <Modal
          title="Recent collections"
          description={
            "Latest recorded payments and acknowledgements · AY " + year
          }
          onClose={() => setRecent(false)}
        >
          <div className="dialog-body">
            {recentReceipts(year).map((r) => (
              <button
                key={r.ref}
                className="recent-collection"
                onClick={() => setPreview(r)}
              >
                <span>
                  <b>{r.name}</b>
                  <small>
                    {r.ref} · {displayDate(r.date)}
                  </small>
                </span>
                <span>
                  <b>{money(r.amount)}</b>
                  <small>{r.currentStatus ?? r.status}</small>
                </span>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {preview && <ReceiptPreview r={preview} close={() => setPreview(null)} />}
      {guard.asking && (
        <Modal
          title="Discard unsaved payment?"
          description="The payment details you entered have not been recorded."
          onClose={guard.cancel}
        >
          <div className="dialog-body actions">
            <Button onClick={guard.cancel}>Continue editing</Button>
            <Button variant="default" onClick={guard.discard}>
              Discard payment
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
