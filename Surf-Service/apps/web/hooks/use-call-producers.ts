"use client";

// This hook is no longer needed with the WebRTC P2P implementation
// Remote streams are handled automatically by the useWebRTCClient hook
export const useCallProducers = () => {
  return { consumedProducers: new Set<string>() };
};
