"use client";
import { schoolConfig, subscribeSettings } from "@/config/settings";
import { applyPersonal } from "@/services/settings";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  LockKeyhole,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  WalletCards,
  X,
} from "lucide-react";
import {
  routeAllowed,
  permitted,
  access,
  actorId,
  sessionActive,
} from "@/services/staff-access";
import { Restricted, useAccess } from "@/features/access/shared";
import { LimitedWorkspace } from "@/features/access/limited";
import { Authorizer } from "@/features/access/page";
import { initials } from "@/lib/finance";
import { groups, navItems } from "@/config/navigation";
import { Button, Menu, Modal } from "@/components/ui/primitives";
import { ThemeToggle } from "@/components/theme";
import { requestDeparture } from "@/lib/navigation-guard";
import { SearchDialog } from "./search";
import { clearSchoolSession } from "@/lib/api";
import { auth } from "@/features/auth/service";
export function Shell({ children }: { children: ReactNode }) {
  useEffect(() => {
    applyPersonal();
  }, []);
  const path = usePathname(),
    slug = path.split("/")[1] || "dashboard",
    item = navItems.find((i) => i.slug === slug),
    router = useRouter(),
    client = useQueryClient();
  const [collapsed, setCollapsed] = useState(false),
    [mobile, setMobile] = useState(false),
    [reports, setReports] = useState(slug === "reports"),
    [dialog, setDialog] = useState(""),
    [seen, setSeen] = useState(false);
  useAccess();
  const school = useSyncExternalStore(
    subscribeSettings,
    schoolConfig,
    schoolConfig,
  ).profile.name;
  const actor = access.member(actorId),
    full = actor?.role === "Accountant";

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("gw-sidebar") === "compact");
    } catch {}
  }, []);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (document.querySelector('[role="dialog"]:not(.palette)')) return;
        if (sessionActive()) setDialog((d) => (d === "search" ? "" : "search"));
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  function toggle() {
    setCollapsed(!collapsed);
    try {
      localStorage.setItem("gw-sidebar", collapsed ? "expanded" : "compact");
    } catch {}
  }
  function nav(drawer = false) {
    return (
      <>
        <div className="brand">
          <span className="school-mark">
            <GraduationCap size={26} strokeWidth={1.8} />
          </span>
          <div className="brand-copy">
            <b>{school}</b>
            <span>Billing &amp; Accounts</span>
          </div>
          {drawer && (
            <button
              aria-label="Close navigation"
              onClick={() => setMobile(false)}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <nav aria-label="Workspace modules">
          {groups
            .filter((g) => g.items.some((i) => routeAllowed(i.slug)))
            .map((group) => (
              <div className="nav-group" key={group.label}>
                <div className="group-label">{group.label}</div>
                {group.items
                  .filter((i) => routeAllowed(i.slug))
                  .map((i) => (
                    <div key={i.slug}>
                      <div
                        className={
                          "nav-line " + (i.slug === slug ? "active" : "")
                        }
                      >
                        <Link
                          href={"/" + i.slug}
                          title={i.label}
                          aria-label={i.label}
                          aria-current={i.slug === slug ? "page" : undefined}
                          onClick={() => {
                            setMobile(false);
                            if (i.slug === "reports") setReports(true);
                          }}
                        >
                          <i.icon size={17} />
                          <span>{i.label}</span>
                        </Link>
                        {i.slug === "reports" && (
                          <button
                            aria-label="Toggle report submenu"
                            aria-expanded={reports}
                            onClick={() => setReports(!reports)}
                          >
                            <ChevronDown size={14} />
                          </button>
                        )}
                      </div>
                      {i.slug === "reports" && (
                        <div
                          className={
                            "report-submenu " + (reports ? "is-open" : "")
                          }
                          inert={!reports}
                          aria-hidden={!reports}
                        >
                          <div className="subnav">
                            {["Daily Report", "Monthly / Custom Report"].map(
                              (x, j) => (
                                <Link
                                  key={x}
                                  href={"/reports/" + (j ? "monthly" : "daily")}
                                  aria-current={
                                    path ===
                                    "/reports/" + (j ? "monthly" : "daily")
                                      ? "page"
                                      : undefined
                                  }
                                  onClick={() => setMobile(false)}
                                >
                                  {x}
                                </Link>
                              ),
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            ))}
        </nav>
        <div className="sidebar-foot">
          <LockKeyhole size={14} />
          <span>Secure school workspace</span>
          {!drawer && (
            <button
              onClick={toggle}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen size={16} />
              ) : (
                <PanelLeftClose size={16} />
              )}
            </button>
          )}
        </div>
      </>
    );
  }
  return (
    <div className={"shell " + (collapsed ? "compact" : "")}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <aside className="sidebar">{nav()}</aside>
      {mobile && (
        <Modal
          title="Workspace navigation"
          kind="mobile-nav"
          hideTitle
          onClose={() => setMobile(false)}
        >
          {nav(true)}
        </Modal>
      )}
      <div className="work-area">
        <header className="topbar">
          <button
            aria-label="Open navigation"
            className="mobile-toggle icon-btn"
            onClick={() => setMobile(true)}
          >
            <MenuIcon size={20} />
          </button>
          <div className="breadcrumb">
            <span>Workspace</span>
            <ChevronRight size={13} />
            <b>{item?.label || "Dashboard"}</b>
          </div>
          <div className="top-tools">
            <button
              className="global-search"
              disabled={!sessionActive()}
              aria-label="Search workspace... Ctrl K"
              aria-keyshortcuts="Control+K Meta+K"
              onClick={() => setDialog("search")}
            >
              <Search size={16} />
              <span>Search workspace...</span>
              <kbd>Ctrl K</kbd>
            </button>
            <ThemeToggle />
            <button
              className="bell icon-btn"
              disabled={!full || !sessionActive()}
              aria-label="Notifications"
              onClick={() => {
                setDialog("Notifications");
                setSeen(true);
              }}
            >
              <Bell size={19} />
              {!seen && <i />}
            </button>
            <Menu
              trigger={
                <span className="account">
                  <span className="sr-only">Account menu</span>
                  <span className="avatar">
                    {initials(actor?.name || "Guest")}
                  </span>
                  <span className="account-copy">
                    <b>{actor?.name || "Guest"}</b>
                    <small>{actor?.role || "Restricted"}</small>
                  </span>
                  <ChevronDown size={13} />
                </span>
              }
              items={[
                "My Profile",
                "Account Settings",
                "Security Settings",
                "Sign Out",
              ].map((label) => ({
                label,
                action: () =>
                  label === "Account Settings"
                    ? requestDeparture(() =>
                        router.push("/settings?section=preferences"),
                      )
                    : setDialog(label),
              }))}
            />
          </div>
        </header>
        <main id="main" className="main" key={path}>
          {path === "/daily-closing/simulator" &&
          permitted("closing.authorize") ? (
            children
          ) : !routeAllowed(slug) ? (
            <Restricted />
          ) : full ||
            slug === "settings" ||
            slug === "staff-access" ||
            slug === "collect-fees" ? (
            children
          ) : actor?.role === "Correspondent" ? (
            <Authorizer />
          ) : (
            <LimitedWorkspace slug={slug} />
          )}
        </main>
      </div>
      {dialog === "search" ? (
        <SearchDialog close={() => setDialog("")} />
      ) : (
        dialog && (
          <Modal title={dialog} onClose={() => setDialog("")}>
            <div className="dialog-body">
              {dialog === "Notifications" ? (
                <>
                  <div className="notice">
                    <WalletCards />
                    <div>
                      <b>October approval requests</b>
                      <p>
                        Review pending financial and school access requests.
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={() => {
                      requestDeparture(() =>
                        router.push("/dashboard?review=approvals"),
                      );
                      setDialog("");
                    }}
                  >
                    Review requests
                  </Button>
                </>
              ) : dialog === "Sign Out" ? (
                <>
                  <p>
                    End this demo session and clear the workspace query cache?
                  </p>
                  <Button
                    variant="default"
                    onClick={() => {
                      setDialog("");
                      requestDeparture(async () => {
                        await clearSchoolSession(client);
                        auth.signOut();
                        router.replace("/login");
                      });
                    }}
                  >
                    End demo session
                  </Button>
                </>
              ) : dialog === "Security Settings" ? (
                <>
                  <ShieldCheck />
                  <h3>Demo workspace access</h3>
                  <p>
                    Authentication and role management will be provided by the
                    connected school identity service.
                  </p>
                </>
              ) : (
                <>
                  <span className="avatar large">
                    {initials(actor?.name || "Guest")}
                  </span>
                  <h3>{actor?.name || "Guest"}</h3>
                  <p>
                    {actor?.role} · {school}
                  </p>
                  {dialog === "Account Settings" && (
                    <p>Account preferences are read-only in this demo.</p>
                  )}
                </>
              )}
            </div>
          </Modal>
        )
      )}
    </div>
  );
}
