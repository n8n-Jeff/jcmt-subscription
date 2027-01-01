"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { SessionUser } from "@/lib/auth";

function roleLabel(user: SessionUser): string {
  if (user.isSuperAdmin) return "SUPER_ADMIN";
  return user.membershipRole ?? user.role;
}

const COLLAPSE_KEY = "jcmt-sidebar-collapsed";

type NavChild = {
  href: string;
  label: string;
  match?: (pathname: string) => boolean;
};

type NavItem = {
  href: string;
  label: string;
  icon: ReactNode;
  match?: (pathname: string) => boolean;
  children?: NavChild[];
};

function IconHome() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconUsers() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="9" cy="8" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M3.5 19c.8-3 2.9-4.5 5.5-4.5s4.7 1.5 5.5 4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="17" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M16 14.5c2 .3 3.6 1.4 4.3 3.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconLoans() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="4"
        y="5"
        width="16"
        height="14"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M4 10h16M9 14h2.5M9 17h6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconCollection() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M7 7h10v3a5 5 0 0 1-10 0V7Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M9 4h6v3H9V4Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M8 15.5c0 1.5 1.8 2.5 4 2.5s4-1 4-2.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconBooks() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 5.5h6.5A2.5 2.5 0 0 1 14 8v11H7.5A2.5 2.5 0 0 0 5 21.5v-16Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M19 5.5h-6.5A2.5 2.5 0 0 0 10 8v11h6.5A2.5 2.5 0 0 1 19 21.5v-16Z"
        stroke="currentColor"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function IconCash() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="3.5"
        y="6"
        width="17"
        height="12"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <circle cx="12" cy="12" r="2.4" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M6.5 12h.01M17.5 12h.01"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconCharts() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 19V9M12 19V5M19 19v-7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconCalendar() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="4"
        y="5"
        width="16"
        height="15"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8 3.5v3M16 3.5v3M4 9.5h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconBilling() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="5"
        y="4"
        width="14"
        height="16"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M9 9h6M9 13h6M9 17h3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconSetup() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M12 3.5v2.2M12 18.3v2.2M4.9 6.6l1.6 1.6M17.5 15.8l1.6 1.6M3.5 12h2.2M18.3 12h2.2M4.9 17.4l1.6-1.6M17.5 8.2l1.6-1.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconPolicies() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M7 4.5h7.5L19 9v10.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-14a1 1 0 0 1 1-1Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 4.5V9H19M8.5 13h7M8.5 16.5h5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconAdmin() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3.5 19 7v4.5c0 4.4-2.9 7.5-7 9.5-4.1-2-7-5.1-7-9.5V7l7-3.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="m9.5 12 1.7 1.7 3.5-3.8"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconAccount() {
  return (
    <svg className="app-nav-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="9" r="3.4" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.5 19.2c1.2-3.1 3.5-4.6 6.5-4.6s5.3 1.5 6.5 4.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconSearch() {
  return (
    <svg className="app-topbar-search-icon" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="m16.2 16.2 3.3 3.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconMenu() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 7h16M4 12h16M4 17h16"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function filterPageTables(query: string) {
  const needle = query.trim().toLowerCase();
  document
    .querySelectorAll<HTMLTableRowElement>("main table tbody tr")
    .forEach((row) => {
      const text = (row.textContent || "").toLowerCase();
      row.style.display = !needle || text.includes(needle) ? "" : "none";
    });
}

function isActive(
  pathname: string,
  href: string,
  match?: (pathname: string) => boolean
) {
  if (match) return match(pathname);
  if (href === "/app") return pathname === "/app";
  if (href === "/admin") return pathname.startsWith("/admin");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  user,
  children,
}: {
  user: SessionUser;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const role = roleLabel(user);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [collectionOpen, setCollectionOpen] = useState(true);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* ignore */
    }
    setReady(true);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    const input = document.getElementById(
      "app-global-search"
    ) as HTMLInputElement | null;
    if (input) input.value = "";
    filterPageTables("");
  }, [pathname]);

  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [collapsed, ready]);

  const ops: NavItem[] = [
    {
      href: "/app",
      label: "Home",
      icon: <IconHome />,
      match: (p) => p === "/app",
    },
    { href: "/app/clients", label: "Clients", icon: <IconUsers /> },
    { href: "/app/loans", label: "Loans", icon: <IconLoans /> },
    { href: "/app/calendar", label: "Calendar", icon: <IconCalendar /> },
    {
      href: "/app/collection",
      label: "Collection",
      icon: <IconCollection />,
      match: (p) => p.startsWith("/app/collection"),
      children: [
        {
          href: "/app/collection/entries",
          label: "Daily Collection",
        },
        {
          href: "/app/collection",
          label: "Daily Collection Entry",
          match: (p) => p === "/app/collection" || p.startsWith("/app/collection/print"),
        },
        {
          href: "/app/collection/table",
          label: "Collection Table",
        },
      ],
    },
    { href: "/app/cash", label: "Cash", icon: <IconCash /> },
    {
      href: "/app/accounting",
      label: "Accounting",
      icon: <IconBooks />,
      match: (p) => p.startsWith("/app/accounting") || p.startsWith("/app/reports"),
      children: [
        {
          href: "/app/accounting",
          label: "Chart of accounts",
          match: (p) => p === "/app/accounting",
        },
        { href: "/app/accounting/ledger", label: "General ledger" },
        { href: "/app/accounting/journal", label: "Journal entry" },
        { href: "/app/accounting/bills", label: "Bills" },
        { href: "/app/reports", label: "Reports" },
      ],
    },
    { href: "/app/charts", label: "KPIs", icon: <IconCharts /> },
    { href: "/app/policies", label: "Policies", icon: <IconPolicies /> },
  ];

  const workspace: NavItem[] = [
    { href: "/app/billing", label: "Billing", icon: <IconBilling /> },
    { href: "/app/setup", label: "Setup", icon: <IconSetup /> },
    { href: "/app/account", label: "Account", icon: <IconAccount /> },
  ];

  if (user.isSuperAdmin) {
    workspace.push({ href: "/admin", label: "Admin", icon: <IconAdmin /> });
  }

  const shellClass = [
    "app-shell",
    collapsed ? "is-collapsed" : "",
    mobileOpen ? "is-mobile-open" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={shellClass}>
      <div
        className="app-sidebar-backdrop"
        onClick={() => setMobileOpen(false)}
        aria-hidden={!mobileOpen}
      />
      <aside className="app-sidebar" aria-label="Main navigation">
        <div className="app-sidebar-brand">
          <div className="app-sidebar-mark">LS</div>
          <div className="app-sidebar-titles">
            <strong>Lending Subscription</strong>
            <span>{user.organizationName ?? "Platform"}</span>
          </div>
        </div>

        <nav className="app-sidebar-nav">
          {user.organizationId ? (
            <>
          <div className="app-nav-group">Operations</div>
          {ops.map((item) => {
            const active = isActive(pathname, item.href, item.match);
            if (item.children?.length && !collapsed) {
              const open =
                item.href === "/app/collection"
                  ? collectionOpen || active
                  : true;
              return (
                <div key={item.href} className="app-nav-parent-block">
                  <button
                    type="button"
                    className={`app-nav-link app-nav-parent${
                      active ? " is-active" : ""
                    }`}
                    title={item.label}
                    aria-expanded={open}
                    onClick={() => {
                      if (item.href === "/app/collection") {
                        setCollectionOpen((v) => !v);
                      }
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    <span className="app-nav-chevron" aria-hidden>
                      {open ? "▾" : "▸"}
                    </span>
                  </button>
                  {open
                    ? item.children.map((child) => {
                        const childActive = isActive(
                          pathname,
                          child.href,
                          child.match
                        );
                        return (
                          <Link
                            key={child.href}
                            href={child.href}
                            className={`app-nav-link app-nav-child${
                              childActive ? " is-active" : ""
                            }`}
                            title={child.label}
                          >
                            <span>{child.label}</span>
                          </Link>
                        );
                      })
                    : null}
                </div>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`app-nav-link${active ? " is-active" : ""}`}
                title={item.label}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
            </>
          ) : (
            <p className="app-nav-note">
              Platform account. Sign out and use the workspace admin to open
              clients, loans, and collection.
            </p>
          )}

          <div className="app-nav-group">Workspace</div>
          {workspace
            .filter((item) =>
              user.organizationId
                ? true
                : item.href === "/admin" || item.href === "/app/account"
            )
            .map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`app-nav-link${
                isActive(pathname, item.href, item.match) ? " is-active" : ""
              }`}
              title={item.label}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ))}
        </nav>

        <div className="app-sidebar-footer">
          <button
            type="button"
            className="app-collapse-btn"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <span>{collapsed ? "Expand" : "Collapse"}</span>
            <span aria-hidden>{collapsed ? "»" : "«"}</span>
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="app-topbar">
          <button
            type="button"
            className="app-mobile-toggle"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Open menu"
          >
            <IconMenu />
          </button>

          <div className="app-topbar-search">
            <IconSearch />
            <input
              id="app-global-search"
              type="search"
              placeholder="Search this page…"
              aria-label="Search this page"
              onInput={(e) => filterPageTables(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  filterPageTables(e.currentTarget.value);
                }
              }}
            />
          </div>

          <div className="app-topbar-user">
            <span>
              <strong>{user.fullName}</strong> · {role}
            </span>
            <Link href="/app/account" className="btn btn-ghost">
              Account
            </Link>
            <form action="/api/auth/logout" method="post">
              <button type="submit" className="btn btn-ghost">
                Log out
              </button>
            </form>
          </div>
        </header>

        <main className="app-content">{children}</main>
      </div>
    </div>
  );
}
