"use client";

import { useEffect, useCallback } from "react";
import { useCallContext } from "@/contexts/call-context";
import { alertToast } from "@surf/ui/lib/alert-toast";
export const useCallAccess = () => {
  const {
    state,
    dispatch,
    webrtc,
    session,
  } = useCallContext();

  const user = session?.user;

  useEffect(() => {
    const fetchCreatorInfo = async () => {
      if (!state.callId) return;

      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${state.callId}/creator`,
          {
            credentials: "include",
          }
        );

        if (response.ok) {
          const data = await response.json();
          dispatch({ type: "SET_CREATOR_INFO", payload: data.creator });
        } else if (response.status === 404) {
          // Not a persisted call: treat as anonymous/open room
          dispatch({ type: "SET_CREATOR_INFO", payload: null });
          dispatch({ type: "SET_HAS_ACCESS", payload: true });
          dispatch({ type: "SET_CREATOR", payload: false });
        }
      } catch (error) {
        console.error("Error fetching creator info:", error);
      }
    };

    fetchCreatorInfo();
  }, [state.callId, dispatch]);

  useEffect(() => {
    if (state.joined || !state.callId) return;

    // Require authenticated user
    if (!user?.id) {
      dispatch({ type: "SET_HAS_ACCESS", payload: false });
      dispatch({ type: "SET_CREATOR", payload: false });
      dispatch({ type: "SET_ACCESS_LOADING", payload: false });
      return;
    }

    let isFirstCheck = true;

    const checkAccess = async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${state.callId}/check-access`,
          {
            credentials: "include",
          }
        );

        if (response.ok) {
          const data = await response.json();
          dispatch({ type: "SET_HAS_ACCESS", payload: data.hasAccess });
          dispatch({ type: "SET_CREATOR", payload: data.isCreator });
          dispatch({ type: "SET_LOCKED", payload: data.isLocked || false });
        } else if (response.status === 404) {
          // Call not in DB → anonymous/open room
          dispatch({ type: "SET_HAS_ACCESS", payload: true });
          dispatch({ type: "SET_CREATOR", payload: false });
        }
      } catch (error) {
        console.error("Error checking call access:", error);
      } finally {
        if (isFirstCheck) {
          dispatch({ type: "SET_ACCESS_LOADING", payload: false });
          isFirstCheck = false;
        }
      }
    };

    checkAccess();
    // Removed polling - access changes should be pushed via WebSocket
  }, [state.callId, user?.id, state.joined, dispatch]);

  const handleRequestAccess = useCallback(async () => {
    if (!state.callId) return;
    if (!user?.id) {
      alertToast.error("You must be logged in to request access.");
      return;
    }

    dispatch({ type: "SET_REQUESTING_ACCESS", payload: true });
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${state.callId}/request-join`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
        }
      );

      if (response.ok) {
        alertToast.success("Request sent! Please wait for the host to approve.");
      } else {
        const data = await response.json();
        alertToast.error(data.error || "Failed to send request");
      }
    } catch (error) {
      console.error("Error requesting access:", error);
      alertToast.error("Failed to send request");
    } finally {
      dispatch({ type: "SET_REQUESTING_ACCESS", payload: false });
    }
  }, [state.callId, user?.id, dispatch]);

  return {
    isCreator: state.isCreator,
    hasAccess: state.hasAccess,
    isAccessLoading: state.isAccessLoading,
    isRequestingAccess: state.isRequestingAccess,
    creatorInfo: state.creatorInfo,
    isLocked: state.isLocked,
    handleRequestAccess,
  };
};
