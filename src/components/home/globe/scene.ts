import {
  AmbientLight, BackSide, BufferAttribute, BufferGeometry, DirectionalLight, Mesh, MeshLambertMaterial, PerspectiveCamera,
  Points, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, WebGLRenderer, type Texture,
} from "three"
import { clusterAt, clusterPlaces, dotRadius, mergeDistance, type Cluster } from "@/lib/job-map/cluster"
import type { MapPlace } from "@/lib/job-map/types"
import {
  blendViews, dragView, FIELD_OF_VIEW, SHARP_PICTURE_DISTANCE, toScreen, toVector, zoomView, zoomViewAt, type GlobeView, type ScreenPoint,
} from "@/lib/job-map/view"
import { listenForZoomGestures } from "./zoom-gestures"

const EARTH = "/globe/earth-2k-v1.webp"
const SHARP_EARTH = "/globe/earth-4k-v1.webp"
const SPIN_DEGREES_PER_SECOND = 3
const FLIGHT_MS = 900
/** A slow turn looks the same at 30 frames a second and uses half the battery. */
const SPIN_FRAME_MS = 1000 / 30
const MAX_PIXEL_RATIO = 2
const DRAG_THRESHOLD = 6
/** Dots regroup once the fingers rest, not on every step of a zoom. */
const REGROUP_DELAY_MS = 120

const DOT_VERTEX = `
  attribute float radius;
  attribute float chosen;
  uniform float pixelRatio;
  varying float vRadius;
  varying float vChosen;
  void main() {
    vRadius = radius;
    vChosen = chosen;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    bool isBehindHorizon = dot(position, cameraPosition) <= 1.0;
    gl_PointSize = isBehindHorizon ? 0.0 : (radius + 2.0) * 2.0 * pixelRatio;
    if (isBehindHorizon) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`
/* The dots lie on a photo, not on paper, so their colours don't follow the light and dark tokens. */
const DOT_FRAGMENT = `
  varying float vRadius;
  varying float vChosen;
  void main() {
    float outer = vRadius + 2.0;
    float d = length(gl_PointCoord - 0.5) * 2.0 * outer;
    if (d > outer) discard;
    vec3 fill = mix(vec3(0.93, 0.33, 0.17), vec3(1.0, 0.82, 0.30), vChosen);
    float edge = smoothstep(vRadius - 1.0, vRadius, d);
    float alpha = (1.0 - smoothstep(outer - 1.0, outer, d)) * mix(0.88, 0.95, edge);
    gl_FragColor = vec4(mix(fill, vec3(1.0, 0.97, 0.92), edge), alpha);
  }`
const AIR_VERTEX = `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`
const AIR_FRAGMENT = `
  varying vec3 vNormal;
  void main() {
    float strength = pow(clamp(-vNormal.z * 2.2, 0.0, 1.0), 2.0);
    gl_FragColor = vec4(0.45, 0.68, 0.95, strength * 0.55);
  }`

export interface GlobeSceneEvents {
  onReady: () => void
  onFail: () => void
  onSelect: (cluster: Cluster | null) => void
  onHover: (cluster: Cluster | null, at: ScreenPoint | null) => void
  /** The visitor took over: dragging, zooming or selecting. */
  onInteract: () => void
}

/** The 3D Earth. It draws only when something changes, and never while hidden. */
export class GlobeScene {
  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.05, 10)
  private readonly sun = new DirectionalLight(0xffffff, 2.2)
  private readonly earth = new MeshLambertMaterial()
  private readonly dots = new BufferGeometry()
  private readonly dotMaterial = new ShaderMaterial({
    vertexShader: DOT_VERTEX, fragmentShader: DOT_FRAGMENT, transparent: true, depthTest: false, uniforms: { pixelRatio: { value: 1 } },
  })
  private readonly loader = new TextureLoader()
  private readonly abort = new AbortController()
  private readonly observer: IntersectionObserver

  private places: MapPlace[] = []
  private clusters: Cluster[] = []
  private selected: Cluster | null = null
  private size = 1
  private frame = 0
  private regroupTimer: ReturnType<typeof setTimeout> | undefined
  private lastDraw = 0
  private flight: { from: GlobeView; to: GlobeView; start: number } | null = null
  private drag: { id: number; x: number; y: number; moved: boolean } | null = null
  private isSpinning = false
  private isOnScreen = true
  private hasSharpPicture = false
  private isDisposed = false

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private view: GlobeView,
    private readonly animate: boolean,
    private readonly events: GlobeSceneEvents
  ) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" })
    this.buildScene()
    this.listen()
    this.observer = new IntersectionObserver(([entry]) => {
      this.isOnScreen = entry.isIntersecting
      this.draw()
    })
    this.observer.observe(canvas)
    this.loader.load(EARTH, (texture) => this.showPicture(texture, events.onReady), undefined, () => {
      if (!this.isDisposed) events.onFail()
    })
  }

  resize(size: number) {
    const pixelRatio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO)
    this.size = Math.max(1, size)
    this.renderer.setPixelRatio(pixelRatio)
    this.renderer.setSize(this.size, this.size, false)
    this.dotMaterial.uniforms.pixelRatio.value = pixelRatio
    this.draw()
  }

  setPlaces(places: MapPlace[]) {
    this.places = places
    this.regroup()
  }

  setSpinning(isSpinning: boolean) {
    this.isSpinning = isSpinning && this.animate
    this.draw()
  }

  flyTo(target: GlobeView) {
    if (this.animate) {
      this.flight = { from: this.view, to: target, start: performance.now() }
    } else {
      this.view = target
      this.regroup()
    }
    if (target.distance < SHARP_PICTURE_DISTANCE) this.loadSharpPicture()
    this.draw()
  }

  zoom(direction: "in" | "out") {
    this.flyTo(zoomView(this.flight?.to ?? this.view, direction))
  }

  select(cluster: Cluster | null) {
    this.selected = cluster
    this.paintDots()
  }

  dispose() {
    this.isDisposed = true
    cancelAnimationFrame(this.frame)
    clearTimeout(this.regroupTimer)
    this.abort.abort()
    this.observer.disconnect()
    this.scene.traverse((object) => {
      if (object instanceof Mesh || object instanceof Points) {
        object.geometry.dispose()
        object.material.dispose()
      }
    })
    this.earth.map?.dispose()
    this.renderer.dispose()
  }

  private buildScene() {
    const air = new ShaderMaterial({
      vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, transparent: true, side: BackSide, depthWrite: false,
    })
    const dots = new Points(this.dots, this.dotMaterial)
    dots.frustumCulled = false
    this.scene.add(new Mesh(new SphereGeometry(1, 128, 96), this.earth), new Mesh(new SphereGeometry(1.045, 64, 48), air), dots)
    this.scene.add(new AmbientLight(0xffffff, 1.7), this.sun)
  }

  private listen() {
    const options = { signal: this.abort.signal }
    this.canvas.addEventListener("pointerdown", this.onPointerDown, options)
    this.canvas.addEventListener("pointermove", this.onPointerMove, options)
    this.canvas.addEventListener("pointerup", this.onPointerUp, options)
    this.canvas.addEventListener("pointercancel", this.onPointerCancel, options)
    this.canvas.addEventListener("pointerleave", () => this.events.onHover(null, null), options)
    this.canvas.addEventListener("webglcontextlost", () => !this.isDisposed && this.events.onFail(), options)
    listenForZoomGestures(this.canvas, this.zoomBy, this.abort.signal)
    document.addEventListener("visibilitychange", () => this.draw(), options)
  }

  private readonly zoomBy = (factor: number, at: ScreenPoint): boolean => {
    const next = zoomViewAt(this.view, factor, at, this.size)
    if (next === this.view) return false
    this.view = next
    this.flight = null
    this.drag = null
    this.events.onInteract()
    this.events.onHover(null, null)
    if (next.distance < SHARP_PICTURE_DISTANCE) this.loadSharpPicture()
    clearTimeout(this.regroupTimer)
    this.regroupTimer = setTimeout(() => this.regroup(), REGROUP_DELAY_MS)
    this.draw()
    return true
  }

  private showPicture(texture: Texture, onShown?: () => void) {
    if (this.isDisposed) return texture.dispose()
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 4
    this.earth.map?.dispose()
    this.earth.map = texture
    this.earth.needsUpdate = true
    // Drawn at once, even off screen: the still picture fades out next.
    this.render()
    this.draw()
    onShown?.()
  }

  private loadSharpPicture() {
    if (this.hasSharpPicture || this.size * window.devicePixelRatio < 600) return
    this.hasSharpPicture = true
    this.loader.load(SHARP_EARTH, (texture) => this.showPicture(texture), undefined, () => undefined)
  }

  private regroup() {
    this.clusters = clusterPlaces(this.places, mergeDistance(this.view.distance))
    const count = this.clusters.length
    const positions = new Float32Array(this.clusters.flatMap((cluster) => toVector(cluster.lat, cluster.lon)))
    const radii = Float32Array.from(this.clusters, (cluster) => dotRadius(cluster.count))
    this.dots.setAttribute("position", new BufferAttribute(positions, 3))
    this.dots.setAttribute("radius", new BufferAttribute(radii, 1))
    this.dots.setDrawRange(0, count)
    this.paintDots()
  }

  private paintDots() {
    const chosenPlace = this.selected?.places[0]
    const chosen = Float32Array.from(this.clusters, (cluster) => (chosenPlace && cluster.places[0] === chosenPlace ? 1 : 0))
    this.dots.setAttribute("chosen", new BufferAttribute(chosen, 1))
    this.draw()
  }

  private draw() {
    const hasPicture = this.earth.map !== null
    if (this.frame || this.isDisposed || !hasPicture || !this.isOnScreen || document.hidden) return
    this.frame = requestAnimationFrame(this.onFrame)
  }

  private readonly onFrame = (now: number) => {
    this.frame = 0
    const isTurning = this.isSpinning && !this.flight && !this.drag
    const elapsed = now - this.lastDraw
    if (isTurning && elapsed < SPIN_FRAME_MS - 2) return this.draw()
    this.lastDraw = now
    if (this.flight) this.continueFlight(now)
    else if (isTurning) this.view = { ...this.view, lon: this.view.lon + (SPIN_DEGREES_PER_SECOND * Math.min(elapsed, 100)) / 1000 }
    this.render()
    if (this.flight || isTurning) this.draw()
  }

  private continueFlight(now: number) {
    if (!this.flight) return
    const { from, to, start } = this.flight
    const progress = Math.min(1, Math.max(0, (now - start) / FLIGHT_MS))
    this.view = blendViews(from, to, 1 - (1 - progress) ** 3)
    if (progress < 1) return
    this.flight = null
    this.regroup()
  }

  private render() {
    const { lat, lon, distance } = this.view
    const [x, y, z] = toVector(lat, lon)
    this.camera.position.set(x * distance, y * distance, z * distance)
    this.camera.lookAt(0, 0, 0)
    this.sun.position.set(...toVector(lat + 25, lon - 35))
    this.renderer.render(this.scene, this.camera)
  }

  private pointerAt(event: PointerEvent): ScreenPoint {
    const box = this.canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  private readonly onPointerDown = (event: PointerEvent) => {
    const isSecondFinger = !event.isPrimary
    if (event.button !== 0 || this.drag || isSecondFinger) return
    this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
    this.canvas.setPointerCapture(event.pointerId)
  }

  private readonly onPointerMove = (event: PointerEvent) => {
    if (!this.drag) return this.hover(event)
    if (event.pointerId !== this.drag.id) return
    const dx = event.clientX - this.drag.x
    const dy = event.clientY - this.drag.y
    if (!this.drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!this.drag.moved) this.events.onInteract()
    this.drag = { ...this.drag, x: event.clientX, y: event.clientY, moved: true }
    this.flight = null
    this.view = dragView(this.view, dx, dy, this.size)
    this.events.onHover(null, null)
    this.draw()
  }

  private readonly onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== this.drag?.id) return
    const wasTap = !this.drag.moved
    this.drag = null
    if (!wasTap) return this.regroup()
    const cluster = clusterAt(this.clusters, this.view, this.size, this.pointerAt(event))
    if (cluster) this.events.onInteract()
    this.events.onSelect(cluster)
  }

  /** The browser took the gesture over, usually to scroll the page. */
  private readonly onPointerCancel = () => {
    this.drag = null
  }

  private hover(event: PointerEvent) {
    if (event.pointerType !== "mouse") return
    const cluster = clusterAt(this.clusters, this.view, this.size, this.pointerAt(event))
    this.canvas.style.cursor = cluster ? "pointer" : "grab"
    this.events.onHover(cluster, cluster && toScreen(cluster, this.view, this.size))
  }
}
