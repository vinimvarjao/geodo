import { Capacitor } from "@capacitor/core";
import { Outlet } from "react-router";
import { BottomNav } from "./bottom-nav";
import { SideRail } from "./side-rail";
import { UpdateToast } from "./update-toast";

export function Layout() {
  return (
    <div className="min-h-dvh md:pl-[calc(6rem+var(--inset-left))] lg:pl-[calc(15rem+var(--inset-left))]">
      <div aria-hidden="true" className="fixed inset-x-0 top-0 z-10 h-(--inset-top) bg-bg" />
      <SideRail />
      <div className="mx-auto max-w-xl pb-[calc(7.5rem+var(--inset-bottom))] md:max-w-3xl md:pb-10">
        <main className="pt-[calc(1.25rem+var(--inset-top))] pr-[calc(1.25rem+var(--inset-right))] pb-5 pl-[calc(1.25rem+var(--inset-left))] md:pt-[calc(2.5rem+var(--inset-top))] md:pr-[calc(2rem+var(--inset-right))] md:pb-10 md:pl-8">
          <Outlet />
        </main>
      </div>
      <BottomNav />
      {/* Native builds update through the APK; the service worker (and its toast) is web-only. */}
      {!Capacitor.isNativePlatform() && <UpdateToast />}
    </div>
  );
}
