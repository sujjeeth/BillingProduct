"use client";
import {
  ManagementContacts,
  ManagementNotifications,
} from "@/features/management/ui";
import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  School,
  GraduationCap,
  WalletCards,
  Landmark,
  Files,
  Bell,
  ShieldCheck,
  SlidersHorizontal,
  Search,
  ChevronRight,
  LockKeyhole,
} from "lucide-react";
import { permitted } from "@/services/staff-access";
import {
  schoolConfig,
  subscribeSettings,
  type Protected,
} from "@/config/settings";
import { ProfileSection } from "./profile";
import { Academic } from "./directories";
import {
  Finance,
  Accounts,
  Documents,
  Notifications,
  Policies,
  Preferences,
  Review,
} from "./controls";
import "@/app/fee-ledger/ledger.css";
import "@/app/employees/employees.css";
import "@/app/expenditure/expenses.css";
import "@/app/cash-bank/treasury.css";
import "./settings.css";
const sections = [
  {
    id: "profile",
    name: "School Profile",
    group: "School",
    icon: School,
    keywords: "identity address logo email contact signatory branding",
  },
  {
    id: "academic",
    name: "Academic Configuration",
    group: "School",
    icon: GraduationCap,
    keywords: "years classes sections enrollment activation transition",
  },
  {
    id: "finance",
    name: "Financial Configuration",
    group: "Finance",
    icon: WalletCards,
    keywords:
      "currency timezone category categories payments methods income deductions earnings",
  },
  {
    id: "accounts",
    name: "Cash & Bank Accounts",
    group: "Finance",
    icon: Landmark,
    keywords: "bank account cash counter balance deactivation",
  },
  {
    id: "documents",
    name: "Receipts & Documents",
    group: "Finance",
    icon: Files,
    keywords:
      "paper margins vouchers numbering prefix templates reports preview footer",
  },
  {
    id: "management-contacts",
    name: "Management Contacts",
    group: "Communication & security",
    icon: ShieldCheck,
    keywords: "principal correspondent verified recipient mobile email history",
  },
  {
    id: "notifications",
    name: "Notifications",
    group: "Communication & security",
    icon: Bell,
    keywords: "WhatsApp receipt SMS management email messages",
  },
  {
    id: "policies",
    name: "Approval Policies",
    group: "Communication & security",
    icon: ShieldCheck,
    keywords: "correspondent authorization contact approval requests security",
  },
  {
    id: "preferences",
    name: "My Preferences",
    group: "Personal",
    icon: SlidersHorizontal,
    keywords: "theme light dark system appearance date density rows motion",
  },
];
export function SettingsPage() {
  const params = useSearchParams(),
    s = useSyncExternalStore(subscribeSettings, schoolConfig, schoolConfig),
    admin = permitted("staff.manage"),
    id = params.get("section") || (admin ? "profile" : "preferences"),
    section = sections.find((x) => x.id === id),
    [q, search] = useState(""),
    [proposal, setProposal] = useState<Protected>();
  const shown = sections.filter(
    (x) =>
      (admin || x.id === "preferences") &&
      (x.name + " " + x.keywords)
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const review = (key: Protected["key"], value = "") =>
    setProposal({ key, value, version: s.version });
  return (
    <div className="settings-workspace">
      <div className="page-head">
        <div>
          <h1>Settings</h1>
          <p>Manage your school configuration and application preferences.</p>
        </div>
      </div>
      <div className="set-layout">
        <nav className="panel set-nav" aria-label="Settings sections">
          <label className="set-search">
            <Search size={16} />
            <input
              aria-label="Search settings"
              type="search"
              placeholder="Search settings…"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          {shown.map((x, i) => (
            <div key={x.id}>
              {shown[i - 1]?.group !== x.group && <h2>{x.group}</h2>}
              <Link
                href={"/settings?section=" + x.id}
                aria-current={x.id === id ? "page" : undefined}
                onClick={() => search("")}
              >
                <x.icon size={16} />
                {x.name}
                {x.id === id && <ChevronRight size={13} />}
              </Link>
            </div>
          ))}
          {!shown.length && <p>No matching settings.</p>}
        </nav>
        <div className="set-content" key={id}>
          <div className="set-heading">
            <div className="set-icon">
              {section && <section.icon size={22} />}
            </div>
            <div>
              <small>{section?.group}</small>
              <h2>{section?.name || "Section unavailable"}</h2>
            </div>
            <LockKeyhole size={15} aria-label="School-scoped settings" />
          </div>
          {!section ? (
            <Link href="/settings">Return to Settings</Link>
          ) : !admin && id !== "preferences" ? (
            <p>School configuration access is restricted.</p>
          ) : id === "profile" ? (
            <ProfileSection s={s} request={() => review("schoolName")} />
          ) : id === "academic" ? (
            <Academic s={s} review={(v) => review("year", v)} />
          ) : id === "finance" ? (
            <Finance s={s} review={() => review("financialYear")} />
          ) : id === "accounts" ? (
            <Accounts />
          ) : id === "documents" ? (
            <Documents s={s} review={() => review("prefix")} />
          ) : id === "management-contacts" ? (
            <ManagementContacts />
          ) : id === "notifications" ? (
            <>
              <Notifications s={s} />
              <ManagementNotifications />
            </>
          ) : id === "policies" ? (
            <Policies />
          ) : (
            <Preferences />
          )}
        </div>
      </div>
      {proposal && (
        <Review proposal={proposal} close={() => setProposal(undefined)} />
      )}
    </div>
  );
}
