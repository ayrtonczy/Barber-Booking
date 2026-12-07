import Link from "next/link";
import { logout } from "./auth-actions";

export function AdminHeader({
  shop,
  active,
}: {
  shop: { slug: string; name: string };
  active: "calendar" | "services";
}) {
  const base = `/${encodeURIComponent(shop.slug)}`;
  const tab = (key: typeof active, href: string, label: string) => (
    <Link
      href={href}
      aria-current={active === key ? "page" : undefined}
      className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors ${
        active === key ? "bg-zinc-900 text-white" : "text-zinc-600 hover:bg-zinc-200"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <header className="border-b border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <p className="font-semibold">{shop.name}</p>
        <nav className="flex gap-1" aria-label="Owner dashboard">
          {tab("calendar", `${base}/admin`, "Calendar")}
          {tab("services", `${base}/admin/services`, "Services")}
        </nav>
        <div className="ml-auto flex items-center gap-4 text-sm">
          <Link href={base} className="text-zinc-600 hover:text-zinc-900" target="_blank">
            Booking page ↗
          </Link>
          <form action={logout}>
            <input type="hidden" name="shopSlug" value={shop.slug} />
            <button type="submit" className="text-zinc-600 hover:text-zinc-900">
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
