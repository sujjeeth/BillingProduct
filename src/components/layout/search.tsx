"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, CornerDownLeft } from "lucide-react";
import { useStudents } from "@/components/providers";
import { employeeSnapshot } from "@/services/employees";
import { vendorSnapshot } from "@/services/vendor-store";
import { expenseSnapshot } from "@/services/expense-store";
import { routeAllowed } from "@/services/staff-access";
import { navItems } from "@/config/navigation";
import { Modal } from "@/components/ui/primitives";
import { requestDeparture } from "@/lib/navigation-guard";
export function SearchDialog({ close }: { close: () => void }) {
  const [q, setQ] = useState(""),
    [index, setIndex] = useState(0),
    router = useRouter(),
    { data = [] } = useStudents();
  const term = q.trim().toLowerCase();
  const result = (
    term
      ? [
          ...data.map((s) => ({
            group: "Students",
            label: s.name,
            note: s.admission,
            url: "/students?student=" + s.id,
          })),
          ...data.flatMap((s) =>
            s.payments.map((p) => ({
              group: "Receipts",
              label: p.ref,
              note: s.name,
              url:
                "/receipts?student=" +
                s.id +
                "&ref=" +
                encodeURIComponent(p.ref),
            })),
          ),
          ...vendorSnapshot().vendors.map((v) => ({
            group: "Vendors",
            label: v.name,
            note: v.id,
            url: "/vendors?vendor=" + v.id,
          })),
          ...vendorSnapshot().invoices.map((i) => ({
            group: "Supplier invoices",
            label: i.number,
            note: i.name + " · " + i.id,
            url: "/vendors?invoice=" + i.id,
          })),
          ...expenseSnapshot().rows.flatMap((e) => [
            {
              group: "Transactions",
              label: e.ref,
              note: [e.description, e.vendor].filter(Boolean).join(" · "),
              url: "/expenditure?ref=" + e.ref,
            },
          ]),
          ...employeeSnapshot().map((employee) => ({
            group: "Employees",
            label: employee.name,
            note: employee.id,
            url: "/employees?employee=" + encodeURIComponent(employee.id),
          })),
        ]
      : navItems.slice(0, 6).map((i) => ({
          group: "Quick navigation",
          label: i.label,
          note: "",
          url: "/" + i.slug,
        }))
  )
    .filter((r) => routeAllowed(r.url.split("/")[1].split("?")[0]))
    .filter((r) => (r.label + " " + r.note).toLowerCase().includes(term))
    .slice(0, 10);
  function go(i: number) {
    if (result[i]) {
      requestDeparture(() => router.push(result[i].url));
      close();
    }
  }
  return (
    <Modal title="Search workspace" hideTitle onClose={close} kind="palette">
      <div className="palette-search">
        <Search size={20} />
        <input
          autoFocus
          placeholder="Search students, receipts, transactions…"
          aria-label="Search demo records"
          role="combobox"
          aria-controls="search-results"
          aria-expanded
          aria-activedescendant={result[index] ? "result-" + index : undefined}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setIndex((n) =>
                Math.max(
                  0,
                  Math.min(
                    result.length - 1,
                    n + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            }
            if (e.key === "Enter") go(index);
          }}
        />
        <kbd>Esc</kbd>
      </div>
      <div id="search-results" role="listbox" className="result-list">
        {result.map((r, i) => (
          <div key={r.url + r.label}>
            {r.group !== result[i - 1]?.group && (
              <p className="group-label">{r.group}</p>
            )}
            <button
              role="option"
              id={"result-" + i}
              aria-selected={index === i}
              onMouseEnter={() => setIndex(i)}
              onClick={() => go(i)}
            >
              {r.label}
              <small>{r.note}</small>
            </button>
          </div>
        ))}
        {!result.length && <p>No matching demo records.</p>}
      </div>
      <div className="palette-foot">
        Greenwood demo workspace{" "}
        <span>
          <CornerDownLeft size={12} /> Open result
        </span>
      </div>
    </Modal>
  );
}
