import type { Haptics } from '../engine/index.ts'
import { sendToNative } from './bridge.ts'

/** Haptics played by the iOS shell (Core Haptics). */
export const nativeHaptics: Haptics = (pattern) => sendToNative({ type: 'haptic', events: pattern })
