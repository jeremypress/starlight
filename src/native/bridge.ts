/**
 * Messages from the page to the native iOS shell (see ios/Starlight/GameWebView.swift).
 * The shell registers a `starlight` message handler; in a plain browser there is none,
 * so messages fall back to the browser console (or are ignored).
 */
import type { HapticPattern } from '../engine/index.ts'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export type NativeMessage =
  | { type: 'log'; message: string }
  /** Turn the native tap overlay on/off; touches inside `passThrough` still reach the page. */
  | { type: 'touchCapture'; enabled: boolean; passThrough: Rect[] }
  /** Play a haptic pattern. */
  | { type: 'haptic'; events: HapticPattern }

interface WebKitBridge {
  messageHandlers?: { starlight?: { postMessage(message: NativeMessage): void } }
}

function handler() {
  return (window as unknown as { webkit?: WebKitBridge }).webkit?.messageHandlers?.starlight
}

/** Send a message to the native shell. Does nothing in a browser. */
export function sendToNative(message: NativeMessage) {
  handler()?.postMessage(message)
}

/** Print a line to the app's console (visible via `pnpm ios:install --console`). */
export function nativeLog(message: string) {
  const h = handler()
  if (h) h.postMessage({ type: 'log', message })
  else console.log(message)
}
