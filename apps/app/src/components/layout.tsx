import { Outlet } from "react-router";
import { BottomNav } from "./bottom-nav";

export function Layout() {
  return (
    <div className="mx-auto min-h-dvh max-w-xl pb-28">
      <main className="p-5">
        <Outlet />
      </main>
      <BottomNav />
    </div>
  );
}
