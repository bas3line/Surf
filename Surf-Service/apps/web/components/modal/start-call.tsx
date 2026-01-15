"use client";

import { useSession } from "@/components/providers/session";
import { useModal } from "@/hooks/use-modal";
import { CALLS_QUERY } from "@/lib/QUERIES";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@surf/ui/components/dialog";
import { Input } from "@surf/ui/components/input";
import { cn } from "@surf/ui/lib/utils";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ContactsSelector } from "./contacts-selector";
import {
  Video,
  Loader2,
  Globe,
  ShieldCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import { motion as m } from "motion/react";

const formSchema = z.object({
  name: z.string().trim(),
});

export const StartCall = () => {
  const { isOpen, onClose, type } = useModal();
  const router = useRouter();
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [accessType, setAccessType] = useState<"open" | "request">("open");
  const session = useSession();
  const user = session?.user;

  const { mutate: createCall, isPending } = useMutation({
    mutationFn: CALLS_QUERY.createCall,
    onSuccess: (data) => {
      if (selectedContacts.length > 0) {
        alertToast.success("Meeting created", {
          description: `${selectedContacts.length} invite${selectedContacts.length !== 1 ? "s" : ""} sent`,
        });
      } else {
        alertToast.success("Meeting ready", {
          description: "Your call room is set up",
        });
      }
      onClose();
      form.reset();
      setSelectedContacts([]);
      setAccessType("open");
      router.push(`/app/call/${data.callId}`);
    },
    onError: (error) => {
      console.error("[StartCall] Error creating meeting:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      alertToast.error("Couldn't create meeting", {
        description: errorMessage || "Please try again",
      });
    },
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
    },
  });

  const onSubmit = (data: z.infer<typeof formSchema>) => {
    const userName = user?.name || "User";
    const finalName =
      data.name && data.name.trim() !== "" ? data.name : `${userName}'s meeting`;

    createCall({
      name: finalName,
      members: selectedContacts,
      accessType,
    });
  };

  const isModalOpen = isOpen && type === "start-call";

  const handleModalClose = (open: boolean) => {
    if (!open && !isPending) {
      onClose();
      form.reset();
      setSelectedContacts([]);
      setAccessType("open");
    }
  };

  useEffect(() => {
    if (!isModalOpen) {
      form.reset();
      setSelectedContacts([]);
      setAccessType("open");
    }
  }, [isModalOpen, form]);

  return (
    <Dialog open={isModalOpen} onOpenChange={handleModalClose}>
      <DialogContent
        className="!max-w-lg overflow-hidden rounded-2xl border border-border bg-background p-0"
        showCloseButton={false}
      >
        <DialogTitle className="sr-only">New Meeting</DialogTitle>
        {/* Header */}
        <div className="relative border-b border-border px-6 py-5">
          <button
            onClick={() => handleModalClose(false)}
            disabled={isPending}
            className="absolute right-4 top-4 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-muted">
              <Video className="h-5 w-5 text-muted-foreground" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">New Meeting</h2>
              <p className="text-sm text-muted-foreground">Set up your video call</p>
            </div>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={form.handleSubmit(onSubmit)} className="p-6 space-y-6">
          {/* Meeting Name */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground">
              Meeting name
            </label>
            <Input
              {...form.register("name")}
              placeholder={`${user?.name || "Your"}'s meeting`}
              className="h-11 rounded-xl border-border bg-muted/30 text-sm placeholder:text-muted-foreground focus:bg-background"
              disabled={isPending}
            />
          </div>

          {/* Access Type */}
          <div className="space-y-3">
            <label className="text-sm font-medium text-foreground">
              Who can join?
            </label>
            <div className="grid grid-cols-2 gap-3">
              <AccessOption
                selected={accessType === "open"}
                onClick={() => setAccessType("open")}
                disabled={isPending}
                icon={Globe}
                title="Open"
                description="Anyone with link"
              />
              <AccessOption
                selected={accessType === "request"}
                onClick={() => setAccessType("request")}
                disabled={isPending}
                icon={ShieldCheck}
                title="Protected"
                description="Approval required"
              />
            </div>
          </div>

          {/* Contacts */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-foreground">
                Invite people
              </label>
              {selectedContacts.length > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  <Users className="h-3 w-3" />
                  {selectedContacts.length} selected
                </span>
              )}
            </div>
            <ContactsSelector
              selectedContacts={selectedContacts}
              onContactsChange={setSelectedContacts}
              disabled={isPending}
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleModalClose(false)}
              disabled={isPending}
              className="h-11 flex-1 rounded-xl border border-border bg-background text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="h-11 flex-1 rounded-xl bg-foreground text-sm font-medium text-background transition-colors hover:bg-foreground/90 disabled:opacity-70"
            >
              <span className="flex items-center justify-center gap-2">
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Zap className="h-4 w-4" />
                    {selectedContacts.length > 0
                      ? `Start with ${selectedContacts.length}`
                      : "Start Meeting"}
                  </>
                )}
              </span>
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

interface AccessOptionProps {
  selected: boolean;
  onClick: () => void;
  disabled: boolean;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}

function AccessOption({
  selected,
  onClick,
  disabled,
  icon: Icon,
  title,
  description,
}: AccessOptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "relative flex flex-col items-center gap-2 rounded-xl border-2 p-4 transition-all",
        selected
          ? "border-foreground/50 bg-muted/50"
          : "border-border bg-muted/20 hover:border-border/80 hover:bg-muted/40"
      )}
    >
      <div
        className={cn(
          "flex h-10 w-10 items-center justify-center rounded-lg transition-colors",
          selected ? "bg-muted" : "bg-muted/50"
        )}
      >
        <Icon
          className={cn(
            "h-5 w-5 transition-colors",
            selected ? "text-foreground" : "text-muted-foreground"
          )}
        />
      </div>
      <div className="text-center">
        <p
          className={cn(
            "text-sm font-medium transition-colors",
            selected ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {title}
        </p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {selected && (
        <m.div
          layoutId="access-indicator"
          className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-foreground"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        >
          <svg className="h-3 w-3 text-background" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
          </svg>
        </m.div>
      )}
    </button>
  );
}
