import { CreateContacts } from "./create-contacts";
import { KeyboardShortcutsModal } from "./keyboard-shortcuts";
import { StartCall } from "./start-call";
import { ViewParticipants } from "./view-participants";

const Modals = () => {
  return (
    <>
      <StartCall />
      <CreateContacts />
      <ViewParticipants />
      <KeyboardShortcutsModal />
    </>
  );
};

export default Modals;
