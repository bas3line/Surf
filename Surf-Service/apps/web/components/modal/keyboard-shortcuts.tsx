"use client"

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@surf/ui/components/dialog"
import { useModal } from "@/hooks/use-modal"
import { useEffect } from "react"

const shortcuts = [
  {
    category: "General",
    items: [
      { keys: ["?"], description: "Show keyboard shortcuts" },
      { keys: ["Ctrl", "K"], description: "Open search" },
      { keys: ["Esc"], description: "Close modal / Cancel" },
    ],
  },
  {
    category: "Call Controls",
    items: [
      { keys: ["M"], description: "Toggle microphone" },
      { keys: ["V"], description: "Toggle camera" },
      { keys: ["L"], description: "Leave call" },
      { keys: ["S"], description: "Toggle screen share" },
      { keys: ["C"], description: "Toggle chat" },
      { keys: ["P"], description: "Toggle participants" },
    ],
  },
  {
    category: "Navigation",
    items: [
      { keys: ["G", "H"], description: "Go to Home" },
      { keys: ["G", "C"], description: "Go to Contacts" },
      { keys: ["G", "S"], description: "Go to Schedule" },
      { keys: ["G", "R"], description: "Go to Recordings" },
    ],
  },
]

export function KeyboardShortcutsModal() {
  const { isOpen, onClose, type } = useModal()
  const isModalOpen = isOpen && type === "keyboard-shortcuts"

  // Listen for ? key to open the modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "?" &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target as HTMLElement)?.isContentEditable
      ) {
        e.preventDefault()
        // Toggle the modal if already open
        if (isModalOpen) {
          onClose()
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isModalOpen, onClose])

  return (
    <Dialog open={isModalOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold font-[family-name:var(--font-bebas)] tracking-wider">
            KEYBOARD SHORTCUTS
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {shortcuts.map((section) => (
            <div key={section.category}>
              <h3 className="text-sm font-medium text-muted-foreground mb-3 font-[family-name:var(--font-space-grotesk)]">
                {section.category}
              </h3>
              <div className="space-y-2">
                {section.items.map((shortcut, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between py-2 px-3 rounded-lg hover:bg-muted/50 transition-colors"
                  >
                    <span className="text-sm text-foreground font-[family-name:var(--font-space-grotesk)]">
                      {shortcut.description}
                    </span>
                    <div className="flex items-center gap-1">
                      {shortcut.keys.map((key, keyIndex) => (
                        <span key={keyIndex} className="flex items-center">
                          <kbd className="px-2 py-1 text-xs font-mono bg-muted border border-border rounded-md text-muted-foreground min-w-[24px] text-center">
                            {key}
                          </kbd>
                          {keyIndex < shortcut.keys.length - 1 && (
                            <span className="mx-1 text-muted-foreground">+</span>
                          )}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border pt-4">
          <p className="text-xs text-muted-foreground text-center font-[family-name:var(--font-space-grotesk)]">
            Press <kbd className="px-1.5 py-0.5 text-xs font-mono bg-muted border border-border rounded">?</kbd> anywhere to show this dialog
          </p>
        </div>
      </DialogContent>
    </Dialog>
  )
}
