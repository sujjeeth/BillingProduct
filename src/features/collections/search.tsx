"use client";
import { useEffect, useState, type RefObject } from "react";
import { Search as SearchIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { classes, initials, money, type Year } from "@/lib/finance";
import { Badge, Select } from "@/components/ui/primitives";
import { searchStudents } from "@/services/collections";
import { schoolId } from "@/services/workspace";
export function StudentSearch({
  year,
  input,
  select,
}: {
  year: Year;
  input: RefObject<HTMLInputElement | null>;
  select: (id: string) => void;
}) {
  const [q, setQ] = useState(""),
    [term, setTerm] = useState(""),
    [grade, setGrade] = useState(""),
    [section, setSection] = useState(""),
    [open, setOpen] = useState(false),
    [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q.trim()), 180);
    return () => clearTimeout(timer);
  }, [q]);
  const query = useQuery({
      queryKey: [schoolId, "collect-search", year, term, grade, section],
      queryFn: () => searchStudents(year, term, grade, section),
      enabled: open,
      staleTime: 0,
    }),
    waiting = q.trim() !== term || query.isFetching,
    rows = waiting ? [] : (query.data ?? []),
    active = Math.min(index, rows.length - 1);
  function pick(id: string) {
    setOpen(false);
    setQ("");
    setTerm("");
    select(id);
  }
  return (
    <section
      className="panel collect-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <label htmlFor="collect-search-input">Find student</label>
      <div className="collect-search-controls">
        <div className="student-lookup">
          <div className="lookup-box">
            <SearchIcon size={18} />
            <input
              id="collect-search-input"
              ref={input}
              role="combobox"
              autoComplete="off"
              aria-expanded={open}
              aria-controls="collect-results"
              aria-autocomplete="list"
              aria-activedescendant={
                open && active >= 0 ? "collect-result-" + active : undefined
              }
              placeholder="Search by student name or admission number..."
              value={q}
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQ(e.target.value);
                setOpen(true);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  setOpen(true);
                  setIndex(
                    Math.max(
                      0,
                      Math.min(
                        rows.length - 1,
                        active + (e.key === "ArrowDown" ? 1 : -1),
                      ),
                    ),
                  );
                }
                if (e.key === "Enter" && open && rows[active]) {
                  e.preventDefault();
                  pick(rows[active].id);
                }
              }}
            />
          </div>
          {open && (
            <div
              className="lookup-results"
              id="collect-results"
              role="listbox"
              aria-label="Matching students"
            >
              {waiting ? (
                <p role="status">Searching students…</p>
              ) : query.isError ? (
                <div>
                  <p>Unable to search students.</p>
                  <button className="text-link" onClick={() => query.refetch()}>
                    Try again
                  </button>
                </div>
              ) : !rows.length ? (
                <p>No matching students.</p>
              ) : (
                rows.map((r, i) => (
                  <button
                    type="button"
                    key={r.id}
                    id={"collect-result-" + i}
                    role="option"
                    aria-selected={i === active}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseEnter={() => setIndex(i)}
                    onClick={() => pick(r.id)}
                  >
                    <span className="avatar">{initials(r.name)}</span>
                    <span className="result-name">
                      <b>{r.name}</b>
                      <small>
                        {r.admission} · {r.grade} – {r.section}
                      </small>
                    </span>
                    <Badge tone={r.enrollment === "Active" ? "green" : "gray"}>
                      {r.enrollment}
                    </Badge>
                    <b>{money(r.due)}</b>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
        <Select
          label="Search class"
          value={grade}
          onChange={(e) => {
            setGrade(e.target.value);
            setIndex(0);
            input.current?.focus();
          }}
        >
          <option value="">All classes</option>
          {classes.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
        <Select
          label="Search section"
          value={section}
          onChange={(e) => {
            setSection(e.target.value);
            setIndex(0);
            input.current?.focus();
          }}
        >
          <option value="">All sections</option>
          {["A", "B", "C"].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </Select>
      </div>
    </section>
  );
}
