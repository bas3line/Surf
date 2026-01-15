"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { format, addDays } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar,
  Clock,
  Mail,
  Plus,
  Trash2,
  Users,
  Copy,
  ExternalLink,
  RefreshCw,
  Video,
  Pencil,
  X,
  Repeat,
  Search,
  ChevronRight,
  Loader2,
  Sparkles,
  CalendarDays,
  Timer,
  UserPlus,
  FileText,
  Check,
} from "lucide-react";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { LoadingButton } from "@surf/ui/components/loading-button";
import {
  MiniCalendar,
  MiniCalendarNavigation,
  MiniCalendarDays,
  MiniCalendarDay,
} from "@surf/ui/components/kibo-ui/mini-calendar";
import { SCHEDULE_QUERY } from "@/lib/QUERIES";
import { cn } from "@surf/ui/lib/utils";

const recurrencePatterns = ["none", "daily", "weekly", "biweekly", "monthly"] as const;
type RecurrencePattern = (typeof recurrencePatterns)[number];

const scheduleSchema = z.object({
  title: z.string().min(1, "Meeting title is required"),
  description: z.string().optional(),
  inviteeEmail: z.string().email("Please enter a valid email address"),
  date: z.string().min(1, "Please select a date"),
  time: z.string().min(1, "Please select a time"),
  duration: z.number().min(5).max(480),
  recurrencePattern: z.enum(recurrencePatterns),
  recurrenceEndDate: z.string().optional(),
});

const editSchema = z.object({
  title: z.string().min(1, "Meeting title is required"),
  description: z.string().optional(),
  date: z.string().min(1, "Please select a date"),
  time: z.string().min(1, "Please select a time"),
  duration: z.number().min(5).max(480),
});

type ScheduleFormData = z.infer<typeof scheduleSchema>;
type EditFormData = z.infer<typeof editSchema>;

const DURATION_OPTIONS = [
  { value: 15, label: "15 min" },
  { value: 30, label: "30 min" },
  { value: 45, label: "45 min" },
  { value: 60, label: "1 hour" },
];

export const ScheduleSection = () => {
  const [showForm, setShowForm] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingMeeting, setEditingMeeting] = useState<any | null>(null);
  const queryClient = useQueryClient();

  const form = useForm<ScheduleFormData>({
    resolver: zodResolver(scheduleSchema),
    defaultValues: {
      title: "",
      description: "",
      inviteeEmail: "",
      date: "",
      time: "",
      duration: 30,
      recurrencePattern: "none",
      recurrenceEndDate: "",
    },
  });

  const editForm = useForm<EditFormData>({
    resolver: zodResolver(editSchema),
    defaultValues: {
      title: "",
      description: "",
      date: "",
      time: "",
      duration: 30,
    },
  });

  const { data: schedules, isLoading } = useQuery({
    queryKey: ["schedules"],
    queryFn: SCHEDULE_QUERY.getSchedules,
  });

  const { mutate: createSchedule, isPending } = useMutation({
    mutationFn: SCHEDULE_QUERY.createSchedule,
    onSuccess: (data) => {
      if (data.meeting?.emailSent) {
        alertToast.success("Meeting Scheduled!", {
          description: `Invitation sent to ${form.getValues("inviteeEmail")}`,
          duration: 5000,
        });
      } else {
        alertToast.success("Meeting Scheduled!", {
          description: "Your meeting has been created successfully",
          duration: 4000,
        });
      }
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
      resetForm();
    },
    onError: () => {
      alertToast.error("Scheduling Failed", {
        description: "Something went wrong. Please try again.",
        duration: 5000,
      });
    },
  });

  const { mutate: updateSchedule, isPending: isUpdating } = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) =>
      SCHEDULE_QUERY.updateSchedule(id, data),
    onSuccess: () => {
      alertToast.success("Meeting Updated!", {
        description: "Your changes have been saved",
        duration: 4000,
      });
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
      setEditingMeeting(null);
    },
    onError: () => {
      alertToast.error("Update Failed", {
        description: "Something went wrong. Please try again.",
        duration: 5000,
      });
    },
  });

  const { mutate: deleteSchedule } = useMutation({
    mutationFn: SCHEDULE_QUERY.deleteSchedule,
    onSuccess: () => {
      alertToast.success("Meeting Deleted", {
        description: "The meeting has been removed from your schedule",
        duration: 4000,
      });
      queryClient.invalidateQueries({ queryKey: ["schedules"] });
    },
    onError: () => {
      alertToast.error("Delete Failed", {
        description: "Something went wrong. Please try again.",
        duration: 5000,
      });
    },
  });

  const { mutate: resendInvitation, isPending: isResending } = useMutation({
    mutationFn: SCHEDULE_QUERY.resendInvitation,
    onSuccess: () => {
      alertToast.success("Invitation Resent!", {
        description: "A reminder email has been sent to the participant",
        duration: 4000,
      });
    },
    onError: () => {
      alertToast.error("Resend Failed", {
        description: "Something went wrong. Please try again.",
        duration: 5000,
      });
    },
  });

  const resetForm = () => {
    form.reset();
    setShowForm(false);
  };

  const onSubmit = (data: ScheduleFormData) => {
    const selectedDateTime = new Date(`${data.date}T${data.time}`);

    if (isNaN(selectedDateTime.getTime())) {
      alertToast.error("Invalid Date or Time", {
        description: "Please select a valid date and time",
        duration: 4000,
      });
      return;
    }

    if (selectedDateTime <= new Date()) {
      alertToast.error("Invalid Time", {
        description: "Please select a future date and time",
        duration: 4000,
      });
      return;
    }

    createSchedule({
      title: data.title,
      description: data.description,
      scheduledAt: selectedDateTime.toISOString(),
      duration: data.duration,
      inviteeEmail: data.inviteeEmail,
      recurrencePattern: data.recurrencePattern,
      recurrenceEndDate: data.recurrenceEndDate
        ? new Date(`${data.recurrenceEndDate}T23:59:59`).toISOString()
        : undefined,
    });
  };

  const handleEditMeeting = (meeting: any) => {
    const scheduledDate = new Date(meeting.scheduledAt);
    editForm.reset({
      title: meeting.title,
      description: meeting.description || "",
      date: format(scheduledDate, "yyyy-MM-dd"),
      time: format(scheduledDate, "HH:mm"),
      duration: meeting.duration,
    });
    setEditingMeeting(meeting);
  };

  const onEditSubmit = (data: EditFormData) => {
    if (!editingMeeting) return;

    const selectedDateTime = new Date(`${data.date}T${data.time}`);
    if (isNaN(selectedDateTime.getTime())) {
      alertToast.error("Invalid Date or Time", {
        description: "Please select a valid date and time",
        
        duration: 4000,
      });
      return;
    }
    if (selectedDateTime <= new Date()) {
      alertToast.error("Invalid Time", {
        description: "Please select a future date and time",
        
        duration: 4000,
      });
      return;
    }

    updateSchedule({
      id: editingMeeting.id,
      data: {
        title: data.title,
        description: data.description,
        scheduledAt: selectedDateTime.toISOString(),
        duration: data.duration,
      },
    });
  };

  const getMinDate = () => {
    const today = new Date();
    return today.toISOString().split("T")[0];
  };

  const copyMeetingLink = (link: string) => {
    navigator.clipboard
      .writeText(link)
      .then(() =>
        alertToast.success("Link Copied!", {
          description: "Meeting link copied to clipboard",
          
          duration: 3000,
        })
      )
      .catch(() =>
        alertToast.error("Copy Failed", {
          description: "Could not copy to clipboard",
          
          duration: 4000,
        })
      );
  };

  const allMeetings = [
    ...(schedules?.created || []),
    ...(schedules?.invited || []),
  ];

  const upcomingMeetings = allMeetings
    .filter((m) => new Date(m.scheduledAt) > new Date())
    .sort(
      (a, b) =>
        new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime()
    );

  const pastMeetings = allMeetings
    .filter((m) => new Date(m.scheduledAt) <= new Date())
    .sort(
      (a, b) =>
        new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime()
    );

  const filteredUpcoming = upcomingMeetings.filter((m) =>
    m.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredPast = pastMeetings.filter((m) =>
    m.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="flex h-full flex-col bg-background overflow-hidden items-center justify-center">
        <Loader2 className="h-8 w-8 text-muted-foreground animate-spin" />
        <p className="text-muted-foreground mt-4">Loading schedule...</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-foreground">Schedule</h1>
            <p className="text-xs text-muted-foreground">
              {upcomingMeetings.length} upcoming · {pastMeetings.length} past
            </p>
          </div>
          {!showForm && (
            <Button
              onClick={() => setShowForm(true)}
              variant="outline"
              size="sm"
              className="h-8 gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </Button>
          )}
        </div>
      </header>

      {/* Edit Modal - Premium Design */}
      <AnimatePresence>
        {editingMeeting && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
            onClick={() => setEditingMeeting(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg"
            >
              <div className="rounded-2xl border border-border/50 bg-gradient-to-b from-background to-background/95 shadow-2xl overflow-hidden">
                {/* Modal Header */}
                <div className="px-6 py-5 border-b border-border/50 bg-muted/30">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 rounded-xl bg-primary/10">
                        <Pencil className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <h2 className="text-lg font-semibold">Edit Meeting</h2>
                        <p className="text-xs text-muted-foreground">Update your meeting details</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setEditingMeeting(null)}
                      className="rounded-xl p-2 hover:bg-muted transition-colors"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                {/* Modal Body */}
                <form
                  onSubmit={editForm.handleSubmit(onEditSubmit)}
                  className="p-6 space-y-5"
                >
                  {/* Title Input */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <Sparkles className="h-4 w-4 text-muted-foreground" />
                      Meeting Title
                    </label>
                    <Input
                      {...editForm.register("title")}
                      placeholder="Enter meeting title"
                      className="h-12 text-base border-border/50 bg-muted/30 focus:bg-background transition-colors"
                    />
                  </div>

                  {/* Date Selection */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <CalendarDays className="h-4 w-4 text-muted-foreground" />
                      Select Date
                    </label>
                    <div className="p-3 rounded-xl bg-muted/30 border border-border/50">
                      <MiniCalendar
                        value={editForm.watch("date") ? new Date(editForm.watch("date")) : undefined}
                        onValueChange={(date) => {
                          if (date) {
                            editForm.setValue("date", format(date, "yyyy-MM-dd"));
                          }
                        }}
                        defaultStartDate={editForm.watch("date") ? new Date(editForm.watch("date")) : new Date()}
                        days={5}
                        className="w-full justify-center"
                      >
                        <MiniCalendarNavigation direction="prev" />
                        <MiniCalendarDays>
                          {(date) => <MiniCalendarDay key={date.toISOString()} date={date} />}
                        </MiniCalendarDays>
                        <MiniCalendarNavigation direction="next" />
                      </MiniCalendar>
                    </div>
                  </div>

                  {/* Time & Duration Row */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 text-sm font-medium">
                        <Clock className="h-4 w-4 text-muted-foreground" />
                        Time
                      </label>
                      <input
                        {...editForm.register("time")}
                        type="time"
                        className="h-12 w-full rounded-xl border border-border/50 bg-muted/30 px-4 text-base focus:bg-background transition-colors [color-scheme:dark]"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="flex items-center gap-2 text-sm font-medium">
                        <Timer className="h-4 w-4 text-muted-foreground" />
                        Duration
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {DURATION_OPTIONS.map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => editForm.setValue("duration", opt.value)}
                            className={cn(
                              "rounded-xl border px-3 py-2.5 text-sm font-medium transition-all",
                              editForm.watch("duration") === opt.value
                                ? "border-primary bg-primary text-primary-foreground shadow-md"
                                : "border-border/50 bg-muted/30 hover:bg-muted/50"
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Description */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-sm font-medium">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      Description
                    </label>
                    <textarea
                      {...editForm.register("description")}
                      placeholder="Add meeting notes or agenda..."
                      rows={3}
                      className="w-full rounded-xl border border-border/50 bg-muted/30 px-4 py-3 text-sm resize-none focus:bg-background transition-colors"
                    />
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditingMeeting(null)}
                      className="flex-1 h-12 text-base rounded-xl"
                    >
                      Cancel
                    </Button>
                    <LoadingButton
                      type="submit"
                      loading={isUpdating}
                      className="flex-1 h-12 text-base rounded-xl"
                    >
                      <Check className="h-4 w-4 mr-2" />
                      Save Changes
                    </LoadingButton>
                  </div>
                </form>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-4xl space-y-6">
          {/* Schedule Form - Premium Modal Design */}
          <AnimatePresence>
            {showForm && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
                onClick={resetForm}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 20 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 20 }}
                  transition={{ type: "spring", damping: 25, stiffness: 300 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-2xl max-h-[90vh] overflow-y-auto"
                >
                  <div className="rounded-2xl border border-border/50 bg-gradient-to-b from-background to-background/95 shadow-2xl overflow-hidden">
                    {/* Modal Header */}
                    <div className="px-8 py-6 border-b border-border/50 bg-gradient-to-r from-primary/5 via-transparent to-primary/5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="p-3 rounded-2xl bg-primary/10 ring-1 ring-primary/20">
                            <CalendarDays className="h-6 w-6 text-primary" />
                          </div>
                          <div>
                            <h2 className="text-xl font-semibold">Schedule New Meeting</h2>
                            <p className="text-sm text-muted-foreground mt-0.5">Set up your meeting and invite participants</p>
                          </div>
                        </div>
                        <button
                          onClick={resetForm}
                          className="rounded-xl p-2.5 hover:bg-muted transition-colors"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                    </div>

                    {/* Modal Body */}
                    <form onSubmit={form.handleSubmit(onSubmit)} className="p-8 space-y-6">
                      {/* Title & Email Row */}
                      <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-2">
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <Sparkles className="h-4 w-4 text-primary" />
                            Meeting Title
                          </label>
                          <Input
                            {...form.register("title")}
                            placeholder="e.g., Weekly Standup"
                            className="h-12 text-base border-border/50 bg-muted/30 focus:bg-background transition-colors rounded-xl"
                          />
                          {form.formState.errors.title && (
                            <p className="text-xs text-red-400 flex items-center gap-1">
                              <X className="h-3 w-3" />
                              {form.formState.errors.title.message}
                            </p>
                          )}
                        </div>
                        <div className="space-y-2">
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <UserPlus className="h-4 w-4 text-primary" />
                            Invite Participant
                          </label>
                          <Input
                            {...form.register("inviteeEmail")}
                            type="email"
                            placeholder="colleague@company.com"
                            className="h-12 text-base border-border/50 bg-muted/30 focus:bg-background transition-colors rounded-xl"
                          />
                          {form.formState.errors.inviteeEmail && (
                            <p className="text-xs text-red-400 flex items-center gap-1">
                              <X className="h-3 w-3" />
                              {form.formState.errors.inviteeEmail.message}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Date Selection */}
                      <div className="space-y-3">
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <CalendarDays className="h-4 w-4 text-primary" />
                          Select Date
                        </label>
                        <div className="p-4 rounded-2xl bg-muted/30 border border-border/50">
                          <MiniCalendar
                            value={form.watch("date") ? new Date(form.watch("date")) : undefined}
                            onValueChange={(date) => {
                              if (date) {
                                form.setValue("date", format(date, "yyyy-MM-dd"));
                              }
                            }}
                            defaultStartDate={new Date()}
                            days={7}
                            className="w-full justify-center"
                          >
                            <MiniCalendarNavigation direction="prev" />
                            <MiniCalendarDays>
                              {(date) => <MiniCalendarDay key={date.toISOString()} date={date} />}
                            </MiniCalendarDays>
                            <MiniCalendarNavigation direction="next" />
                          </MiniCalendar>
                          {form.watch("date") && (
                            <div className="mt-3 pt-3 border-t border-border/50 text-center">
                              <span className="text-sm text-muted-foreground">Selected: </span>
                              <span className="text-sm font-medium">{format(new Date(form.watch("date")), "EEEE, MMMM d, yyyy")}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Time & Duration Row */}
                      <div className="grid gap-5 sm:grid-cols-2">
                        <div className="space-y-3">
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <Clock className="h-4 w-4 text-primary" />
                            Start Time
                          </label>
                          <input
                            {...form.register("time")}
                            type="time"
                            className="h-12 w-full rounded-xl border border-border/50 bg-muted/30 px-4 text-base focus:bg-background transition-colors [color-scheme:dark]"
                          />
                        </div>
                        <div className="space-y-3">
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <Timer className="h-4 w-4 text-primary" />
                            Duration
                          </label>
                          <div className="grid grid-cols-4 gap-2">
                            {DURATION_OPTIONS.map((opt) => (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => form.setValue("duration", opt.value)}
                                className={cn(
                                  "rounded-xl border px-2 py-3 text-sm font-medium transition-all",
                                  form.watch("duration") === opt.value
                                    ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                                    : "border-border/50 bg-muted/30 hover:bg-muted/50 hover:border-border"
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Recurrence */}
                      <div className="space-y-3">
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <Repeat className="h-4 w-4 text-primary" />
                          Repeat
                        </label>
                        <div className="flex flex-wrap gap-2">
                          {[
                            { value: "none", label: "Once" },
                            { value: "daily", label: "Daily" },
                            { value: "weekly", label: "Weekly" },
                            { value: "biweekly", label: "Bi-weekly" },
                            { value: "monthly", label: "Monthly" },
                          ].map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => form.setValue("recurrencePattern", opt.value as RecurrencePattern)}
                              className={cn(
                                "rounded-xl border px-4 py-2.5 text-sm font-medium transition-all",
                                form.watch("recurrencePattern") === opt.value
                                  ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                                  : "border-border/50 bg-muted/30 hover:bg-muted/50 hover:border-border"
                              )}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Recurrence End Date */}
                      <AnimatePresence>
                        {form.watch("recurrencePattern") !== "none" && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="space-y-3 overflow-hidden"
                          >
                            <label className="flex items-center gap-2 text-sm font-medium">
                              <Calendar className="h-4 w-4 text-primary" />
                              End Recurrence On
                            </label>
                            <div className="p-4 rounded-2xl bg-muted/30 border border-border/50">
                              <MiniCalendar
                                value={form.watch("recurrenceEndDate") ? new Date(form.watch("recurrenceEndDate") as string) : undefined}
                                onValueChange={(date) => {
                                  if (date) {
                                    form.setValue("recurrenceEndDate", format(date, "yyyy-MM-dd"));
                                  }
                                }}
                                defaultStartDate={form.watch("date") ? addDays(new Date(form.watch("date")), 7) : addDays(new Date(), 7)}
                                days={7}
                                className="w-full justify-center"
                              >
                                <MiniCalendarNavigation direction="prev" />
                                <MiniCalendarDays>
                                  {(date) => <MiniCalendarDay key={date.toISOString()} date={date} />}
                                </MiniCalendarDays>
                                <MiniCalendarNavigation direction="next" />
                              </MiniCalendar>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Description */}
                      <div className="space-y-3">
                        <label className="flex items-center gap-2 text-sm font-medium">
                          <FileText className="h-4 w-4 text-primary" />
                          Description
                          <span className="text-xs text-muted-foreground">(optional)</span>
                        </label>
                        <textarea
                          {...form.register("description")}
                          placeholder="Add meeting agenda, notes, or any details participants should know..."
                          rows={3}
                          className="w-full rounded-xl border border-border/50 bg-muted/30 px-4 py-3 text-sm resize-none focus:bg-background transition-colors"
                        />
                      </div>

                      {/* Action Buttons */}
                      <div className="flex gap-3 pt-4 border-t border-border/50">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={resetForm}
                          className="flex-1 h-12 text-base rounded-xl"
                        >
                          Cancel
                        </Button>
                        <LoadingButton
                          type="submit"
                          loading={isPending}
                          className="flex-1 h-12 text-base rounded-xl bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20"
                        >
                          <Video className="h-5 w-5 mr-2" />
                          Schedule Meeting
                        </LoadingButton>
                      </div>
                    </form>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Search */}
          {allMeetings.length > 0 && (
            <div className="relative">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search meetings..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-border/50 bg-muted/30 py-3 pl-11 pr-4 text-sm placeholder:text-muted-foreground focus:border-border focus:bg-background focus:outline-none transition-colors"
              />
            </div>
          )}

          {/* Upcoming Meetings */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-green-500/10">
                  <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                </div>
                <div>
                  <h2 className="text-base font-semibold">Upcoming Meetings</h2>
                  <p className="text-xs text-muted-foreground">{filteredUpcoming.length} scheduled</p>
                </div>
              </div>
            </div>

            {filteredUpcoming.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/50 bg-gradient-to-b from-muted/20 to-muted/5 py-16 text-center"
              >
                <div className="p-4 rounded-2xl bg-muted/50 mb-4">
                  <Calendar className="h-10 w-10 text-muted-foreground/50" />
                </div>
                <h3 className="text-base font-semibold">No upcoming meetings</h3>
                <p className="text-sm text-muted-foreground mt-1 max-w-xs">
                  {searchQuery
                    ? "No meetings match your search"
                    : "Your schedule is clear. Ready to plan something?"}
                </p>
                {!searchQuery && (
                  <Button
                    onClick={() => setShowForm(true)}
                    className="mt-6 h-11 px-6 rounded-xl gap-2 shadow-lg shadow-primary/20"
                  >
                    <Plus className="h-4 w-4" />
                    Schedule Meeting
                  </Button>
                )}
              </motion.div>
            ) : (
              <div className="space-y-3">
                {filteredUpcoming.map((meeting: any, index: number) => (
                  <motion.div
                    key={meeting.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <MeetingRow
                      meeting={meeting}
                      onDelete={() => deleteSchedule(meeting.id)}
                      onCopyLink={() =>
                        meeting.meetingLink && copyMeetingLink(meeting.meetingLink)
                      }
                      onResend={() => resendInvitation(meeting.id)}
                      onEdit={() => handleEditMeeting(meeting)}
                      isResending={isResending}
                    />
                  </motion.div>
                ))}
              </div>
            )}
          </div>

          {/* Past Meetings */}
          {filteredPast.length > 0 && (
            <div className="space-y-4 pt-4 border-t border-border/50">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-muted">
                  <div className="h-2 w-2 rounded-full bg-muted-foreground" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-muted-foreground">Past Meetings</h2>
                  <p className="text-xs text-muted-foreground">{filteredPast.length} completed</p>
                </div>
              </div>

              <div className="space-y-2">
                {filteredPast.slice(0, 10).map((meeting: any, index: number) => (
                  <motion.div
                    key={meeting.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: index * 0.03 }}
                  >
                    <MeetingRow
                      meeting={meeting}
                      onDelete={() => deleteSchedule(meeting.id)}
                      onCopyLink={() =>
                        meeting.meetingLink && copyMeetingLink(meeting.meetingLink)
                      }
                      isPast
                    />
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

const MeetingRow = ({
  meeting,
  onDelete,
  onCopyLink,
  onResend,
  onEdit,
  isResending,
  isPast,
}: {
  meeting: any;
  onDelete: () => void;
  onCopyLink?: () => void;
  onResend?: () => void;
  onEdit?: () => void;
  isResending?: boolean;
  isPast?: boolean;
}) => {
  const scheduledDate = new Date(meeting.scheduledAt);
  const isToday =
    format(scheduledDate, "yyyy-MM-dd") === format(new Date(), "yyyy-MM-dd");
  const isTomorrow =
    format(scheduledDate, "yyyy-MM-dd") ===
    format(addDays(new Date(), 1), "yyyy-MM-dd");

  const getDateLabel = () => {
    if (isPast) return format(scheduledDate, "MMM d, yyyy");
    if (isToday) return "Today";
    if (isTomorrow) return "Tomorrow";
    return format(scheduledDate, "EEE, MMM d");
  };

  return (
    <div
      className={cn(
        "group flex items-center gap-4 rounded-2xl border p-5 transition-all duration-200",
        isPast
          ? "opacity-60 border-border/30 bg-muted/10 hover:bg-muted/20"
          : "border-border/50 bg-gradient-to-r from-muted/30 to-muted/10 hover:border-border hover:shadow-lg hover:shadow-black/5"
      )}
    >
      {/* Date indicator */}
      <div
        className={cn(
          "flex h-14 w-14 flex-shrink-0 flex-col items-center justify-center rounded-xl ring-1 ring-inset",
          isPast
            ? "bg-muted/50 ring-border/30"
            : isToday
              ? "bg-green-500/10 ring-green-500/20"
              : isTomorrow
                ? "bg-amber-500/10 ring-amber-500/20"
                : "bg-primary/10 ring-primary/20"
        )}
      >
        <span
          className={cn(
            "text-[10px] font-semibold uppercase tracking-wide",
            isPast
              ? "text-muted-foreground"
              : isToday
                ? "text-green-500"
                : isTomorrow
                  ? "text-amber-500"
                  : "text-primary"
          )}
        >
          {format(scheduledDate, "MMM")}
        </span>
        <span
          className={cn(
            "text-xl font-bold leading-none",
            isPast
              ? "text-muted-foreground"
              : isToday
                ? "text-green-500"
                : isTomorrow
                  ? "text-amber-500"
                  : "text-primary"
          )}
        >
          {format(scheduledDate, "d")}
        </span>
      </div>

      {/* Meeting Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold truncate">{meeting.title}</h3>
          {meeting.recurrence && (
            <div className="p-1 rounded-md bg-muted">
              <Repeat className="h-3 w-3 text-muted-foreground" />
            </div>
          )}
        </div>
        <div className="flex items-center gap-4 mt-1.5 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Clock className="h-3.5 w-3.5" />
            {format(scheduledDate, "h:mm a")}
          </span>
          <span className="flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5" />
            {meeting.duration} min
          </span>
          {meeting.inviteeEmail && (
            <span className="flex items-center gap-1.5 truncate">
              <Mail className="h-3.5 w-3.5" />
              <span className="truncate max-w-[150px]">{meeting.inviteeEmail}</span>
            </span>
          )}
        </div>

        {/* Tags */}
        <div className="flex items-center gap-2 mt-3">
          {meeting.role === "invitee" && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-500 ring-1 ring-inset ring-blue-500/20">
              <Users className="h-3 w-3" />
              Invited
            </span>
          )}
          {meeting.emailSent && !isPast && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-500 ring-1 ring-inset ring-green-500/20">
              <Check className="h-3 w-3" />
              Sent
            </span>
          )}
          {isToday && !isPast && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-green-500/10 px-2.5 py-1 text-xs font-medium text-green-500 ring-1 ring-inset ring-green-500/20 animate-pulse">
              <Video className="h-3 w-3" />
              Today
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all duration-200">
        {meeting.meetingLink && !isPast && (
          <a
            href={meeting.meetingLink}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 hover:bg-primary/20 transition-colors"
            title="Join Meeting"
          >
            <ExternalLink className="h-4 w-4 text-primary" />
          </a>
        )}
        {meeting.meetingLink && (
          <button
            onClick={onCopyLink}
            className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-muted transition-colors"
            title="Copy link"
          >
            <Copy className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
        {onEdit && meeting.role === "creator" && !isPast && (
          <button
            onClick={onEdit}
            className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-muted transition-colors"
            title="Edit"
          >
            <Pencil className="h-4 w-4 text-muted-foreground" />
          </button>
        )}
        {onResend && meeting.role === "creator" && !isPast && (
          <button
            onClick={onResend}
            className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-muted transition-colors"
            title="Resend invitation"
            disabled={isResending}
          >
            <RefreshCw
              className={cn(
                "h-4 w-4 text-muted-foreground",
                isResending && "animate-spin"
              )}
            />
          </button>
        )}
        {meeting.role === "creator" && (
          <button
            onClick={onDelete}
            className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-red-500/10 transition-colors"
            title="Delete"
          >
            <Trash2 className="h-4 w-4 text-red-500" />
          </button>
        )}
      </div>

      {/* Mobile Join Button */}
      {meeting.meetingLink && !isPast && (
        <a
          href={meeting.meetingLink}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-shrink-0 sm:hidden p-2 rounded-xl bg-primary/10"
        >
          <ChevronRight className="h-5 w-5 text-primary" />
        </a>
      )}
    </div>
  );
};

export default ScheduleSection;
