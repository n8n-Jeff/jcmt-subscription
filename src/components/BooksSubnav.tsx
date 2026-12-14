import Link from "next/link";

const LINKS = [
  { href: "/app/accounting", label: "Chart", match: (pathname: string) => pathname === "/app/accounting" },
  { href: "/app/accounting/ledger", label: "Ledger" },
  { href: "/app/accounting/journal", label: "Journal" },
  { href: "/app/accounting/bills", label: "Bills" },
  { href: "/app/reports", label: "Reports" },
];

export function BooksSubnav({ pathname }: { pathname: string }) {
  return (
    <nav className="collection-subnav" aria-label="Accounting pages">
      {LINKS.map((link) => {
        const active = link.match
          ? link.match(pathname)
          : pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`collection-subnav-link${active ? " is-active" : ""}`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
