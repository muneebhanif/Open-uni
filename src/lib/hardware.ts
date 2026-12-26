export type HardwareProfile = {
  /** Few cores, little memory or software graphics: use lighter rendering. */
  lowPower: boolean
  /** No GPU acceleration (SwiftShader, llvmpipe): skip MSAA and extra map geometry. */
  softwareRenderer: boolean
}

let cached: HardwareProfile | null = null

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render/i

/** Best-effort hardware check, run once. Never throws. */
export function getHardwareProfile(): HardwareProfile {
  if (cached) return cached
  let softwareRenderer = false
  try {
    if (typeof navigator !== 'undefined' && typeof WebGLRenderingContext !== 'undefined') {
      const canvas = document.createElement('canvas')
      const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null
      if (gl) {
        const info = gl.getExtension('WEBGL_debug_renderer_info')
        const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? '') : ''
        softwareRenderer = SOFTWARE_GPU.test(renderer)
        gl.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
  } catch {
    // Detection is optional; fall back to the normal profile.
  }
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency ?? 8) : 8
  const memory =
    typeof navigator !== 'undefined'
      ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8)
      : 8
  cached = { lowPower: softwareRenderer || cores <= 4 || memory <= 4, softwareRenderer }
  return cached
}

/**
 * Marks the document when the device is low power, so CSS can drop the expensive
 * backdrop blur and use slightly more opaque panels instead.
 */
export function applyHardwareClass() {
  if (typeof document === 'undefined') return
  if (getHardwareProfile().lowPower) document.documentElement.dataset.lowPower = 'true'
}
