"use client";
import { useManagement } from "@/features/management/use-management";
import { ApprovalInfo } from "@/features/management/approval-info";
import Link from "next/link";
import { treasurySnapshot, subscribeTreasury } from "@/services/treasury-store";
import { useEffect, useState, useRef, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import {
  UserRoundPlus,
  UsersRound,
  UserCheck,
  Mail,
  ShieldOff,
  ShieldCheck,
  KeyRound,
} from "lucide-react";
import {
  Badge,
  Button,
  Loading,
  Modal,
  State,
  Stat,
} from "@/components/ui/primitives";
import { access, permitted, staffKey } from "@/services/staff-access";
import { schoolId } from "@/services/workspace";
import { descriptions, roles, stamp, type Member, type Role } from "./model";
import { Activity, Matrix, Status, useAccess, type Action } from "./shared";
import { InviteDrawer, StaffDialog } from "./dialogs";
import { Directory } from "./directory";
const tabs = ["Staff Members", "Roles & Permissions", "Security & Sessions"];
export function AccessQueue() {
  const data = useAccess();
  const requests = data.requests.filter(
    (r) => r.school === schoolId && r.status === "Pending",
  );
  return (
    <>
      {requests.map((r) => (
        <article className="request" key={r.id}>
          <Badge tone="amber">Pending authorization</Badge>
          <h3>
            {r.kind} · {r.setting ? r.proposal : access.member(r.target)?.name}
          </h3>
          <p>
            {r.reason} {r.role && " · " + r.role}{" "}
            {r.proposal && " · " + r.proposal}
          </p>
          <small>
            {r.id} · Requested by {access.member(r.by)?.name} ·{" "}
            {stamp(r.created)}
          </small>
          <ApprovalInfo reference={r.id} created={r.created} />
        </article>
      ))}
    </>
  );
}
export function Authorizer() {
  const data = useAccess();
  const closing = useSyncExternalStore(
    subscribeTreasury,
    treasurySnapshot,
    treasurySnapshot,
  ).requests.filter((r) =>
    ["Closing approval", "Reopening approval"].includes(r.kind),
  );
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Authorization requests</h1>
          <p>Registered correspondent · Greenwood School</p>
        </div>
        <Badge tone="amber">Demo workspace</Badge>
      </div>
      <div className="panel sa-block">
        <h2>Requests awaiting independent authorization</h2>
        {closing.map((r) => (
          <article className="request" key={r.id}>
            <Badge tone="amber">Pending authorization</Badge>
            <h3>{r.kind}</h3>
            <p>
              {r.date} · {r.id}
            </p>
            <Link
              className="text-link"
              href={
                "/daily-closing/simulator?date=" + r.date + "&request=" + r.id
              }
            >
              Review request
            </Link>
          </article>
        ))}
        <AccessQueue />
        {!closing.length &&
          !data.requests.some((r) => r.status === "Pending") && (
            <State title="No requests awaiting authorization" />
          )}
      </div>
    </>
  );
}
export function StaffAccessPage() {
  const contact = useManagement().contacts.Correspondent;
  const trigger = useRef<HTMLElement | null>(null);
  function restoreFocus() {
    requestAnimationFrame(
      () => trigger.current?.isConnected && trigger.current.focus(),
    );
  }
  const data = useAccess(),
    query = useQuery({
      queryKey: staffKey,
      queryFn: async () => {
        access.scoped(schoolId);
        return true;
      },
    }),
    [tab, setTab] = useState(tabs[0]),
    [status, setStatus] = useState(""),
    [inv, setInv] = useState(""),
    [invite, setInvite] = useState(false),
    [role, setRole] = useState<Role | null>(null),
    [detail, setDetail] = useState<{ id: string; action: Action } | null>(
      () => {
        const id =
          typeof window === "undefined"
            ? null
            : new URLSearchParams(window.location.search).get("member");
        return id ? { id, action: "View Staff" } : null;
      },
    );
  useEffect(() => {
    access.expire();
    const interval = setInterval(access.expire, 1000);
    return () => clearInterval(interval);
  }, []);
  if (!permitted("staff.view")) return <Authorizer />;
  if (query.isPending) return <Loading />;
  if (query.isError)
    return (
      <State
        title="Unable to retrieve security information"
        error={query.error}
        retry={query.refetch}
      />
    );
  const members = data.members.filter((m) => m.school === schoolId),
    correspondent = members.find((m) => m.id === "GW-U002")!,
    selected = members.find((m) => m.id === detail?.id),
    requests = data.requests.filter((r) => r.kind === "Contact change" && r.target === correspondent.id),
    open = (m: Member, a: Action) => setDetail({ id: m.id, action: a });
  const cards = [
    {
      label: "Registered Users",
      count: members.length,
      icon: UsersRound,
      tone: "blue",
      hint: "All retained memberships",
      status: "",
      inv: "",
    },
    {
      label: "Active Users",
      count: members.filter((m) => m.status === "Active").length,
      icon: UserCheck,
      tone: "green",
      hint: "Enabled school access",
      status: "Active",
      inv: "",
    },
    {
      label: "Pending Invitations",
      count: members.filter((m) => m.invite?.status === "Pending").length,
      icon: Mail,
      tone: "amber",
      hint: "Awaiting acceptance",
      status: "Invited",
      inv: "Pending",
    },
    {
      label: "Suspended Access",
      count: members.filter((m) => m.status === "Suspended").length,
      icon: ShieldOff,
      tone: "red",
      hint: "Sign-in restricted",
      status: "Suspended",
      inv: "",
    },
  ];
  return (
    <div
      className="sa-page"
      onFocusCapture={(e) => {
        if (
          e.currentTarget.contains(e.target) &&
          e.target instanceof HTMLElement
        )
          trigger.current = e.target;
      }}
    >
      <div className="page-head">
        <div>
          <h1>Staff &amp; Access</h1>
          <p>Manage authorized users, permissions and account security.</p>
        </div>
        {permitted("staff.manage") && (
          <Button variant="default" onClick={() => setInvite(true)}>
            <UserRoundPlus size={16} /> Invite Staff
          </Button>
        )}
      </div>
      <section className="sa-stats">
        {cards.map((c) => (
          <Stat
            key={c.label}
            {...c}
            value={String(c.count)}
            caption={c.hint}
            onClick={() => {
              setTab(tabs[0]);
              setStatus(c.status);
              setInv(c.inv);
            }}
          />
        ))}
      </section>
      <section className="panel sa-contact">
        <div className="sa-contact-head">
          <span className="icon-tile blue">
            <ShieldCheck size={21} />
          </span>
          <div>
            <small>Registered correspondent</small>
            <h2>{contact.name}</h2>
          </div>
          <Status value="Verified" />
        </div>
        <div>
          <small>Approval contact</small>
          <b>
            {contact.mobile} · {contact.email}
          </b>
        </div>
        <div>
          <small>Authorization method</small>
          <b>Registered mobile verification</b>
          <small>Verified {stamp(contact.verified)}</small>
        </div>
        {permitted("staff.manage") && (
          <Button onClick={() => open(correspondent, "Request Contact Change")}>
            Request Contact Change
          </Button>
        )}
        {requests.length > 0 && (
          <div className="sa-wide">
            <Status value={requests[0].status} /> {requests[0].proposal} ·{" "}
            {requests[0].destination?.applied
              ? "Verified replacement applied"
              : requests[0].status === "Approved"
              ? "New contact verification required"
              : "Contact change request"}{" "}
            · {requests[0].id}
          </div>
        )}
      </section>
      <section className="panel sa-panel">
        <div className="sa-tabs">
          {tabs.map((t) => (
            <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
              {t}
              {tab === t && (
                <motion.span
                  className="sa-indicator"
                  layoutId="staff-tab"
                  transition={{ duration: 0.19 }}
                />
              )}
            </button>
          ))}
        </div>
        <div hidden={tab !== tabs[0]} className="sa-fade">
          <div className="sa-section-head">
            <div>
              <h2>Staff directory</h2>
              <p>School memberships and invitations</p>
            </div>
            <Badge>Demo data</Badge>
          </div>
          <Directory
            members={members}
            status={status}
            setStatus={setStatus}
            inv={inv}
            setInv={setInv}
            open={open}
          />
        </div>
        {tab === tabs[1] && (
          <div className="sa-block sa-fade">
            <h2>Role directory</h2>
            <p>Proposed school-scoped templates · independent capabilities</p>
            <div className="sa-role-grid">
              {roles.map((r) => (
                <article key={r}>
                  <span className="icon-tile blue">
                    <KeyRound size={17} />
                  </span>
                  <h3>{r}</h3>
                  <p>{descriptions[r]}</p>
                  <small>
                    Greenwood School ·{" "}
                    {
                      members.filter(
                        (m) => m.role === r && m.status === "Active",
                      ).length
                    }{" "}
                    enabled
                  </small>
                  <Button onClick={() => setRole(r)}>View Permissions</Button>
                </article>
              ))}
            </div>
          </div>
        )}
        {tab === tabs[2] && (
          <div className="sa-block sa-fade">
            <h2>Security &amp; sessions</h2>
            <p>
              Invitation-only school access · simulated authentication metadata
            </p>
            <div className="sa-security">
              <section>
                <h3>Login security</h3>
                {members
                  .filter(
                    (m) =>
                      m.status === "Active" || m.mfa === "Enrollment Required",
                  )
                  .map((m) => (
                    <div className="sa-line" key={m.id}>
                      <button onClick={() => open(m, "View Sessions")}>
                        {m.name}
                      </button>
                      <Status value={m.mfa} />
                    </div>
                  ))}
                <p>
                  Login MFA and correspondent transaction approvals are verified
                  separately.
                </p>
              </section>
              <section>
                <h3>Authorized sessions</h3>
                {members
                  .filter((m) => data.sessions.some((s) => s.member === m.id))
                  .map((m) => (
                    <div className="sa-line" key={m.id}>
                      <span>
                        {m.name}
                        <small>
                          {
                            data.sessions.filter(
                              (s) => s.member === m.id && !s.revoked,
                            ).length
                          }{" "}
                          active demo sessions
                        </small>
                      </span>
                      <Button onClick={() => open(m, "View Sessions")}>
                        View Sessions
                      </Button>
                    </div>
                  ))}
              </section>
            </div>
            <h3>Recent sign-in events</h3>
            <Activity
              events={data.events.filter((e) =>
                e.label.toLowerCase().includes("sign-in"),
              )}
            />
          </div>
        )}
      </section>
      {invite && (
        <InviteDrawer
          close={() => {
            setInvite(false);
            restoreFocus();
          }}
        />
      )}{" "}
      {role && (
        <Modal
          title={role}
          description={descriptions[role]}
          kind="sa-sheet"
          onClose={() => {
            setRole(null);
            restoreFocus();
          }}
        >
          <div className="dialog-body">
            <Matrix role={role} />
          </div>
        </Modal>
      )}
      {detail && selected && (
        <StaffDialog
          key={detail.id + detail.action}
          m={selected}
          action={detail.action}
          close={() => {
            setDetail(null);
            restoreFocus();
          }}
          open={(a) => open(selected, a)}
        />
      )}
    </div>
  );
}
