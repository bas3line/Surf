"use client";

import { useSession, useRefreshSession } from "@/components/providers/session";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { UserProfile } from "@surf/ui/components/use-profile";
import { useRef, useState } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import { FiCamera, FiEdit2, FiCheck, FiX } from "react-icons/fi";

export default function ProfilePage() {
  const session = useSession();
  const user = session?.user;
  const refreshSession = useRefreshSession();
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user?.name || "");
  const [loading, setLoading] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!user) {
    return null;
  }

  const handleUpdateProfile = async () => {
    if (!name.trim()) {
      alertToast.error("Name cannot be empty");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/auth/update-profile`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ name }),
        }
      );

      if (!res.ok) {
        throw new Error("Failed to update profile");
      }
      await refreshSession();
      alertToast.success("Profile updated successfully");
      setIsEditing(false);
    } catch (error) {
      alertToast.error("Failed to update profile");
    } finally {
      setLoading(false);
    }
  };

  const handleImageClick = () => {
    fileInputRef.current?.click();
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      alertToast.error("Please select an image file");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alertToast.error("Image size must be less than 5MB");
      return;
    }

    setImageLoading(true);
    try {
      const formData = new FormData();
      formData.append("image", file);

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/auth/update-profile-image`,
        {
          method: "PATCH",
          credentials: "include",
          body: formData,
        }
      );

      if (!res.ok) {
        throw new Error("Failed to update profile image");
      }

      await refreshSession();
      alertToast.success("Profile image updated successfully");
    } catch (error) {
      alertToast.error("Failed to update profile image");
    } finally {
      setImageLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-background overflow-hidden">
      <div className="px-10">
        <div className="mx-auto max-w-md py-16">
          {/* Header */}
          <div className="mb-8 flex items-center justify-center gap-4">
            <div className="h-px w-8 bg-gradient-to-r from-transparent to-foreground/30" />
            <span className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">
              Profile
            </span>
            <div className="h-px w-8 bg-gradient-to-l from-transparent to-foreground/30" />
          </div>

          <div className="flex flex-col items-center gap-6 text-center">
            {/* Profile Image */}
            <div
              className="group relative cursor-pointer rounded-2xl border border-border bg-muted/20 p-2 transition-all hover:border-border/80 hover:bg-muted/40"
              onClick={handleImageClick}
            >
              <div className="relative h-28 w-28">
                <UserProfile name={user.name} url={user.image} className="h-full w-full rounded-xl" size="lg" />
                <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/0 transition-colors group-hover:bg-black/40">
                  <FiCamera className="hidden h-7 w-7 text-foreground group-hover:block" />
                </div>
                {imageLoading && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/40">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-foreground border-t-transparent" />
                  </div>
                )}
              </div>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept="image/*"
                onChange={handleImageChange}
                disabled={imageLoading}
              />
            </div>

            {/* Name & Email */}
            <div className="space-y-2">
              {isEditing ? (
                <div className="flex items-center gap-2">
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-10 rounded-xl border-border bg-muted/20 text-xl text-foreground placeholder:text-muted-foreground focus:border-border/80"
                    disabled={loading}
                  />
                  <Button
                    size="icon"
                    onClick={handleUpdateProfile}
                    disabled={loading}
                    className="rounded-xl bg-muted hover:bg-muted/80"
                  >
                    <FiCheck className="h-4 w-4 text-foreground" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => {
                      setIsEditing(false);
                      setName(user.name);
                    }}
                    disabled={loading}
                    className="rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <FiX className="h-4 w-4" />
                  </Button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2">
                  <h1 className="text-2xl font-semibold text-foreground">{user.name}</h1>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => setIsEditing(true)}
                    className="rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <FiEdit2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
              <p className="text-muted-foreground">{user.email}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
