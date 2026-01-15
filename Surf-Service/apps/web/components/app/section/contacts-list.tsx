"use client";

import { useEffect, useState, useMemo } from "react";
import { Button } from "@surf/ui/components/button";
import { Icons } from "@surf/ui/components/icons";
import { Input } from "@surf/ui/components/input";
import { Avatar, AvatarImage, AvatarFallback } from "@surf/ui/components/avatar";
import {
  Item,
  ItemMedia,
  ItemContent,
  ItemTitle,
  ItemDescription,
  ItemActions,
} from "@surf/ui/components/item";
import { Trash, User, X, Loader2, UserPlus, Phone } from "lucide-react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { CALLS_QUERY } from "@/lib/QUERIES";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

interface Contact {
  id: string;
  name?: string;
  email: string;
  image?: string;
}

interface ContactsListProps {
  onAddContact?: () => void;
}

export default function ContactsList({ onAddContact }: ContactsListProps) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingContact, setDeletingContact] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [callingContact, setCallingContact] = useState<string | null>(null);
  const router = useRouter();
  const { mutate: createCall, isPending: isCalling } = useMutation({
    mutationFn: CALLS_QUERY.createCall,
    onSuccess: (data, variables) => {
      const member = variables.members?.[0];
      alertToast.success(`Call invitation sent to ${member || "contact"}`);
      router.push(`/app/call/${data.callId}`);
    },
    onError: () => alertToast.error("Failed to create call"),
    onSettled: () => {
      setCallingContact(null);
    },
  });

  const fetchContacts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/contacts`,
        {
          credentials: "include",
        }
      );
      if (!res.ok) throw new Error("Failed to fetch contacts");
      const data = await res.json();
      setContacts(data.contacts || []);
    } catch (err) {
      setError("Could not load contacts.");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteContact = async (
    contactId: string,
    contactEmail: string
  ) => {
    if (!contactId) return;

    try {
      setDeletingContact(contactId);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/contacts/${contactId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to delete contact");
      }

      setContacts((prev) => prev.filter((c) => c.id !== contactId));
      alertToast.success("Contact removed successfully");
    } catch (err) {
      alertToast.error(
        err instanceof Error ? err.message : "Failed to delete contact"
      );
    } finally {
      setDeletingContact(null);
    }
  };

  // Memoized filtered contacts
  const filteredContacts = useMemo(() => {
    if (!contacts) return [];

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      return contacts.filter((contact) => {
        const searchableFields = [contact.name, contact.email];

        return searchableFields.some((field) =>
          field?.toLowerCase().includes(query)
        );
      });
    }

    return contacts;
  }, [contacts, searchQuery]);

  const clearSearch = () => {
    setSearchQuery("");
  };

  useEffect(() => {
    fetchContacts();
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="flex h-64 items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="text-primary h-6 w-6 animate-spin" />
            <p className="text-muted-foreground text-sm">Loading contacts...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex h-64 items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="rounded-full bg-muted/30 p-3">
              <User className="h-8 w-8 text-muted-foreground" />
            </div>
            <p className="text-sm text-muted-foreground">Failed to load contacts</p>
            <Button variant="outline" size="sm" onClick={fetchContacts}>
              Try Again
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const hasContacts = contacts && contacts.length > 0;
  const hasSearchResults = filteredContacts.length > 0;

  return (
    <div className="px-4 sm:px-6 md:px-10">
      <div className="flex flex-col gap-4 sm:gap-6">
        {hasContacts ? (
          <div className="flex items-center gap-2">
            <div className="relative w-full sm:max-w-md">
              <Input
                type="text"
                placeholder="Search by name or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="focus:ring-primary/20 h-11 rounded-lg border py-2.5 pl-10 pr-10 text-sm focus:outline-none focus:ring-2"
              />
              <Icons.search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
              {searchQuery && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={clearSearch}
                  className="hover:bg-muted/50 absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2 transform"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        ) : null}

        {/* No results message */}
        {hasContacts && !hasSearchResults && (
          <div className="flex h-64 flex-col items-center justify-center text-center">
            <div className="flex flex-col items-center gap-4">
              <div className="bg-muted/50 rounded-full p-4">
                <User className="text-muted-foreground h-8 w-8" />
              </div>
              <h3 className="text-lg font-medium">No contacts found</h3>
              <p className="text-muted-foreground max-w-sm">
                No contacts match your search criteria. Try adjusting your
                search terms.
              </p>
              {searchQuery && (
                <Button variant="outline" size="sm" onClick={clearSearch}>
                  Clear Search
                </Button>
              )}
            </div>
          </div>
        )}

        {/* Contacts list (row style) */}
        {hasSearchResults && (
          <div className="flex flex-col gap-2">
            {filteredContacts.map((contact) => (
              <ContactCard
                key={contact.id}
                contact={contact}
                onDeleteContact={handleDeleteContact}
                isDeleting={deletingContact === contact.id}
                onCallContact={() => {
                  setCallingContact(contact.email);
                  createCall({
                    name: `Call with ${contact.name || contact.email}`,
                    members: [contact.email],
                  });
                }}
                isCalling={isCalling && callingContact === contact.email}
              />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!hasContacts && <NoContactsFound onAddContact={onAddContact} />}
      </div>
    </div>
  );
}

interface ContactCardProps {
  contact: Contact;
  onDeleteContact: (contactId: string, contactEmail: string) => void;
  isDeleting: boolean;
  onCallContact: () => void;
  isCalling: boolean;
}

const ContactCard = ({
  contact,
  onDeleteContact,
  isDeleting,
  onCallContact,
  isCalling,
}: ContactCardProps) => {
  const getInitials = (name?: string, email?: string) => {
    if (name) {
      return name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
    }
    return email?.slice(0, 2).toUpperCase() || "??";
  };

  return (
    <Item variant="outline" className="hover:bg-accent/50 transition-colors">
      <ItemMedia>
        <Avatar className="size-10">
          {contact.image && <AvatarImage src={contact.image} alt={contact.name || contact.email} />}
          <AvatarFallback>{getInitials(contact.name, contact.email)}</AvatarFallback>
        </Avatar>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{contact.name || "No name"}</ItemTitle>
        <ItemDescription>{contact.email}</ItemDescription>
      </ItemContent>
      <ItemActions>
        <Button
          onClick={onCallContact}
          disabled={isCalling}
          size="sm"
          variant="outline"
          className="rounded-full"
          aria-label="Call contact"
        >
          {isCalling ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Phone className="h-4 w-4" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onDeleteContact(contact.id, contact.email)}
          className="rounded-full text-muted-foreground hover:text-destructive"
          aria-label="Delete contact"
        >
          <Trash className="h-4 w-4" />
        </Button>
      </ItemActions>
    </Item>
  );
};

const NoContactsFound = ({ onAddContact }: { onAddContact?: () => void }) => {
  return (
    <div className="flex w-full max-w-lg flex-col gap-6">
      <Item variant="outline">
        <ItemMedia>
          <div className="*:data-[slot=avatar]:ring-background flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:grayscale">
            <Avatar className="hidden sm:flex">
              <AvatarImage src="https://github.com/shadcn.png" alt="@shadcn" />
              <AvatarFallback>CN</AvatarFallback>
            </Avatar>
            <Avatar className="hidden sm:flex">
              <AvatarImage
                src="https://github.com/maxleiter.png"
                alt="@maxleiter"
              />
              <AvatarFallback>LR</AvatarFallback>
            </Avatar>
            <Avatar>
              <AvatarImage
                src="https://github.com/evilrabbit.png"
                alt="@evilrabbit"
              />
              <AvatarFallback>ER</AvatarFallback>
            </Avatar>
          </div>
        </ItemMedia>
        <ItemContent>
          <ItemTitle>No Contacts</ItemTitle>
          <ItemDescription>
            Invite your contacts to collaborate on this project.
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          {onAddContact && (
            <Button size="sm" variant="outline" onClick={onAddContact}>
              Invite
            </Button>
          )}
        </ItemActions>
      </Item>
    </div>
  );
};
