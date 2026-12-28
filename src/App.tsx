import { useEffect, useRef, useState } from 'react'
import { Game } from './engine/index.ts'
import { nativeLog } from './native/bridge.ts'
import { nativeTicker } from './native/ticker.ts'
import { nativeTapSource, setTouchCapture } from './native/taps.ts'
import { nativeHaptics } from './native/haptics.ts'
import { PlayScene, type RestartPoint } from './game/PlayScene.ts'
import { PALETTE } from '../design/palette.ts'
import { DEFAULT_GRAVITY, isNativeApp, onGravity, requestTiltPermission } from './input/tilt.ts'
import type { Vec3 } from './input/gravityToTilt.ts'

type Phase = 'permission' | 'calibrating' | 'playing' | 'paused' | 'dead'

const CALIBRATION_MS = 1500

export default function App() {
  const gameRef = useRef<Game | null>(null)
  const sceneRef = useRef<PlayScene | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const pauseButtonRef = useRef<HTMLButtonElement>(null)
  const [phase, setPhase] = useState<Phase>('permission')
  const [score, setScore] = useState(0)
  /** The checkpoint section Retry restarts at, and whether that's just the start of the level. */
  const [checkpoint, setCheckpoint] = useState({ name: '', isLevelStart: true })
  const currentGravityRef = useRef<Vec3 | null>(null)
  const referenceRef = useRef<Vec3>(DEFAULT_GRAVITY)

  const requestGyroscope = async () => {
    if (await requestTiltPermission()) startCalibration()
  }

  const captureBetaAndPlay = () => {
    // Capture how the phone is being held right now as the "neutral" pose
    referenceRef.current = currentGravityRef.current ?? DEFAULT_GRAVITY
    sceneRef.current?.setReference(referenceRef.current)
    gameRef.current?.resume()
    setPhase('playing')
  }

  // In the app, CoreMotion gives a clean reading right away, so capture the pose on the tap.
  // In a browser, wait a moment for the player to settle and the sensor to warm up.
  const startCalibration = () => {
    if (isNativeApp) captureBetaAndPlay()
    else setPhase('calibrating')
  }

  // Always track live gravity so we can capture it on demand
  useEffect(() => {
    return onGravity((gravity) => {
      currentGravityRef.current = gravity
    })
  }, [])

  // Calibration: wait CALIBRATION_MS then capture beta and start/resume playing
  useEffect(() => {
    if (phase !== 'calibrating') return
    const timeout = setTimeout(() => {
      captureBetaAndPlay()
    }, CALIBRATION_MS)
    return () => clearTimeout(timeout)
  }, [phase])

  // Create the game once calibration is done (first time only)
  useEffect(() => {
    if (phase !== 'playing' || !containerRef.current || gameRef.current) return

    const scene = new PlayScene(
      referenceRef.current,
      (distance, checkpoint) => {
        setScore(distance)
        setCheckpoint(checkpoint)
        setPhase('dead')
      },
      isNativeApp ? nativeHaptics : undefined, // no haptics API in iPhone Safari
    )
    sceneRef.current = scene
    gameRef.current = new Game(containerRef.current, scene, {
      width: 360,
      height: 640,
      background: PALETTE.space,
      // In the app, frames come from its display timer and taps from a native overlay
      ticker: isNativeApp ? nativeTicker : undefined,
      tapSource: isNativeApp ? nativeTapSource : undefined,
      showFrameMeter: false, // debug: set true for an on-screen frame-time graph
      onFrameStats: (s, t) =>
        nativeLog(
          `[perf] fps=${s.fps.toFixed(0)} typical=${s.typicalMs.toFixed(1)}ms worst=${s.worstMs.toFixed(1)}ms ` +
            `drops=${s.drops} dropsOnTap=${s.dropsOnTap} taps=${s.taps} ` +
            `work=${t.worstWorkMs.toFixed(1)}ms touch=${t.worstTouchMs.toFixed(1)}ms`,
        ),
    })
  }, [phase])

  // Tear the game down only when App unmounts. (Cleaning up on every phase change would
  // destroy the game whenever you paused or died, so Resume quietly started a new run.)
  useEffect(() => {
    return () => {
      gameRef.current?.destroy()
      gameRef.current = null
      sceneRef.current = null
    }
  }, [])

  // In the app, catch gameplay taps natively while playing (letting Pause through);
  // in menus, let every touch reach the page so its buttons work.
  useEffect(() => {
    if (!isNativeApp) return
    setTouchCapture(phase === 'playing', [pauseButtonRef.current])
  }, [phase])

  const handlePause = () => {
    gameRef.current?.pause()
    setPhase('paused')
  }

  const handleResume = () => {
    startCalibration()
  }

  const handleRestart = (from: RestartPoint) => {
    sceneRef.current?.restart(from)
    startCalibration()
  }

  if (phase === 'permission') {
    return (
      <div
        onClick={requestGyroscope}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000000',
          color: '#fff',
          fontFamily: 'system-ui, sans-serif',
          cursor: 'pointer',
        }}
      >
        <h1 style={{ fontSize: '2rem', marginBottom: '1rem' }}>STARLIGHT</h1>
        <p style={{ fontSize: '1.2rem', opacity: 0.8 }}>{isNativeApp ? 'Tap to start' : 'Tap to enable gyroscope'}</p>
      </div>
    )
  }

  if (phase === 'calibrating' && !gameRef.current) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#000000',
          color: '#fff',
          fontFamily: 'monospace',
        }}
      >
        <p style={{ fontSize: '1.2rem', opacity: 0.8 }}>Hold your phone steady</p>
      </div>
    )
  }

  // Playing, paused, or recalibrating (with game visible behind)
  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative' }} />

      {/* Pause button — bottom right */}
      {phase === 'playing' && (
        <button
          ref={pauseButtonRef}
          onClick={handlePause}
          style={{
            position: 'absolute',
            bottom: '16px',
            right: '16px',
            width: '40px',
            height: '40px',
            background: 'rgba(0, 0, 0, 0.6)',
            border: '2px solid #888',
            color: '#fff',
            fontSize: '18px',
            fontFamily: 'monospace',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 10,
          }}
        >
          ⏸
        </button>
      )}

      {/* Pause menu overlay */}
      {phase === 'paused' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 20,
            fontFamily: 'monospace',
            color: '#fff',
          }}
        >
          <p style={{ fontSize: '1.5rem', marginBottom: '2rem' }}>PAUSED</p>
          <button
            onClick={handleResume}
            style={{
              padding: '12px 32px',
              background: 'transparent',
              border: '2px solid #fff',
              color: '#fff',
              fontSize: '1.1rem',
              fontFamily: 'monospace',
              cursor: 'pointer',
            }}
          >
            RESUME
          </button>
        </div>
      )}

      {/* Game over overlay */}
      {phase === 'dead' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 20,
            fontFamily: 'monospace',
            color: '#fff',
          }}
        >
          <p style={{ fontSize: '2rem', marginBottom: '0.5rem', color: '#ff4444' }}>GAME OVER</p>
          <p style={{ fontSize: '1.2rem', marginBottom: '2rem', opacity: 0.8 }}>{score}m</p>
          <button
            onClick={() => handleRestart('checkpoint')}
            style={{
              padding: '12px 32px',
              background: 'transparent',
              border: '2px solid #fff',
              color: '#fff',
              fontSize: '1.1rem',
              fontFamily: 'monospace',
              cursor: 'pointer',
            }}
          >
            RETRY
          </button>
          {checkpoint.name && (
            <p style={{ fontSize: '0.9rem', marginTop: '0.6rem', opacity: 0.6 }}>from {checkpoint.name}</p>
          )}
          {/* Back to the very beginning — only worth offering once a checkpoint is past it */}
          {!checkpoint.isLevelStart && (
            <button
              onClick={() => handleRestart('start')}
              style={{
                marginTop: '2rem',
                padding: '8px 20px',
                background: 'transparent',
                border: '1px solid #888',
                color: '#aaa',
                fontSize: '0.9rem',
                fontFamily: 'monospace',
                cursor: 'pointer',
              }}
            >
              START OVER
            </button>
          )}
        </div>
      )}

      {/* Recalibration overlay */}
      {phase === 'calibrating' && gameRef.current && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.7)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 20,
            fontFamily: 'monospace',
            color: '#fff',
          }}
        >
          <p style={{ fontSize: '1.2rem', opacity: 0.8 }}>Hold your phone steady</p>
        </div>
      )}
    </div>
  )
}
