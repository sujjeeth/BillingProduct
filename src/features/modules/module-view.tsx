"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Construction } from "lucide-react";
import { navItems } from "@/config/navigation";
import { useStudents } from "@/components/providers";
import { Badge, Loading, State } from "@/components/ui/primitives";

const future: Record<string, string> = {
  vendors: "Vendor payments and invoice history",
  "cash-bank": "Bank reconciliation and internal transfers",
  "daily-closing": "Closing submission and correspondent approval",
  reports: "Report generation and PDF / Excel export",
  settings: "School configuration and identity settings",
};
export function ModuleView({ slug }: { slug: string }) {
  const { data = [], isPending, isError, error, refetch } = useStudents(),
    params = useSearchParams(),
    s = data.find((x) => x.id === params.get("student")),
    item = navItems.find((i) => i.slug === slug)!;
  return (
    <>
      <div className="page-head">
        <div>
          <h1>{item.label}</h1>
          <p>
            {s
              ? s.name +
                " · " +
                s.admission +
                " · Class " +
                s.grade +
                " – " +
                s.section
              : "Greenwood School · Financial workspace"}
          </p>
        </div>
        <Badge tone="blue">Demo preview</Badge>
      </div>
      {s && (
        <Link
          className="text-link back-link"
          href={"/students?student=" + s.id}
        >
          <ArrowLeft size={14} />
          Student details
        </Link>
      )}
      <section className="panel module-panel">
        <div className="module-info">
          <span className="icon-tile blue">
            <Construction size={18} />
          </span>
          <div>
            <h2>Workflow preview</h2>
            <p>
              {future[slug]} will be available when the backend workflow is
              connected.
            </p>
          </div>
        </div>
        {isPending ? (
          <Loading />
        ) : isError ? (
          <State
            title="Unable to load workspace records"
            error={error}
            retry={refetch}
          />
        ) : null}
      </section>
    </>
  );
}
