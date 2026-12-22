import { useEffect, useRef, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { onValue, ref } from "firebase/database";
import { db, isFirebaseConfigured, rtdb } from "../config/firebase";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

export function useRealtimeSync({ onIncidentsUpdate, onResourcesUpdate, onFullRefresh }) {
  const [connectionStatus, setConnectionStatus] = useState(
    navigator.onLine ? "Connected" : "Disconnected"
  );
  const [lastUpdate, setLastUpdate] = useState(() => new Date());
  const [networkError, setNetworkError] = useState("");
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const handleOnline = () => {
      setConnectionStatus("Connected");
      setNetworkError("");
      if (onFullRefresh) onFullRefresh();
    };
    const handleOffline = () => {
      setConnectionStatus("Disconnected");
      setNetworkError("Network disconnected. Real-time updates paused.");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const cleanups = [];

    // 1. Firebase Firestore onSnapshot for real-time incidents (when configured)
    if (isFirebaseConfigured && db) {
      try {
        const q = query(collection(db, "incidents"), orderBy("created_at", "desc"));
        const unsubIncidents = onSnapshot(
          q,
          (snapshot) => {
            if (!mountedRef.current) return;
            const docs = snapshot.docs.map((d) => d.data());
            if (onIncidentsUpdate && docs.length > 0) {
              onIncidentsUpdate(docs);
            }
            setConnectionStatus("Connected");
            setLastUpdate(new Date());
            setNetworkError("");
          },
          () => {
            if (!mountedRef.current) return;
            setConnectionStatus("Disconnected");
            setNetworkError("Firestore real-time listener disconnected.");
          }
        );
        cleanups.push(unsubIncidents);
      } catch {
        // Fallback to SSE below
      }
    }

    // 2. Firebase Realtime Database onValue for real-time resource coordinates (when configured)
    if (isFirebaseConfigured && rtdb) {
      try {
        const resourcesRef = ref(rtdb, "resources");
        const unsubRtdb = onValue(
          resourcesRef,
          (snapshot) => {
            if (!mountedRef.current) return;
            const val = snapshot.val();
            if (val && onResourcesUpdate) {
              const list = Object.entries(val).map(([resource_id, data]) => ({
                resource_id,
                ...data,
              }));
              onResourcesUpdate(list);
            }
            setConnectionStatus("Connected");
            setLastUpdate(new Date());
          },
          () => {
            if (!mountedRef.current) return;
            setConnectionStatus("Disconnected");
          }
        );
        cleanups.push(unsubRtdb);
      } catch {
        // Fallback to SSE below
      }
    }

    // 3. FastAPI SSE Stream (/api/stream/live) for real-time updates in local dev & hybrid mode
    const es = new EventSource(`${API_BASE_URL}/api/stream/live`);
    es.onopen = () => {
      if (!mountedRef.current) return;
      setConnectionStatus("Connected");
      setNetworkError("");
    };
    es.onmessage = (event) => {
      if (!mountedRef.current) return;
      try {
        const parsed = JSON.parse(event.data);
        if (parsed.type === "CONNECTED") {
          setConnectionStatus("Connected");
          return;
        }
        if (parsed.type === "HEARTBEAT") {
          setConnectionStatus("Connected");
          return;
        }
        setLastUpdate(new Date());
        if (onFullRefresh) {
          onFullRefresh();
        }
      } catch {
        // Ignore malformed heartbeat
      }
    };
    es.onerror = () => {
      if (!mountedRef.current) return;
      setConnectionStatus("Disconnected");
      setNetworkError("Live stream disconnected. Attempting to reconnect...");
    };
    cleanups.push(() => es.close());

    return () => {
      mountedRef.current = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      cleanups.forEach((fn) => {
        try {
          fn();
        } catch {
          // Ignore cleanup errors
        }
      });
    };
  }, [onIncidentsUpdate, onResourcesUpdate, onFullRefresh]);

  return { connectionStatus, lastUpdate, networkError };
}
