"use client";

import { Accessibility, House, Landmark, MapPinned, Wallet } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { I18nProvider, useI18n } from "@/lib/i18n";
import { auth, trips, type Session } from "@/lib/services";
import { sahayataPath } from "@/lib/services/sahayata-gateway";
import { walletPath } from "@/lib/services/wallet-upi-gateway";
import { BottomNav } from "./BottomNav";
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
const bottomLinks = [
  ["/home", "nav.home", House],
  ["/dashboard/map-hub", "nav.map", MapPinned],
  ["/dashboard/discover", "nav.discover", Landmark],
  [sahayataPath, "sahayata.name", Accessibility],
  [walletPath, "nav.wallet", Wallet],
] as const;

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
    void (async () => {
      const current = await auth.getSession("rider");
      if (!active) return;
      if (!current) {
        const status = await auth.getSessionStatus("rider");
        if (active) router.replace(status === "expired" ? "/session-expired" : "/auth");
        return;
      }
      setSession(current);
      expiryTimer = window.setTimeout(() => router.replace("/session-expired"), Math.max(0, Date.parse(current.expiresAt) - Date.now()));
    })();
    return () => {
      active = false;
      window.clearTimeout(expiryTimer);
    };
  }, [router]);

  if (!session) return <Screen title={t("app.loading")}><p role="status">{t("app.loading")}</p></Screen>;
  return <RiderSession.Provider value={session}>{children}</RiderSession.Provider>;
}

function Shell({ children }: { children: ReactNode }) {
  const { t, setPreferences } = useI18n();
  const pathname = usePathname() ?? "/";
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [riderIdentity, setRiderIdentity] = useState<string>();
  const [staffIdentity, setStaffIdentity] = useState<string>();
  const [assistantOwner, setAssistantOwner] = useState<string>();
  const staff = pathname === "/home/executor" || pathname === "/admin" || pathname.startsWith("/admin/");
  const dashboard = pathname.startsWith("/dashboard/");
  const rider = !staff && (pathname === "/dashboard/discover" || riderRoutes.some((route) => pathname === route || pathname.startsWith(`${route}/`))
    || (!!riderIdentity && pathname === "/help"));
  const assistantKey = staff ? `staff:${staffIdentity ?? "public"}` : rider ? `rider:${riderIdentity ?? "public"}` : "public";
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
      setRiderIdentity(rider ? `${rider.id}:${rider.startedAt}` : undefined);
      setStaffIdentity(staff ? `${staff.id}:${staff.startedAt}` : undefined);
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
    <div className={`app-shell ${rider ? "with-nav" : ""} ${dashboard ? "dashboard-shell" : ""}`}>
      <a href="#main-content" className="button skip-link">{t("app.skip")}</a>
      <TopBar rider={rider} staff={staff} splash={pathname === "/"} onAssistant={openAssistant} />
      {children}
      {rider && <BottomNav label={t("nav.label")} aboveNav={pathname === sahayataPath ? <SahayataHelpBar /> : undefined}
        items={bottomLinks.map(([href, key, Icon]) => ({
        href, label: t(key), icon: <Icon size={20} />, highlight: href === sahayataPath,
        match: href === "/dashboard/map-hub" ? "/map" : undefined,
      }))} />}
      {pathname !== "/" && <SuryaAssistant key={assistantKey} pathname={pathname} floating={rider} open={assistantOwner === assistantKey}
        setOpen={(open) => setAssistantOwner(open ? assistantKey : undefined)} />}
      <UpdateToast />
    </div>
  </MapLocationProvider></InstallContext.Provider>;
}

export function AppShell({ children }: { children: ReactNode }) {
  return <I18nProvider><Shell>{children}</Shell></I18nProvider>;
}
