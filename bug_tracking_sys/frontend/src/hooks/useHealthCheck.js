import { useCallback, useEffect, useRef, useState } from "react";

import { getHealth } from "../api/health.js";

/**
 * Check backend/database health and expose a simple state machine:
 *   loading   -> request in flight
 *   connected -> backend and database healthy
 *   degraded  -> backend reachable but database unavailable (HTTP 503 payload)
 *   error     -> backend unreachable, misconfigured, or unexpected response
 */
export function useHealthCheck() {
  const [state, setState] = useState({ status: "loading", data: null, error: null });
  const requestIdRef = useRef(0);

  const check = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;

    setState({ status: "loading", data: null, error: null });

    try {
      const data = await getHealth();

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (data?.status === "ok" && data?.database?.status === "ok") {
        setState({ status: "connected", data, error: null });
      } else {
        setState({
          status: "error",
          data: null,
          error: {
            code: "unexpected_response",
            message: "The backend returned an unexpected health-check response.",
          },
        });
      }
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      const healthPayload = error?.data;
      const isHealthFailure =
        healthPayload &&
        typeof healthPayload === "object" &&
        healthPayload.status === "error" &&
        healthPayload.database;

      if (isHealthFailure) {
        setState({
          status: "degraded",
          data: healthPayload,
          error: { code: error.code, message: error.message },
        });
      } else {
        setState({
          status: "error",
          data: null,
          error: {
            code: error?.code || "unknown_error",
            message: error?.message || "An unknown error occurred while contacting the backend.",
          },
        });
      }
    }
  }, []);

  useEffect(() => {
    check();
    return () => {
      requestIdRef.current += 1;
    };
  }, [check]);

  return { ...state, retry: check };
}
