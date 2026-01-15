"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";

// Types
interface SignalingMessage {
  type: string;
  userId?: string;
  targetUserId?: string;
  roomId?: string;
  data?: unknown;
}

interface PeerConnection {
  connection: RTCPeerConnection;
  stream?: MediaStream;
}

interface UseWebRTCClientOptions {
  userId: string;
  roomId: string;
  autoConnect?: boolean;
}

// Security: Input validation
const validateId = (id: string): boolean => {
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id);
};

const sanitizeMessage = (msg: SignalingMessage): SignalingMessage | null => {
  if (!msg.type || typeof msg.type !== 'string') return null;
  if (msg.type.length > 50) return null;
  if (msg.userId && !validateId(msg.userId)) return null;
  if (msg.targetUserId && !validateId(msg.targetUserId)) return null;
  if (msg.roomId && !validateId(msg.roomId)) return null;
  return msg;
};

const MAX_MESSAGE_SIZE = 65536; // 64KB limit

// ICE servers config (constant, not recreated each render)
const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
  // Optimize for fast connection
  iceCandidatePoolSize: 2, // Reduced - faster initial connection
  bundlePolicy: "max-bundle", // Bundle all media for efficiency
  rtcpMuxPolicy: "require",
};

// Optimized video constraints - balance quality and performance
const HD_VIDEO_CONSTRAINTS = {
  width: { ideal: 1280, max: 1920 },
  height: { ideal: 720, max: 1080 },
  frameRate: { ideal: 30, max: 30 }, // Cap at 30fps for performance
  facingMode: "user",
};

// Optimized audio constraints - lower latency, less processing
const HQ_AUDIO_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  sampleRate: 48000,
  channelCount: 1, // Mono is sufficient for calls and uses less bandwidth
  latency: 0.02,
};

export function useWebRTCClient({
  userId,
  roomId,
  autoConnect = false,
}: UseWebRTCClientOptions) {
  // Security: Validate inputs
  const validUserId = validateId(userId) ? userId : "";
  const validRoomId = validateId(roomId) ? roomId : "";

  // State
  const [isConnected, setIsConnected] = useState(false);
  const [participants, setParticipants] = useState<string[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, MediaStream>>(new Map());
  const [isAudioEnabled, setIsAudioEnabled] = useState(true);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [networkQuality, setNetworkQuality] = useState<'excellent' | 'good' | 'fair' | 'poor'>('good');

  // Refs (no memory leaks from state/stream objects)
  const wsRef = useRef<WebSocket | null>(null);
  const peerConnectionsRef = useRef<Map<string, PeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const intentionalDisconnectRef = useRef(false);
  const mountedRef = useRef(true);
  const statsIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isNegotiatingRef = useRef(false);

  // Cleanup function to properly dispose peer connection
  const cleanupPeerConnection = useCallback((pc: RTCPeerConnection) => {
    try {
      // Remove all event handlers to prevent memory leaks
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.oniceconnectionstatechange = null;

      // Close the connection
      if (pc.signalingState !== 'closed') {
        pc.close();
      }
    } catch (error) {
      console.error("Error cleaning up peer connection:", error);
    }
  }, []);

  // Monitor network quality - simplified for performance
  const monitorNetworkQuality = useCallback(async () => {
    // Only check the server connection for SFU mode
    const serverPc = peerConnectionsRef.current.get("__server__");
    if (!serverPc) return;

    try {
      const stats = await serverPc.connection.getStats();
      let packetLoss = 0;
      let hasVideoStats = false;

      stats.forEach((report) => {
        if (report.type === 'inbound-rtp' && report.kind === 'video' && !hasVideoStats) {
          const packetsLost = report.packetsLost || 0;
          const packetsReceived = report.packetsReceived || 0;
          if (packetsReceived > 100) { // Only consider if we have enough samples
            packetLoss = (packetsLost / (packetsReceived + packetsLost)) * 100;
            hasVideoStats = true;
          }
        }
      });

      // Simple quality assessment without bitrate adaptation (reduces CPU)
      let quality: 'excellent' | 'good' | 'fair' | 'poor' = 'good';
      if (packetLoss > 10) {
        quality = 'poor';
      } else if (packetLoss > 5) {
        quality = 'fair';
      } else if (packetLoss > 2) {
        quality = 'good';
      } else {
        quality = 'excellent';
      }

      if (mountedRef.current) {
        setNetworkQuality(quality);
      }
    } catch (error) {
      // Silently ignore stats errors
    }
  }, []);

  // Send message with security checks
  const sendMessage = useCallback((message: SignalingMessage) => {
    const sanitized = sanitizeMessage(message);
    if (!sanitized) {
      console.error("Invalid message blocked:", message);
      return;
    }

    if (wsRef.current?.readyState === WebSocket.OPEN) {
      const payload = JSON.stringify(sanitized);
      if (payload.length > MAX_MESSAGE_SIZE) {
        console.error("Message too large, blocked");
        return;
      }
      wsRef.current.send(payload);
    }
  }, []);

  // Create peer connection
  const createPeerConnection = useCallback((targetUserId: string): RTCPeerConnection => {
    const pc = new RTCPeerConnection(ICE_CONFIG);

    // Add local tracks with bandwidth optimization and simulcast
    const localStream = localStreamRef.current;
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        const sender = pc.addTrack(track, localStream);

        // Apply optimized bandwidth constraints - single encoding for lower CPU
        if (track.kind === 'video') {
          const parameters = sender.getParameters();
          // Single encoding - no simulcast for lower CPU usage
          parameters.encodings = [{
            maxBitrate: 1500000, // 1.5 Mbps for 720p30 - good quality, low CPU
            scaleResolutionDownBy: 1,
            maxFramerate: 30,
          }];
          sender.setParameters(parameters).catch(console.error);
        } else if (track.kind === 'audio') {
          const parameters = sender.getParameters();
          if (!parameters.encodings) {
            parameters.encodings = [{}];
          }
          // Optimized audio: 128 kbps is plenty for voice
          if (parameters.encodings[0]) {
            parameters.encodings[0].maxBitrate = 128000;
          }
          sender.setParameters(parameters).catch(console.error);
        }
      });
    }

    // ICE candidate handler
    pc.onicecandidate = (event) => {
      if (event.candidate && mountedRef.current) {
        sendMessage({
          type: "ice_candidate",
          targetUserId,
          data: {
            candidate: event.candidate.candidate,
            sdpMid: event.candidate.sdpMid,
            sdpMLineIndex: event.candidate.sdpMLineIndex,
          },
        });
      }
    };

    // Track handler
    pc.ontrack = (event) => {
      if (mountedRef.current && event.streams && event.streams[0]) {
        const stream = event.streams[0];
        console.log(`[WebRTC] Received track from ${targetUserId}: ${event.track.kind}`);
        setRemoteStreams((prev) => new Map(prev).set(targetUserId, stream));
      }
    };

    // Connection state handler
    pc.onconnectionstatechange = () => {
      if (!mountedRef.current) return;

      console.log(`Peer ${targetUserId}: ${pc.connectionState}`);

      if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        // Auto-cleanup on failure
        const peerConn = peerConnectionsRef.current.get(targetUserId);
        if (peerConn) {
          cleanupPeerConnection(peerConn.connection);
          peerConnectionsRef.current.delete(targetUserId);
        }
        setRemoteStreams((prev) => {
          const next = new Map(prev);
          next.delete(targetUserId);
          return next;
        });
      }
    };

    peerConnectionsRef.current.set(targetUserId, { connection: pc });
    return pc;
  }, [validUserId, validRoomId, sendMessage, cleanupPeerConnection]);

  // Create offer
  const createOffer = useCallback(async (targetUserId: string) => {
    try {
      console.log(`[WebRTC] Creating offer for ${targetUserId}`);
      let pc = peerConnectionsRef.current.get(targetUserId)?.connection;
      if (!pc) {
        pc = createPeerConnection(targetUserId);
      }

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      console.log(`[WebRTC] Sending offer to ${targetUserId}`);
      sendMessage({
        type: "offer",
        targetUserId,
        data: { sdp: offer.sdp, type: offer.type },
      });
    } catch (error) {
      console.error("Error creating offer:", error);
    }
  }, [validUserId, validRoomId, sendMessage, createPeerConnection]);

  // Handle offer
  const handleOffer = useCallback(async (fromUserId: string, offer: RTCSessionDescriptionInit) => {
    try {
      console.log(`[WebRTC] Handling offer from ${fromUserId}`);
      let pc = peerConnectionsRef.current.get(fromUserId)?.connection;
      if (!pc) {
        pc = createPeerConnection(fromUserId);
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);

      console.log(`[WebRTC] Sending answer to ${fromUserId}`);
      sendMessage({
        type: "answer",
        targetUserId: fromUserId,
        data: { sdp: answer.sdp, type: answer.type },
      });
    } catch (error) {
      console.error("Error handling offer:", error);
    }
  }, [validUserId, validRoomId, sendMessage, createPeerConnection]);

  // Handle answer
  const handleAnswer = useCallback(async (fromUserId: string, answer: RTCSessionDescriptionInit) => {
    try {
      const pc = peerConnectionsRef.current.get(fromUserId)?.connection;
      if (pc && pc.signalingState !== 'stable') {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
      }
    } catch (error) {
      console.error("Error handling answer:", error);
    }
  }, []);

  // Handle ICE candidate
  const handleIceCandidate = useCallback(async (fromUserId: string, candidate: RTCIceCandidateInit) => {
    try {
      const pc = peerConnectionsRef.current.get(fromUserId)?.connection;
      if (pc && pc.remoteDescription) {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch (error) {
      console.error("Error handling ICE candidate:", error);
    }
  }, []);

  // Handle WebSocket messages
  const handleMessage = useCallback((event: MessageEvent) => {
    try {
      // Security: Check message size
      if (event.data.length > MAX_MESSAGE_SIZE) {
        console.error("Message too large, ignored");
        return;
      }

      const message: SignalingMessage = JSON.parse(event.data);
      const sanitized = sanitizeMessage(message);
      if (!sanitized) return;

      if (!mountedRef.current) return;

      switch (sanitized.type) {
        // Server sends room_info with existing participants when you join
        case "room_info": {
          // SFU model: room_info contains participants list from server
          // The server handles track forwarding, we just track who's in the room
          const data = message as { room_id?: string; participants?: Array<{ user_id: string; display_name?: string; has_audio?: boolean; has_video?: boolean }> };
          const participantIds = (data?.participants || [])
            .map(p => p.user_id)
            .filter(id => typeof id === 'string' && validateId(id) && id !== validUserId);
          console.log(`[WebRTC SFU] room_info: ${participantIds.length} existing participants:`, participantIds);
          setParticipants(participantIds);
          // No need to create offers - server handles track forwarding
          break;
        }

        // Server sends participant_joined when someone joins
        case "participant_joined": {
          // SFU model: just track the participant, server will forward their tracks
          const data = message as { user_id?: string; display_name?: string };
          const joinedId = data?.user_id;
          if (joinedId && joinedId !== validUserId && validateId(joinedId)) {
            console.log(`[WebRTC SFU] participant_joined: ${joinedId}`);
            setParticipants((prev) => prev.includes(joinedId) ? prev : [...prev, joinedId]);
            // No need to create offers - server handles track forwarding
          }
          break;
        }

        // Server sends participant_left when someone leaves
        case "participant_left": {
          const data = message as { user_id?: string };
          const leftId = data?.user_id;
          if (leftId && validateId(leftId)) {
            console.log(`[WebRTC SFU] participant_left: ${leftId}`);
            setParticipants((prev) => prev.filter((id) => id !== leftId));
            // Remove their remote stream
            setRemoteStreams((prev) => {
              const next = new Map(prev);
              next.delete(leftId);
              return next;
            });
          }
          break;
        }

        // Server sends track_added when a participant's track is available
        case "track_added": {
          const data = message as { user_id?: string; track_id?: string; track_type?: string };
          console.log(`[WebRTC SFU] track_added: user=${data?.user_id} track=${data?.track_id} type=${data?.track_type}`);
          // Tracks are received via ontrack handler, this is just informational
          break;
        }

        // Server sends track_removed when a participant's track is removed
        case "track_removed": {
          const data = message as { user_id?: string; track_id?: string };
          console.log(`[WebRTC SFU] track_removed: user=${data?.user_id} track=${data?.track_id}`);
          break;
        }

        // SFU: Server sends answer to our offer
        case "answer": {
          const data = message as { sdp?: string };
          if (data?.sdp) {
            console.log(`[WebRTC SFU] Received answer from server`);
            const serverPc = peerConnectionsRef.current.get("__server__");
            if (serverPc) {
              const pc = serverPc.connection;
              // Only set remote description if we're in the right state
              if (pc.signalingState === 'have-local-offer') {
                pc.setRemoteDescription(
                  new RTCSessionDescription({ type: "answer", sdp: data.sdp })
                ).then(() => {
                  console.log(`[WebRTC SFU] Set remote description from server answer`);
                  isNegotiatingRef.current = false; // Negotiation complete
                }).catch((error) => {
                  console.error("[WebRTC SFU] Error setting remote description:", error);
                  isNegotiatingRef.current = false; // Reset on error
                });
              } else {
                console.warn(`[WebRTC SFU] Ignoring answer - signaling state is ${pc.signalingState}, expected have-local-offer`);
                isNegotiatingRef.current = false;
              }
            }
          }
          break;
        }

        // SFU: Server sends renegotiation offer (when new tracks are added from other participants)
        case "renegotiate": {
          const data = message as { sdp?: string };
          if (data?.sdp) {
            console.log(`[WebRTC SFU] Received renegotiation offer from server`);
            const serverPc = peerConnectionsRef.current.get("__server__");
            if (serverPc) {
              const pc = serverPc.connection;

              // Handle renegotiation properly - wait for stable state if needed
              const handleRenegotiation = async () => {
                try {
                  // If we're in the middle of a negotiation, wait or rollback
                  if (pc.signalingState !== 'stable') {
                    console.log(`[WebRTC SFU] Signaling state is ${pc.signalingState}, rolling back...`);
                    // Rollback the local description if we're in "have-local-offer" state
                    if (pc.signalingState === 'have-local-offer') {
                      await pc.setLocalDescription({ type: 'rollback' });
                    }
                  }

                  // Set the remote description (offer from server)
                  await pc.setRemoteDescription(
                    new RTCSessionDescription({ type: "offer", sdp: data.sdp })
                  );
                  console.log(`[WebRTC SFU] Set remote description from renegotiation offer`);

                  // Create and send answer
                  const answer = await pc.createAnswer();
                  await pc.setLocalDescription(answer);
                  console.log(`[WebRTC SFU] Sending renegotiation answer`);

                  if (wsRef.current?.readyState === WebSocket.OPEN) {
                    wsRef.current.send(JSON.stringify({
                      type: "renegotiate_answer",
                      sdp: answer.sdp,
                    }));
                  }
                  isNegotiatingRef.current = false;
                } catch (error) {
                  console.error("[WebRTC SFU] Error handling renegotiation:", error);
                  isNegotiatingRef.current = false;
                }
              };

              handleRenegotiation();
            }
          }
          break;
        }

        // Server sends ICE candidate
        case "server_ice_candidate": {
          const data = message as { candidate?: string; sdpMid?: string; sdpMLineIndex?: number };
          if (data?.candidate) {
            const serverPc = peerConnectionsRef.current.get("__server__");
            if (serverPc && serverPc.connection.remoteDescription) {
              serverPc.connection.addIceCandidate(new RTCIceCandidate({
                candidate: data.candidate,
                sdpMid: data.sdpMid,
                sdpMLineIndex: data.sdpMLineIndex,
              })).catch((error) => {
                console.error("[WebRTC SFU] Error adding ICE candidate:", error);
              });
            }
          }
          break;
        }

        // Participant mute state changed
        case "participant_muted": {
          const data = message as { user_id?: string; track_type?: string; muted?: boolean };
          console.log(`[WebRTC SFU] participant_muted: user=${data?.user_id} ${data?.track_type} muted=${data?.muted}`);
          break;
        }

        case "pong": {
          // Keepalive response, ignore
          break;
        }

        case "error": {
          const data = message as { code?: string; message?: string };
          console.error(`[WebRTC SFU] Server error: ${data?.code} - ${data?.message}`);
          break;
        }

        default: {
          console.log(`[WebRTC SFU] Unhandled message type: ${sanitized.type}`, message);
        }
      }
    } catch (error) {
      console.error("Error handling message:", error);
    }
  }, [validUserId, createOffer, handleOffer, handleAnswer, handleIceCandidate, cleanupPeerConnection]);

  // Connect
  const connect = useCallback(() => {
    console.log("[WebRTC] connect() called with userId:", validUserId, "roomId:", validRoomId);

    if (!validUserId || !validRoomId) {
      console.warn("[WebRTC] Missing userId or roomId, cannot connect");
      return;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      console.log("[WebRTC] Already connected, skipping");
      return;
    }

    intentionalDisconnectRef.current = false;

    // Security: Use encodeURIComponent to prevent URL injection
    // Note: Rust media server expects snake_case query params (user_id, room_id)
    const wsUrl = `${process.env.NEXT_PUBLIC_MEDIA_WS_URL || "ws://localhost:9091/ws"}?user_id=${encodeURIComponent(validUserId)}&room_id=${encodeURIComponent(validRoomId)}`;
    console.log("[WebRTC] Connecting to:", wsUrl);

    try {
      const ws = new WebSocket(wsUrl);

      ws.onopen = async () => {
        if (!mountedRef.current) {
          ws.close();
          return;
        }
        console.log("WebSocket connected");
        setIsConnected(true);
        reconnectAttemptsRef.current = 0;
        
        // SFU Model: Create peer connection to the SERVER (not other participants)
        // The server will forward tracks between participants
        try {
          const pc = new RTCPeerConnection(ICE_CONFIG);
          
          // Store the server peer connection with a special key
          peerConnectionsRef.current.set("__server__", { connection: pc });
          
          // ICE candidate handler - send to server
          pc.onicecandidate = (event) => {
            if (event.candidate && mountedRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(JSON.stringify({
                type: "ice_candidate",
                candidate: event.candidate.candidate,
                sdpMid: event.candidate.sdpMid,
                sdpMLineIndex: event.candidate.sdpMLineIndex,
              }));
            }
          };
          
          // Track handler - receive tracks forwarded by the server from other participants
          pc.ontrack = (event) => {
            if (!mountedRef.current) return;

            const track = event.track;
            const streams = event.streams || [];
            const stream = streams[0];
            const streamId = stream?.id || '';
            const trackId = event.track.id;
            const transceiver = event.transceiver;

            console.log(`[WebRTC SFU] Received track from server:`, {
              kind: track.kind,
              trackId,
              streamId,
              streamCount: streams.length,
              allStreamIds: streams.map(s => s.id),
              transceiverMid: transceiver?.mid,
              trackEnabled: track.enabled,
              trackReadyState: track.readyState,
            });

            // Try to extract user ID from stream ID (format: stream_{user_id})
            // Or from track ID (format: {user_id}_{track_uuid})
            let userId = '';
            
            if (streamId.startsWith("stream_")) {
              userId = streamId.substring(7); // Remove "stream_" prefix
              console.log(`[WebRTC SFU] Extracted userId from streamId: ${userId}`);
            } else if (trackId.includes('_')) {
              // Track ID format: {user_id}_{track_uuid}
              userId = trackId.split('_')[0];
              console.log(`[WebRTC SFU] Extracted userId from trackId: ${userId}`);
            }

            if (!userId || userId.length < 5) {
              console.warn('[WebRTC SFU] Could not extract valid userId, track details:', {
                streamId,
                trackId,
                streams: streams.map(s => ({ id: s.id, tracks: s.getTracks().length })),
              });
              
              // Try to use the track anyway if we have a stream
              // This handles cases where the stream ID format is different
              if (stream && streams.length > 0) {
                // Use the stream ID as a fallback user ID (for debugging)
                userId = streamId || `unknown_${Date.now()}`;
                console.log(`[WebRTC SFU] Using fallback userId: ${userId}`);
              } else {
                return;
              }
            }

            setRemoteStreams((prev) => {
              const next = new Map(prev);
              const existingStream = next.get(userId);
              if (existingStream) {
                // Add track to existing stream if not already present
                const trackExists = existingStream.getTracks().some(t => t.id === track.id);
                if (!trackExists) {
                  existingStream.addTrack(track);
                  console.log(`[WebRTC SFU] Added ${track.kind} track to existing stream for ${userId}, total tracks: ${existingStream.getTracks().length}`);
                }
              } else {
                // Create a new MediaStream for this user
                const newStream = stream || new MediaStream([track]);
                next.set(userId, newStream);
                console.log(`[WebRTC SFU] Created new stream for ${userId} with ${track.kind} track`);
              }
              return next;
            });

            // Also add participant if not already in list
            setParticipants((prev) => {
              if (!prev.includes(userId) && userId !== validUserId && !userId.startsWith('unknown_')) {
                console.log(`[WebRTC SFU] Adding participant from track: ${userId}`);
                return [...prev, userId];
              }
              return prev;
            });
          };
          
          // Connection state handler
          pc.onconnectionstatechange = () => {
            if (!mountedRef.current) return;
            console.log(`[WebRTC SFU] Server connection state: ${pc.connectionState}`);
          };
          
          // Add local tracks if available
          const localStream = localStreamRef.current;
          let hasLocalAudio = false;
          let hasLocalVideo = false;

          if (localStream && localStream.getTracks().length > 0) {
            localStream.getTracks().forEach((track) => {
              pc.addTrack(track, localStream);
              if (track.kind === 'audio') hasLocalAudio = true;
              if (track.kind === 'video') hasLocalVideo = true;
            });
          }

          // Add recvonly transceivers if we don't have local tracks for that media type
          // This ensures we can receive tracks from the server
          if (!hasLocalAudio) {
            pc.addTransceiver('audio', { direction: 'recvonly' });
          }
          if (!hasLocalVideo) {
            pc.addTransceiver('video', { direction: 'recvonly' });
          }
          
          // Create and send offer to the server
          isNegotiatingRef.current = true;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          
          console.log("[WebRTC SFU] Sending offer to server");
          wsRef.current?.send(JSON.stringify({
            type: "offer",
            sdp: offer.sdp,
          }));
        } catch (error) {
          console.error("[WebRTC SFU] Error creating peer connection:", error);
        }

        // Start network quality monitoring every 10 seconds (reduced frequency for performance)
        if (statsIntervalRef.current) {
          clearInterval(statsIntervalRef.current);
        }
        statsIntervalRef.current = setInterval(() => {
          monitorNetworkQuality();
        }, 10000);
      };

      ws.onmessage = handleMessage;

      ws.onerror = () => {
        if (mountedRef.current) {
          console.error("WebSocket error");
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;

        setIsConnected(false);

        if (!intentionalDisconnectRef.current && reconnectAttemptsRef.current < 5) {
          const delay = Math.min(1000 * 2 ** reconnectAttemptsRef.current, 10000);
          reconnectTimeoutRef.current = setTimeout(() => {
            if (mountedRef.current) {
              reconnectAttemptsRef.current++;
              connect();
            }
          }, delay);
        }
      };

      wsRef.current = ws;
    } catch (error) {
      console.error("Error creating WebSocket:", error);
    }
  }, [validUserId, validRoomId, handleMessage, sendMessage]);

  // Disconnect
  const disconnect = useCallback(() => {
    intentionalDisconnectRef.current = true;

    // Clear reconnect timeout
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    // Clear stats monitoring
    if (statsIntervalRef.current) {
      clearInterval(statsIntervalRef.current);
      statsIntervalRef.current = null;
    }

    // Send leave message - server expects just the type
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      sendMessage({ type: "leave" });
    }

    // Close WebSocket
    if (wsRef.current) {
      wsRef.current.onclose = null; // Prevent reconnection
      wsRef.current.close();
      wsRef.current = null;
    }

    // Close peer connections
    peerConnectionsRef.current.forEach((pc) => cleanupPeerConnection(pc.connection));
    peerConnectionsRef.current.clear();

    // Stop media streams
    localStreamRef.current?.getTracks().forEach((track) => track.stop());
    localStreamRef.current = null;

    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    // Reset state
    reconnectAttemptsRef.current = 0;
    setIsConnected(false);
    setParticipants([]);
    setRemoteStreams(new Map());
    setIsScreenSharing(false);
  }, [validUserId, validRoomId, sendMessage, cleanupPeerConnection]);

  // Initialize media
  const initializeMedia = useCallback(async (
    audio = true,
    video = true,
    audioDeviceId?: string,
    videoDeviceId?: string
  ) => {
    try {
      // Check available devices first
      const devices = await navigator.mediaDevices.enumerateDevices();
      const hasAudioDevice = devices.some(device => device.kind === 'audioinput');
      const hasVideoDevice = devices.some(device => device.kind === 'videoinput');

      // Adjust requests based on available devices
      const requestAudio = audio && hasAudioDevice;
      const requestVideo = video && hasVideoDevice;

      if (!requestAudio && !requestVideo) {
        alertToast.error("No camera or microphone found");
        return null;
      }

      // Build constraints with specific device IDs if provided - HIGH QUALITY
      const audioConstraints: MediaTrackConstraints | boolean = requestAudio ? {
        deviceId: audioDeviceId ? { exact: audioDeviceId } : undefined,
        ...HQ_AUDIO_CONSTRAINTS,
      } : false;

      const videoConstraints: MediaTrackConstraints | boolean = requestVideo ? {
        deviceId: videoDeviceId ? { exact: videoDeviceId } : undefined,
        ...HD_VIDEO_CONSTRAINTS,
        facingMode: videoDeviceId ? undefined : "user",
      } : false;

      // Try to get media with graceful fallback
      let stream: MediaStream | null = null;

      try {
        // Try with both audio and video if requested
        stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: videoConstraints,
        });
      } catch (firstError) {
        console.warn("Failed to get both audio and video, trying individually:", firstError);

        // Try audio only
        if (requestAudio) {
          try {
            const audioStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                deviceId: audioDeviceId ? { exact: audioDeviceId } : undefined,
                ...HQ_AUDIO_CONSTRAINTS,
              },
            });
            stream = audioStream;
            alertToast.info("Camera not available, joined with audio only");
          } catch (audioError) {
            console.warn("Failed to get audio:", audioError);
          }
        }

        // Try video only if audio failed or wasn't requested
        if (!stream && requestVideo) {
          try {
            const videoStream = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: videoDeviceId ? { exact: videoDeviceId } : undefined,
                ...HD_VIDEO_CONSTRAINTS,
                facingMode: videoDeviceId ? undefined : "user",
              },
            });
            stream = videoStream;
            alertToast.info("Microphone not available, joined with video only");
          } catch (videoError) {
            console.warn("Failed to get video:", videoError);
          }
        }
      }

      if (!stream) {
        alertToast.error("Failed to access camera or microphone");
        return null;
      }

      localStreamRef.current = stream;

      // Update state based on actual tracks acquired
      const hasAudioTrack = stream.getAudioTracks().length > 0;
      const hasVideoTrack = stream.getVideoTracks().length > 0;
      setIsAudioEnabled(hasAudioTrack);
      setIsVideoEnabled(hasVideoTrack);

      // SFU Model: Add tracks to the server peer connection
      const serverPc = peerConnectionsRef.current.get("__server__");
      if (serverPc) {
        // Add new tracks to the server connection
        stream.getTracks().forEach((track) => {
          // Check if this track is already added
          const existingSenders = serverPc.connection.getSenders();
          const trackAlreadyAdded = existingSenders.some(sender => sender.track?.id === track.id);
          
          if (!trackAlreadyAdded) {
            serverPc.connection.addTrack(track, stream);
          }
        });

        // Renegotiate with the server after adding tracks (only if not already negotiating)
        if (wsRef.current?.readyState === WebSocket.OPEN && !isNegotiatingRef.current) {
          try {
            isNegotiatingRef.current = true;
            const offer = await serverPc.connection.createOffer();
            await serverPc.connection.setLocalDescription(offer);
            console.log("[WebRTC SFU] Sending renegotiation offer after adding tracks");
            wsRef.current.send(JSON.stringify({
              type: "offer",
              sdp: offer.sdp,
            }));
          } catch (error) {
            console.error("[WebRTC SFU] Error renegotiating after adding tracks:", error);
            isNegotiatingRef.current = false;
          }
        }
      }

      return stream;
    } catch (error) {
      console.error("Error initializing media:", error);
      alertToast.error("Failed to access camera/microphone");
      return null;
    }
  }, [validUserId, validRoomId, sendMessage]);

  // Toggle audio
  const toggleAudio = useCallback(async () => {
    const track = localStreamRef.current?.getAudioTracks()[0];

    if (track && track.readyState === 'live') {
      // Stop the track completely to release the microphone
      track.stop();

      // Remove from local stream
      if (localStreamRef.current) {
        localStreamRef.current.removeTrack(track);
      }

      // Remove from peer connections
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.connection.getSenders().find((s) => s.track === track);
        if (sender) {
          pc.connection.removeTrack(sender);
        }
      });

      setIsAudioEnabled(false);
      // Mute message to inform server (Rust server expects track_type, not trackType)
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: "mute",
          track_type: "audio",
          muted: true,
        }));
      }
    } else {
      // Try to acquire audio if not available
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({
          audio: HQ_AUDIO_CONSTRAINTS,
        });

        const audioTrack = audioStream.getAudioTracks()[0];
        if (!audioTrack) {
          alertToast.error("No audio track available");
          return;
        }

        // Add to local stream
        if (localStreamRef.current) {
          localStreamRef.current.addTrack(audioTrack);
        } else {
          localStreamRef.current = audioStream;
        }

        // Add to all peer connections - HIGH QUALITY AUDIO
        peerConnectionsRef.current.forEach((pc) => {
          const sender = pc.connection.addTrack(audioTrack, localStreamRef.current!);
          const parameters = sender.getParameters();
          if (!parameters.encodings || parameters.encodings.length === 0) {
            parameters.encodings = [{}];
          }
          if (parameters.encodings[0]) {
            parameters.encodings[0].maxBitrate = 256000;
          }
          sender.setParameters(parameters).catch(console.error);
        });

        setIsAudioEnabled(true);
        // Unmute message to inform server (Rust server expects track_type, not trackType)
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: "mute",
            track_type: "audio",
            muted: false,
          }));
        }
        alertToast.success("Microphone enabled");
      } catch (error) {
        console.error("Failed to enable audio:", error);
        alertToast.error("Microphone not available");
      }
    }
  }, [validUserId, validRoomId, sendMessage]);

  // Toggle video
  const toggleVideo = useCallback(async () => {
    const track = localStreamRef.current?.getVideoTracks()[0];

    if (track && track.readyState === 'live') {
      // Stop the track completely to release the camera (removes red indicator)
      track.stop();

      // Remove from local stream
      if (localStreamRef.current) {
        localStreamRef.current.removeTrack(track);
      }

      // Remove from peer connections
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.connection.getSenders().find((s) => s.track === track);
        if (sender) {
          pc.connection.removeTrack(sender);
        }
      });

      setIsVideoEnabled(false);
      // Mute video to inform server (Rust server expects track_type, not trackType)
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({
          type: "mute",
          track_type: "video",
          muted: true,
        }));
      }
    } else {
      // Try to acquire video if not available - HIGH QUALITY
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: HD_VIDEO_CONSTRAINTS,
        });

        const videoTrack = videoStream.getVideoTracks()[0];
        if (!videoTrack) {
          alertToast.error("No video track available");
          return;
        }

        // Add to local stream
        if (localStreamRef.current) {
          localStreamRef.current.addTrack(videoTrack);
        } else {
          localStreamRef.current = videoStream;
        }

        // Add to all peer connections with simulcast - HIGH QUALITY
        peerConnectionsRef.current.forEach((pc) => {
          const sender = pc.connection.addTrack(videoTrack, localStreamRef.current!);
          const parameters = sender.getParameters();

          // Enable simulcast: 3 quality layers - HIGH BITRATES
          parameters.encodings = [
            {
              rid: 'h',
              maxBitrate: 6000000,
              scaleResolutionDownBy: 1.0,
              maxFramerate: 60,
            },
            {
              rid: 'm',
              maxBitrate: 2500000,
              scaleResolutionDownBy: 2.0,
              maxFramerate: 30,
            },
            {
              rid: 'l',
              maxBitrate: 800000,
              scaleResolutionDownBy: 4.0,
              maxFramerate: 15,
            },
          ];

          sender.setParameters(parameters).catch((err) => {
            console.warn('Simulcast not supported, falling back:', err);
            // Get fresh parameters - can't reuse the modified one after setParameters fails
            const fallbackParams = sender.getParameters();
            // Only modify existing encodings, don't add new ones
            if (fallbackParams.encodings && fallbackParams.encodings.length > 0) {
              fallbackParams.encodings[0] = {
                ...fallbackParams.encodings[0],
                maxBitrate: 6000000,
                scaleResolutionDownBy: 1,
                maxFramerate: 60,
              };
              sender.setParameters(fallbackParams).catch(console.error);
            }
          });
        });

        setIsVideoEnabled(true);
        // Unmute video to inform server (Rust server expects track_type, not trackType)
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({
            type: "mute",
            track_type: "video",
            muted: false,
          }));
        }
        alertToast.success("Camera enabled");
      } catch (error) {
        console.error("Failed to enable video:", error);
        alertToast.error("Camera not available");
      }
    }
  }, [validUserId, validRoomId, sendMessage]);

  // Start screen share - HIGH QUALITY for crisp text
  const startScreenShare = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 2560, max: 3840 },
          height: { ideal: 1440, max: 2160 },
          frameRate: { ideal: 60, max: 60 },
        },
        audio: false,
      });
      screenStreamRef.current = stream;
      setIsScreenSharing(true);

      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) return;

      // Replace video track in all connections with higher bitrate for screen sharing
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.connection.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          sender.replaceTrack(videoTrack).then(() => {
            // Screen sharing needs higher bitrate for text clarity: 8 Mbps
            const parameters = sender.getParameters();
            if (!parameters.encodings || parameters.encodings.length === 0) {
              parameters.encodings = [{}];
            }
            if (parameters.encodings[0]) {
              parameters.encodings[0].maxBitrate = 8000000;
              parameters.encodings[0].scaleResolutionDownBy = 1;
              parameters.encodings[0].maxFramerate = 60;
            }
            sender.setParameters(parameters).catch(console.error);
          }).catch(console.error);
        }
      });

      videoTrack.onended = () => stopScreenShare();

      // Note: Screen share is handled via WebRTC track replacement, no special message needed
    } catch (error) {
      console.error("Error starting screen share:", error);
      alertToast.error("Failed to share screen");
    }
  }, [validUserId, validRoomId, sendMessage]);

  // Stop screen share
  const stopScreenShare = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((track) => track.stop());
    screenStreamRef.current = null;

    // Restore camera track
    const videoTrack = localStreamRef.current?.getVideoTracks()[0];
    if (videoTrack) {
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.connection.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          sender.replaceTrack(videoTrack).catch(console.error);
        }
      });
    }

    setIsScreenSharing(false);
    // Note: Screen share stop is handled via WebRTC track replacement
  }, [validUserId, validRoomId]);

  // Get available devices
  const getAvailableDevices = useCallback(async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return {
        audioInputs: devices.filter(d => d.kind === 'audioinput'),
        videoInputs: devices.filter(d => d.kind === 'videoinput'),
        audioOutputs: devices.filter(d => d.kind === 'audiooutput'),
      };
    } catch (error) {
      console.error("Error enumerating devices:", error);
      return { audioInputs: [], videoInputs: [], audioOutputs: [] };
    }
  }, []);

  // Switch audio input device - HIGH QUALITY
  const switchAudioDevice = useCallback(async (deviceId: string) => {
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: { exact: deviceId },
          ...HQ_AUDIO_CONSTRAINTS,
        },
      });

      const newAudioTrack = newStream.getAudioTracks()[0];
      if (!newAudioTrack) {
        alertToast.error("Failed to get audio track from device");
        return;
      }

      const oldAudioTrack = localStreamRef.current?.getAudioTracks()[0];

      // Replace track in all peer connections
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.connection.getSenders().find((s) => s.track?.kind === "audio");
        if (sender) {
          sender.replaceTrack(newAudioTrack).catch(console.error);
        }
      });

      // Replace in local stream
      if (localStreamRef.current && oldAudioTrack) {
        localStreamRef.current.removeTrack(oldAudioTrack);
        oldAudioTrack.stop();
        localStreamRef.current.addTrack(newAudioTrack);
      } else if (localStreamRef.current) {
        localStreamRef.current.addTrack(newAudioTrack);
      }

      setIsAudioEnabled(true);
      alertToast.success("Microphone switched");
    } catch (error) {
      console.error("Error switching audio device:", error);
      alertToast.error("Failed to switch microphone");
    }
  }, []);

  // Switch video input device - HIGH QUALITY
  const switchVideoDevice = useCallback(async (deviceId: string) => {
    try {
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          deviceId: { exact: deviceId },
          ...HD_VIDEO_CONSTRAINTS,
        },
      });

      const newVideoTrack = newStream.getVideoTracks()[0];
      if (!newVideoTrack) {
        alertToast.error("Failed to get video track from device");
        return;
      }

      const oldVideoTrack = localStreamRef.current?.getVideoTracks()[0];

      // Replace track in all peer connections with simulcast - HIGH QUALITY
      peerConnectionsRef.current.forEach((pc) => {
        const sender = pc.connection.getSenders().find((s) => s.track?.kind === "video");
        if (sender) {
          sender.replaceTrack(newVideoTrack).then(() => {
            const parameters = sender.getParameters();

            // Enable simulcast: 3 quality layers - HIGH BITRATES
            parameters.encodings = [
              {
                rid: 'h',
                maxBitrate: 6000000,
                scaleResolutionDownBy: 1.0,
                maxFramerate: 60,
              },
              {
                rid: 'm',
                maxBitrate: 2500000,
                scaleResolutionDownBy: 2.0,
                maxFramerate: 30,
              },
              {
                rid: 'l',
                maxBitrate: 800000,
                scaleResolutionDownBy: 4.0,
                maxFramerate: 15,
              },
            ];

            sender.setParameters(parameters).catch((err) => {
              console.warn('Simulcast not supported, falling back:', err);
              // Get fresh parameters - can't reuse modified one after failure
              const fallbackParams = sender.getParameters();
              if (fallbackParams.encodings && fallbackParams.encodings.length > 0) {
                fallbackParams.encodings[0] = {
                  ...fallbackParams.encodings[0],
                  maxBitrate: 6000000,
                  scaleResolutionDownBy: 1,
                  maxFramerate: 60,
                };
                sender.setParameters(fallbackParams).catch(console.error);
              }
            });
          }).catch(console.error);
        }
      });

      // Replace in local stream
      if (localStreamRef.current && oldVideoTrack) {
        localStreamRef.current.removeTrack(oldVideoTrack);
        oldVideoTrack.stop();
        localStreamRef.current.addTrack(newVideoTrack);
      } else if (localStreamRef.current) {
        localStreamRef.current.addTrack(newVideoTrack);
      }

      setIsVideoEnabled(true);
      alertToast.success("Camera switched");
    } catch (error) {
      console.error("Error switching video device:", error);
      alertToast.error("Failed to switch camera");
    }
  }, []);

  // Mount/unmount lifecycle
  useEffect(() => {
    mountedRef.current = true;

    if (autoConnect && validUserId && validRoomId) {
      connect();
    }

    return () => {
      mountedRef.current = false;
      disconnect();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Disconnect on invalid credentials
  useEffect(() => {
    if ((!validUserId || !validRoomId) && wsRef.current) {
      disconnect();
    }
  }, [validUserId, validRoomId, disconnect]);

  return {
    isConnected,
    participants,
    localStream: localStreamRef.current,
    remoteStreams,
    isAudioEnabled,
    isVideoEnabled,
    isScreenSharing,
    networkQuality,
    webSocket: wsRef.current,
    peerConnection: peerConnectionsRef.current.get("__server__")?.connection ?? null,
    connect,
    disconnect,
    initializeMedia,
    toggleAudio,
    toggleVideo,
    startScreenShare,
    stopScreenShare,
    getAvailableDevices,
    switchAudioDevice,
    switchVideoDevice,
  };
}
