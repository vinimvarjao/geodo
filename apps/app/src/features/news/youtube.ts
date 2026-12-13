/** Minimal typing for the parts of the YouTube IFrame Player API used here. */
export interface YTPlayer {
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

export interface YTPlayerEvent {
  data: number;
  target: YTPlayer;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      host?: string;
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: { onReady?: (e: YTPlayerEvent) => void; onStateChange?: (e: YTPlayerEvent) => void; onError?: (e: YTPlayerEvent) => void };
    },
  ) => YTPlayer;
  PlayerState: { PLAYING: 1; PAUSED: 2; ENDED: 0 };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const SCRIPT_SRC = "https://www.youtube.com/iframe_api";
let loading: Promise<YTNamespace> | null = null;

/** Loads the IFrame API once, only when a video screen asks for it. */
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  loading ??= new Promise<YTNamespace>((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error("YouTube API unavailable"));
    };
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("YouTube API failed to load"));
    };
    document.head.append(script);
  });
  return loading;
}

export const YT_PLAYING = 1;
