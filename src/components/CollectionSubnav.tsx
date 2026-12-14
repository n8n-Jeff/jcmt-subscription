import Link from "next/link";

const LINKS = [
  { href: "/app/collection/entries", label: "Daily Collection" },
  { href: "/app/collection", label: "Daily Collection Entry", exact: true },
  { href: "/app/collection/table", label: "Collection Table" },
] as const;

export function CollectionSubnav({ pathname }: { pathname: string }) {
  return (
    <nav className="collection-subnav" aria-label="Collection pages">
      {LINKS.map((link) => {
        const active =
          "exact" in link && link.exact
            ? pathname === link.href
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
