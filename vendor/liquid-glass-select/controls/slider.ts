// Adapted from bilalgursen/liquid-glass, controls/RangeSlider.tsx (MIT, see ../LICENSE).
// The existing native inputs own the gestures, accessibility and playback events.
import { drawTrack } from './glass/draw'
import { PRESS, pressedLens, saturate, stepSpring } from './glass/physics'
import { getGlassRuntime, type GlassViewSpec } from './glass/runtime'

export async function mountSlider(input: HTMLInputElement, shell: HTMLElement) {
  const runtime = await getGlassRuntime()
  const vertical = input.getAttribute('aria-orientation') === 'vertical'
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.dataset.theme = 'dark'
  const fraction = () => {
    const min = Number(input.min), span = Number(input.max || 100) - min
    return span > 0 ? saturate((input.valueAsNumber - min) / span) : 0
  }
  let target = fraction()
  const value = { x: target, v: 0 }, press = { x: 0, v: 0 }
  let stretch = 0, held = false, width = 0
  // Three track widths on each side keep the canvas and its centre on whole pixels.
  const pad = 96
  const spec: GlassViewSpec = {
    width: 1, height: 1, unit: 1, cursorLight: true, vertical,
    step(dt, reduced) {
      if (reduced) {
        value.x = target
        press.x = Number(held)
        stretch = value.v = press.v = 0
        return false
      }
      const moving = stepSpring(value, target, 30, 1, dt)
      const pressing = stepSpring(press, Number(held), PRESS.omega, PRESS.zeta, dt)
      const speed = value.v * width / spec.unit
      stretch += (Math.max(-.04, Math.min(.04, speed * .00009)) - stretch) * Math.min(1, dt * 18)
      return moving || pressing || Math.abs(stretch) > .0001
    },
    draw(bg, _fg, tokens) {
      const unit = spec.unit
      const length = width / unit
      drawTrack(bg, {
        x: pad * unit, y: pad * unit, length: width, height: 32 * unit,
        fillEnd: pad * unit + width * value.x, track: 'rgba(190,205,227,.23)', accent: tokens.accent,
      })
      const lens = pressedLens(press.x, {w: 128, h: 64}, {w: 245, h: 120}, 1)
      const pc = saturate(press.x)
      const inset = lens.hx * (1 - .44 * pc)
      const center = Math.min(length - inset, Math.max(inset, value.x * length - 22 * pc))
      const resting = press.x === 0 && value.v === 0
      return {
        ...lens, shadowOpacity: 0,
        x: pad + (resting ? Math.round(center * unit) / unit : center),
        y: pad, stretchX: 1 + Math.abs(stretch), stretchY: 1 - Math.abs(stretch) * .45,
        shiftX: -60 * stretch, frostCenter: '#ffffff', frostEdge: '#e9ebef',
      }
    },
  }
  const view = await runtime.createView(canvas, () => spec)
  const resize = new ResizeObserver(([entry]) => {
    width = vertical ? entry.contentRect.height : entry.contentRect.width
    if (!width) return
    // Keep the video timeline slim even when it spans a wide screen.
    const maxThickness = input.id === 'bar-seek' ? 10 : 12
    const thickness = Math.round(Math.min(maxThickness, Math.max(6, width / 16), 8 + Math.max(0, width - 140) / 42))
    spec.unit = thickness / 32
    spec.height = 2 * pad * spec.unit
    spec.width = width + spec.height
    canvas.style.setProperty('--slider-pad', pad * spec.unit + 'px')
    canvas.style.width = spec.width + 'px'
    canvas.style.height = spec.height + 'px'
    view.invalidate()
  })
  resize.observe(input)
  const release = () => {
    held = false
    view.invalidate()
  }
  input.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return
    held = true
    input.setPointerCapture(e.pointerId)
    view.invalidate()
  })
  input.addEventListener('lostpointercapture', release)
  input.addEventListener('blur', release)
  shell.append(canvas)
  return () => {
    target = fraction()
    view.invalidate()
  }
}
