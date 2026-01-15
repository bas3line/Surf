"use client";

import ContactsList from "@/components/app/section/contacts-list";
import { useModal } from "@/hooks/use-modal";
import { Plus } from "lucide-react";
import { Button } from "@surf/ui/components/button";

export default function ContactsPage() {
  const { onOpen } = useModal();
  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Contacts</h1>
            <p className="text-xs text-muted-foreground">Manage your connections</p>
          </div>
          <Button
            onClick={() => onOpen("create-contacts")}
            variant="outline"
            size="sm"
            className="h-8 gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        </div>
      </header>
      <main className="flex-1 overflow-auto p-6">
        <ContactsList onAddContact={() => onOpen("create-contacts")} />
      </main>
    </div>
  );
}
