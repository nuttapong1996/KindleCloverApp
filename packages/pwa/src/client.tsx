"use client";

import { useEffect, useSyncExternalStore } from "react";

function subscribeToConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function PwaSupport() {
  const online = useSyncExternalStore(subscribeToConnection, () => navigator.onLine, () => true);
  const serviceWorkerSupported = typeof navigator !== "undefined" && "serviceWorker" in navigator;

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !serviceWorkerSupported || !window.isSecureContext) return;
    void navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      console.warn("PWA service worker registration failed");
    });
  }, [serviceWorkerSupported]);

  if (online) return null;
  return (
    <div className="pwa-offline-banner" role="status">
      ออฟไลน์ — เชื่อมต่ออินเทอร์เน็ตเพื่อดูข้อมูลและทำรายการ
    </div>
  );
}
