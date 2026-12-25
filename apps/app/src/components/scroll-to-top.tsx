import { useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router";

/** A new screen starts at the top; going back keeps the browser's own scroll restoration. */
export function ScrollToTop() {
  const { pathname } = useLocation();
  const type = useNavigationType();
  useLayoutEffect(() => {
    if (type !== "POP") window.scrollTo(0, 0);
  }, [pathname, type]);
  return null;
}
