"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Shown in the visitor's time zone. The server does not know it, so it renders UTC first. */
export function Time({ at, withDate }: { at: string; withDate: boolean }) {
  const isBrowser = useSyncExternalStore(subscribe, () => true, () => false);
  const text = new Intl.DateTimeFormat("en-GB", {
    ...(withDate ? { day: "numeric", month: "short" } : {}),
    hour: "2-digit",
    minute: "2-digit",
    timeZone: isBrowser ? undefined : "UTC",
  }).format(new Date(at));
  return (
    <time dateTime={at} className="figures">
      {text}
    </time>
  );
}
