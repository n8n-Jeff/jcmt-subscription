import Link from "next/link";

const LINKS = [
  { href: "/app/collection/entries", label: "Daily Collection" },
  {
    href: "/app/collection",
    label: "Entry",
    match: (pathname: string) =>
      pathname === "/app/collection" ||
      pathname.startsWith("/app/collection/print"),
  },
  { href: "/app/collection/table", label: "Table" },
] as const;

export function CollectionSubnav({ pathname }: { pathname: string }) {
  return (
    <nav className="collection-subnav" aria-label="Collection pages">
      {LINKS.map((link) => {
        const active =
          "match" in link && link.match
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
