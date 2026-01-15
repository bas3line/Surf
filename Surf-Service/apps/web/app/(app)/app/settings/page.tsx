"use client";

import { useSession, useRefreshSession } from "@/components/providers/session";
import { Button } from "@surf/ui/components/button";
import { Input } from "@surf/ui/components/input";
import { Label } from "@surf/ui/components/label";
import { Switch } from "@surf/ui/components/switch";
import { UserProfile } from "@surf/ui/components/use-profile";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogPopup,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPanel,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@surf/ui/components/alert-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import { alertToast } from "@surf/ui/lib/alert-toast";
import CalendarSettings from "@/components/app/section/calendar-settings";
import { useRouter } from "next/navigation";
import { Camera, Loader2, LogOut, Mic, MicOff, Video, VideoOff } from "lucide-react";
import { authClient } from "@surf/auth/auth-client";

type UserSettings = {
  emailNotifications: boolean;
  callInviteNotifications: boolean;
  contactRequestNotifications: boolean;
  meetingReminderNotifications: boolean;
  muteOnJoin: boolean;
  videoOffOnJoin: boolean;
};

type AccountInfo = {
  hasPassword: boolean;
  connectedAccounts: { provider: string; email?: string }[];
};

export default function SettingsPage() {
  const session = useSession();
  const user = session?.user;
  const router = useRouter();
  const refreshSession = useRefreshSession();

  const [isEditingName, setIsEditingName] = useState(false);
  const [name, setName] = useState(user?.name || "");
  const [profileLoading, setProfileLoading] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);

  const [accountInfo, setAccountInfo] = useState<AccountInfo | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  useEffect(() => {
    if (user?.name) setName(user.name);
  }, [user?.name]);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/settings`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
      }
    } catch (error) {
      console.error("Failed to fetch settings:", error);
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  const fetchAccountInfo = useCallback(async () => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/settings/account`,
        { credentials: "include" }
      );
      if (res.ok) {
        const data = await res.json();
        setAccountInfo(data);
      }
    } catch (error) {
      console.error("Failed to fetch account info:", error);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    fetchAccountInfo();
  }, [fetchSettings, fetchAccountInfo]);

  if (!user) return null;

  const handleUpdateProfile = async () => {
    if (!name.trim()) {
      alertToast.error("Name cannot be empty");
      return;
    }
    setProfileLoading(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/auth/update-profile`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ name }),
        }
      );
      if (!res.ok) throw new Error("Failed to update profile");
      await refreshSession();
      alertToast.success("Profile updated");
      setIsEditingName(false);
    } catch {
      alertToast.error("Failed to update profile");
    } finally {
      setProfileLoading(false);
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      alertToast.error("Please select an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alertToast.error("Image must be less than 5MB");
      return;
    }
    setImageLoading(true);
    try {
      const formData = new FormData();
      formData.append("image", file);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/auth/update-profile-image`,
        { method: "PATCH", credentials: "include", body: formData }
      );
      if (!res.ok) throw new Error("Failed to update profile image");
      await refreshSession();
      alertToast.success("Profile image updated");
    } catch {
      alertToast.error("Failed to update profile image");
    } finally {
      setImageLoading(false);
    }
  };

  const updateSetting = async (key: keyof UserSettings, value: boolean) => {
    if (!settings) return;
    const previousValue = settings[key];
    setSettings({ ...settings, [key]: value });
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/settings`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ [key]: value }),
        }
      );
      if (!res.ok) {
        setSettings({ ...settings, [key]: previousValue });
        alertToast.error("Failed to update setting");
      }
    } catch {
      setSettings({ ...settings, [key]: previousValue });
      alertToast.error("Failed to update setting");
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      alertToast.error("Passwords do not match");
      return;
    }
    if (newPassword.length < 8) {
      alertToast.error("Password must be at least 8 characters");
      return;
    }
    setPasswordLoading(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/settings/change-password`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        alertToast.error(data.message || "Failed to change password");
        return;
      }
      alertToast.success("Password changed");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch {
      alertToast.error("Failed to change password");
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== "DELETE MY ACCOUNT") {
      alertToast.error("Please type 'DELETE MY ACCOUNT' to confirm");
      return;
    }
    setDeleteLoading(true);
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/settings/account`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ confirmText: deleteConfirmText }),
        }
      );
      if (!res.ok) {
        const data = await res.json();
        alertToast.error(data.message || "Failed to delete account");
        return;
      }
      alertToast.success("Account deleted");
      router.push("/home");
    } catch {
      alertToast.error("Failed to delete account");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleLogout = async () => {
    setLogoutLoading(true);
    try {
      await authClient.signOut();
      router.push("/home");
    } catch {
      alertToast.error("Failed to log out");
      setLogoutLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-auto bg-background">
      <div className="mx-auto w-full max-w-xl px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-lg font-semibold">Settings</h1>
          <p className="text-xs text-muted-foreground">
            Manage your account
          </p>
        </div>

        <div className="space-y-6">
          {/* Profile Section */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-4">
              <div
                className="relative cursor-pointer group shrink-0"
                onClick={() => fileInputRef.current?.click()}
              >
                <UserProfile
                  name={user.name}
                  url={user.image}
                  className="h-14 w-14"
                  size="lg"
                />
                <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/0 transition group-hover:bg-black/50">
                  <Camera className="h-4 w-4 text-white opacity-0 group-hover:opacity-100 transition" />
                </div>
                {imageLoading && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50">
                    <Loader2 className="h-4 w-4 animate-spin text-white" />
                  </div>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleImageChange}
                  disabled={imageLoading}
                />
              </div>
              <div className="flex-1 min-w-0">
                {isEditingName ? (
                  <div className="flex items-center gap-2">
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="h-8 text-sm"
                      disabled={profileLoading}
                      autoFocus
                      onKeyDown={(e) => e.key === "Enter" && handleUpdateProfile()}
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={handleUpdateProfile}
                      disabled={profileLoading}
                      className="h-8 px-2"
                    >
                      {profileLoading ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        "Save"
                      )}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-2"
                      onClick={() => {
                        setIsEditingName(false);
                        setName(user.name || "");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div>
                    <p
                      className="text-sm font-medium cursor-pointer hover:underline truncate"
                      onClick={() => setIsEditingName(true)}
                    >
                      {user.name}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Call Defaults */}
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-medium text-muted-foreground mb-3">
              Call Defaults
            </h2>
            {settingsLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : settings ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {settings.muteOnJoin ? (
                      <MicOff className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <Mic className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-sm">Start muted</span>
                  </div>
                  <Switch
                    checked={settings.muteOnJoin}
                    onCheckedChange={(v) => updateSetting("muteOnJoin", v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {settings.videoOffOnJoin ? (
                      <VideoOff className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <Video className="h-4 w-4 text-muted-foreground" />
                    )}
                    <span className="text-sm">Start with camera off</span>
                  </div>
                  <Switch
                    checked={settings.videoOffOnJoin}
                    onCheckedChange={(v) => updateSetting("videoOffOnJoin", v)}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Notifications */}
          <div className="rounded-xl border border-border bg-card p-4">
            <h2 className="text-xs font-medium text-muted-foreground mb-3">
              Notifications
            </h2>
            {settingsLoading ? (
              <div className="flex items-center justify-center py-4">
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              </div>
            ) : settings ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm">Email notifications</span>
                  <Switch
                    checked={settings.emailNotifications}
                    onCheckedChange={(v) => updateSetting("emailNotifications", v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm">Call invitations</span>
                  <Switch
                    checked={settings.callInviteNotifications}
                    onCheckedChange={(v) => updateSetting("callInviteNotifications", v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm">Contact requests</span>
                  <Switch
                    checked={settings.contactRequestNotifications}
                    onCheckedChange={(v) => updateSetting("contactRequestNotifications", v)}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm">Meeting reminders</span>
                  <Switch
                    checked={settings.meetingReminderNotifications}
                    onCheckedChange={(v) => updateSetting("meetingReminderNotifications", v)}
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Calendar Integration */}
          <div className="rounded-xl border border-border bg-card p-4">
            <CalendarSettings />
          </div>

          {/* Password Change (if applicable) */}
          {accountInfo?.hasPassword && (
            <div className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-xs font-medium text-muted-foreground mb-3">
                Change Password
              </h2>
              <div className="space-y-3">
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                  className="h-9 text-sm"
                />
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password"
                  className="h-9 text-sm"
                />
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="h-9 text-sm"
                />
                <Button
                  size="sm"
                  onClick={handleChangePassword}
                  disabled={passwordLoading || !currentPassword || !newPassword || !confirmPassword}
                  className="w-full"
                >
                  {passwordLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Update Password"
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Connected Accounts */}
          {accountInfo?.connectedAccounts && accountInfo.connectedAccounts.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-xs font-medium text-muted-foreground mb-3">
                Connected Accounts
              </h2>
              <div className="space-y-2">
                {accountInfo.connectedAccounts.map((account) => (
                  <div
                    key={account.provider}
                    className="flex items-center justify-between py-1"
                  >
                    <span className="text-sm capitalize">{account.provider}</span>
                    <span className="text-xs text-green-600">Connected</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Logout */}
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Log out</p>
                <p className="text-xs text-muted-foreground">
                  Sign out of your account
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                disabled={logoutLoading}
              >
                {logoutLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    <LogOut className="h-4 w-4 mr-2" />
                    Log out
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Delete Account</p>
                <p className="text-xs text-muted-foreground">
                  Permanently delete your account and data
                </p>
              </div>
              <AlertDialog>
                <AlertDialogTrigger
                  render={<Button variant="destructive" size="sm">Delete</Button>}
                />
                <AlertDialogPopup>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete account?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This action cannot be undone. Your account and all data will be permanently deleted.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogPanel>
                    <Label htmlFor="delete-confirm" className="text-sm">
                      Type <span className="font-mono font-bold">DELETE MY ACCOUNT</span> to confirm
                    </Label>
                    <Input
                      id="delete-confirm"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE MY ACCOUNT"
                      className="mt-2"
                    />
                  </AlertDialogPanel>
                  <AlertDialogFooter>
                    <AlertDialogCancel onClick={() => setDeleteConfirmText("")}>
                      Cancel
                    </AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleDeleteAccount}
                      disabled={deleteConfirmText !== "DELETE MY ACCOUNT" || deleteLoading}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {deleteLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "Delete"
                      )}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogPopup>
              </AlertDialog>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
