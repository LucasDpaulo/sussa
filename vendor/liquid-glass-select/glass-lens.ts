// GlassLens adapted for Sussa's native aria-pressed buttons.
// bilalgursen/liquid-glass (MIT, see LICENSE). Selection stays with the app.
import { drawAround } from './dom-snapshot'
import { SPRINGS, clamp, getGlassEngine, lerp, stepSpring, type GlassView, type Rgb, type Spring } from './engine'

/** One option is designed 80 units tall; the optics are scaled to the slider's 120-unit lens. */
const OPTION_UNITS = 80
const OPTICS = (OPTION_UNITS * 1.35) / 120
/** The lens swells while it travels: width +12 %, height +35 %. */
const TRAVEL_W = 0.12
const TRAVEL_H = 0.35
// Let the glass relax to its resting size without bouncing through it.
const RELEASE = { omega: 13, zeta: 1 }
/** A press on another option is held this long (ms) before glass appears under it; a quicker click sends the lens travelling. */
const HOLD = 100
/** The click that chooses comes right after the press is let go: this long (ms) without one, and the glass that appeared goes out. */
const GRACE = 80

/** An option's centre and size; `r` = its corner radius in px, null for a pill. */
type Box = { x: number; y: number; w: number; h: number; r: number | null }

/** The corner radius of `el` in px (`rounded-lg`, `50%`) on a w × h box. */
function cornerOf(el: Element, w: number, h: number) {
  const v = getComputedStyle(el).borderTopLeftRadius
  return v.endsWith('%') ? (Math.min(w, h) * parseFloat(v)) / 100 : parseFloat(v) || 0
}

const svgCache = new WeakMap<Element, Map<string, HTMLImageElement>>()

function drawSvg(ctx: CanvasRenderingContext2D, el: SVGSVGElement, color: string, x: number, y: number, w: number, h: number, redraw: () => void) {
  let byColor = svgCache.get(el)
  if (!byColor) svgCache.set(el, (byColor = new Map()))
  let img = byColor.get(color)
  if (!img) {
    const clone = el.cloneNode(true) as SVGSVGElement
    clone.removeAttribute('class')
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    clone.setAttribute('width', String(w))
    clone.setAttribute('height', String(h))
    clone.style.color = color
    img = new Image()
    img.onload = redraw
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`
    byColor.set(color, img)
  }
  if (img.complete && img.naturalWidth) ctx.drawImage(img, x, y, w, h)
}

const visible = (c: string) => !!c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c)

/**
 * Paints the container into `back` (everything beneath the lens) and the labels into `front` in
 * the selected colour.
 */
function paintOptions(
  back: CanvasRenderingContext2D,
  front: CanvasRenderingContext2D,
  root: HTMLElement,
  selectedColor: string,
  redraw: () => void,
) {
  const o = root.getBoundingClientRect()
  let lang: string | undefined
  try {
    lang = Intl.getCanonicalLocales(document.documentElement.lang)[0]
  } catch {
    // Not a language tag: the default locale's rules apply.
  }
  const walk = (el: Element) => {
    if (el instanceof HTMLCanvasElement || el.hasAttribute('data-glass-highlight')) return
    const st = getComputedStyle(el)
    if (st.display === 'none' || st.visibility === 'hidden') return
    const r = el.getBoundingClientRect()
    const x = r.left - o.left
    const y = r.top - o.top
    if (el instanceof SVGSVGElement) {
      if (r.width < 1 || r.height < 1) return
      drawSvg(back, el, st.color, x, y, r.width, r.height, redraw)
      drawSvg(front, el, selectedColor, x, y, r.width, r.height, redraw)
      return
    }
    if (st.display !== 'contents' && r.width > 1 && r.height > 1) {
      const radius = Math.min(parseFloat(st.borderTopLeftRadius) || 0, r.width / 2, r.height / 2)
      if (visible(st.backgroundColor)) {
        back.beginPath()
        back.roundRect(x, y, r.width, r.height, radius)
        back.fillStyle = st.backgroundColor
        back.fill()
      }
      const bw = parseFloat(st.borderTopWidth) || 0
      if (bw > 0 && st.borderTopStyle !== 'none' && visible(st.borderTopColor)) {
        back.beginPath()
        back.roundRect(x + bw / 2, y + bw / 2, r.width - bw, r.height - bw, Math.max(0, radius - bw / 2))
        back.lineWidth = bw
        back.strokeStyle = st.borderTopColor
        back.stroke()
      }
    }
    for (const n of el.childNodes) {
      if (n instanceof Element) walk(n)
      else if (n.nodeType === Node.TEXT_NODE && n.textContent?.trim()) {
        const range = document.createRange()
        range.selectNodeContents(n)
        const m = range.getBoundingClientRect()
        if (m.width < 1) continue
        // Labels are drawn as the page shows them (`uppercase` tabs).
        const raw = n.textContent.trim()
        const text = st.textTransform === 'uppercase' ? raw.toLocaleUpperCase(lang) : st.textTransform === 'lowercase' ? raw.toLocaleLowerCase(lang) : raw
        for (const [ctx, color] of [
          [back, st.color],
          [front, selectedColor],
        ] as const) {
          ctx.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
          ctx.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing
          ctx.textAlign = 'left'
          ctx.textBaseline = 'alphabetic'
          const mt = ctx.measureText(text)
          ctx.fillStyle = color
          ctx.fillText(text, m.left - o.left, m.top - o.top + (m.height - mt.fontBoundingBoxAscent - mt.fontBoundingBoxDescent) / 2 + mt.fontBoundingBoxAscent)
        }
      }
    }
  }
  walk(root)
}

export function mountTabLens(root: HTMLElement) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  const engine = getGlassEngine()
  if (!ctx || !engine) return
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'tab-lens'
  // Keep the canvas padding out of the YouTube filters' scroll range.
  const viewport = document.createElement('span')
  viewport.className = 'tab-lens-viewport'
  viewport.setAttribute('aria-hidden', 'true')
  viewport.append(canvas)
  root.prepend(viewport)
  const highlight = document.createElement('span')
  highlight.dataset.glassHighlight = ''
  highlight.setAttribute('aria-hidden', 'true')
  root.dataset.tabLens = ''
  const selection = () => root.querySelector<HTMLButtonElement>('button[aria-pressed=true]')
  selection()?.prepend(highlight)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  let target: Box | null = null
  let active = false
  let pressed = false
  /** The one pointer a press follows: a second finger on the options changes nothing. */
  let finger = -1
  /** Whether the selection last changed by a key (an arrow): the lens is there at once then, as a key is pressed often. */
  let byKey = false
  /** Drag coordinates along the container; after `appear()`, the cross-axis coordinate stays where the press landed. */
  let dragX: number | null = null
  let dragY: number | null = null
  /** Glass that appeared under a press on another option, apart from the selection: nothing is chosen yet. */
  let apart = false
  /** That glass going out again: the press ended and chose nothing. */
  let leaving = false
  let holdTimer = 0
  let graceTimer = 0
  /** The selected highlight, faded out while the glass is apart from it. */
  let fade: Animation | null = null
  let color: Rgb = [0, 0, 0]
  let restingAlpha = 0
  let rimAlpha = 0
  let selectedColor = 'white'
  /** The track the options sit on, as the clear lens shows it. */
  let track: Rgb = [1, 1, 1]
  const mx: Spring = { x: 0, v: 0 }
  const my: Spring = { x: 0, v: 0 }
  const mw: Spring = { x: 0, v: 0 }
  const mh: Spring = { x: 0, v: 0 }
  /** Corner radius (px) of a rounded-rectangle lens; it travels with the size. */
  const mr: Spring = { x: 0, v: 0 }
  const press: Spring = { x: 0, v: 0 }
  /** The size of glass that appears apart from the selection: it grows out of the press, 0 to 1. */
  const bud: Spring = { x: 1, v: 0 }
  const place = (b: Box) => {
    mx.x = b.x
    my.x = b.y
    mw.x = b.w
    mh.x = b.h
    mr.x = b.r ?? Math.min(b.w, b.h) / 2
    mx.v = my.v = mw.v = mh.v = mr.v = 0
  }
  const options = () => {
    const a = root.getBoundingClientRect()
    return [...root.querySelectorAll<HTMLElement>('button[aria-pressed]:enabled')].map((el) => {
      const b = el.getBoundingClientRect()
      return { el, x: b.left - a.left + b.width / 2, y: b.top - a.top + b.height / 2, w: b.width, h: b.height }
    })
  }
  const clampGoal = (x: number, y: number, all: ReturnType<typeof options>, near: ReturnType<typeof options>[number], r: number | null): Box => {
    const xs = all.map((o) => o.x)
    return { x: clamp(x, Math.min(...xs), Math.max(...xs)), y: near.y, w: near.w, h: near.h, r }
  }
  const nearest = (x: number, y: number, list = options()) => {
    let best: ReturnType<typeof options>[number] | null = null
    let d = Infinity
    for (const o of list) {
      const dd = Math.abs(o.x - x) + Math.abs(o.y - y) * 4
      if (dd < d) {
        d = dd
        best = o
      }
    }
    return best
  }
  const stop = () => {
    active = false
    wasTraveling = false
    press.x = press.v = 0
    apart = leaving = false
    bud.x = 1
    bud.v = 0
    fade?.cancel()
    fade = null
    if (target) place(target)
    root.style.removeProperty('--tab-lens-weight')
    delete root.dataset.glassMoving
    delete root.dataset.glassTraveling
    view.dirty = true
    setTimeout(() => {
      const el = root.querySelector('[data-glass-highlight]')?.parentElement
      if (!active && el) selectedColor = getComputedStyle(el).color
    }, 400)
  }
  let wasTraveling = false
  const start = () => {
    if (active || !target) return
    place(target)
    active = true
  }

  const view: GlassView = {
    canvas,
    ctx,
    dirty: false,
    visible: false,
    step: (dt, still) => {
      if (!active || !target) return false
      if (still) {
        stop()
        return false
      }
      let goal: Box = target
      const dragging = dragX !== null || dragY !== null
      if (dragging) {
        const all = options()
        const px = dragX ?? mx.x
        const py = dragY ?? my.x
        const near = nearest(px, py, all)
        if (near && all.length) goal = clampGoal(px, py, all, near, target.r)
      } else if (apart) goal = { x: mx.x, y: my.x, w: mw.x, h: mh.x, r: target.r } // Let go, it stays where it appeared.
      const spring = dragging ? SPRINGS.drag : SPRINGS.slide
      const a = stepSpring(mx, goal.x, spring, dt)
      const b = stepSpring(my, goal.y, spring, dt)
      const c = stepSpring(mw, goal.w, spring, dt)
      const d = stepSpring(mh, goal.h, spring, dt)
      const f = goal.r !== null && stepSpring(mr, goal.r, spring, dt)
      // A small overshoot after a long slide should not reopen the lens.
      const distance = Math.hypot(mx.x - goal.x, my.x - goal.y)
      const traveling = !dragging && distance > target.w * (wasTraveling ? .06 : .12)
      // A lens that arrives by itself is lit softly as it lands (the engine's rule, above GLOW).
      if (wasTraveling && !traveling && !pressed && !apart && !leaving) engine.light(view, { brief: true })
      wasTraveling = traveling
      // Glass apart from the selection stays clear, on its way out too.
      const open = pressed || traveling || apart
      if (!open || leaving) delete root.dataset.glassTraveling
      else if ('glassMoving' in root.dataset) root.dataset.glassTraveling = ''
      const e = stepSpring(press, open ? 1 : 0, open ? SPRINGS.press : RELEASE, dt)
      const g = stepSpring(bud, leaving ? 0 : 1, SPRINGS.press, dt)
      if (leaving && bud.x < 0.02) {
        stop()
        return false
      }
      const moving = a || b || c || d || e || f || g
      // Use the same springs for the handoff. Velocity keeps the highlight
      // from flashing on the first crossing of the target during a bounce.
      if (!open && !dragging) {
        const stretch = Math.hypot(press.x, press.v / RELEASE.omega)
        const travel = Math.hypot(mx.x - goal.x, my.x - goal.y, mw.x - goal.w,
          mx.v / spring.omega, my.v / spring.omega, mw.v / spring.omega)
        // Preserve the slow tail instead of cutting off the last 6%.
        const remaining = clamp(Math.max(stretch, travel / 9))
        const weight = remaining * (2 - remaining)
        if (!moving || weight < .001) {
          stop()
          return false
        }
        root.style.setProperty('--tab-lens-weight', weight.toFixed(3))
      } else {
        root.style.removeProperty('--tab-lens-weight')
      }
      return moving
    },
    lens: () => {
      if (!active || !target) return null
      // Glass that appears apart from the selection grows out of the press, whole and already
      // clear: the open lens, scaled about its centre.
      const s = clamp(bud.x, 0, 1.15)
      if (s < 0.02) return null
      const p = clamp(press.x, -0.12, 1.15)
      const pc = clamp(press.x)
      const frost = 1 - pc
      const padX = 16
      // Room for the larger of the lens and its target: it may travel between sizes.
      const tall = Math.max(target.h, mh.x)
      const padTop = Math.round(tall * 0.3 + 6)
      const padBottom = Math.round(tall * 1.1 + 8)
      const box = root.getBoundingClientRect()
      // The optics follow the lens's own height, so they scale as it changes size.
      const unit = (mh.x / OPTION_UNITS) * s
      const swell = 1 + TRAVEL_H * p
      const hx = (mw.x / 2) * (1 + TRAVEL_W * p) * s
      const hy = (mh.x / 2) * swell * s
      const bevel = lerp(OPTION_UNITS * 0.42, 62 * OPTICS, pc)
      const pill = target.r === null
      // The highlight's corners, growing with the glass; a pill stays a pill.
      const radius = pill ? 999 : Math.min(mr.x * swell * s, hx, hy)
      return {
        left: -padX - root.clientLeft,
        top: -padTop - root.clientTop,
        width: root.offsetWidth + 2 * padX,
        height: root.offsetHeight + padTop + padBottom,
        unit,
        cx: padX + mx.x,
        cy: padTop + my.x,
        hx,
        hy,
        radius,
        bodyX: 0,
        // Shading deeper than a square corner would meet in diagonal seams: the bevel stays
        // within the corner, and the bend keeps the depth it has on a pill.
        bevel: pill ? bevel : Math.min(bevel, (radius / unit) * 1.2),
        band: pill ? undefined : bevel * 0.35,
        shadow: 0.04 * lerp(0.55, 1, pc),
        shadowSoftness: 34 * OPTICS * lerp(0.6, 1, pc),
        shadowOffset: 22 * OPTICS * lerp(0.5, 1, pc),
        strength: pc,
        tabLabels: true,
        // Match the resting CSS glass as the lens contracts.
        fillOpacity: lerp(restingAlpha, .35, pc),
        border: [1, 1, 1],
        borderAlpha: rimAlpha * frost,
        borderWidth: frost,
        color,
        surface: track,
        edgeClear: 0,
        refraction: {
          paint: (back, front) => {
            back.translate(padX, padTop)
            front.translate(padX, padTop)
            paintOptions(back, front, root, selectedColor, () => {
              view.dirty = true
              engine.wake()
            })
          },
          refract: lerp(6, 37, pc) * OPTICS * lerp(0.06, 1, pc),
          magnify: 0.12 * pc,
          dispersion: 0.12 * pc,
          blurCenter: lerp(0.35, 4, frost),
          blurEdge: lerp(2.2, 4, frost),
          frost,
        },
        cursorLight: true,
        pointerLight: true,
        // What the lens's rim mirrors while it travels (clear): the page around the options.
        reflection: {
          height: tall,
          paint: (around, reach) => {
            drawAround(around, document.body, { left: box.left - padX, top: box.top - padTop, width: root.offsetWidth + 2 * padX, height: root.offsetHeight + padTop + padBottom }, reach, {
              skip: (el) => el === canvas || el.hasAttribute('data-glass-skip'),
              onStale: () => {
                view.dirty = true
                engine.wake()
              },
            })
          },
        },
        screenX: box.left + mx.x,
        screenY: box.top + my.x,
      }
    },
    // The flat highlight hides only once the lens has drawn its first frame.
    drawn: () => {
      if (!active || !target) return
      if (!('glassMoving' in root.dataset)) root.dataset.glassMoving = ''
    },
    lost: () => {
      clearTimeout(holdTimer)
      clearTimeout(graceTimer)
      pressed = false
      finger = -1
      dragX = dragY = null
      stop()
    },
  }

  const measure = (): Box | null => {
    const hl = root.querySelector<HTMLElement>('[data-glass-highlight]')
    const el = hl?.parentElement
    if (!hl || !el) return null
    const a = root.getBoundingClientRect()
    const b = el.getBoundingClientRect()
    if (b.width < 2 || b.height < 2) return null
    const style = getComputedStyle(hl)
    const c = engine.resolveColor(style.backgroundColor)
    restingAlpha = c[3]
    rimAlpha = engine.resolveColor(style.borderTopColor)[3]
    const t = engine.resolveColor(getComputedStyle(root).getPropertyValue('--tab-lens-color').trim())
    color = [c[0], c[1], c[2]]
    track = [t[0], t[1], t[2]]
    const st = getComputedStyle(el)
    if (!active) selectedColor = st.color
    // The corners the highlight shows: its own, or its option's when the option clips it.
    let r = cornerOf(hl, b.width, b.height)
    if (st.overflowX !== 'visible' || st.overflowY !== 'visible') r = Math.max(r, cornerOf(el, b.width, b.height))
    const w = b.width
    const h = b.height
    return { x: b.left - a.left + w / 2, y: b.top - a.top + h / 2, w, h, r: r >= Math.min(w, h) / 2 - 0.5 ? null : r }
  }
  const sync = (slide: boolean) => {
    const keepColor = selectedColor
    const old = target
    const next = measure()
    const same =
      !!next &&
      !!old &&
      Math.abs(next.x - old.x) < 0.5 &&
      Math.abs(next.y - old.y) < 0.5 &&
      Math.abs(next.w - old.w) < 0.5 &&
      Math.abs(next.h - old.h) < 0.5 &&
      next.r === old.r
    if (same) return
    // Glass that appeared under the press is the selection's lens from here on: it settles.
    if (apart) {
      apart = leaving = false
      clearTimeout(graceTimer)
      fade?.cancel()
      fade = null
    }
    if (!slide || byKey || !next || !old || !view.visible || reduced.matches) {
      target = next
      if (active && !pressed) stop()
      return
    }
    selectedColor = keepColor
    start()
    target = next
    engine.wake()
  }
  const selectionObserver = new MutationObserver(() => {
    const next = selection()
    if (next === highlight.parentElement) return
    if (next) next.prepend(highlight)
    else highlight.remove()
    sync(true)
  })
  selectionObserver.observe(root, {subtree: true, attributes: true, attributeFilter: ['aria-pressed']})
  sync(false)

  // Press, drag, release. The pointer is not captured: a tap still clicks the option.
  let downX = 0
  let downY = 0
  let moved = false
  const localX = (e: PointerEvent) => e.clientX - root.getBoundingClientRect().left
  const localY = (e: PointerEvent) => e.clientY - root.getBoundingClientRect().top
  // Glass appears under a press held on another option: it grows out of the press, already
  // clear, while the selected highlight fades. Nothing is chosen until the press is let go.
  const appear = () => {
    holdTimer = 0
    if (!pressed || active || !target || !view.visible) return
    const all = options()
    if (!all.length) return
    const x = dragX ?? downX
    const y = dragY ?? downY
    const near = nearest(x, y, all)
    if (!near) return
    place(clampGoal(x, y, all, near, target.r))
    bud.x = bud.v = 0
    press.x = 1
    press.v = 0
    apart = active = true
    dragX = x
    dragY = y
    // 140 ms: the highlight is gone, and on the way out back, before the glass has grown or gone.
    const hl = root.querySelector('[data-glass-highlight]')
    fade = hl?.animate([{ opacity: getComputedStyle(hl).opacity }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'both' }) ?? null
    engine.wake()
  }
  // The press chose nothing: the glass goes back into the point it grew from, and the highlight returns.
  const leave = () => {
    graceTimer = 0
    if (!apart || pressed) return
    leaving = true
    fade?.reverse()
    engine.wake()
  }
  const onMove = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    const x = localX(e)
    if (!moved && Math.abs(x - downX) < 4) return
    moved = true
    dragX = x
    // Dragged before it was held long enough: the glass appears now.
    if (holdTimer) {
      clearTimeout(holdTimer)
      appear()
    }
    engine.wake()
  }
  // Touch browsers may click the original button after a drag.
  let suppressClick = false
  const onClick = (event: MouseEvent) => {
    if (suppressClick && event.detail) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
  const onUp = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    finger = -1
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
    clearTimeout(holdTimer)
    holdTimer = 0
    pressed = false
    // Releasing over the current option also settles the lens, even
    // when it never crossed the travel threshold. Light it on landing.
    if (active && e.type === 'pointerup') wasTraveling = true
    if (moved && (dragX !== null || dragY !== null) && e.type === 'pointerup') {
      suppressClick = true
      setTimeout(() => { suppressClick = false }, 0)
      const near = nearest(dragX ?? mx.x, dragY ?? my.x)
      if (near && !near.el.querySelector('[data-glass-highlight]')) {
        near.el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }))
        near.el.click()
      } else apart = false // Dragged back over the selected option, the glass settles on it like any dragged lens.
    }
    // Let go where it appeared: the click that follows chooses the option. A press that is
    // cancelled, or one no click follows, chooses nothing.
    if (apart) {
      if (e.type === 'pointercancel') leave()
      else graceTimer = window.setTimeout(leave, GRACE)
    }
    dragX = dragY = null
    engine.wake()
  }
  const onDown = (e: PointerEvent) => {
    byKey = false
    if (!active) sync(false)
    if (e.button !== 0 || finger !== -1 || reduced.matches || !target || !view.visible) return
    const option = e.target instanceof Element ? e.target.closest('button[aria-pressed]') : null
    if (!option) return
    clearTimeout(holdTimer)
    clearTimeout(graceTimer)
    // A new press ends glass that was on its way out.
    if (leaving) stop()
    pressed = true
    finger = e.pointerId
    moved = false
    downX = localX(e)
    downY = localY(e)
    // The glass opens where the press lands. On the selected option the lens opens in place,
    // at once. On another, a quick click sends the lens travelling as ever; held (HOLD) or
    // dragged, the press has glass appear under it.
    const other = !active && !option.querySelector('[data-glass-highlight]') && !option.matches(':disabled, [aria-disabled="true"], [data-disabled]')
    if (other) holdTimer = window.setTimeout(appear, HOLD)
    else start()
    addEventListener('pointermove', onMove)
    addEventListener('pointerup', onUp)
    addEventListener('pointercancel', onUp)
    engine.wake()
  }
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && pressed) {
      onUp(new PointerEvent('pointercancel', {pointerId: finger}))
      event.stopPropagation()
      return
    }
    byKey = true
  }
  const onDragStart = (e: DragEvent) => {
    if (finger !== -1) e.preventDefault()
  }
  root.addEventListener('click', onClick, true)
  root.addEventListener('pointerdown', onDown)
  root.addEventListener('keydown', onKey, { capture: true })
  root.addEventListener('dragstart', onDragStart)
  const touchAction = root.style.touchAction
  root.style.touchAction = 'pan-y'
  const onScroll = () => {
    viewport.style.left = root.scrollLeft + 'px'
    sync(false)
  }
  onScroll()
  root.addEventListener('scroll', onScroll)
  const io = new IntersectionObserver(([entry]) => {
    view.visible = entry.isIntersecting
  })
  io.observe(root)
  const ro = new ResizeObserver(() => {
    if (!active) sync(false)
  })
  ro.observe(root)
  engine.add(view)

  return () => {
    engine.remove(view)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    io.disconnect()
    ro.disconnect()
    root.removeEventListener('scroll', onScroll)
    root.removeEventListener('click', onClick, true)
    root.removeEventListener('pointerdown', onDown)
    root.removeEventListener('keydown', onKey, { capture: true })
    root.removeEventListener('dragstart', onDragStart)
    removeEventListener('pointermove', onMove)
    removeEventListener('pointerup', onUp)
    removeEventListener('pointercancel', onUp)
    clearTimeout(holdTimer)
    clearTimeout(graceTimer)
    fade?.cancel()
    root.style.touchAction = touchAction
    selectionObserver.disconnect()
    viewport.remove()
    highlight.remove()
    delete root.dataset.tabLens
    root.style.removeProperty('--tab-lens-weight')
    delete root.dataset.glassMoving
    delete root.dataset.glassTraveling
  }
}
