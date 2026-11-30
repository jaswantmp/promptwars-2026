import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, LogOut, Menu, Search } from "lucide-react";
import type { DemoRole } from "@/lib/types";
import { DEMO_ROLES } from "@/lib/types";
import { normaliseOfferId } from "@/lib/analysis";
import { relativeTime } from "@/lib/format";
import { nowIso, useDemo } from "@/state/DemoStore";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { recordLink } from "./ActivityTimeline";
import { selectClass } from "./Primitives";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { state, dispatch, authSession, authActions } = useDemo();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const isRegistered = authSession?.mode === "registered";

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    const nid = normaliseOfferId(term);
    const offers = state.offers
      .filter((o) =>
        [o.id, o.fields.offerId, o.fields.company, o.fields.candidate, o.fields.role].some((v) => v.toLowerCase().includes(term)) ||
        (nid.length > 2 && normaliseOfferId(o.fields.offerId).includes(nid)),
      )
      .map((o) => ({ key: o.id, title: `${o.fields.offerId} · ${o.fields.candidate}`, sub: `${o.id} · ${o.fields.company}`, to: `/offers/${o.id}` }));
    const reports = state.reports
      .filter((r) => [r.id, r.offerId, r.domain, r.description].some((v) => v.toLowerCase().includes(term)))
      .map((r) => ({ key: r.id, title: `${r.id} · ${r.status}`, sub: r.description, to: `/reviewer?case=${r.id}` }));
    return [...offers, ...reports].slice(0, 8);
  }, [q, state.offers, state.reports]);

  const unread = state.audit.filter((e) => e.at > state.notificationsSeenAt).length;
  const latest = [...state.audit].reverse().slice(0, 6);

  const changeRole = (role: DemoRole) => {
    void authActions.switchDemoRole(role);
    if (role === "Recipient Preview") navigate("/recipient-preview");
  };

  return (
    <header className="sticky top-8 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:px-6">
      <button type="button" className="rounded-md p-2 text-slate-700 hover:bg-slate-100 lg:hidden" aria-label="Open navigation" data-testid="mobile-menu-button" onClick={onMenu}>
        <Menu className="size-5" />
      </button>
      <div className="flex items-center gap-2 lg:hidden">
        <img
          src="/offer-guard-icon.png"
          alt="OfferGuard AI"
          className="size-7 rounded-md object-contain"
        />
        <span className="hidden font-heading text-sm font-bold text-slate-900 sm:inline">OfferGuard AI</span>
      </div>
      <div className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
        <input
          data-testid="global-search-input"
          aria-label="Search offer ID, candidate, company or report"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => window.setTimeout(() => setFocused(false), 150)}
          placeholder="Search offer ID, candidate, company or report"
          className="h-9 w-full rounded-md border border-slate-200 bg-slate-50 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 transition-[border-color,box-shadow] focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
        />
        {focused && q.trim().length >= 2 && (
          <div data-testid="global-search-results" className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg">
            {results.length === 0 ? (
              <p className="px-3 py-3 text-sm text-slate-500">No matching demo records.</p>
            ) : (
              results.map((r) => (
                <button
                  key={r.key}
                  type="button"
                  data-testid={`search-result-${r.key}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    navigate(r.to);
                    setQ("");
                    setFocused(false);
                  }}
                  className="block w-full border-b border-slate-100 px-3 py-2 text-left last:border-0 hover:bg-slate-50"
                >
                  <p className="truncate text-sm font-medium text-slate-900">{r.title}</p>
                  <p className="truncate text-xs text-slate-500">{r.sub}</p>
                </button>
              ))
            )}
          </div>
        )}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Popover
          open={notifOpen}
          onOpenChange={(o) => {
            setNotifOpen(o);
            if (!o && unread) dispatch({ type: "MARK_SEEN", at: nowIso() });
          }}
        >
          <PopoverTrigger data-testid="notifications-button" aria-label="Notifications" className="relative rounded-md p-2 text-slate-600 transition-colors hover:bg-slate-100">
            <Bell className="size-5" />
            {unread > 0 && (
              <span data-testid="notifications-count" className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-0" data-testid="notifications-panel">
            <div className="border-b border-slate-100 px-4 py-2.5">
              <p className="font-heading text-sm font-semibold text-slate-900">Recent activity</p>
              <p className="text-xs text-slate-500">Synthetic demo events</p>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {latest.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  className="block w-full border-b border-slate-100 px-4 py-2.5 text-left last:border-0 hover:bg-slate-50"
                  onClick={() => {
                    const to = recordLink(e.relatedRecord);
                    setNotifOpen(false);
                    dispatch({ type: "MARK_SEEN", at: nowIso() });
                    if (to) navigate(to);
                  }}
                >
                  <p className="text-sm font-medium text-slate-900">
                    {e.at > state.notificationsSeenAt && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-blue-600 align-middle" />}
                    {e.action}
                  </p>
                  <p className="line-clamp-2 text-xs text-slate-500">{e.description}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">{relativeTime(e.at)}</p>
                </button>
              ))}
            </div>
            <button type="button" className="w-full px-4 py-2 text-center text-xs font-semibold text-blue-700 hover:bg-slate-50" onClick={() => { setNotifOpen(false); navigate("/activity"); }} data-testid="notifications-view-all">
              View audit timeline
            </button>
          </PopoverContent>
        </Popover>
        {isRegistered ? (
          <div className="flex items-center gap-2">
            <span
              data-testid="registered-role-badge"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-900"
            >
              {authSession?.user?.role ?? state.role}
            </span>
            <Button
              size="sm"
              variant="outline"
              data-testid="topbar-entry-button"
              onClick={() => navigate("/login")}
            >
              Demo / Account
            </Button>
            <Button
              size="sm"
              variant="outline"
              data-testid="topbar-logout-button"
              onClick={() => {
                void authActions.logout().then(() => navigate("/login"));
              }}
            >
              <LogOut className="size-3.5" /> Sign out
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="hidden text-xs font-medium text-slate-500 md:inline">Demo view</span>
              <select data-testid="role-selector" aria-label="Demo role selector" value={state.role} onChange={(e) => changeRole(e.target.value as DemoRole)} className={`${selectClass} max-w-[150px] font-medium`}>
                {DEMO_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>
            <Button
              size="sm"
              variant="outline"
              data-testid="topbar-entry-button"
              onClick={() => navigate("/login")}
            >
              Login / Switch
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
