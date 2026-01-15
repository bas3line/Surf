import type { Participant } from "@/lib/types";
import { create } from "zustand";

type ModalType =
  | "add-member"
  | "start-call"
  | "create-contacts"
  | "view-participants"
  | "keyboard-shortcuts";

interface CallInfo {
  id: string;
  name: string;
}

interface ModalData {
  participants?: Participant[];
  callInfo?: CallInfo;
}

interface ModalStore {
  type: ModalType | null;
  isOpen: boolean;
  onOpen: (type: ModalType, data?: ModalData) => void;
  onClose: () => void;
  data: ModalData;
}

export const useModal = create<ModalStore>((set) => ({
  type: null,
  isOpen: false,
  data: {},
  onOpen: (type, data?: ModalData) => set({ type, isOpen: true, data }),
  onClose: () => set({ type: null, isOpen: false }),
}));
