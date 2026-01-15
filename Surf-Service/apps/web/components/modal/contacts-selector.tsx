"use client";

import { useContacts } from "@/components/providers/contacts";
import { Checkbox } from "@surf/ui/components/checkbox";
import { Input } from "@surf/ui/components/input";
import { UserProfile } from "@surf/ui/components/use-profile";
import { Search } from "lucide-react";
import { useState } from "react";
import { cn } from "@surf/ui/lib/utils";

interface ContactsSelectorProps {
  selectedContacts: string[];
  onContactsChange: (emails: string[]) => void;
  disabled?: boolean;
  disabledEmails?: string[];
}

export function ContactsSelector({
  selectedContacts,
  onContactsChange,
  disabled = false,
  disabledEmails = [],
}: ContactsSelectorProps) {
  const { contacts, isLoading, error } = useContacts();
  const [searchTerm, setSearchTerm] = useState("");

  const filteredContacts = contacts.filter(
    (contact) =>
      contact.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      contact.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleContactToggle = (email: string, checked: boolean) => {
    if (disabled) return;

    if (checked) {
      onContactsChange([...selectedContacts, email]);
    } else {
      onContactsChange(selectedContacts.filter((e) => e !== email));
    }
  };

  if (isLoading) {
    return (
      <div className="text-muted-foreground py-4 text-center text-sm">
        Loading contacts...
      </div>
    );
  }

  if (error) {
    return (
      <div className="text-muted-foreground py-4 text-center text-sm">
        Error loading contacts
      </div>
    );
  }

  if (contacts.length === 0) return null;

  return (
    <div className="space-y-3">
      <label className="text-sm font-medium">
        Invite Contacts <span className="text-muted-foreground">(optional)</span>
      </label>
      <div className="relative">
        <Search className="text-muted-foreground absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
        <Input
          placeholder="Search contacts..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="h-11 rounded-lg border bg-background/50 pl-10 text-base transition-colors focus:bg-background"
          disabled={disabled}
        />
      </div>

      <div className="max-h-[240px] space-y-1 overflow-y-auto rounded-lg border bg-muted/20 p-2">
        {filteredContacts.length === 0 ? (
          <div className="text-muted-foreground py-8 text-center text-sm">
            No contacts found
          </div>
        ) : (
          filteredContacts.map((contact) => {
            const isAlreadyMember = disabledEmails.includes(contact.email);
            const isChecked =
              isAlreadyMember || selectedContacts.includes(contact.email);
            const isDisabled = disabled || isAlreadyMember;
            return (
              <div
                key={contact.id}
                className={cn(
                  "flex items-center gap-3 rounded-lg p-2.5 transition-colors hover:bg-muted/50",
                  isChecked && "bg-muted/60",
                  isAlreadyMember && "cursor-not-allowed opacity-50"
                )}
              >
                <Checkbox
                  id={contact.id}
                  checked={isChecked}
                  className="rounded-sm border"
                  onCheckedChange={(checked) =>
                    handleContactToggle(contact.email, checked as boolean)
                  }
                  disabled={isDisabled}
                />
                <UserProfile
                  name={contact.name}
                  url={contact.image}
                  size="sm"
                  className="rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{contact.name}</div>
                  <div className="text-muted-foreground truncate text-xs">{contact.email}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
