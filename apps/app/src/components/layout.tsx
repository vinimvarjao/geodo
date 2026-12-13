import { Outlet } from "react-router";
import { BottomNav } from "./bottom-nav";
import { SideRail } from "./side-rail";
import { UpdateToast } from "./update-toast";

export function Layout() {
  return (
    <div className="min-h-dvh md:pl-24 lg:pl-60">
      <SideRail />
      <div className="mx-auto max-w-xl pb-28 md:max-w-3xl md:pb-10">
        <main className="p-5 md:px-8 md:py-10">
          <Outlet />
        </main>
      </div>
      <BottomNav />
      <UpdateToast />
    </div>
  );
}
