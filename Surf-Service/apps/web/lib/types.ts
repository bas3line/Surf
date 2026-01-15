export type Params = Record<string, string | number | null | undefined>;

export interface CreateRequestOptions {
  path: string;
  pathParams?: Params;
  queryParams?: Params;
}

export interface UseRequestParams {
  request: (signal: AbortSignal) => Promise<Response>;
  triggers?: unknown[];
  manual?: boolean;
}

export interface UseRequestReturn<ResponseBody> {
  data: ResponseBody | null;
  error: Error | null;
  isLoading: boolean;
  refetch: () => Promise<void>;
}

export interface SideBarProps {
  section?: string;
  onSectionChange?: (section: string) => void;
}

export interface SendInvitationContactsProps {
  open: boolean;
  onClose: () => void;
}

export interface Contributor {
  id: number;
  login: string;
  avatar_url: string;
  html_url: string;
  contributions: number;
  type: string;
}

export interface Call {
  id: string;
  name: string;
  creatorId: string;
  joinedAt: string;
  leftAt: string | null;
  participants: Participant[];
}
export interface Participant {
  id: string;
  name: string;
  email: string;
  image?: string | undefined;
  joinedAt?: string | undefined;
  leftAt?: string | undefined;
}

export type ActiveSection = "chat" | "participants" | "whiteboard" | "notes" | "polls";

// Whiteboard types
export interface WhiteboardElement {
  id: string;
  whiteboardId: string;
  type: "path" | "rectangle" | "ellipse" | "text" | "line" | "arrow" | "image";
  data: WhiteboardElementData;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WhiteboardElementData {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  points?: Array<{ x: number; y: number }>;
  color?: string;
  strokeWidth?: number;
  fill?: string;
  text?: string;
  fontSize?: number;
  imageUrl?: string;
}

export interface Whiteboard {
  id: string;
  callId: string;
  name: string;
  createdBy: string;
  creatorName?: string;
  elements?: WhiteboardElement[];
  createdAt: string;
  updatedAt: string;
}

// Meeting Notes types
export interface MeetingNotes {
  id: string;
  callId: string;
  title: string;
  content: string;
  createdBy: string;
  creatorName?: string;
  lastEditedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// Poll types
export interface PollOption {
  id: string;
  pollId: string;
  text: string;
  orderIndex: number;
  voteCount: number;
  hasVoted?: boolean;
  voters?: Array<{ id: string; name: string }>;
  createdAt: string;
}

export interface Poll {
  id: string;
  callId: string;
  question: string;
  allowMultipleAnswers: boolean;
  isAnonymous: boolean;
  status: "active" | "closed";
  createdBy: string;
  creatorName?: string;
  options: PollOption[];
  totalVoters: number;
  closedAt?: string;
  createdAt: string;
}

// Reaction types
export type ReactionType =
  | "thumbs_up"
  | "thumbs_down"
  | "heart"
  | "clap"
  | "laugh"
  | "surprised"
  | "thinking"
  | "celebrate"
  | "raise_hand";

export interface CallReaction {
  id: string;
  callId: string;
  userId: string;
  userName: string;
  userImage?: string;
  type: ReactionType;
  createdAt: string;
}

