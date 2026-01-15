"use client";

import { useWebRTCClient } from "@/hooks/useWebRTCClient";
import { useSession } from "@/components/providers/session";
import {
  useReducer,
  type ReactNode,
  type Dispatch as ReactDispatch,
  useMemo,
} from "react";
import {
  createContext,
  useContextSelector,
  useContext as useSelectorBaseContext,
} from "use-context-selector";

// Types
interface WaitingUser {
  id: string;
  requesterId: string;
  requesterName: string;
  requesterEmail: string;
  requesterImage?: string;
  createdAt: Date;
}

// AI Transcription state
interface AITranscriptionState {
  enabled: boolean; // User opted in before joining
  isActive: boolean; // Currently recording audio
  isPaused: boolean; // Temporarily paused
  startedAt: number | null; // Timestamp when recording started
}

interface CallState {
  callId: string | null;
  joined: boolean;
  isCreator: boolean;
  hasAccess: boolean;
  isAccessLoading: boolean;
  isRequestingAccess: boolean;
  creatorInfo: {
    creatorId: string;
    creatorName: string;
    creatorEmail: string;
  } | null;
  videoDevices: readonly MediaDeviceInfo[];
  audioDevices: readonly MediaDeviceInfo[];
  selectedVideo: string | undefined;
  selectedAudio: string | undefined;
  previewStream: MediaStream | null;
  screenStream: MediaStream | null;
  isScreenSharing: boolean;
  isLocalMicOn: boolean;
  isLocalCameraOn: boolean;
  isChatOpen: boolean;
  isParticipantsSidebarOpen: boolean;
  remoteAudios: readonly {
    id: string;
    stream: MediaStream;
    peerId?: string;
    displayName?: string;
  }[];
  myProducerIds: readonly string[];
  unreadChatCount: number;
  isRecording: boolean;
  recordingStartedAt: Date | null;
  waitingRoomEnabled: boolean;
  waitingUsers: readonly WaitingUser[];
  isLocked: boolean;
  accessType: "open" | "request";
  // AI Transcription
  aiTranscription: AITranscriptionState;
}

type CallAction =
  | { type: "SET_CALL_ID"; payload: string }
  | { type: "SET_JOINED"; payload: boolean }
  | { type: "SET_CREATOR"; payload: boolean }
  | { type: "SET_HAS_ACCESS"; payload: boolean }
  | { type: "SET_ACCESS_LOADING"; payload: boolean }
  | { type: "SET_REQUESTING_ACCESS"; payload: boolean }
  | { type: "SET_CREATOR_INFO"; payload: CallState["creatorInfo"] }
  | { type: "SET_VIDEO_DEVICES"; payload: MediaDeviceInfo[] }
  | { type: "SET_AUDIO_DEVICES"; payload: MediaDeviceInfo[] }
  | { type: "SET_SELECTED_VIDEO"; payload: string | undefined }
  | { type: "SET_SELECTED_AUDIO"; payload: string | undefined }
  | { type: "SET_PREVIEW_STREAM"; payload: MediaStream | null }
  | { type: "SET_SCREEN_STREAM"; payload: MediaStream | null }
  | { type: "SET_SCREEN_SHARING"; payload: boolean }
  | { type: "SET_LOCAL_MIC_ON"; payload: boolean }
  | { type: "SET_LOCAL_CAMERA_ON"; payload: boolean }
  | { type: "SET_CHAT_OPEN"; payload: boolean }
  | { type: "SET_PARTICIPANTS_SIDEBAR_OPEN"; payload: boolean }
  | { type: "SET_REMOTE_AUDIOS"; payload: CallState["remoteAudios"] }
  | { type: "SET_MY_PRODUCER_IDS"; payload: string[] }
  | { type: "INCREMENT_UNREAD_CHAT" }
  | { type: "RESET_UNREAD_CHAT" }
  | { type: "RESET_CALL_STATE" }
  | { type: "SET_RECORDING"; payload: boolean }
  | { type: "SET_RECORDING_STARTED_AT"; payload: Date | null }
  | { type: "SET_WAITING_ROOM_ENABLED"; payload: boolean }
  | { type: "SET_WAITING_USERS"; payload: WaitingUser[] }
  | { type: "ADD_WAITING_USER"; payload: WaitingUser }
  | { type: "REMOVE_WAITING_USER"; payload: string }
  | { type: "SET_LOCKED"; payload: boolean }
  | { type: "SET_ACCESS_TYPE"; payload: "open" | "request" }
  // AI Transcription actions
  | { type: "SET_AI_TRANSCRIPTION_ENABLED"; payload: boolean }
  | { type: "START_AI_TRANSCRIPTION" }
  | { type: "PAUSE_AI_TRANSCRIPTION" }
  | { type: "RESUME_AI_TRANSCRIPTION" }
  | { type: "STOP_AI_TRANSCRIPTION" };

const initialState: CallState = {
  callId: null,
  joined: false,
  isCreator: false,
  hasAccess: false,
  isAccessLoading: true,
  isRequestingAccess: false,
  creatorInfo: null,
  videoDevices: [],
  audioDevices: [],
  selectedVideo: undefined,
  selectedAudio: undefined,
  previewStream: null,
  screenStream: null,
  isScreenSharing: false,
  isLocalMicOn: true,
  isLocalCameraOn: true,
  isChatOpen: false,
  isParticipantsSidebarOpen: false,
  remoteAudios: [],
  myProducerIds: [],
  unreadChatCount: 0,
  isRecording: false,
  recordingStartedAt: null,
  waitingRoomEnabled: false,
  waitingUsers: [],
  isLocked: false,
  accessType: "open",
  aiTranscription: {
    enabled: false,
    isActive: false,
    isPaused: false,
    startedAt: null,
  },
};

function callReducer(state: CallState, action: CallAction): CallState {
  switch (action.type) {
    case "SET_CALL_ID":
      return state.callId === action.payload ? state : { ...state, callId: action.payload };
    case "SET_JOINED":
      return state.joined === action.payload ? state : { ...state, joined: action.payload };
    case "SET_CREATOR":
      return state.isCreator === action.payload ? state : { ...state, isCreator: action.payload };
    case "SET_HAS_ACCESS":
      return state.hasAccess === action.payload ? state : { ...state, hasAccess: action.payload };
    case "SET_ACCESS_LOADING":
      return state.isAccessLoading === action.payload ? state : { ...state, isAccessLoading: action.payload };
    case "SET_REQUESTING_ACCESS":
      return state.isRequestingAccess === action.payload ? state : { ...state, isRequestingAccess: action.payload };
    case "SET_CREATOR_INFO":
      return { ...state, creatorInfo: action.payload };
    case "SET_VIDEO_DEVICES":
      return { ...state, videoDevices: action.payload };
    case "SET_AUDIO_DEVICES":
      return { ...state, audioDevices: action.payload };
    case "SET_SELECTED_VIDEO":
      return state.selectedVideo === action.payload ? state : { ...state, selectedVideo: action.payload };
    case "SET_SELECTED_AUDIO":
      return state.selectedAudio === action.payload ? state : { ...state, selectedAudio: action.payload };
    case "SET_PREVIEW_STREAM":
      return { ...state, previewStream: action.payload };
    case "SET_SCREEN_STREAM":
      return { ...state, screenStream: action.payload };
    case "SET_SCREEN_SHARING":
      return state.isScreenSharing === action.payload ? state : { ...state, isScreenSharing: action.payload };
    case "SET_LOCAL_MIC_ON":
      return state.isLocalMicOn === action.payload ? state : { ...state, isLocalMicOn: action.payload };
    case "SET_LOCAL_CAMERA_ON":
      return state.isLocalCameraOn === action.payload ? state : { ...state, isLocalCameraOn: action.payload };
    case "SET_CHAT_OPEN":
      return state.isChatOpen === action.payload ? state : { ...state, isChatOpen: action.payload };
    case "SET_PARTICIPANTS_SIDEBAR_OPEN":
      return state.isParticipantsSidebarOpen === action.payload ? state : { ...state, isParticipantsSidebarOpen: action.payload };
    case "SET_REMOTE_AUDIOS":
      return { ...state, remoteAudios: action.payload };
    case "SET_MY_PRODUCER_IDS":
      return { ...state, myProducerIds: action.payload };
    case "INCREMENT_UNREAD_CHAT":
      return { ...state, unreadChatCount: state.unreadChatCount + 1 };
    case "RESET_UNREAD_CHAT":
      return state.unreadChatCount === 0 ? state : { ...state, unreadChatCount: 0 };
    case "RESET_CALL_STATE":
      return initialState;
    case "SET_RECORDING":
      return state.isRecording === action.payload ? state : { ...state, isRecording: action.payload };
    case "SET_RECORDING_STARTED_AT":
      return { ...state, recordingStartedAt: action.payload };
    case "SET_WAITING_ROOM_ENABLED":
      return state.waitingRoomEnabled === action.payload ? state : { ...state, waitingRoomEnabled: action.payload };
    case "SET_WAITING_USERS":
      return { ...state, waitingUsers: action.payload };
    case "ADD_WAITING_USER":
      return { ...state, waitingUsers: [...state.waitingUsers, action.payload] };
    case "REMOVE_WAITING_USER":
      return {
        ...state,
        waitingUsers: state.waitingUsers.filter((user) => user.requesterId !== action.payload),
      };
    case "SET_LOCKED":
      return state.isLocked === action.payload ? state : { ...state, isLocked: action.payload };
    case "SET_ACCESS_TYPE":
      return state.accessType === action.payload ? state : { ...state, accessType: action.payload };
    // AI Transcription reducers
    case "SET_AI_TRANSCRIPTION_ENABLED":
      return {
        ...state,
        aiTranscription: { ...state.aiTranscription, enabled: action.payload },
      };
    case "START_AI_TRANSCRIPTION":
      return {
        ...state,
        aiTranscription: {
          ...state.aiTranscription,
          isActive: true,
          isPaused: false,
          startedAt: Date.now(),
        },
      };
    case "PAUSE_AI_TRANSCRIPTION":
      return {
        ...state,
        aiTranscription: { ...state.aiTranscription, isPaused: true },
      };
    case "RESUME_AI_TRANSCRIPTION":
      return {
        ...state,
        aiTranscription: { ...state.aiTranscription, isPaused: false },
      };
    case "STOP_AI_TRANSCRIPTION":
      return {
        ...state,
        aiTranscription: {
          ...state.aiTranscription,
          isActive: false,
          isPaused: false,
        },
      };
    default:
      return state;
  }
}

interface CallContextType {
  state: CallState;
  dispatch: ReactDispatch<CallAction>;
  webrtc: ReturnType<typeof useWebRTCClient>;
  session: ReturnType<typeof useSession>;
}

const CallContext = createContext<CallContextType | null>(null);

export const CallProvider = ({ children }: { children: ReactNode }) => {
  const [state, dispatch] = useReducer(callReducer, initialState);
  const session = useSession();

  const webrtc = useWebRTCClient({
    userId: session?.user?.id || "",
    roomId: state.callId || "",
    autoConnect: false,
  });

  const value = useMemo(
    () => ({ state, dispatch, webrtc, session }),
    [state, dispatch, webrtc, session]
  );

  return (
    <CallContext.Provider value={value}>
      {children}
    </CallContext.Provider>
  );
};

export const useCallContext = () => {
  const context = useSelectorBaseContext(CallContext);
  if (!context) {
    throw new Error("useCallContext must be used within a CallProvider");
  }
  return context;
};

export const useCallSelector = <T,>(selector: (state: CallState) => T): T => {
  const selected = useContextSelector(CallContext, (ctx) => {
    if (!ctx) throw new Error("useCallSelector used outside CallProvider");
    return selector(ctx.state);
  });
  return selected;
};

export const useDispatch = (): ReactDispatch<CallAction> => {
  const dispatch = useContextSelector(CallContext, (ctx) => {
    if (!ctx) throw new Error("useDispatch used outside CallProvider");
    return ctx.dispatch;
  });
  return dispatch;
};

export const useWebRTCSelector = <T,>(
  selector: (webrtc: ReturnType<typeof useWebRTCClient>) => T
): T => {
  const selected = useContextSelector(CallContext, (ctx) => {
    if (!ctx) throw new Error("useWebRTCSelector used outside CallProvider");
    return selector(ctx.webrtc);
  });
  return selected;
};

export type { CallState, CallAction, AITranscriptionState };
