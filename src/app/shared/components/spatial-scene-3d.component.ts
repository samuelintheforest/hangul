import { Component, computed, input, output, signal } from '@angular/core';

export type SpatialKey =
  | '위'
  | '아래'
  | '밑'
  | '앞'
  | '뒤'
  | '옆'
  | '사이'
  | '안'
  | '밖'
  | '왼쪽'
  | '오른쪽';

export interface SpatialSlotZone {
  key: SpatialKey;
  x: number;
  y: number;
  z: number;
  hintLabel: string;
}

const SINGLE_ZONES: SpatialSlotZone[] = [
  { key: '위', x: 0, y: -44, z: 0, hintLabel: 'Top' },
  { key: '아래', x: 0, y: 42, z: 0, hintLabel: 'Under' },
  { key: '안', x: 0, y: -2, z: 0, hintLabel: 'Inside' },
  { key: '앞', x: 0, y: 42, z: 72, hintLabel: 'Front' },
  { key: '뒤', x: 0, y: 42, z: -72, hintLabel: 'Behind' },
  { key: '왼쪽', x: -72, y: 42, z: 0, hintLabel: 'Left' },
  { key: '오른쪽', x: 72, y: 42, z: 0, hintLabel: 'Right' },
  { key: '밖', x: 66, y: 42, z: 66, hintLabel: 'Outside' },
];

const DUAL_ZONES: SpatialSlotZone[] = [
  { key: '사이', x: 0, y: 42, z: 0, hintLabel: 'Between' },
  { key: '앞', x: 0, y: 42, z: 70, hintLabel: 'Front' },
  { key: '뒤', x: 0, y: 42, z: -70, hintLabel: 'Behind' },
  { key: '위', x: -64, y: -20, z: 0, hintLabel: 'Top' },
];

@Component({
  selector: 'app-spatial-scene-3d',
  standalone: true,
  template: `
    <div class="space-y-2 select-none">
      <!-- 3D Viewport Stage -->
      <div
        (pointerdown)="onPointerDown($event)"
        (pointermove)="onPointerMove($event)"
        (pointerup)="onPointerUp($event)"
        (pointercancel)="onPointerUp($event)"
        [style.height.px]="height()"
        class="relative w-full rounded-sm border border-[#d6d0c4] dark:border-[#343b46] bg-[#ebe6dc] dark:bg-[#101317] overflow-hidden cursor-grab active:cursor-grabbing touch-none"
      >
        <!-- Subtle top-left badge & camera preset buttons -->
        <div
          class="absolute top-2.5 left-2.5 right-2.5 z-20 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none"
        >
          <span class="px-2 py-0.5 rounded-xs border border-[#c8c1b4] dark:border-[#343b46] bg-[#fdfbf7]/90 dark:bg-[#1b1f24]/90 text-[10px] font-mono font-semibold uppercase tracking-wider text-stone-600 dark:text-stone-300">
            Drag to rotate 3D
          </span>

          <div class="inline-flex items-center gap-1 pointer-events-auto">
            <button
              type="button"
              (pointerdown)="$event.stopPropagation()"
              (click)="setCamera(-24, -28)"
              class="px-2 py-0.5 rounded-xs border border-[#c8c1b4] dark:border-[#343b46] bg-[#fdfbf7]/90 dark:bg-[#1b1f24]/90 text-[10px] font-mono font-semibold text-stone-700 dark:text-stone-200 hover:border-teal-600 cursor-pointer"
            >
              Iso
            </button>
            <button
              type="button"
              (pointerdown)="$event.stopPropagation()"
              (click)="setCamera(-14, 0)"
              class="px-2 py-0.5 rounded-xs border border-[#c8c1b4] dark:border-[#343b46] bg-[#fdfbf7]/90 dark:bg-[#1b1f24]/90 text-[10px] font-mono font-semibold text-stone-700 dark:text-stone-200 hover:border-teal-600 cursor-pointer"
            >
              Front
            </button>
            <button
              type="button"
              (pointerdown)="$event.stopPropagation()"
              (click)="setCamera(-68, -10)"
              class="px-2 py-0.5 rounded-xs border border-[#c8c1b4] dark:border-[#343b46] bg-[#fdfbf7]/90 dark:bg-[#1b1f24]/90 text-[10px] font-mono font-semibold text-stone-700 dark:text-stone-200 hover:border-teal-600 cursor-pointer"
            >
              Top
            </button>
          </div>
        </div>

        <!-- Perspective Camera Rig -->
        <div
          class="w-full h-full flex items-center justify-center"
          style="perspective: 900px;"
        >
          <div
            class="relative preserve-3d transition-transform duration-150 ease-out"
            [style.transition-duration]="isDragging() ? '0ms' : '220ms'"
            [style.transform]="stageTransform()"
          >
            <!-- 3D Floor Plane (y = +58) -->
            <div
              class="absolute preserve-3d border-2 border-[#b9b1a3] dark:border-[#3b4350] bg-[#f8f5ef] dark:bg-[#181c22]"
              style="
                width: 224px;
                height: 224px;
                margin-left: -112px;
                margin-top: -112px;
                transform: translateY(58px) rotateX(90deg);
                background-image:
                  linear-gradient(to right, rgba(120,113,108,0.16) 1px, transparent 1px),
                  linear-gradient(to bottom, rgba(120,113,108,0.16) 1px, transparent 1px);
                background-size: 28px 28px;
              "
            >
              <!-- Floor FRONT indicator along +Z edge (bottom of floor grid before X rotation -> +Z in scene) -->
              <div
                class="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-xs bg-teal-700/15 dark:bg-teal-400/15 text-[10px] font-mono font-bold tracking-widest text-teal-800 dark:text-teal-300"
              >
                FRONT {{ showLabels() ? '(앞)' : '' }}
              </div>

              @if (showLabels()) {
                <div class="absolute top-1.5 left-1/2 -translate-x-1/2 text-[10px] font-mono font-semibold text-stone-500">
                  BACK (뒤)
                </div>
                <div class="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-mono font-semibold text-stone-500">
                  L (왼)
                </div>
                <div class="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-mono font-semibold text-stone-500">
                  R (오른)
                </div>
              }

              <!-- Room Perimeter Dashed Ring for 밖 (Outside) clarity -->
              @if (activeKey() === '밖' || interactive()) {
                <div
                  class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[112px] h-[112px] border-2 border-dashed border-teal-700/50 dark:border-teal-400/40 pointer-events-none"
                ></div>
              }
            </div>

            <!-- REFERENCE STRUCTURE(S) -->
            @if (isDualLayout()) {
              <!-- Left Twin Box (-64, +26, 0) -->
              <div
                class="absolute preserve-3d"
                style="transform: translate3d(-64px, 26px, 0px);"
              >
                @for (face of twinBoxFaces; track face.name) {
                  <div
                    class="absolute border border-teal-900/50 dark:border-teal-300/40 bg-teal-700/80 dark:bg-teal-600/75 text-white flex items-center justify-center text-xs font-mono font-bold"
                    [style.width.px]="face.w"
                    [style.height.px]="face.h"
                    [style.margin-left.px]="-face.w / 2"
                    [style.margin-top.px]="-face.h / 2"
                    [style.transform]="face.transform"
                  >
                    {{ face.name === 'front' ? 'A' : '' }}
                  </div>
                }
              </div>

              <!-- Right Twin Box (+64, +26, 0) -->
              <div
                class="absolute preserve-3d"
                style="transform: translate3d(64px, 26px, 0px);"
              >
                @for (face of twinBoxFaces; track face.name) {
                  <div
                    class="absolute border border-teal-900/50 dark:border-teal-300/40 bg-teal-700/80 dark:bg-teal-600/75 text-white flex items-center justify-center text-xs font-mono font-bold"
                    [style.width.px]="face.w"
                    [style.height.px]="face.h"
                    [style.margin-left.px]="-face.w / 2"
                    [style.margin-top.px]="-face.h / 2"
                    [style.transform]="face.transform"
                  >
                    {{ face.name === 'front' ? 'B' : '' }}
                  </div>
                }
              </div>
            } @else {
              <!-- Main Elevated Desk/House Reference Box (68x52x68 at y=-2, on 4 legs down to y=58) -->
              <div
                class="absolute preserve-3d"
                [style.transform]="mainRefTransform()"
              >
                @for (face of mainBoxFaces; track face.name) {
                  <div
                    class="absolute border-2 flex items-center justify-center transition-colors duration-200"
                    [class]="mainBoxFaceClass()"
                    [style.width.px]="face.w"
                    [style.height.px]="face.h"
                    [style.margin-left.px]="-face.w / 2"
                    [style.margin-top.px]="-face.h / 2"
                    [style.transform]="face.transform"
                  >
                    @if (face.name === 'front') {
                      <div class="flex flex-col items-center gap-0.5 pointer-events-none">
                        <span class="w-4 h-5 rounded-t-xs border border-current opacity-85"></span>
                        <span class="text-[9px] font-mono font-bold uppercase tracking-wider opacity-90">FRONT</span>
                      </div>
                    }
                  </div>
                }

                <!-- 4 Legs under the desk so '아래 / 밑' (Under) has clear empty 3D space! -->
                @for (leg of deskLegs; track leg.id) {
                  <div
                    class="absolute preserve-3d"
                    [style.transform]="'translate3d(' + leg.x + 'px, 43px, ' + leg.z + 'px)'"
                  >
                    <div
                      class="absolute bg-stone-700 dark:bg-stone-400"
                      style="width: 6px; height: 34px; margin-left: -3px; margin-top: -17px; transform: translateZ(3px);"
                    ></div>
                    <div
                      class="absolute bg-stone-800 dark:bg-stone-500"
                      style="width: 6px; height: 34px; margin-left: -3px; margin-top: -17px; transform: rotateY(90deg) translateZ(3px);"
                    ></div>
                  </div>
                }
              </div>
            }

            <!-- Adjacency Connector Highlight for 옆 (next to) -->
            @if (!interactive() && activeKey() === '옆') {
              <div
                class="absolute px-2 py-0.5 rounded-xs bg-teal-800 text-white text-xs font-mono font-bold shadow-sm"
                style="margin-left: -14px; margin-top: -10px; transform: translate3d(18px, 16px, 40px);"
              >
                ↔
              </div>
            }

            <!-- TARGET CUBE (Display Mode or Placed Answer in Interactive Mode) -->
            @if (targetCoords(); as pos) {
              <div
                class="absolute preserve-3d transition-transform duration-300 ease-out"
                [style.transform]="'translate3d(' + pos.x + 'px, ' + pos.y + 'px, ' + pos.z + 'px)'"
              >
                @for (face of targetCubeFaces; track face.name) {
                  <div
                    class="absolute border-2 flex items-center justify-center font-bold hangul text-sm shadow-sm"
                    [class]="targetCubeFaceClass()"
                    [style.width.px]="face.w"
                    [style.height.px]="face.h"
                    [style.margin-left.px]="-face.w / 2"
                    [style.margin-top.px]="-face.h / 2"
                    [style.transform]="face.transform"
                  >
                    @if (showLabels() && (face.name === 'front' || face.name === 'top')) {
                      <span>{{ activeKey() }}</span>
                    } @else if (face.name === 'front' || face.name === 'top') {
                      <span class="w-2.5 h-2.5 rounded-xs bg-white/90"></span>
                    }
                  </div>
                }
              </div>
            }

            <!-- INTERACTIVE CLICKABLE 3D SLOTS ('Place in 3D' Quiz) -->
            @if (interactive()) {
              @for (slot of currentInteractiveZones(); track slot.key) {
                @if (!revealedKey() || (pickedKey() && isMatchingSlot(slot.key, pickedKey()!) && !isMatchingSlot(slot.key, revealedKey()!))) {
                  <button
                    type="button"
                    (click)="onSlotClick(slot.key, $event)"
                    [title]="showLabels() ? slot.hintLabel : 'Place here'"
                    [class]="slotButtonClass(slot.key)"
                    style="
                      width: 34px;
                      height: 34px;
                      margin-left: -17px;
                      margin-top: -17px;
                    "
                    [style.transform]="'translate3d(' + slot.x + 'px, ' + slot.y + 'px, ' + slot.z + 'px) rotateY(' + (-rotY()) + 'deg) rotateX(' + (-rotX()) + 'deg)'"
                  >
                    @if (pickedKey() && isMatchingSlot(slot.key, pickedKey()!) && revealedKey()) {
                      <span class="text-xs font-mono font-bold">✕</span>
                    } @else {
                      <span class="text-[11px] font-mono font-bold">+</span>
                    }
                  </button>
                }
              }
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class SpatialScene3dComponent {
  readonly activeKey = input<SpatialKey | null>('위');
  readonly showLabels = input<boolean>(true);
  readonly height = input<number>(270);
  readonly interactive = input<boolean>(false);
  readonly interactiveLayout = input<'single' | 'dual'>('single');
  readonly pickedKey = input<SpatialKey | null>(null);
  readonly revealedKey = input<SpatialKey | null>(null);
  readonly disabled = input<boolean>(false);

  readonly slotSelected = output<SpatialKey>();

  protected readonly rotX = signal<number>(-24);
  protected readonly rotY = signal<number>(-28);
  protected readonly isDragging = signal<boolean>(false);

  private dragStartX = 0;
  private dragStartY = 0;
  private dragBaseRotX = -24;
  private dragBaseRotY = -28;
  private didDrag = false;

  protected readonly stageTransform = computed(
    () => `rotateX(${this.rotX()}deg) rotateY(${this.rotY()}deg)`
  );

  protected readonly isDualLayout = computed(() => {
    if (this.interactive()) {
      return this.interactiveLayout() === 'dual';
    }
    return this.activeKey() === '사이';
  });

  protected readonly mainRefTransform = computed(() => {
    // For 옆 (next to), shift reference box slightly left so the pair centers cleanly
    if (!this.interactive() && this.activeKey() === '옆') {
      return 'translate3d(-30px, -2px, 0px)';
    }
    return 'translate3d(0px, -2px, 0px)';
  });

  protected readonly mainBoxFaceClass = computed(() => {
    // Glass translucent walls whenever inspecting inside (안), under (아래/밑), or Place-in-3D interactive mode
    const transparentMode =
      this.interactive() ||
      this.activeKey() === '안' ||
      this.activeKey() === '아래' ||
      this.activeKey() === '밑' ||
      this.activeKey() === '뒤';
    if (transparentMode) {
      return 'border-teal-700/80 dark:border-teal-400/75 bg-teal-600/20 dark:bg-teal-500/20 text-teal-950 dark:text-teal-100';
    }
    return 'border-teal-900/60 dark:border-teal-300/50 bg-teal-700/85 dark:bg-teal-600/85 text-white';
  });

  protected readonly targetCubeFaceClass = computed(() => {
    if (this.interactive() && this.revealedKey()) {
      const correct = this.pickedKey() && this.isMatchingSlot(this.pickedKey()!, this.revealedKey()!);
      if (correct) {
        return 'border-emerald-700 bg-emerald-500/95 text-white';
      }
      return 'border-amber-700 bg-amber-500/95 text-white';
    }
    return 'border-amber-800/80 bg-amber-500/95 dark:bg-amber-400/95 text-stone-950';
  });

  protected readonly targetCoords = computed<{ x: number; y: number; z: number } | null>(() => {
    const key = this.interactive() ? (this.revealedKey() ?? this.pickedKey()) : this.activeKey();
    if (!key) return null;

    switch (key) {
      case '위':
        return this.isDualLayout() ? { x: -64, y: -22, z: 0 } : { x: 0, y: -44, z: 0 };
      case '아래':
      case '밑':
        return { x: 0, y: 42, z: 0 };
      case '안':
        return { x: 0, y: -2, z: 0 };
      case '앞':
        return { x: 0, y: 42, z: 72 };
      case '뒤':
        return { x: 0, y: 42, z: -72 };
      case '왼쪽':
        return { x: -72, y: 42, z: 0 };
      case '오른쪽':
        return { x: 72, y: 42, z: 0 };
      case '옆':
        return { x: 38, y: 42, z: 0 };
      case '사이':
        return { x: 0, y: 42, z: 0 };
      case '밖':
        return { x: 66, y: 42, z: 66 };
      default:
        return null;
    }
  });

  protected readonly currentInteractiveZones = computed(() =>
    this.interactiveLayout() === 'dual' ? DUAL_ZONES : SINGLE_ZONES
  );

  protected readonly mainBoxFaces = this.buildCuboidFaces(68, 52, 68);
  protected readonly twinBoxFaces = this.buildCuboidFaces(50, 64, 50);
  protected readonly targetCubeFaces = this.buildCuboidFaces(32, 32, 32);
  protected readonly deskLegs = [
    { id: 'fl', x: -29, z: 29 },
    { id: 'fr', x: 29, z: 29 },
    { id: 'bl', x: -29, z: -29 },
    { id: 'br', x: 29, z: -29 },
  ];

  setCamera(rx: number, ry: number): void {
    this.rotX.set(rx);
    this.rotY.set(ry);
  }

  onPointerDown(event: PointerEvent): void {
    this.isDragging.set(true);
    this.didDrag = false;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.dragBaseRotX = this.rotX();
    this.dragBaseRotY = this.rotY();
  }

  onPointerMove(event: PointerEvent): void {
    if (!this.isDragging()) return;
    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;
    if (Math.hypot(dx, dy) > 5) {
      this.didDrag = true;
    }
    const nextY = this.dragBaseRotY + dx * 0.45;
    const nextX = Math.max(-75, Math.min(8, this.dragBaseRotX - dy * 0.35));
    this.rotX.set(nextX);
    this.rotY.set(nextY);
  }

  onPointerUp(event: PointerEvent): void {
    void event;
    this.isDragging.set(false);
  }

  onSlotClick(key: SpatialKey, event: MouseEvent): void {
    event.stopPropagation();
    if (this.didDrag || this.disabled()) return;
    this.slotSelected.emit(key);
  }

  isMatchingSlot(slotKey: SpatialKey, targetKey: SpatialKey): boolean {
    if (slotKey === targetKey) return true;
    return (
      (slotKey === '아래' || slotKey === '밑') && (targetKey === '아래' || targetKey === '밑')
    );
  }

  slotButtonClass(slotKey: SpatialKey): string {
    const base =
      'absolute flex items-center justify-center rounded-sm border-2 transition cursor-pointer shadow-xs ';
    const revealed = this.revealedKey();
    const picked = this.pickedKey();

    if (revealed && this.isMatchingSlot(slotKey, revealed)) {
      return base + 'border-emerald-700 bg-emerald-600 text-white scale-105';
    }
    if (picked && this.isMatchingSlot(slotKey, picked) && revealed) {
      return base + 'border-red-700 bg-red-600 text-white';
    }
    if (revealed) {
      return base + 'border-stone-400/40 bg-stone-200/40 dark:bg-stone-800/40 text-stone-400 opacity-45';
    }
    return (
      base +
      'border-dashed border-amber-600 dark:border-amber-400 bg-[#fdfbf7]/90 dark:bg-[#1b1f24]/90 text-amber-700 dark:text-amber-300 hover:bg-amber-500 hover:text-white hover:border-solid'
    );
  }

  private buildCuboidFaces(w: number, h: number, d: number) {
    return [
      { name: 'front', w, h, transform: `translateZ(${d / 2}px)` },
      { name: 'back', w, h, transform: `rotateY(180deg) translateZ(${d / 2}px)` },
      { name: 'right', w: d, h, transform: `rotateY(90deg) translateZ(${w / 2}px)` },
      { name: 'left', w: d, h, transform: `rotateY(-90deg) translateZ(${w / 2}px)` },
      { name: 'top', w, h: d, transform: `rotateX(90deg) translateZ(${h / 2}px)` },
      { name: 'bottom', w, h: d, transform: `rotateX(-90deg) translateZ(${h / 2}px)` },
    ] as const;
  }
}
