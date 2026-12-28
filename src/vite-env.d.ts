/// <reference types="vite/client" />

interface Window {
  /** `true` when running inside the Starlight iOS app (injected by the native shell). */
  starlightNative?: boolean
}

interface ImportMetaEnv {
  /** Set by the level editor's "Play from here" button: the section index (0 = first) the build starts at. */
  readonly VITE_START_SECTION?: string
}
