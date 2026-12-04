"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, Suspense, type ReactNode } from "react";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { auth, trips, type Session } from "@/lib/services";
import { sahayataPath } from "@/lib/services/sahayata-gateway";
import { walletPath } from "@/lib/services/wallet-upi-gateway";
import { FloatingQuickAccess } from "./navigation/FloatingQuickAccess";
import { LeftSidebar } from "./navigation/LeftSidebar";
import { Screen } from "./Screen";
import { TopBar } from "./TopBar";
import { SahayataHelpBar } from "./sahayata/SahayataHelpBar";
import { SuryaAssistant } from "./assistant/SuryaAssistant";
import { UpdateToast } from "./pwa/UpdateToast";
import { MapLocationProvider } from "./map-hub/MapLocation";
import { dmrvService } from "@/lib/services/dmrvService";

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const InstallContext = createContext<{ prompt: InstallPrompt | null; installed: boolean }>({ prompt: null, installed: false });
const RiderSession = createContext<Session | null>(null);
const riderRoutes = ["/home", "/map", "/dashboard/leaderboard", "/dashboard/map-hub", "/dashboard/ride-connect", sahayataPath, walletPath, "/scan", "/entry-recorded", "/exit", "/manual", "/trip-result", "/trips", "/rewards", "/redeem-result", "/notifications", "/settings", "/station-map", "/ending"];

export function useInstallPrompt() {
  return useContext(InstallContext);
}

export function useRiderSession() {
  const session = useContext(RiderSession);
  if (!session) throw new Error("RiderFrame is required");
  return session;
}

export function RiderFrame({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { t } = useI18n();
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    let active = true;
    let expiryTimer: number | undefined;
    let sequence = 0;
    async function refresh() {
      const check = ++sequence;
      const current = await auth.getSession("rider");
      if (!active || sequence !== check) return;
      if (!current) {
        setSession(null);
        window.clearTimeout(expiryTimer);
        const status = await auth.getSessionStatus("rider");
        if (active && sequence === check) router.replace(status === "expired" ? "/session-expired" : "/auth");
        return;
      }
      if (current.needsProfile) {
        setSession(null);
        window.clearTimeout(expiryTimer);
        router.replace("/onboarding");
        return;
      }
      setSession(current);
      window.clearTimeout(expiryTimer);
      expiryTimer = window.setTimeout(() => router.replace("/session-expired"), Math.max(0, Date.parse(current.expiresAt) - Date.now()));
    }
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("suryakranti:session-ended", refresh);
    return () => {
      active = false;
      window.clearTimeout(expiryTimer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("suryakranti:session-ended", refresh);
    };
  }, [router]);

  if (!session) return <Screen title={t("app.loading")}><p role="status">{t("app.loading")}</p></Screen>;
  return <RiderSession.Provider key={session.id} value={session}>{children}</RiderSession.Provider>;
}

function Shell({ children }: { children: ReactNode }) {
  const { t, setPreferences } = useI18n();
  const pathname = usePathname() ?? "/";
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [riderSession, setRiderSession] = useState<Session | null>(null);
  const [staffSession, setStaffSession] = useState<Session | null>(null);
  const [assistantOwner, setAssistantOwner] = useState<string>();
  const staff = pathname === "/home/executor" || pathname === "/admin" || pathname.startsWith("/admin/");
  const dashboard = pathname.startsWith("/dashboard/");
  const rider = !staff && (pathname === "/dashboard/discover" || riderRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))
    || (!!riderSession && pathname === "/help"));
  const session = staff ? staffSession : rider ? riderSession : null;
  const assistantKey = session ? `${session.role}:${session.id}:${session.startedAt}` : "public";
  const openAssistant = () => setAssistantOwner(assistantKey);

  useEffect(() => {
    if (pathname === "/" || pathname === "/auth" || pathname === "/sign-in" || pathname === "/session-expired") {
      setPreferences({ routingConsent: false });
    }
  }, [pathname, setPreferences]);

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const markInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    const standalone = window.matchMedia("(display-mode: standalone)");
    if (standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone) markInstalled();
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", markInstalled);

    async function sync() {
      const rider = await auth.getSession("rider");
      if (rider && navigator.onLine) {
        const result = await trips.syncQueue(rider.id);
        window.dispatchEvent(new CustomEvent("suryakanti:queue-sync", { detail: result }));
        await dmrvService.sync(rider.id);
        window.dispatchEvent(new Event("suryakranti:dmrv-sync"));
      }
    }
    window.addEventListener("online", sync);
    void sync();
    return () => {
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", markInstalled);
      window.removeEventListener("online", sync);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let check = 0;
    async function update() {
      const current = ++check;
      const [rider, staff] = await Promise.all([auth.getSession("rider"), auth.getSession("staff")]);
      if (!active || current !== check) return;
      setRiderSession(rider);
      setStaffSession(staff);
    }
    function ended() {
      setAssistantOwner(undefined);
      void update();
    }
    void update();
    window.addEventListener("storage", update);
    window.addEventListener("suryakranti:session-ended", ended);
    return () => {
      active = false;
      window.removeEventListener("storage", update);
      window.removeEventListener("suryakranti:session-ended", ended);
    };
  }, [pathname]);

  return <InstallContext.Provider value={{ prompt, installed }}><MapLocationProvider key={rider ? "rider" : "public"} active={rider}>
    <div className={`app-shell ${session ? "with-sidebar" : ""} ${dashboard ? "dashboard-shell" : ""}`}>
      <a href="#main-content" className="button skip-link">{t("app.skip")}</a>
      {session ? <Suspense fallback={<TopBar onAssistant={openAssistant} />}>
        <LeftSidebar key={session.id} pathname={pathname} session={session}
          otherSession={staff ? riderSession : staffSession} onAssistant={openAssistant} />
      </Suspense> : <TopBar splash={pathname === "/"} onAssistant={openAssistant} />}
      {children}
      {session && <div className="workspace-bottom-actions">
        <Suspense fallback={null}><FloatingQuickAccess key={`${session.id}:${pathname}`} pathname={pathname} /></Suspense>
        {riderSession && pathname === sahayataPath && <div className="workspace-emergency"><SahayataHelpBar /></div>}
      </div>}
      {pathname !== "/" && <SuryaAssistant key={assistantKey} open={assistantOwner === assistantKey}
        setOpen={(open) => setAssistantOwner(open ? assistantKey : undefined)} />}
      <UpdateToast />
    </div>
  </MapLocationProvider></InstallContext.Provider>;
}

export function AppShell({ children }: { children: ReactNode }) {
  return <I18nProvider><Shell>{children}</Shell></I18nProvider>;
}
