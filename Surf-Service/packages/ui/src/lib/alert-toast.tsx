"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertToast } from "@call/ui/components/alert-toast";

type AlertVariant = "success" | "warning" | "info" | "error";
type StyleVariant = "default" | "filled";

interface AlertToastOptions {
  description?: string;
  duration?: number;
  styleVariant?: StyleVariant;
}

/**
 * Show an alert toast with the AlertToast component
 */
export const showAlertToast = (
  variant: AlertVariant,
  title: string,
  options?: AlertToastOptions
) => {
  const { description, duration = 5000, styleVariant = "default" } = options || {};

  return toast.custom(
    (id) => (
      <AlertToast
        variant={variant}
        styleVariant={styleVariant}
        title={title}
        description={description}
        onClose={() => toast.dismiss(id)}
      />
    ),
    { duration }
  );
};

/**
 * Alert toast helpers for common variants
 */
export const alertToast = {
  success: (title: string, options?: Omit<AlertToastOptions, "variant">) =>
    showAlertToast("success", title, options),

  error: (title: string, options?: Omit<AlertToastOptions, "variant">) =>
    showAlertToast("error", title, options),

  warning: (title: string, options?: Omit<AlertToastOptions, "variant">) =>
    showAlertToast("warning", title, options),

  info: (title: string, options?: Omit<AlertToastOptions, "variant">) =>
    showAlertToast("info", title, options),
};
