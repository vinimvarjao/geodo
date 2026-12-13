import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.forjacorp.geodo",
  appName: "Geodo",
  webDir: "dist",
  plugins: {
    LocalNotifications: { smallIcon: "ic_stat_geodo", iconColor: "#0FA3A3" },
    SystemBars: { insetsHandling: "css", initialViewportFitValueHint: "cover" },
  },
};

export default config;
