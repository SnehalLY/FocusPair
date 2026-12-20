"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookHeart,
  CheckSquare,
  Clock3,
  Ellipsis,
  Home,
  Leaf,
  Settings,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { CircleProvider, useCircle } from "./circle-provider";
import { createClient } from "@/lib/supabase/client";
import type { Circle } from "@/lib/types";

const links = [
  { href: "/app", label: "Today", icon: Home },
  { href: "/app/focus", label: "Focus", icon: Clock3 },
  { href: "/app/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/app/diary", label: "Diary", icon: BookHeart },
  { href: "/app/habits", label: "Habits", icon: Leaf },
  { href: "/app/circles", label: "Circles", icon: Users },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

const mobilePrimary = links.slice(0, 4);
const mobileMore = links.slice(4);

export function AppShell({
  circles,
  displayName,
  children,
}: {
  circles: Circle[];
  displayName: string;
  children: React.ReactNode;
}) {
  return (
    <CircleProvider circles={circles}>
      <Shell displayName={displayName}>{children}</Shell>
    </CircleProvider>
  );
}

function Shell({ displayName, children }: { displayName: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const { circles, circle, setCircleId } = useCircle();
  const [notices, setNotices] = useState<string[]>([]);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from("reminders")
      .select("title,remind_at")
      .eq("enabled", true)
      .lte("remind_at", new Date(Date.now() + 86400000).toISOString())
      .then(({ data }) =>
        setNotices(
          (data ?? []).map(
            (reminder) =>
              `${reminder.title} · ${new Date(reminder.remind_at).toLocaleString([], {
                dateStyle: "short",
                timeStyle: "short",
              })}`,
          ),
        ),
      );
  }, []);

  useEffect(() => setMoreOpen(false), [pathname]);

  return (
    <div className="app-frame">
      <aside className="sidebar">
        <Link className="brand" href="/app">
          <span className="brand-mark">✿</span><span>FocusPair</span>
        </Link>
        <nav className="side-nav">
          {links.map(({ href, label, icon: Icon }) => (
            <Link key={href} className={`side-link ${pathname === href ? "active" : ""}`} href={href}>
              <Icon size={19}/><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="side-foot"><strong>tiny steps count ✦</strong><p className="tiny">Keep the promise gentle.</p></div>
      </aside>

      <main className="app-main">
        <header className="app-topbar">
          <div><p className="eyebrow">Your cozy corner</p><strong>Hello, {displayName}</strong></div>
          <div className="row">
            <select className="input circle-select" aria-label="Current study circle" value={circle?.id ?? ""} onChange={(event) => setCircleId(event.target.value)}>
              {circles.length ? circles.map((item) => <option value={item.id} key={item.id}>{item.name}</option>) : <option value="">No circle yet</option>}
            </select>
            <div className="notice-panel">
              <button className="icon-btn" aria-label="Due reminders" aria-expanded={noticeOpen} onClick={() => setNoticeOpen(!noticeOpen)}>
                <Bell size={18}/>{notices.length > 0 && <span className="sr-only">{notices.length} reminders</span>}
              </button>
              {noticeOpen && <div className="notice-menu"><p className="eyebrow">Due soon</p>{notices.length ? notices.map((notice) => <p className="tiny" key={notice}>{notice}</p>) : <p className="muted tiny">No reminders due in the next day.</p>}</div>}
            </div>
          </div>
        </header>
        <div className="app-content">{children}</div>
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {mobilePrimary.map(({ href, label, icon: Icon }) => (
          <Link key={href} className={pathname === href ? "active" : ""} href={href}>
            <Icon size={18}/><span>{label}</span>
          </Link>
        ))}
        <div className="mobile-more-wrap">
          <button className={mobileMore.some((link) => link.href === pathname) ? "active" : ""} aria-expanded={moreOpen} aria-controls="mobile-more-menu" onClick={() => setMoreOpen(!moreOpen)}>
            <Ellipsis size={19}/><span>More</span>
          </button>
          {moreOpen && <div className="mobile-more-menu" id="mobile-more-menu">
            <p className="eyebrow">More places</p>
            {mobileMore.map(({ href, label, icon: Icon }) => (
              <Link key={href} className={pathname === href ? "active" : ""} href={href}>
                <Icon size={18}/><span>{label}</span>
              </Link>
            ))}
          </div>}
        </div>
      </nav>
    </div>
  );
}
