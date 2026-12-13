import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";

export type BarSurface = "light" | "dark" | "sepia";

export const SURFACE_COLORS: Record<BarSurface, string> = {
  light: "#FBF7F0",
  dark: "#161B26",
  sepia: "#F1E4C8",
};

/** Matches the system bar icons and the browser theme color to the surface drawn behind them. */
export function applySystemBars(surface: BarSurface): void {
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", SURFACE_COLORS[surface]);
  if (!Capacitor.isNativePlatform()) return;
  // "Dark" means light icons for a dark surface; "Light" means dark icons for a light surface.
  const style = surface === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light;
  void SystemBars.setStyle({ style }).catch(() => undefined);
}
