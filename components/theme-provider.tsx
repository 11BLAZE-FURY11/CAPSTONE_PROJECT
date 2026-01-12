"use client";

import * as React from "react";
import { ThemeProvider as NextThemesProvider, type ThemeProviderProps } from "next-themes";

/**
 * Theme Provider Component
 * 
 * Wraps the application with next-themes ThemeProvider to enable
 * dark mode support with:
 * - System preference detection
 * - LocalStorage persistence
 * - No flash of unstyled content
 * - Smooth theme transitions
 */
export function ThemeProvider({ children, ...props }: ThemeProviderProps) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange={false}
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
