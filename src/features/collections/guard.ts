"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { departureEvent } from "@/lib/navigation-guard";
interface TraverseEvent extends Event {
  navigationType: string;
  destination: { key: string; url: string };
}
interface BrowserNavigation extends EventTarget {
  traverseTo: (key: string) => unknown;
}
export function usePaymentGuard() {
  const editingUrl = useRef("");
  const dirty = useRef(false),
    busy = useRef(false),
    pending = useRef<(() => void) | null>(null),
    [asking, setAsking] = useState(false),
    router = useRouter();
  function attempt(action: () => void) {
    if (busy.current) return;
    if (!dirty.current) {
      action();
      return;
    }
    pending.current = action;
    setAsking(true);
  }
  function discard() {
    dirty.current = false;
    setAsking(false);
    const action = pending.current;
    pending.current = null;
    action?.();
  }
  function cancel() {
    pending.current = null;
    setAsking(false);
  }
  useEffect(() => {
    const nav = (window as Window & { navigation?: BrowserNavigation })
      .navigation;
    const protect = () => busy.current || dirty.current;
    function departure(e: Event) {
      if (protect()) {
        e.preventDefault();
        attempt((e as CustomEvent<() => void>).detail);
      }
    }
    function click(e: MouseEvent) {
      if (
        !protect() ||
        e.defaultPrevented ||
        e.button !== 0 ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const anchor = (e.target as Element)?.closest(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        !anchor ||
        anchor.target === "_blank" ||
        anchor.download ||
        anchor.origin !== location.origin ||
        anchor.href === location.href ||
        (anchor.hash && anchor.pathname === location.pathname)
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      attempt(() => router.push(anchor.pathname + anchor.search + anchor.hash));
    }
    function unload(e: BeforeUnloadEvent) {
      if (protect()) {
        e.preventDefault();
        e.returnValue = "";
      }
    }
    function traverse(event: Event) {
      const e = event as TraverseEvent;
      if (e.navigationType === "traverse" && e.cancelable && protect()) {
        e.preventDefault();
        attempt(() => nav?.traverseTo(e.destination.key));
      }
    }
    function fallback(e: PopStateEvent) {
      if (!protect()) return;
      const destination = location.href;
      e.stopImmediatePropagation();
      history.pushState(null, "", editingUrl.current || location.href);
      attempt(() => router.replace(destination));
    }
    window.addEventListener(departureEvent, departure);
    document.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    nav?.addEventListener("navigate", traverse);
    window.addEventListener("popstate", fallback, true);
    return () => {
      window.removeEventListener(departureEvent, departure);
      document.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", unload);
      nav?.removeEventListener("navigate", traverse);
      window.removeEventListener("popstate", fallback, true);
    };
  }, [router]);
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
    if (value) editingUrl.current = location.href;
  }, []);
  const setBusy = useCallback((value: boolean) => {
    busy.current = value;
  }, []);
  return { setDirty, setBusy, attempt, asking, discard, cancel };
}
export type PaymentGuard = ReturnType<typeof usePaymentGuard>;
