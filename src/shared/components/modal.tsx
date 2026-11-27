"use client";

import React, { useEffect, useId } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  maxWidth?: "sm" | "md" | "lg" | "xl" | "2xl";
}

export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = "lg",
}: ModalProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    }
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: "max-w-sm",
    md: "max-w-md",
    lg: "max-w-lg",
    xl: "max-w-xl",
    "2xl": "max-w-2xl",
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-sundawa-navy/65 backdrop-blur-[2px] animate-in fade-in duration-150"
    >
      <div
        className={cn(
          "w-full bg-white rounded-xl shadow-xl border border-sundawa-border overflow-hidden flex flex-col max-h-[90dvh]",
          maxWidthClasses[maxWidth]
        )}
      >
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-sundawa-border bg-sundawa-bg/60">
          <div>
            <h3 id={titleId} className="text-base font-bold text-sundawa-text">
              {title}
            </h3>
            {description && (
              <p id={descId} className="text-xs text-sundawa-muted mt-0.5">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="min-h-11 min-w-11 -mr-2 -my-1.5 inline-flex items-center justify-center rounded-lg text-sundawa-muted hover:text-sundawa-text hover:bg-slate-200/70 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
