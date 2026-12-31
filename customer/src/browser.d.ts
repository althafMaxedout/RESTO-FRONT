// Safari exposes these optional APIs on some iPhone and iPad versions.
interface Navigator { readonly standalone?: boolean }
interface Document {
  readonly webkitFullscreenElement?: Element | null
  readonly webkitFullscreenEnabled?: boolean
  webkitExitFullscreen?(): Promise<void> | void
}
interface HTMLElement {
  webkitRequestFullscreen?(): Promise<void> | void
}
