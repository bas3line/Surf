"use client";

import { Badge } from "@surf/ui/components/badge";
import { Button } from "@surf/ui/components/button";
import { Separator } from "@surf/ui/components/separator";
import { UserProfile } from "@surf/ui/components/use-profile";
import { Input } from "@surf/ui/components/input";
import { useEffect, useState } from "react";
import {
  FiCheck,
  FiClock,
  FiMic,
  FiMicOff,
  FiUserPlus,
  FiUsers,
  FiVideo,
  FiVideoOff,
  FiX,
  FiSearch,
  FiMail,
  FiPhone,
} from "react-icons/fi";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { CALLS_QUERY } from "@/lib/QUERIES";
interface Participant {
  id: string;
  displayName?: string;
  name?: string;
  image?: string;
  isCreator?: boolean;
  isMicOn?: boolean;
  isCameraOn?: boolean;
  connectionState?: string;
}

interface Contact {
  id: string;
  name?: string;
  email: string;
  image?: string;
}

interface JoinRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  timestamp: Date;
}

interface ParticipantsSidebarProps {
  callId: string;
  isCreator: boolean;
  participants: Participant[];
  currentUserId: string;
}

export function ParticipantsSidebar({
  callId,
  isCreator,
  participants,
  currentUserId,
}: ParticipantsSidebarProps) {
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [invitingContact, setInvitingContact] = useState<string | null>(null);

  const creator = participants.find((p) => p.isCreator);

  // Fetch contacts
  useEffect(() => {
    const fetchContacts = async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/contacts`,
          {
            credentials: "include",
          }
        );
        if (response.ok) {
          const data = await response.json();
          setContacts(data.contacts || []);
        }
      } catch (error) {
        console.error("Error fetching contacts:", error);
      }
    };

    fetchContacts();
  }, []);

  // Fetch join requests for display in sidebar - only on mount, no polling
  useEffect(() => {
    if (!isCreator) return;

    const fetchJoinRequests = async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/join-requests`,
          {
            credentials: "include",
          }
        );

        if (response.ok) {
          const data = await response.json();
          const requests: JoinRequest[] = data.requests || [];
          // Deduplicate by userId - keep only the most recent request per user (O(n) with Map)
          const requestMap = new Map<string, JoinRequest>();
          for (const request of requests) {
            const existing = requestMap.get(request.userId);
            if (!existing || new Date(request.timestamp) > new Date(existing.timestamp)) {
              requestMap.set(request.userId, request);
            }
          }
          setJoinRequests(Array.from(requestMap.values()));
        }
      } catch (error) {
        console.error("Error fetching join requests:", error);
      }
    };

    fetchJoinRequests();
    // Removed polling - join requests should be pushed via WebSocket in the future
  }, [callId, isCreator]);

  const handleApproveRequest = async (userId: string) => {
    setLoading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/approve-join`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ requesterId: userId }),
        }
      );

      if (response.ok) {
        setJoinRequests((prev) => prev.filter((req) => req.userId !== userId));
      } else {
        const data = await response.json();

        alertToast.error(data.error || "Failed to approve request");
      }
    } catch (error) {
      console.error("Error approving request:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleRejectRequest = async (userId: string) => {
    setLoading(true);
    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/calls/${callId}/reject-join`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ requesterId: userId }),
        }
      );

      if (response.ok) {
        setJoinRequests((prev) => prev.filter((req) => req.userId !== userId));
      } else {
        const data = await response.json();

        alertToast.error(data.error || "Failed to reject request");
      }
    } catch (error) {
      console.error("Error rejecting request:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleInviteContact = async (contactEmail: string) => {
    setInvitingContact(contactEmail);
    try {
      await CALLS_QUERY.inviteToCall(callId, contactEmail);
      alertToast.success(`Invitation sent to ${contactEmail}`);
    } catch (error) {
      console.error("Error inviting contact:", error);
      alertToast.error("Failed to send invitation");
    } finally {
      setInvitingContact(null);
    }
  };

  // Filter contacts that are not already participants
  const availableContacts = contacts.filter(
    (contact) => !participants.some((p) => p.id === contact.id || p.displayName === contact.email || p.name === contact.email)
  );

  // Filter contacts based on search query
  const filteredContacts = availableContacts.filter((contact) =>
    contact.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    contact.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="mt-6 space-y-6 px-4">
      <div>
        {creator && (
          <div className="mb-4">
            <div className="flex items-center gap-2">
              <UserProfile
                name={creator.displayName}
                url={creator.image}
                size="sm"
                className="border-inset-accent border"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                    {creator.id === currentUserId
                      ? `${creator.displayName} (You)`
                      : creator.displayName}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <h3 className="mb-3 flex items-center gap-2 font-medium">
          <FiUsers className="h-4 w-4" />
          {creator && creator.id !== currentUserId
            ? "Other Participants"
            : "Participants"}{" "}
          ({participants.filter((p) => !p.isCreator).length})
        </h3>
        <div className="space-y-2">
          {participants
            .filter((p) => !p.isCreator)
            .map((participant) => (
              <div
                key={participant.id}
                className={`flex items-center gap-3 rounded-lg p-2 ${
                  participant.id === currentUserId
                    ? "bg-blue-50"
                    : "bg-muted/50"
                }`}
              >
                <UserProfile
                  name={participant.displayName}
                  url={participant.image}
                  size="sm"
                  className="border-inset-accent border"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-medium">
                      {participant.id === currentUserId
                        ? `${participant.displayName} (You)`
                        : participant.displayName}
                    </p>
                  </div>
                </div>
              </div>
            ))}
        </div>
      </div>

      {isCreator && (
        <>
          <Separator />
          <div>
            <h3 className="mb-3 flex items-center gap-2 font-medium">
              <FiUserPlus className="h-4 w-4" />
              Join Requests
              {joinRequests.length > 0 && (
                <Badge variant="destructive" className="ml-auto">
                  {joinRequests.length}
                </Badge>
              )}
            </h3>

            {joinRequests.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No pending requests
              </p>
            ) : (
              <div className="space-y-3">
                {joinRequests.map((request) => (
                  <div
                    key={request.id}
                    className="bg-background rounded-lg border p-3"
                  >
                    <div className="flex items-start gap-3">
                      <UserProfile
                        name={request.userName}
                        url={undefined}
                        size="sm"
                        className="border-inset-accent border"
                      />

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">
                          {request.userName}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {request.userEmail}
                        </p>
                        <div className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
                          <FiClock className="h-3 w-3" />
                          {new Date(request.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <Button
                        size="sm"
                        onClick={() => handleApproveRequest(request.userId)}
                        disabled={loading}
                        className="flex-1"
                      >
                        <FiCheck className="mr-1 h-3 w-3" />
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleRejectRequest(request.userId)}
                        disabled={loading}
                        className="flex-1"
                      >
                        <FiX className="mr-1 h-3 w-3" />
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      <Separator />

      <div>
        <h3 className="mb-3 flex items-center gap-2 font-medium">
          <FiUserPlus className="h-4 w-4" />
          Invite Contacts
        </h3>

        <div className="mb-3">
          <div className="relative">
            <FiSearch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search contacts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {searchQuery ? "No contacts found" : "No contacts available"}
          </p>
        ) : (
          <div className="space-y-2">
            {filteredContacts.map((contact) => (
              <div
                key={contact.id}
                className="flex items-center justify-between gap-3 rounded-lg p-2 bg-muted/50"
              >
                <div className="flex items-center gap-3">
                  <UserProfile
                    name={contact.name || contact.email}
                    url={contact.image}
                    size="sm"
                    className="border-inset-accent border"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {contact.name || "No name"}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {contact.email}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={() => handleInviteContact(contact.email)}
                  disabled={invitingContact === contact.email}
                  className="flex-shrink-0"
                >
                  {invitingContact === contact.email ? (
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <FiMail className="h-3 w-3" />
                  )}
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
