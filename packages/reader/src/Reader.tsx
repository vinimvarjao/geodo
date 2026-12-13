import { forwardRef } from "react";
import type { ReaderHandle, ReaderProps } from "./types";

/** Placeholder until the foliate-js/pdf.js implementation lands. */
export const Reader = forwardRef<ReaderHandle, ReaderProps>(function Reader() {
  return <div data-geodo-reader="stub" />;
});
