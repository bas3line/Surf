"use client";

import { useState } from "react";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { ScrollArea } from "@surf/ui/components/scroll-area";
import { Checkbox } from "@surf/ui/components/checkbox";
import { Label } from "@surf/ui/components/label";
import { Switch } from "@surf/ui/components/switch";
import { cn } from "@surf/ui/lib/utils";
import {
  BarChart3,
  Plus,
  X,
  Check,
  Lock,
  Unlock,
  Trash2,
  Users,
  Loader2,
} from "lucide-react";
import { POLLS_QUERY } from "@/lib/QUERIES";
import type { Poll, PollOption } from "@/lib/types";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

interface PollsPanelProps {
  callId: string;
  socket: WebSocket | null;
  userId: string;
  isCreator: boolean;
}

export function PollsPanel({ callId, socket, userId, isCreator }: PollsPanelProps) {
  const queryClient = useQueryClient();
  const [isCreating, setIsCreating] = useState(false);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string[]>>({});

  // Fetch polls
  const { data: polls = [], isLoading } = useQuery({
    queryKey: ["polls", callId],
    queryFn: () => POLLS_QUERY.getPolls(callId),
    enabled: !!callId,
    refetchInterval: 5000, // Refresh every 5 seconds
  });

  // Create poll mutation
  const createMutation = useMutation({
    mutationFn: POLLS_QUERY.createPoll,
    onSuccess: (poll) => {
      queryClient.invalidateQueries({ queryKey: ["polls", callId] });
      setIsCreating(false);
      setQuestion("");
      setOptions(["", ""]);
      setAllowMultiple(false);
      setIsAnonymous(false);
      alertToast.success("Poll created");

      // Broadcast to other participants
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: "poll",
            callId,
            action: "created",
            pollId: poll.id,
          })
        );
      }
    },
    onError: () => {
      alertToast.error("Failed to create poll");
    },
  });

  // Vote mutation
  const voteMutation = useMutation({
    mutationFn: ({ pollId, optionIds }: { pollId: string; optionIds: string[] }) =>
      POLLS_QUERY.vote(pollId, optionIds),
    onSuccess: (_, { pollId }) => {
      queryClient.invalidateQueries({ queryKey: ["polls", callId] });

      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(
          JSON.stringify({
            type: "poll",
            callId,
            action: "voted",
            pollId,
          })
        );
      }
    },
    onError: () => {
      alertToast.error("Failed to vote");
    },
  });

  // Close/reopen poll mutation
  const togglePollMutation = useMutation({
    mutationFn: ({ pollId, close }: { pollId: string; close: boolean }) =>
      close ? POLLS_QUERY.closePoll(pollId) : POLLS_QUERY.reopenPoll(pollId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["polls", callId] });
    },
    onError: () => {
      alertToast.error("Failed to update poll status");
    },
  });

  // Delete poll mutation
  const deleteMutation = useMutation({
    mutationFn: POLLS_QUERY.deletePoll,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["polls", callId] });
      alertToast.success("Poll deleted");
    },
    onError: () => {
      alertToast.error("Failed to delete poll");
    },
  });

  // Listen for poll updates from other participants
  useEffect(() => {
    if (!socket) return;

    const handleMessage = (event: MessageEvent) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "poll" && data.callId === callId) {
          queryClient.invalidateQueries({ queryKey: ["polls", callId] });
        }
      } catch {}
    };

    socket.addEventListener("message", handleMessage);
    return () => socket.removeEventListener("message", handleMessage);
  }, [socket, callId, queryClient]);

  const handleCreatePoll = () => {
    const validOptions = options.filter((o) => o.trim());
    if (!question.trim() || validOptions.length < 2) {
      alertToast.error("Please enter a question and at least 2 options");
      return;
    }

    createMutation.mutate({
      callId,
      question: question.trim(),
      options: validOptions,
      allowMultipleAnswers: allowMultiple,
      isAnonymous,
    });
  };

  const handleVote = (poll: Poll) => {
    const selected = selectedOptions[poll.id] || [];
    if (selected.length === 0) {
      alertToast.error("Please select an option");
      return;
    }

    voteMutation.mutate({ pollId: poll.id, optionIds: selected });
  };

  const toggleOption = (pollId: string, optionId: string, allowMultiple: boolean) => {
    setSelectedOptions((prev) => {
      const current = prev[pollId] || [];

      if (allowMultiple) {
        if (current.includes(optionId)) {
          return { ...prev, [pollId]: current.filter((id) => id !== optionId) };
        }
        return { ...prev, [pollId]: [...current, optionId] };
      }

      return { ...prev, [pollId]: [optionId] };
    });
  };

  const addOption = () => {
    if (options.length < 10) {
      setOptions([...options, ""]);
    }
  };

  const removeOption = (index: number) => {
    if (options.length > 2) {
      setOptions(options.filter((_, i) => i !== index));
    }
  };

  const updateOption = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b p-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5" />
          <span className="font-semibold">Polls</span>
        </div>
        {!isCreating && (
          <Button size="sm" onClick={() => setIsCreating(true)}>
            <Plus className="mr-1 h-4 w-4" />
            Create Poll
          </Button>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div className="space-y-4 p-3">
          {/* Create poll form */}
          {isCreating && (
            <div className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <span className="font-medium">New Poll</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={() => setIsCreating(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <Input
                placeholder="Ask a question..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />

              <div className="space-y-2">
                {options.map((option, index) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      placeholder={`Option ${index + 1}`}
                      value={option}
                      onChange={(e) => updateOption(index, e.target.value)}
                    />
                    {options.length > 2 && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeOption(index)}
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                ))}
                {options.length < 10 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={addOption}
                    className="w-full"
                  >
                    <Plus className="mr-1 h-4 w-4" />
                    Add Option
                  </Button>
                )}
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Switch
                    id="multiple"
                    checked={allowMultiple}
                    onCheckedChange={setAllowMultiple}
                  />
                  <Label htmlFor="multiple" className="text-sm">
                    Allow multiple answers
                  </Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch
                    id="anonymous"
                    checked={isAnonymous}
                    onCheckedChange={setIsAnonymous}
                  />
                  <Label htmlFor="anonymous" className="text-sm">
                    Anonymous
                  </Label>
                </div>
              </div>

              <Button
                className="w-full"
                onClick={handleCreatePoll}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Create Poll
              </Button>
            </div>
          )}

          {/* Polls list */}
          {polls.length === 0 && !isCreating ? (
            <div className="text-muted-foreground py-8 text-center">
              No polls yet. Create one to get started.
            </div>
          ) : (
            polls.map((poll) => (
              <PollCard
                key={poll.id}
                poll={poll}
                userId={userId}
                isCreator={isCreator}
                selectedOptions={selectedOptions[poll.id] || []}
                onToggleOption={(optionId) =>
                  toggleOption(poll.id, optionId, poll.allowMultipleAnswers)
                }
                onVote={() => handleVote(poll)}
                onToggleStatus={(close) =>
                  togglePollMutation.mutate({ pollId: poll.id, close })
                }
                onDelete={() => deleteMutation.mutate(poll.id)}
                isVoting={voteMutation.isPending}
              />
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

interface PollCardProps {
  poll: Poll;
  userId: string;
  isCreator: boolean;
  selectedOptions: string[];
  onToggleOption: (optionId: string) => void;
  onVote: () => void;
  onToggleStatus: (close: boolean) => void;
  onDelete: () => void;
  isVoting: boolean;
}

function PollCard({
  poll,
  userId,
  isCreator,
  selectedOptions,
  onToggleOption,
  onVote,
  onToggleStatus,
  onDelete,
  isVoting,
}: PollCardProps) {
  const hasVoted = poll.options.some((o) => o.hasVoted);
  const canManage = isCreator || poll.createdBy === userId;
  const isClosed = poll.status === "closed";

  const totalVotes = poll.options.reduce((sum, o) => sum + o.voteCount, 0);

  return (
    <div className="rounded-lg border p-4">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <p className="font-medium">{poll.question}</p>
          <p className="text-muted-foreground text-xs">
            by {poll.creatorName} • {poll.totalVoters} voter
            {poll.totalVoters !== 1 ? "s" : ""}
            {poll.allowMultipleAnswers && " • Multiple choice"}
            {poll.isAnonymous && " • Anonymous"}
          </p>
        </div>
        {isClosed && (
          <span className="bg-muted text-muted-foreground rounded px-2 py-0.5 text-xs">
            Closed
          </span>
        )}
      </div>

      <div className="space-y-2">
        {poll.options.map((option) => {
          const percentage =
            totalVotes > 0 ? Math.round((option.voteCount / totalVotes) * 100) : 0;
          const isSelected = selectedOptions.includes(option.id);

          return (
            <div key={option.id}>
              <button
                onClick={() => !isClosed && !hasVoted && onToggleOption(option.id)}
                disabled={isClosed || hasVoted}
                className={cn(
                  "relative w-full overflow-hidden rounded-lg border p-3 text-left transition-colors",
                  !isClosed && !hasVoted && "hover:bg-muted/50 cursor-pointer",
                  isSelected && "border-primary",
                  option.hasVoted && "border-primary bg-primary/5"
                )}
              >
                {/* Progress bar background */}
                {(hasVoted || isClosed) && (
                  <div
                    className="bg-primary/10 absolute inset-0"
                    style={{ width: `${percentage}%` }}
                  />
                )}

                <div className="relative flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {!hasVoted && !isClosed && (
                      <div
                        className={cn(
                          "h-4 w-4 rounded border",
                          poll.allowMultipleAnswers ? "rounded" : "rounded-full",
                          isSelected && "border-primary bg-primary"
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3 text-white" />}
                      </div>
                    )}
                    <span>{option.text}</span>
                    {option.hasVoted && (
                      <Check className="text-primary h-4 w-4" />
                    )}
                  </div>
                  {(hasVoted || isClosed) && (
                    <span className="text-muted-foreground text-sm">
                      {option.voteCount} ({percentage}%)
                    </span>
                  )}
                </div>

                {/* Show voters if not anonymous */}
                {!poll.isAnonymous && option.voters && option.voters.length > 0 && (
                  <div className="text-muted-foreground mt-1 flex items-center gap-1 text-xs">
                    <Users className="h-3 w-3" />
                    {option.voters.map((v) => v.name).join(", ")}
                  </div>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Actions */}
      <div className="mt-3 flex items-center justify-between">
        {!hasVoted && !isClosed ? (
          <Button
            size="sm"
            onClick={onVote}
            disabled={selectedOptions.length === 0 || isVoting}
          >
            {isVoting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Vote
          </Button>
        ) : (
          <div />
        )}

        {canManage && (
          <div className="flex gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={() => onToggleStatus(!isClosed)}
              title={isClosed ? "Reopen poll" : "Close poll"}
            >
              {isClosed ? (
                <Unlock className="h-4 w-4" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-destructive h-8 w-8"
              onClick={onDelete}
              title="Delete poll"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
