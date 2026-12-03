import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { CartItem, LanguageCode, MenuItem } from '@/types/menu'

export interface UniverseCallbacks {
  onCategory: (id: string) => void
  onItem: (id: string) => void
  onCart: () => void
  onReady: () => void
  onContextLost: () => void
  onContextRestored: () => void
}

export class UniverseEngine {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120)
  private frame = 0
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private interactive: THREE.Object3D[] = []
  private tableInteractive: THREE.Object3D[] = []
  private callback: UniverseCallbacks
  private host: HTMLElement
  private resizeObserver: ResizeObserver
  private disposed = false
  private targetCamera = new THREE.Vector3(0, 3.4, 15)
  private targetLook = new THREE.Vector3(0, 1.5, 0)
  private currentLook = new THREE.Vector3(0, 1.5, 0)
  private transitionStartPosition = new THREE.Vector3()
  private transitionStartLook = new THREE.Vector3()
  private transitionProgress = 1
  private previousFrameTime = 0
  private categoryGroups = new Map<string, THREE.Group>()
  private presentations = new Map<string, THREE.Group>()
  private surfaceMaterials = new Map<string, THREE.MeshPhysicalMaterial>()
  private cartObject = new THREE.Group()
  private cartItemsGroup = new THREE.Group()
  private spatialInfo = new THREE.Group()
  private activeCategory = 'starters'
  private menuItems: MenuItem[] = []
  private modelLoader = new GLTFLoader()
  private modelCache = new Map<string, Promise<THREE.Group>>()
  private readonly motionAllowed = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  private selectedProduct: THREE.Group | null = null
  private selectedItemId: string | null = null
  private pointerDown = false
  private previousPointerX = 0
  private contextLost = false

  constructor(host: HTMLElement, callback: UniverseCallbacks, menuItems: MenuItem[] = []) {
    this.host = host
    this.callback = callback
    this.menuItems = menuItems
    this.renderer = new THREE.WebGLRenderer({ antialias: window.innerWidth > 700, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, window.innerWidth < 700 ? 1.25 : 1.75))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.12
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()
    host.appendChild(this.renderer.domElement)

    this.scene.background = new THREE.Color('#11100d')
    this.scene.fog = new THREE.FogExp2('#11100d', 0.014)
    this.camera.position.copy(this.targetCamera)
    this.camera.lookAt(this.targetLook)
    this.currentLook.copy(this.targetLook)

    this.buildEnvironment()
    this.scene.add(this.cartObject)
    this.scene.add(this.cartItemsGroup)
    this.scene.add(this.spatialInfo)
    this.buildCart()

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)
    this.resize()
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp)
    this.renderer.domElement.addEventListener('pointercancel', this.onPointerUp)
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGLContextLost)
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onWebGLContextRestored)
    this.animate()
    void Promise.allSettled([...this.modelCache.values()]).then(() => {
      if (!this.disposed && !this.contextLost) this.callback.onReady()
    })
  }

  private onWebGLContextLost = (event: Event) => {
    event.preventDefault()
    this.contextLost = true
    cancelAnimationFrame(this.frame)
    this.callback.onContextLost()
  }

  private onWebGLContextRestored = () => {
    this.contextLost = false
    this.callback.onContextRestored()
    this.callback.onReady()
    this.animate()
  }

  private material(color: string, metalness = 0.2, roughness = 0.35) {
    return new THREE.MeshPhysicalMaterial({
      color,
      metalness,
      roughness,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    })
  }

  private surfaceMaterial(kind: 'stone' | 'wood' | 'fabric' | 'plaster') {
    const cached = this.surfaceMaterials.get(kind)
    if (cached) return cached

    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Unable to create procedural restaurant surface texture.')

    const baseColors = {
      stone: '#918c80',
      wood: '#493829',
      fabric: '#332d25',
      plaster: '#504a40',
    }
    context.fillStyle = baseColors[kind]
    context.fillRect(0, 0, canvas.width, canvas.height)

    let seed = kind.length * 971
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 0xffffffff
    }

    if (kind === 'stone') {
      for (let vein = 0; vein < 9; vein += 1) {
        context.beginPath()
        const x = random() * 512
        let y = random() * 512
        context.moveTo(x, y)
        for (let segment = 0; segment < 5; segment += 1) {
          const nextY = y + 34 + random() * 58
          const drift = (random() - 0.5) * 28
          context.quadraticCurveTo(x + drift, y + 24, x + drift * 1.4, nextY)
          y = nextY
        }
        context.strokeStyle = `rgba(208, 195, 164, ${0.012 + random() * 0.018})`
        context.lineWidth = 0.35 + random() * 0.65
        context.stroke()
      }
    } else if (kind === 'wood') {
      for (let line = 0; line < 120; line += 1) {
        const y = line * 4.5
        context.beginPath()
        context.moveTo(0, y)
        for (let x = 0; x <= 512; x += 32) {
          context.lineTo(x, y + Math.sin(x * 0.025 + line) * (1 + random() * 2))
        }
        context.strokeStyle = `rgba(190, 143, 88, ${0.012 + random() * 0.024})`
        context.lineWidth = 0.35 + random() * 0.55
        context.stroke()
      }
    } else {
      const markCount = kind === 'fabric' ? 1200 : 800
      for (let mark = 0; mark < markCount; mark += 1) {
        const shade = Math.round(120 + random() * 100)
        context.fillStyle = `rgba(${shade}, ${shade}, ${shade - 8}, ${kind === 'fabric' ? 0.012 : 0.009})`
        context.fillRect(random() * 512, random() * 512, 1, 1)
      }
    }

    const map = new THREE.CanvasTexture(canvas)
    map.colorSpace = THREE.SRGBColorSpace
    map.wrapS = THREE.RepeatWrapping
    map.wrapT = THREE.RepeatWrapping
    map.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    const bumpMap = map.clone()
    bumpMap.colorSpace = THREE.NoColorSpace
    const material = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map,
      bumpMap,
      bumpScale: kind === 'stone' ? 0.005 : 0.006,
      metalness: kind === 'stone' ? 0.12 : 0.02,
      roughness: kind === 'stone' ? 0.34 : 0.68,
      clearcoat: kind === 'stone' ? 0.2 : 0.08,
      clearcoatRoughness: 0.32,
      sheen: kind === 'fabric' ? 0.3 : 0,
    })
    this.surfaceMaterials.set(kind, material)
    return material
  }

  private loadModel(url: string) {
    const cached = this.modelCache.get(url)
    if (cached) return cached
    const loading = this.modelLoader.loadAsync(url)
      .then((gltf) => {
        if (this.disposed) this.disposeObjectResources(gltf.scene)
        return gltf.scene
      })
      .catch((error: unknown) => {
        this.modelCache.delete(url)
        console.error(`Unable to load food model: ${url}`, error)
        throw error
      })
    this.modelCache.set(url, loading)
    return loading
  }

  private buildEnvironment() {
    this.scene.add(new THREE.HemisphereLight('#fff1d8', '#332b22', 1.2))

    const key = new THREE.SpotLight('#f6d49a', 220, 48, 0.46, 0.75, 1.3)
    key.position.set(-10, 16, 12)
    key.castShadow = true
    key.shadow.mapSize.set(window.innerWidth < 700 ? 512 : 1024, window.innerWidth < 700 ? 512 : 1024)
    this.scene.add(key)

    const warmFill = new THREE.PointLight('#d5b17a', 52, 34)
    warmFill.position.set(12, 7, -10)
    this.scene.add(warmFill)

    const floorMaterial = this.surfaceMaterial('wood').clone()
    floorMaterial.map = floorMaterial.map?.clone() ?? null
    floorMaterial.bumpMap = floorMaterial.bumpMap?.clone() ?? null
    floorMaterial.map?.repeat.set(2, 1)
    floorMaterial.bumpMap?.repeat.set(2, 1)
    floorMaterial.roughness = 0.52
    floorMaterial.metalness = 0.04
    floorMaterial.clearcoat = 0.16
    const floorUnderlay = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 30),
      new THREE.MeshStandardMaterial({ color: '#251b14', roughness: 0.88 }),
    )
    floorUnderlay.rotation.x = -Math.PI / 2
    floorUnderlay.position.y = -0.06
    floorUnderlay.receiveShadow = true
    this.scene.add(floorUnderlay)

    const plankRows = 126
    const floorPlanks = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.58, 0.05, 0.23),
      floorMaterial,
      plankRows * 17,
    )
    const plankTransform = new THREE.Object3D()
    let plankIndex = 0
    for (let row = 0; row < plankRows; row += 1) {
      const staggered = row % 2 === 1
      const firstColumn = staggered ? -1 : 0
      const lastColumn = 15
      for (let column = firstColumn; column <= lastColumn; column += 1) {
        plankTransform.position.set(
          -13 + (column + 0.5) * 1.6 + (staggered ? 0.8 : 0),
          -0.025,
          -15 + (row + 0.5) * 0.24,
        )
        plankTransform.updateMatrix()
        floorPlanks.setMatrixAt(plankIndex, plankTransform.matrix)
        const tint = plankIndex % 4 === 0 ? '#e5d8c4' : plankIndex % 3 === 0 ? '#d9cbb5' : '#f1e7d6'
        floorPlanks.setColorAt(plankIndex, new THREE.Color(tint))
        plankIndex += 1
      }
    }
    floorPlanks.count = plankIndex
    floorPlanks.instanceMatrix.needsUpdate = true
    floorPlanks.receiveShadow = true
    this.scene.add(floorPlanks)

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(34, 34),
      this.surfaceMaterial('wood'),
    )
    ceiling.position.y = 9
    ceiling.rotation.x = Math.PI / 2
    this.scene.add(ceiling)

    const ceilingBeamMaterial = this.material('#30271e', 0.18, 0.48)
    for (const x of [-12, -8, -4, 0, 4, 8, 12]) {
      const beam = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.24, 30, 3, 0.035), ceilingBeamMaterial)
      beam.position.set(x, 8.82, 0)
      beam.castShadow = true
      this.scene.add(beam)
    }
    for (const z of [-12, -6, 0, 6, 12]) {
      const beam = new THREE.Mesh(new RoundedBoxGeometry(26, 0.24, 0.16, 3, 0.035), ceilingBeamMaterial)
      beam.position.set(0, 8.82, z)
      beam.castShadow = true
      this.scene.add(beam)
    }

    const wallMaterial = this.surfaceMaterial('plaster')
    const windowGlass = new THREE.MeshPhysicalMaterial({
      color: '#72827d',
      metalness: 0.08,
      roughness: 0.14,
      transmission: 0.68,
      transparent: true,
      opacity: 0.52,
      thickness: 0.35,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide,
    })
    const windowFrame = this.material('#433a2b', 0.72, 0.28)
    const windowCenters = [-8, 0, 8]
    for (const x of [-13, 13]) {
      const lowerWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 2.2, 34), wallMaterial)
      lowerWall.position.set(x, 1.1, 0)
      lowerWall.receiveShadow = true
      this.scene.add(lowerWall)

      const upperWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.9, 34), wallMaterial)
      upperWall.position.set(x, 8.05, 0)
      upperWall.receiveShadow = true
      this.scene.add(upperWall)

      for (const [center, length] of [[-13.6, 6.8], [-4, 3.6], [4, 3.6], [13.6, 6.8]]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.9, length), wallMaterial)
        pier.position.set(x, 4.65, center)
        pier.receiveShadow = true
        this.scene.add(pier)
      }

      for (const z of windowCenters) {
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.035, 4.72, 4.25), windowGlass)
        pane.position.set(Math.sign(x) * 12.79, 4.65, z)
        pane.receiveShadow = true
        this.scene.add(pane)

        for (const offset of [-2.18, 2.18]) {
          const mullion = new THREE.Mesh(new RoundedBoxGeometry(0.09, 4.95, 0.08, 3, 0.015), windowFrame)
          mullion.position.set(Math.sign(x) * 12.72, 4.65, z + offset)
          mullion.castShadow = true
          this.scene.add(mullion)
        }

        const verticalMullion = new THREE.Mesh(new RoundedBoxGeometry(0.09, 4.7, 0.055, 3, 0.012), windowFrame)
        verticalMullion.position.set(Math.sign(x) * 12.72, 4.65, z)
        this.scene.add(verticalMullion)

        for (const y of [2.22, 7.08]) {
          const rail = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.09, 4.45, 3, 0.015), windowFrame)
          rail.position.set(Math.sign(x) * 12.72, y, z)
          rail.castShadow = true
          this.scene.add(rail)
        }
      }

      const baseboard = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.24, 30, 3, 0.025), this.surfaceMaterial('wood'))
      baseboard.position.set(x < 0 ? -12.76 : 12.76, 0.16, 0)
      baseboard.castShadow = true
      this.scene.add(baseboard)
    }
    for (const z of [-15, 15]) {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(26, 9, 0.4),
        wallMaterial,
      )
      wall.position.set(0, 4.5, z)
      wall.receiveShadow = true
      this.scene.add(wall)

      const baseboard = new THREE.Mesh(new RoundedBoxGeometry(24, 0.24, 0.16, 3, 0.025), this.surfaceMaterial('wood'))
      baseboard.position.set(0, 0.16, z < 0 ? -14.76 : 14.76)
      baseboard.castShadow = true
      this.scene.add(baseboard)
    }

    const wallPanelMaterial = this.surfaceMaterial('wood')
    const wallRevealMaterial = this.material('#806b49', 0.7, 0.38)
    for (const x of [-10.4, -5.2, 0, 5.2, 10.4]) {
      const panel = new THREE.Mesh(new RoundedBoxGeometry(4.1, 5.2, 0.1, 4, 0.035), wallPanelMaterial)
      panel.position.set(x, 4.15, -14.74)
      panel.receiveShadow = true
      this.scene.add(panel)

      const reveal = new THREE.Mesh(new RoundedBoxGeometry(0.018, 5.1, 0.025, 2, 0.008), wallRevealMaterial)
      reveal.position.set(x + 2.12, 4.15, -14.66)
      this.scene.add(reveal)
    }

    for (const position of [[-7, 7, -4], [-3.5, 7, 5], [3.5, 7, 5], [7, 7, -4], [0, 7, -8]]) {
      const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.012, 0.012, 1.5, 8),
        this.material('#27231b', 0.45, 0.46),
      )
      cord.position.set(position[0] as number, 8.1, position[2] as number)
      this.scene.add(cord)

      const pendant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.12, 0.18, 32),
        new THREE.MeshPhysicalMaterial({ color: '#b89a63', metalness: 0.82, roughness: 0.16, emissive: '#4a3418', emissiveIntensity: 0.35 }),
      )
      pendant.position.set(position[0] as number, 7.2, position[2] as number)
      pendant.castShadow = true
      this.scene.add(pendant)

      const downLight = new THREE.SpotLight('#ffdba2', 105, 8, 0.58, 0.78, 1.5)
      downLight.position.set(position[0] as number, 7.1, position[2] as number)
      downLight.target.position.set(position[0] as number, 1.1, position[2] as number)
      downLight.castShadow = false
      this.scene.add(downLight)
      this.scene.add(downLight.target)
    }

    this.buildCategoryDiningAreas()
    this.buildTables()
  }

  private buildCategoryDiningAreas() {
    const zones = [
      { id: 'starters', position: [-7, 0, -4] },
      { id: 'mains', position: [-3.5, 0, 5] },
      { id: 'seafood', position: [3.5, 0, 5] },
      { id: 'desserts', position: [7, 0, -4] },
      { id: 'drinks', position: [0, 0, -8] },
    ]
    const stone = this.surfaceMaterial('stone')
    const wood = this.surfaceMaterial('wood')
    const darkMetal = this.material('#242522', 0.72, 0.3)
    const brass = this.material('#947447', 0.78, 0.28)

    for (const zone of zones) {
      const group = new THREE.Group()
      group.position.set(zone.position[0]!, zone.position[1]!, zone.position[2]!)
      group.userData.categoryId = zone.id

      const top = new THREE.Mesh(new RoundedBoxGeometry(4.8, 0.14, 1.65, 4, 0.045), stone)
      top.position.y = 1.12
      top.castShadow = true
      top.receiveShadow = true
      top.userData.categoryId = zone.id
      group.add(top)
      this.interactive.push(top)

      const edge = new THREE.Mesh(new RoundedBoxGeometry(4.83, 0.026, 1.68, 4, 0.012), brass)
      edge.position.y = 1.035
      group.add(edge)

      const apron = new THREE.Mesh(new RoundedBoxGeometry(4.45, 0.22, 1.38, 4, 0.035), wood)
      apron.position.y = 0.91
      apron.castShadow = true
      group.add(apron)

      for (const x of [-2.05, 2.05]) {
        for (const z of [-0.62, 0.62]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), darkMetal)
          leg.position.set(x, 0.45, z)
          leg.castShadow = true
          group.add(leg)
        }
      }

      this.categoryGroups.set(zone.id, group)
      this.scene.add(group)

      const items = this.menuItems.filter((item) => item.categoryId === zone.id).slice(0, 3)
      items.forEach((item, index) => {
        const presentation = new THREE.Group()
        presentation.position.set((index - (items.length - 1) / 2) * 1.48, 1.19, 0)
        presentation.userData.itemId = item.id
        group.add(presentation)
        this.presentations.set(item.id, presentation)
        this.addFoodPlate(presentation, item)
      })
    }
  }

  private addSolidMesh(
    parent: THREE.Group,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: THREE.Vector3,
    scale?: THREE.Vector3,
  ) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(position)
    if (scale) mesh.scale.copy(scale)
    mesh.userData.ownedResources = true
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  private addFoodSlice(
    parent: THREE.Group,
    points: Array<[number, number]>,
    material: THREE.Material,
    position = new THREE.Vector3(0, 0, 0),
    depth = 0.09,
  ) {
    const shape = new THREE.Shape()
    if (points.length < 3) return
    const midpoint = (a: [number, number], b: [number, number]) =>
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number]
    const last = points[points.length - 1]
    const first = points[0]
    if (!last || !first) return
    const start = midpoint(last, first)
    shape.moveTo(start[0], start[1])
    for (let index = 0; index < points.length; index += 1) {
      const current = points[index]
      const next = points[(index + 1) % points.length]
      if (!current || !next) continue
      const end = midpoint(current, next)
      shape.quadraticCurveTo(current[0], current[1], end[0], end[1])
    }
    shape.closePath()
    const mesh = this.addSolidMesh(
      parent,
      new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSegments: 3, steps: 1, bevelSize: 0.035, bevelThickness: 0.025 }),
      material,
      position,
    )
    mesh.rotation.x = -Math.PI / 2
    return mesh
  }

  private createProceduralFood(item: MenuItem, includePlate = true) {
    const food = new THREE.Group()
    const ceramic = new THREE.MeshPhysicalMaterial({ color: '#e8e4da', roughness: 0.22, clearcoat: 0.35 })
    if (includePlate) {
      const plate = this.addSolidMesh(
        food,
        new THREE.CylinderGeometry(0.56, 0.6, 0.055, 48),
        ceramic,
        new THREE.Vector3(0, 0.028, 0),
      )
      plate.receiveShadow = true
    }

    const meat = new THREE.MeshPhysicalMaterial({ color: '#6f3022', roughness: 0.38, clearcoat: 0.28 })
    const searedMeat = new THREE.MeshPhysicalMaterial({ color: '#321b17', roughness: 0.44 })
    const fish = new THREE.MeshPhysicalMaterial({ color: '#dc7954', roughness: 0.36, clearcoat: 0.22 })
    const seaBassMeat = new THREE.MeshPhysicalMaterial({ color: '#c08b68', roughness: 0.4, clearcoat: 0.16 })
    const seaBassSkin = new THREE.MeshPhysicalMaterial({ color: '#4d514d', roughness: 0.48 })
    const lobsterShell = new THREE.MeshPhysicalMaterial({ color: '#a9442f', roughness: 0.3, clearcoat: 0.48 })
    const lobsterJoint = new THREE.MeshPhysicalMaterial({ color: '#71352b', roughness: 0.38 })
    const green = new THREE.MeshPhysicalMaterial({ color: '#46683c', roughness: 0.62, sheen: 0.35 })
    const tomato = new THREE.MeshPhysicalMaterial({ color: '#b63f2e', roughness: 0.32, clearcoat: 0.18 })
    const cream = new THREE.MeshPhysicalMaterial({ color: '#e6d4ad', roughness: 0.31 })
    const chocolate = new THREE.MeshPhysicalMaterial({ color: '#38201d', roughness: 0.3, clearcoat: 0.32 })
    const gold = new THREE.MeshPhysicalMaterial({ color: '#c78d38', roughness: 0.32, clearcoat: 0.2 })

    const addSphere = (material: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
      this.addSolidMesh(food, new THREE.SphereGeometry(1, 24, 16), material, new THREE.Vector3(x, y, z), new THREE.Vector3(sx, sy, sz))
    const steakPoints: Array<[number, number]> = [
      [-0.38, -0.18], [-0.3, -0.34], [-0.06, -0.37], [0.2, -0.29], [0.38, -0.13],
      [0.36, 0.11], [0.2, 0.3], [-0.06, 0.36], [-0.28, 0.28], [-0.39, 0.08],
    ]

    if (['wagyu', 'duck', 'lamb'].includes(item.id)) {
      const cuts = item.id === 'lamb' ? [-0.22, 0.02, 0.25] : [0]
      cuts.forEach((offset, index) => {
        const cut = this.addFoodSlice(
          food,
          steakPoints,
          index % 2 ? meat : searedMeat,
          new THREE.Vector3(offset, 0.09, item.id === 'lamb' ? 0 : 0),
          0.11,
        )
        if (cut && item.id !== 'lamb') cut.rotation.y = -0.16
      })
      for (let index = 0; index < 3; index += 1) {
        addSphere(green, -0.32 + index * 0.16, 0.13, 0.32, 0.13, 0.035, 0.065)
      }
    } else if (item.id === 'scallop') {
      const scallopProfile = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.09, 0),
        new THREE.Vector2(0.13, 0.025),
        new THREE.Vector2(0.12, 0.065),
        new THREE.Vector2(0.085, 0.12),
        new THREE.Vector2(0.035, 0.15),
        new THREE.Vector2(0, 0.15),
      ]
      for (let index = 0; index < 3; index += 1) {
        const x = (index - 1) * 0.25
        this.addSolidMesh(
          food,
          new THREE.LatheGeometry(scallopProfile, 32),
          cream,
          new THREE.Vector3(x, 0.07, 0),
        )
        addSphere(gold, x, 0.224, 0, 0.074, 0.014, 0.074)
      }
    } else if (item.id === 'lobster') {
      addSphere(lobsterShell, 0, 0.17, -0.25, 0.18, 0.095, 0.19)
      for (let index = 0; index < 4; index += 1) {
        const z = -0.08 + index * 0.105
        addSphere(lobsterShell, 0, 0.16, z, 0.14 - index * 0.008, 0.07, 0.075)
        if (index > 0) addSphere(lobsterJoint, 0, 0.165, z - 0.052, 0.14 - index * 0.008, 0.012, 0.012)
      }
      for (const side of [-1, 1]) {
        addSphere(lobsterShell, side * 0.18, 0.14, -0.22, 0.15, 0.04, 0.045)
        addSphere(lobsterShell, side * 0.25, 0.15, -0.34, 0.11, 0.05, 0.085)
        addSphere(lobsterJoint, side * 0.29, 0.15, -0.41, 0.055, 0.035, 0.055)
        for (let leg = 0; leg < 3; leg += 1) {
          addSphere(lobsterShell, side * 0.2, 0.12, -0.02 + leg * 0.11, 0.11, 0.022, 0.028)
        }

        const antennaCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.06, 0.19, -0.36),
          new THREE.Vector3(side * 0.12, 0.21, -0.46),
          new THREE.Vector3(side * 0.21, 0.22, -0.53),
        ])
        const antenna = new THREE.Mesh(new THREE.TubeGeometry(antennaCurve, 12, 0.006, 5, false), lobsterJoint)
        antenna.userData.ownedResources = true
        antenna.castShadow = true
        food.add(antenna)
      }
      for (const side of [-1, 1]) {
        addSphere(lobsterShell, side * 0.065, 0.14, 0.39, 0.085, 0.04, 0.13)
      }
    } else if (item.id === 'sea-bass') {
      const cut = this.addFoodSlice(
        food,
        [[-0.44, 0], [-0.34, -0.12], [-0.22, -0.17], [0.14, -0.16], [0.39, -0.09], [0.44, 0.01], [0.3, 0.15], [-0.25, 0.16], [-0.4, 0.1]],
        seaBassMeat,
        new THREE.Vector3(0, 0.09, 0),
        0.13,
      )
      if (cut) cut.rotation.y = 0.1
      const skin = this.addFoodSlice(
        food,
        [[-0.34, -0.1], [-0.24, -0.145], [0.18, -0.14], [0.35, -0.075], [0.25, -0.052], [-0.25, -0.06]],
        seaBassSkin,
        new THREE.Vector3(0, 0.11, 0),
        0.13,
      )
      if (skin) skin.rotation.y = 0.1
      for (let index = 0; index < 3; index += 1) {
        const sear = new THREE.Mesh(
          new RoundedBoxGeometry(0.018, 0.008, 0.38, 3, 0.004),
          searedMeat,
        )
        sear.position.set(-0.15 + index * 0.15, 0.265, 0)
        sear.rotation.y = -0.12
        sear.userData.ownedResources = true
        sear.castShadow = true
        food.add(sear)
      }
    }

    if (['lobster', 'sea-bass', 'scallop'].includes(item.id)) {
      addSphere(green, -0.35, 0.12, 0.3, 0.14, 0.035, 0.07)
      addSphere(green, 0.31, 0.12, 0.3, 0.14, 0.035, 0.07)
    } else if (item.id === 'burrata') {
      addSphere(cream, 0, 0.21, 0, 0.22, 0.17, 0.22)
      for (const [x, z] of [[-0.34, -0.15], [0.32, -0.17], [-0.28, 0.25], [0.34, 0.23]] as const) {
        addSphere(tomato, x, 0.13, z, 0.13, 0.07, 0.13)
      }
      for (const [x, z] of [[-0.22, 0.04], [0.22, 0.03], [0.02, -0.3]] as const) {
        addSphere(green, x, 0.12, z, 0.11, 0.025, 0.045)
      }
    } else if (item.id === 'tuna-crudo') {
      for (let index = 0; index < 5; index += 1) {
        const slice = this.addFoodSlice(
          food,
          [[-0.13, -0.09], [-0.1, -0.15], [0.1, -0.15], [0.14, -0.08], [0.1, 0.12], [-0.1, 0.12]],
          fish,
          new THREE.Vector3(-0.3 + index * 0.15, 0.1 + (index % 2) * 0.025, (index % 2) * 0.08),
          0.045,
        )
        if (slice) slice.rotation.y = (index - 2) * 0.12
      }
      addSphere(green, 0, 0.18, 0, 0.08, 0.05, 0.08)
    } else if (item.id === 'chocolate') {
      const profile = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(0.12, 0.03),
        new THREE.Vector2(0.23, 0.1),
        new THREE.Vector2(0.2, 0.24),
        new THREE.Vector2(0.13, 0.32),
        new THREE.Vector2(0, 0.34),
      ]
      this.addSolidMesh(
        food,
        new THREE.LatheGeometry(profile, 32),
        chocolate,
        new THREE.Vector3(0, 0.08, 0),
      )
      addSphere(cream, -0.24, 0.12, 0.18, 0.09, 0.06, 0.09)
    } else if (item.id === 'tart') {
      const citrus = new THREE.MeshPhysicalMaterial({ color: '#e8b94f', roughness: 0.28, clearcoat: 0.3 })
      this.addSolidMesh(
        food,
        new THREE.CylinderGeometry(0.34, 0.36, 0.16, 40),
        gold,
        new THREE.Vector3(0, 0.12, 0),
      )
      this.addSolidMesh(
        food,
        new THREE.CylinderGeometry(0.29, 0.3, 0.055, 40),
        cream,
        new THREE.Vector3(0, 0.225, 0),
      )
      for (let index = 0; index < 7; index += 1) {
        const angle = index * Math.PI * 2 / 7
        addSphere(citrus, Math.cos(angle) * 0.2, 0.28, Math.sin(angle) * 0.2, 0.04, 0.026, 0.04)
      }
    } else if (item.categoryId === 'drinks') {
      const glassMaterial = new THREE.MeshPhysicalMaterial({
        color: '#d9e3df',
        metalness: 0.02,
        roughness: 0.04,
        transmission: 0.9,
        thickness: 0.025,
        transparent: true,
        opacity: 0.22,
        envMapIntensity: 1.4,
        side: THREE.DoubleSide,
      })
      const liquid = new THREE.MeshPhysicalMaterial({
        color: item.id === 'champagne' ? '#c8a556' : '#9a5421',
        roughness: 0.16,
        clearcoat: 0.8,
      })
      if (item.id === 'champagne') {
        const fluteProfile = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.075, 0),
          new THREE.Vector2(0.11, 0.04),
          new THREE.Vector2(0.13, 0.3),
          new THREE.Vector2(0.12, 0.33),
          new THREE.Vector2(0.1, 0.31),
          new THREE.Vector2(0.07, 0.045),
          new THREE.Vector2(0, 0.04),
        ]
        this.addSolidMesh(food, new THREE.CylinderGeometry(0.095, 0.095, 0.018, 24), glassMaterial, new THREE.Vector3(0, 0.06, 0))
        this.addSolidMesh(food, new THREE.CylinderGeometry(0.012, 0.012, 0.22, 12), glassMaterial, new THREE.Vector3(0, 0.18, 0))
        this.addSolidMesh(food, new THREE.LatheGeometry(fluteProfile, 32), glassMaterial, new THREE.Vector3(0, 0.3, 0))
        this.addSolidMesh(food, new THREE.CylinderGeometry(0.095, 0.07, 0.18, 32), liquid, new THREE.Vector3(0, 0.45, 0))
        for (let index = 0; index < 5; index += 1) {
          addSphere(cream, Math.sin(index * 2.3) * 0.045, 0.46 + index * 0.025, Math.cos(index * 2.3) * 0.045, 0.007, 0.007, 0.007)
        }
      } else {
        const tumblerProfile = [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.14, 0),
          new THREE.Vector2(0.17, 0.025),
          new THREE.Vector2(0.17, 0.32),
          new THREE.Vector2(0.155, 0.34),
          new THREE.Vector2(0.145, 0.32),
          new THREE.Vector2(0.145, 0.06),
          new THREE.Vector2(0, 0.06),
        ]
        this.addSolidMesh(food, new THREE.LatheGeometry(tumblerProfile, 40), glassMaterial, new THREE.Vector3(0, 0.04, 0))
        this.addSolidMesh(food, new THREE.CylinderGeometry(0.145, 0.13, 0.17, 32), liquid, new THREE.Vector3(0, 0.19, 0))

        const iceMaterial = new THREE.MeshPhysicalMaterial({
          color: '#d8e3df',
          roughness: 0.08,
          transmission: 0.55,
          transparent: true,
          opacity: 0.68,
        })
        for (const [x, z, rotation] of [[-0.045, -0.035, 0.18], [0.05, 0.025, -0.24], [0.01, 0.075, 0.08]]) {
          const cube = this.addSolidMesh(
            food,
            new RoundedBoxGeometry(0.085, 0.075, 0.085, 3, 0.014),
            iceMaterial,
            new THREE.Vector3(x, 0.3, z),
          )
          cube.rotation.y = rotation!
        }

        const orange = new THREE.MeshPhysicalMaterial({ color: '#d78635', roughness: 0.42, clearcoat: 0.24 })
        const twist = this.addSolidMesh(food, new THREE.TorusGeometry(0.07, 0.012, 8, 24), orange, new THREE.Vector3(0.12, 0.365, 0.02))
        twist.rotation.y = 0.42
      }
    }
    return food
  }

  private isInScene(object: THREE.Object3D) {
    let current: THREE.Object3D | null = object
    while (current && current !== this.scene) current = current.parent
    return current === this.scene
  }

  private addCoaster(parent: THREE.Group) {
    const coaster = this.addSolidMesh(
      parent,
      new THREE.CylinderGeometry(0.22, 0.235, 0.04, 32),
      this.material('#332a20', 0.14, 0.42),
      new THREE.Vector3(0, 0.02, 0),
    )
    coaster.receiveShadow = true
    const rim = this.addSolidMesh(
      parent,
      new THREE.TorusGeometry(0.2, 0.005, 6, 32),
      this.material('#947447', 0.78, 0.28),
      new THREE.Vector3(0, 0.041, 0),
    )
    rim.rotation.x = Math.PI / 2
  }

  private isCartContent(object: THREE.Object3D) {
    let current: THREE.Object3D | null = object
    while (current && current !== this.scene) {
      if (current === this.cartItemsGroup) return true
      current = current.parent
    }
    return false
  }

  private clearGroup(group: THREE.Group) {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.userData.ownedResources) return
      geometries.add(object.geometry)
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material]
      meshMaterials.forEach((material) => materials.add(material))
    })
    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    group.clear()
  }

  private addDishTo(parent: THREE.Group, item: MenuItem, targetFoodSize = 0.72) {
    const procedural = () => {
      if (!this.disposed && this.isInScene(parent)) parent.add(this.createProceduralFood(item, false))
    }
    const url = item.modelUrl
    if (!url) {
      procedural()
      return
    }
    this.loadModel(url).then((source) => {
      if (this.disposed || !this.isInScene(parent)) return
      const model = source.clone(true)
      const bounds = new THREE.Box3().setFromObject(model)
      const size = bounds.getSize(new THREE.Vector3())
      const largest = Math.max(size.x, size.y, size.z)
      if (!largest) {
        console.error(`Food model has no measurable geometry: ${url}`)
        procedural()
        return
      }
      model.scale.setScalar(targetFoodSize / largest)
      bounds.setFromObject(model)
      const center = bounds.getCenter(new THREE.Vector3())
      model.position.set(-center.x, 0.058 - bounds.min.y, -center.z)
      model.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return
        child.castShadow = true
        child.receiveShadow = true
        child.userData.itemId = item.id
        const materials = Array.isArray(child.material) ? child.material : [child.material]
        materials.forEach((material) => {
          if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) {
            material.envMapIntensity = 1.2
          }
        })
      })
      parent.add(model)
      if (!this.isCartContent(parent)) this.tableInteractive.push(model, ...model.children)
    }).catch(() => {
      console.warn(`Using procedural fallback for menu item "${item.id}" because ${url} could not be loaded.`)
      procedural()
    })
  }

  private addFoodPlate(parent: THREE.Group, item: MenuItem, x = 0, z = 0, scale = 1) {
    const plateGroup = new THREE.Group()
    plateGroup.position.set(x, 0, z)
    plateGroup.scale.setScalar(scale)
    if (item.categoryId === 'drinks') {
      this.addCoaster(plateGroup)
    } else {
      const ceramic = new THREE.MeshPhysicalMaterial({ color: '#e8e4da', roughness: 0.22, clearcoat: 0.35 })
      this.addSolidMesh(
        plateGroup,
        new THREE.CylinderGeometry(0.58, 0.62, 0.055, 48),
        ceramic,
        new THREE.Vector3(0, 0.028, 0),
      )
    }
    parent.add(plateGroup)
    this.addDishTo(plateGroup, item)
    plateGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.userData.itemId = item.id
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    if (!this.isCartContent(plateGroup)) this.tableInteractive.push(plateGroup)
    return plateGroup
  }

  private buildTables() {
    const positions = [[-10, 0, 7], [10, 0, 7], [-10, 0, -8], [10, 0, -8]]
    for (let tableIndex = 0; tableIndex < positions.length; tableIndex += 1) {
      const position = positions[tableIndex] as number[]
      const table = new THREE.Group()
      table.position.set(position[0] as number, 0, position[2] as number)

      const top = new THREE.Mesh(
        new RoundedBoxGeometry(2.9, 0.14, 1.8, 4, 0.06),
        this.surfaceMaterial('stone'),
      )
      top.position.y = 1.12
      top.castShadow = true
      top.receiveShadow = true
      table.add(top)

      const edge = new THREE.Mesh(
        new RoundedBoxGeometry(2.93, 0.026, 1.83, 4, 0.012),
        this.material('#947447', 0.78, 0.28),
      )
      edge.position.y = 1.035
      table.add(edge)

      const apron = new THREE.Mesh(new RoundedBoxGeometry(2.62, 0.2, 1.53, 4, 0.035), this.surfaceMaterial('wood'))
      apron.position.y = 0.94
      table.add(apron)

      const legMaterial = this.material('#282725', 0.62, 0.3)
      for (const x of [-1.22, 1.22]) {
        for (const z of [-0.67, 0.67]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.9, 0.1), legMaterial)
          leg.position.set(x, 0.45, z)
          leg.castShadow = true
          table.add(leg)
        }
      }

      for (const [x, z, rotation] of [[-0.94, 1.5, 0], [0.94, 1.5, 0], [-0.94, -1.5, Math.PI], [0.94, -1.5, Math.PI]]) {
        const chair = new THREE.Group()
        chair.position.set(x!, 0, z!)
        chair.rotation.y = rotation!
        const seat = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.14, 0.65, 4, 0.07), this.surfaceMaterial('fabric'))
        seat.position.y = 0.68
        seat.castShadow = true
        chair.add(seat)
        const back = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.76, 0.12, 4, 0.055), this.surfaceMaterial('fabric'))
        back.position.set(0, 1.08, -0.31)
        back.castShadow = true
        chair.add(back)
        const chairLegMaterial = new THREE.MeshStandardMaterial({ color: '#3a3935', metalness: 0.48, roughness: 0.34 })
        for (const lx of [-0.28, 0.28]) {
          for (const lz of [-0.24, 0.24]) {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.68, 0.045), chairLegMaterial)
            leg.position.set(lx, 0.34, lz)
            leg.castShadow = true
            chair.add(leg)
          }
        }
        table.add(chair)
      }

      this.scene.add(table)
      this.populateTable(table, tableIndex)
    }
  }

  private findMenuItem(id: string) {
    return this.menuItems.find((item) => item.id === id)
  }

  private addPlate(table: THREE.Group, x: number, z: number, itemId: string, rotation = 0) {
    const item = this.findMenuItem(itemId)
    if (!item) return
    const dish = this.addFoodPlate(table, item, x, z, 0.78)
    dish.position.y = 1.19
    dish.rotation.y = rotation
    this.addCutlery(table, x, z)
  }

  private addTableDrink(table: THREE.Group, itemId: string, x: number, z: number) {
    const item = this.findMenuItem(itemId)
    if (!item) return
    const drink = new THREE.Group()
    drink.position.set(x, 1.19, z)
    this.addCoaster(drink)
    table.add(drink)
    this.addDishTo(drink, item, 0.48)
    drink.userData.itemId = item.id
    this.tableInteractive.push(drink)
  }

  private addCutlery(table: THREE.Group, x: number, z: number) {
    const metal = new THREE.MeshStandardMaterial({ color: '#aeb1ad', roughness: 0.16, metalness: 0.92 })
    const radius = Math.hypot(x, z) || 1
    const tangentX = -z / radius
    const tangentZ = x / radius
    const utensilRotation = Math.atan2(x, z)
    const fork = new THREE.Group()
    fork.position.set(x - tangentX * 0.55, 1.225, z - tangentZ * 0.55)
    fork.rotation.y = utensilRotation
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.018, 0.46), metal)
    handle.castShadow = true
    fork.add(handle)
    for (let i = 0; i < 3; i += 1) {
      const tine = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.18), metal)
      tine.position.set(-0.035 + i * 0.035, 0, -0.29)
      fork.add(tine)
    }
    table.add(fork)

    const knife = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.018, 0.46), metal)
    knife.position.set(x + tangentX * 0.55, 1.225, z + tangentZ * 0.55)
    knife.rotation.y = utensilRotation
    knife.castShadow = true
    table.add(knife)

    const spoon = new THREE.Group()
    spoon.position.set(x + tangentX * 0.8, 1.225, z + tangentZ * 0.8)
    spoon.rotation.y = utensilRotation
    const spoonHandle = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.018, 0.34, 3, 0.012), metal)
    spoonHandle.position.z = 0.06
    spoon.add(spoonHandle)
    const spoonBowl = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), metal)
    spoonBowl.scale.set(0.066, 0.018, 0.092)
    spoonBowl.position.z = -0.17
    spoon.add(spoonBowl)
    table.add(spoon)
  }

  private addGlass(table: THREE.Group, x: number, z: number, champagne = false) {
    const glassMaterial = new THREE.MeshPhysicalMaterial({
      color: champagne ? '#d8c4a0' : '#c5d3d2',
      transparent: true,
      opacity: 0.38,
      transmission: 0.55,
      roughness: 0.08,
      metalness: 0.02,
      clearcoat: 1,
      side: THREE.DoubleSide,
    })
    const bowl = new THREE.Mesh(
      champagne ? new THREE.CylinderGeometry(0.12, 0.08, 0.38, 24) : new THREE.CylinderGeometry(0.15, 0.11, 0.34, 24),
      glassMaterial,
    )
    bowl.position.set(x, champagne ? 1.54 : 1.51, z)
    bowl.castShadow = true
    table.add(bowl)

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 12), glassMaterial)
    stem.position.set(x, 1.29, z)
    table.add(stem)
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.018, 24), glassMaterial)
    foot.position.set(x, 1.177, z)
    table.add(foot)
  }

  private addNapkin(table: THREE.Group, x: number, z: number, color = '#b8a37b') {
    const napkin = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.025, 0.24),
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.82, sheen: 0.35 }),
    )
    napkin.position.set(x, 1.225, z)
    napkin.rotation.y = 0.38
    napkin.castShadow = true
    table.add(napkin)
  }

  private populateTable(table: THREE.Group, tableIndex: number) {
    const arrangements = [
      ['burrata', 'tuna-crudo', 'champagne'],
      ['lamb', 'wagyu', 'smoked-old-fashioned'],
      ['lobster', 'sea-bass', 'smoked-old-fashioned'],
      ['chocolate', 'tart', 'champagne'],
    ]
    const arrangement = arrangements[tableIndex] ?? arrangements[0] ?? ['burrata', 'tuna-crudo', 'champagne']
    const positions = [[-0.58, 0.05], [0.58, 0.05]]

    for (let i = 0; i < 2; i += 1) {
      const position = positions[i] ?? [0, 0]
      const itemId = arrangement[i] ?? 'burrata'
      this.addPlate(table, position[0]!, position[1]!, itemId, i * 0.35)
      this.addNapkin(table, position[0]! + (i === 0 ? -0.54 : 0.54), -0.35, i === 0 ? '#c1aa7c' : '#8d7b63')
    }

    this.addTableDrink(table, arrangement[2] ?? 'champagne', 0, -0.55)
    this.addGlass(table, -1.08, 0.55, arrangement[2] === 'champagne')
    this.addGlass(table, 1.08, 0.55, arrangement[2] === 'champagne')

    const centerpieceMaterial = new THREE.MeshPhysicalMaterial({
      color: '#b3a68e',
      roughness: 0.22,
      metalness: 0.08,
      clearcoat: 0.42,
    })
    const vaseProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.07, 0.015),
      new THREE.Vector2(0.09, 0.07),
      new THREE.Vector2(0.055, 0.14),
      new THREE.Vector2(0.035, 0.19),
      new THREE.Vector2(0.045, 0.2),
      new THREE.Vector2(0.035, 0.2),
      new THREE.Vector2(0.025, 0.14),
      new THREE.Vector2(0.055, 0.08),
      new THREE.Vector2(0.05, 0.025),
      new THREE.Vector2(0, 0.02),
    ]
    const vase = new THREE.Mesh(new THREE.LatheGeometry(vaseProfile, 24), centerpieceMaterial)
    vase.position.set(0, 1.2, 0.62)
    vase.castShadow = true
    table.add(vase)

    const stemMaterial = new THREE.MeshStandardMaterial({ color: '#536344', roughness: 0.78 })
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.2, 8), stemMaterial)
    stem.position.set(0, 1.48, 0.62)
    stem.rotation.z = -0.12
    table.add(stem)
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), stemMaterial)
    leaf.scale.set(0.055, 0.018, 0.12)
    leaf.position.set(-0.035, 1.49, 0.64)
    leaf.rotation.y = -0.35
    table.add(leaf)
  }

  private buildCart() {
    const cabinet = new THREE.Mesh(new RoundedBoxGeometry(4.05, 0.92, 1.85, 4, 0.055), this.surfaceMaterial('wood'))
    cabinet.position.set(10.5, 0.52, 1)
    cabinet.castShadow = true
    this.cartObject.add(cabinet)

    const counter = new THREE.Mesh(new RoundedBoxGeometry(4.35, 0.16, 2.12, 4, 0.045), this.surfaceMaterial('stone'))
    counter.position.set(10.5, 1.06, 1)
    counter.castShadow = true
    counter.receiveShadow = true
    counter.userData.cart = true
    this.cartObject.add(counter)
    this.interactive.push(counter)

    for (const x of [9.5, 10.5, 11.5]) {
      const doorLine = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.62, 0.018, 2, 0.005), this.material('#a88b58', 0.76, 0.28))
      doorLine.position.set(x, 0.54, 2.0)
      this.cartObject.add(doorLine)
    }
  }

  setCategory(categoryId: string) {
    this.activeCategory = categoryId
    this.selectedItemId = null
    this.selectedProduct = null
    this.clearSpatialInfo()
    const position = this.categoryGroups.get(categoryId)?.position
    if (position) this.showCategory(position)
  }

  private showCategory(position: THREE.Vector3) {
    const compactViewport = window.innerWidth < 700
    this.transitionCamera(
      new THREE.Vector3(position.x, compactViewport ? 3.2 : 3.8, position.z + (compactViewport ? 10.5 : 9.5)),
      new THREE.Vector3(position.x, 1.5, position.z),
    )
  }

  private transitionCamera(position: THREE.Vector3, look: THREE.Vector3) {
    this.transitionStartPosition.copy(this.camera.position)
    this.transitionStartLook.copy(this.currentLook)
    this.targetCamera.copy(position)
    this.targetLook.copy(look)
    this.transitionProgress = this.motionAllowed ? 0 : 1
    if (!this.motionAllowed) {
      this.camera.position.copy(position)
      this.currentLook.copy(look)
    }
  }

  private modelUrlForItem(item: MenuItem) {
    return item.modelUrl
  }

  private clearSpatialInfo() {
    this.spatialInfo.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      object.geometry.dispose()
      const materials = Array.isArray(object.material) ? object.material : [object.material]
      materials.forEach((material) => {
        if (material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshPhysicalMaterial) {
          material.map?.dispose()
        }
        material.dispose()
      })
    })
    this.spatialInfo.clear()
  }

  private drawSpatialInfo(item: MenuItem, language: LanguageCode, displayPrice: string, position: THREE.Vector3) {
    this.clearSpatialInfo()
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 512
    const context = canvas.getContext('2d')
    if (!context) return

    const isRtl = language === 'ar' || language === 'fa'
    const displayFont = isRtl ? '"Noto Naskh Arabic", serif' : '"Cormorant Garamond", Georgia, serif'
    const textFont = isRtl ? '"Noto Sans Arabic", sans-serif' : '"Manrope Variable", sans-serif'

    context.fillStyle = '#171814'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.fillStyle = '#d8b46a'
    context.font = `400 30px ${displayFont}`
    context.textAlign = isRtl ? 'right' : 'left'
    context.direction = isRtl ? 'rtl' : 'ltr'
    const edge = context.textAlign === 'right' ? 710 : 58
    context.fillText(item.name[language], edge, 78, 650)

    context.fillStyle = '#e2dfd5'
    context.font = `400 18px ${textFont}`
    const words = item.description[language].split(/\s+/)
    let line = ''
    let y = 132
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word
      if (context.measureText(candidate).width > 650 && line) {
        context.fillText(line, edge, y, 650)
        line = word
        y += 34
      } else {
        line = candidate
      }
    }
    if (line) context.fillText(line, edge, y, 650)

    context.fillStyle = '#c9b986'
    context.font = `400 16px ${textFont}`
    const ingredientText = item.ingredients.map((ingredient) => ingredient[language]).join(' · ')
    context.fillText(ingredientText, edge, 390, 650)
    context.fillStyle = '#d8b46a'
    context.font = '600 24px "Space Grotesk Variable", "Noto Sans Arabic", sans-serif'
    context.fillText(displayPrice, edge, 452, 650)

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.92, 1.28, 0.09),
      this.material('#24231f', 0.3, 0.4),
    )
    board.position.set(position.x + 1.05, 2.0, position.z - 0.55)
    board.castShadow = true
    this.spatialInfo.add(board)

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 1.18),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.72, metalness: 0 }),
    )
    face.position.set(board.position.x, board.position.y, board.position.z + 0.051)
    this.spatialInfo.add(face)

    const supportMaterial = this.material('#39352e', 0.58, 0.32)
    for (const x of [-0.62, 0.62]) {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.57, 0.055), supportMaterial)
      support.position.set(board.position.x + x, 1.42, board.position.z)
      support.castShadow = true
      this.spatialInfo.add(support)
    }
  }

  setSelectedItem(item: MenuItem | null, language: LanguageCode = 'en', displayPrice = '') {
    if (!item) {
      this.selectedItemId = null
      this.selectedProduct = null
      this.clearSpatialInfo()
      const position = this.categoryGroups.get(this.activeCategory)?.position
      if (position) this.showCategory(position)
      return
    }
    this.selectedItemId = item.id
    this.selectedProduct = this.presentations.get(item.id) || null
    const position = this.selectedProduct?.getWorldPosition(new THREE.Vector3())
    if (position) {
      this.drawSpatialInfo(item, language, displayPrice, position)
      this.transitionCamera(
        new THREE.Vector3(position.x - 0.35, position.y + 1.35, position.z + 3.2),
        new THREE.Vector3(position.x, position.y + 0.3, position.z),
      )
    }
  }

  setCartOpen(open: boolean) {
    if (open) {
      this.transitionCamera(new THREE.Vector3(8.8, 3.2, 7), new THREE.Vector3(10.5, 1.7, 1))
    } else {
      const position = this.categoryGroups.get(this.activeCategory)?.position
      if (position) this.showCategory(position)
    }
  }

  setCartItems(lines: CartItem[]) {
    this.clearGroup(this.cartItemsGroup)
    const count = Math.min(lines.length, 5)
    for (let i = 0; i < count; i += 1) {
      const line = lines[i]
      if (!line) continue
      const x = 10.5 + (i - (count - 1) / 2) * 0.78
      const dish = this.addFoodPlate(this.cartItemsGroup, line.item, x, 1, 0.48)
      dish.position.y = 1.14
    }
  }

  private resize() {
    const width = this.host.clientWidth
    const height = this.host.clientHeight
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
  }

  private onPointerMove = (event: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    if (this.pointerDown && this.selectedProduct) {
      this.selectedProduct.rotation.y += (event.clientX - this.previousPointerX) * 0.012
    }
    this.previousPointerX = event.clientX
  }

  private onPointerDown = (event: PointerEvent) => {
    this.onPointerMove(event)
    this.pointerDown = true
    this.previousPointerX = event.clientX
    this.renderer.domElement.setPointerCapture(event.pointerId)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hit = this.raycaster.intersectObjects([...this.interactive, ...this.tableInteractive], true)[0]
    if (!hit) return
    if (hit.object.userData.itemId) this.callback.onItem(hit.object.userData.itemId as string)
    else if (hit.object.userData.categoryId) this.callback.onCategory(hit.object.userData.categoryId as string)
    else if (hit.object.userData.cart) this.callback.onCart()
  }

  private onPointerUp = () => {
    this.pointerDown = false
  }

  resetCamera() {
    this.transitionCamera(new THREE.Vector3(0, 3.4, 15), new THREE.Vector3(0, 1.5, 0))
  }

  private animate = () => {
    if (this.disposed) return
    if (this.contextLost) return
    this.frame = requestAnimationFrame(this.animate)
    const now = performance.now()
    const delta = this.previousFrameTime ? Math.min((now - this.previousFrameTime) / 1000, 0.05) : 1 / 60
    this.previousFrameTime = now
    if (this.motionAllowed && this.transitionProgress < 1) {
      this.transitionProgress = Math.min(this.transitionProgress + delta / 1.15, 1)
      const eased = 1 - Math.pow(1 - this.transitionProgress, 3)
      this.camera.position.lerpVectors(this.transitionStartPosition, this.targetCamera, eased)
      this.camera.position.y += Math.sin(Math.PI * this.transitionProgress) * 0.24
      this.currentLook.lerpVectors(this.transitionStartLook, this.targetLook, eased)
    } else {
      this.camera.position.copy(this.targetCamera)
      this.currentLook.copy(this.targetLook)
    }
    this.camera.lookAt(this.currentLook)

    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove)
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp)
    this.renderer.domElement.removeEventListener('pointercancel', this.onPointerUp)
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebGLContextLost)
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onWebGLContextRestored)
    this.disposeObjectResources(this.scene)
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.host.removeChild(this.renderer.domElement)
  }

  private disposeObjectResources(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    const textures = new Set<THREE.Texture>()

    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      geometries.add(object.geometry)
      const meshMaterials = Array.isArray(object.material) ? object.material : [object.material]
      meshMaterials.forEach((material) => {
        materials.add(material)
        Object.values(material).forEach((value) => {
          if (value instanceof THREE.Texture) textures.add(value)
        })
      })
    })

    geometries.forEach((geometry) => geometry.dispose())
    materials.forEach((material) => material.dispose())
    textures.forEach((texture) => texture.dispose())
  }
}
