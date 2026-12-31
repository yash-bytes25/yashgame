import { InputState, PunchType } from '../../game/types';

export class InputManager {
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchBlocking = false;
  private touchBody = false;
  private queuedPunch: PunchType | null = null;
  private queuedDodge = false;
  private queuedDodgeDir = 0;
  private queuedGetupTap = false;
  private onPauseCallback: (() => void) | null = null;
  private onOrbitCallback: ((dx: number, dy: number) => void) | null = null;
  private canvasEl: HTMLElement | null = null;
  private dragging = false;
  private dragMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private lastUppercutLeft = false;

  attach(
    canvasContainer: HTMLElement,
    onPause: () => void,
    onOrbit: (dx: number, dy: number) => void,
  ): void {
    this.canvasEl = canvasContainer;
    this.onPauseCallback = onPause;
    this.onOrbitCallback = onOrbit;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    canvasContainer.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvasContainer.addEventListener('contextmenu', this.handleContextMenu);
  }

  detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    if (this.canvasEl) {
      this.canvasEl.removeEventListener('pointerdown', this.handlePointerDown);
      this.canvasEl.removeEventListener('contextmenu', this.handleContextMenu);
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.canvasEl = null;
    this.keys.clear();
  }

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    this.keys.add(code);
    const bodyMod =
      this.keys.has('KeyC') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.touchBody;

    if (code === 'Escape' || code === 'KeyP') {
      this.onPauseCallback?.();
      return;
    }

    if (code === 'KeyQ') {
      this.queuedPunch = bodyMod ? 'bodyHook' : 'leftHook';
    } else if (code === 'KeyE') {
      this.queuedPunch = bodyMod ? 'bodyHook' : 'rightHook';
    } else if (code === 'KeyR') {
      this.lastUppercutLeft = !this.lastUppercutLeft;
      this.queuedPunch = this.lastUppercutLeft ? 'leftUppercut' : 'rightUppercut';
    } else if (code === 'KeyF') {
      this.queuedPunch = 'bodyJab';
    } else if (code === 'KeyG') {
      this.queuedPunch = 'bodyHook';
    } else if (code === 'KeyJ') {
      this.queuedPunch = bodyMod ? 'bodyJab' : 'jab';
    } else if (code === 'KeyK') {
      this.queuedPunch = bodyMod ? 'bodyHook' : 'cross';
    } else if (code === 'Space') {
      this.queuedGetupTap = true;
      this.queuedDodge = true;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) this.queuedDodgeDir = -1;
      else if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) this.queuedDodgeDir = 1;
      else this.queuedDodgeDir = 0;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return; // Touch combat uses explicit on-screen buttons & joystick
    this.dragging = true;
    this.dragMoved = false;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.dragMoved) {
      this.onOrbitCallback?.(dx, dy);
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const wasClick = this.dragging && !this.dragMoved;
    this.dragging = false;
    if (!wasClick) return;

    // Ignore clicks originating outside the canvas element
    if (e.target !== this.canvasEl && !this.canvasEl?.contains(e.target as Node)) return;

    const bodyMod =
      this.keys.has('KeyC') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.touchBody;

    if (e.button === 0) {
      this.queuedGetupTap = true;
      this.queuedPunch = bodyMod ? 'bodyJab' : 'jab';
    } else if (e.button === 2) {
      this.queuedGetupTap = true;
      this.queuedPunch = bodyMod ? 'bodyHook' : 'cross';
    }
  };

  // --- Android Multi-Touch Bridge ---
  setTouchJoystick(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  setTouchBlocking(active: boolean): void {
    this.touchBlocking = active;
  }

  setTouchBodyModifier(active: boolean): void {
    this.touchBody = active;
  }

  triggerTouchPunch(punch: PunchType): void {
    this.queuedGetupTap = true;
    this.queuedPunch = punch;
  }

  triggerTouchUppercut(): void {
    this.queuedGetupTap = true;
    this.lastUppercutLeft = !this.lastUppercutLeft;
    this.queuedPunch = this.lastUppercutLeft ? 'leftUppercut' : 'rightUppercut';
  }

  triggerTouchDodge(): void {
    this.queuedGetupTap = true;
    this.queuedDodge = true;
    if (this.touchMoveX < -0.25) this.queuedDodgeDir = -1;
    else if (this.touchMoveX > 0.25) this.queuedDodgeDir = 1;
    else this.queuedDodgeDir = 0;
  }

  triggerGetupTap(): void {
    this.queuedGetupTap = true;
  }

  consumeInput(): InputState {
    let moveX = 0;
    let moveY = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;

    if (Math.abs(this.touchMoveX) > 0.08 || Math.abs(this.touchMoveY) > 0.08) {
      moveX = this.touchMoveX;
      moveY = this.touchMoveY;
    } else if (moveX !== 0 && moveY !== 0) {
      const inv = 1 / Math.SQRT2;
      moveX *= inv;
      moveY *= inv;
    }

    const blocking =
      this.keys.has('ShiftLeft') ||
      this.keys.has('ShiftRight') ||
      this.touchBlocking;

    const bodyModifier =
      this.keys.has('KeyC') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.touchBody;

    const state: InputState = {
      moveX,
      moveY,
      blocking,
      bodyModifier,
      dodgeQueued: this.queuedDodge,
      dodgeDir: this.queuedDodgeDir,
      punchQueue: this.queuedPunch,
      getupTap: this.queuedGetupTap,
    };

    this.queuedPunch = null;
    this.queuedDodge = false;
    this.queuedGetupTap = false;
    return state;
  }
}
