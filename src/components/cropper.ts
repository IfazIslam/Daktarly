import { icons } from "../icons";

export interface CropperOptions {
  file: File | Blob | string;
  aspectRatio?: number; // e.g. 1 for 1:1, 16 / 9 for banner
  title?: string;
  shape?: "circle" | "rect";
  maxWidth?: number;
  maxHeight?: number;
}

export const openCropper = (opts: CropperOptions): Promise<string | null> => {
  return new Promise((resolve) => {
    const {
      file,
      aspectRatio = 1,
      title = aspectRatio === 1 ? "Crop Avatar Image" : "Crop Cover Banner",
      shape = aspectRatio === 1 ? "circle" : "rect",
      maxWidth = aspectRatio === 1 ? 600 : 1600,
    } = opts;

    // Load source image
    const img = new Image();
    let objectUrl = "";

    if (typeof file === "string") {
      img.src = file;
    } else {
      objectUrl = URL.createObjectURL(file);
      img.src = objectUrl;
    }

    const modal = document.createElement("div");
    modal.className = "cropper-modal-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-label", title);

    modal.innerHTML = `
      <div class="cropper-dialog">
        <div class="cropper-header">
          <div class="cropper-title-wrap">
            <span class="cropper-header-icon">${icons.crop}</span>
            <div>
              <h3>${title}</h3>
              <p class="cropper-sub">${aspectRatio === 1 ? "1:1 Square Ratio" : "16:9 Banner Ratio"} · Drag to reposition</p>
            </div>
          </div>
          <button class="cropper-close-btn" type="button" aria-label="Close" data-crop-action="cancel">${icons.close}</button>
        </div>

        <div class="cropper-canvas-wrap">
          <canvas class="cropper-canvas" id="crop-canvas"></canvas>
          <div class="cropper-mask ${shape === "circle" ? "is-circle" : "is-rect"}" id="crop-mask">
            <div class="cropper-guide-grid"></div>
          </div>
        </div>

        <div class="cropper-toolbar">
          <div class="cropper-zoom-controls">
            <button class="cropper-tool-btn cropper-btn-round" type="button" id="crop-zoom-out" aria-label="Zoom out">−</button>
            <input class="cropper-slider" id="crop-zoom-slider" type="range" min="1" max="4" step="0.01" value="1" />
            <button class="cropper-tool-btn cropper-btn-round" type="button" id="crop-zoom-in" aria-label="Zoom in">+</button>
          </div>
          <div class="cropper-tool-actions">
            <button class="cropper-tool-btn" type="button" id="crop-rotate" aria-label="Rotate 90 degrees">
              ${icons.rotate}<span>Rotate</span>
            </button>
            <button class="cropper-tool-btn" type="button" id="crop-reset" aria-label="Reset position">
              Reset
            </button>
          </div>
        </div>

        <div class="cropper-footer">
          <button class="btn btn--ghost btn--plain" type="button" data-crop-action="cancel">
            <span class="btn-inner"><span class="btn-text">Cancel</span></span>
          </button>
          <button class="btn btn--solid btn--plain" type="button" data-crop-action="apply">
            <span class="btn-inner">
              <span class="btn-icon">${icons.check}</span>
              <span class="btn-text">Apply Crop</span>
            </span>
          </button>
        </div>
      </div>
    `;

    document.body.append(modal);

    const canvas = modal.querySelector<HTMLCanvasElement>("#crop-canvas")!;
    const mask = modal.querySelector<HTMLElement>("#crop-mask")!;
    const ctx = canvas.getContext("2d")!;
    const slider = modal.querySelector<HTMLInputElement>("#crop-zoom-slider")!;
    const zoomIn = modal.querySelector<HTMLButtonElement>("#crop-zoom-in")!;
    const zoomOut = modal.querySelector<HTMLButtonElement>("#crop-zoom-out")!;
    const rotateBtn = modal.querySelector<HTMLButtonElement>("#crop-rotate")!;
    const resetBtn = modal.querySelector<HTMLButtonElement>("#crop-reset")!;

    let scale = 1;
    let baseScale = 1;
    let rotation = 0; // degrees: 0, 90, 180, 270
    let offsetX = 0;
    let offsetY = 0;
    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragStartOffsetX = 0;
    let dragStartOffsetY = 0;

    let maskW = 300;
    let maskH = 300;

    const cleanup = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      modal.remove();
    };

    const updateMaskDimensions = () => {
      const rect = canvas.getBoundingClientRect();
      const wrapEl = canvas.parentElement;
      const wrapRect = wrapEl ? wrapEl.getBoundingClientRect() : rect;
      const wrapW = wrapRect.width > 0 ? wrapRect.width : (rect.width > 0 ? rect.width : Math.min(window.innerWidth - 24, 420));
      const wrapH = wrapRect.height > 0 ? wrapRect.height : (rect.height > 0 ? rect.height : 260);

      // Fit mask within viewport with comfortable padding (never exceeding boundaries)
      const pad = wrapW < 380 ? 12 : 20;
      const availW = Math.max(80, Math.floor(wrapW - pad * 2));
      const availH = Math.max(80, Math.floor(wrapH - pad * 2));

      if (availW / availH > aspectRatio) {
        maskH = availH;
        maskW = Math.round(maskH * aspectRatio);
      } else {
        maskW = availW;
        maskH = Math.round(maskW / aspectRatio);
      }

      // Safeguard: never let mask dimensions exceed availW or availH
      if (maskW > availW) {
        maskW = availW;
        maskH = Math.round(maskW / aspectRatio);
      }
      if (maskH > availH) {
        maskH = availH;
        maskW = Math.round(maskH * aspectRatio);
      }

      mask.style.width = `${maskW}px`;
      mask.style.height = `${maskH}px`;
    };

    const fitImage = () => {
      const isRotated = rotation === 90 || rotation === 270;
      const iw = isRotated ? img.naturalHeight : img.naturalWidth;
      const ih = isRotated ? img.naturalWidth : img.naturalHeight;

      if (!iw || !ih) return;

      const scaleX = maskW / iw;
      const scaleY = maskH / ih;
      baseScale = Math.max(scaleX, scaleY);
      scale = baseScale * Number(slider.value);
      offsetX = 0;
      offsetY = 0;
    };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const cw = rect.width;
      const ch = rect.height;

      if (!cw || !ch) return;

      if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cw, ch);

      const centerX = cw / 2;
      const centerY = ch / 2;

      ctx.translate(centerX + offsetX, centerY + offsetY);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(scale, scale);

      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

      ctx.restore();
    };

    img.onload = () => {
      requestAnimationFrame(() => {
        updateMaskDimensions();
        fitImage();
        draw();
      });
    };

    const setZoom = (val: number) => {
      const clamped = Math.max(1, Math.min(4, val));
      slider.value = String(clamped);
      scale = baseScale * clamped;
      draw();
    };

    slider.addEventListener("input", () => {
      setZoom(Number(slider.value));
    });

    zoomIn.addEventListener("click", () => setZoom(Number(slider.value) + 0.25));
    zoomOut.addEventListener("click", () => setZoom(Number(slider.value) - 0.25));

    rotateBtn.addEventListener("click", () => {
      rotation = (rotation + 90) % 360;
      fitImage();
      draw();
    });

    resetBtn.addEventListener("click", () => {
      rotation = 0;
      slider.value = "1";
      fitImage();
      draw();
    });

    // Pointer Dragging (Mouse & Touch)
    const onPointerDown = (clientX: number, clientY: number) => {
      isDragging = true;
      dragStartX = clientX;
      dragStartY = clientY;
      dragStartOffsetX = offsetX;
      dragStartOffsetY = offsetY;
    };

    const onPointerMove = (clientX: number, clientY: number) => {
      if (!isDragging) return;
      const dx = clientX - dragStartX;
      const dy = clientY - dragStartY;
      offsetX = dragStartOffsetX + dx;
      offsetY = dragStartOffsetY + dy;
      draw();
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    canvas.addEventListener("mousedown", (e) => onPointerDown(e.clientX, e.clientY));
    window.addEventListener("mousemove", (e) => onPointerMove(e.clientX, e.clientY));
    window.addEventListener("mouseup", onPointerUp);

    let initialTouchDist = 0;
    let initialZoomVal = 1;

    const getTouchDist = (t1: Touch, t2: Touch): number => {
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      return Math.hypot(dx, dy);
    };

    canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length === 1) {
          onPointerDown(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2) {
          isDragging = false;
          initialTouchDist = getTouchDist(e.touches[0], e.touches[1]);
          initialZoomVal = Number(slider.value);
        }
      },
      { passive: true },
    );

    window.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches.length === 1 && isDragging) {
          onPointerMove(e.touches[0].clientX, e.touches[0].clientY);
        } else if (e.touches.length === 2 && initialTouchDist > 0) {
          const dist = getTouchDist(e.touches[0], e.touches[1]);
          const factor = dist / initialTouchDist;
          setZoom(initialZoomVal * factor);
        }
      },
      { passive: true },
    );

    window.addEventListener("touchend", (e) => {
      if (e.touches.length === 0) {
        isDragging = false;
        initialTouchDist = 0;
      } else if (e.touches.length === 1) {
        onPointerDown(e.touches[0].clientX, e.touches[0].clientY);
      }
    });

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      setZoom(Number(slider.value) + delta);
    }, { passive: false });

    // Handle Resize
    const resizeObserver = new ResizeObserver(() => {
      updateMaskDimensions();
      fitImage();
      draw();
    });
    resizeObserver.observe(canvas);

    // Apply Crop
    const applyCrop = () => {
      const exportCanvas = document.createElement("canvas");
      const outW = Math.min(maxWidth, maskW * 2);
      const outH = Math.round(outW / aspectRatio);

      exportCanvas.width = outW;
      exportCanvas.height = outH;
      const exportCtx = exportCanvas.getContext("2d")!;

      // Source center relative to image
      exportCtx.save();
      exportCtx.translate(outW / 2, outH / 2);
      exportCtx.scale(outW / maskW, outH / maskH);
      exportCtx.translate(offsetX, offsetY);
      exportCtx.rotate((rotation * Math.PI) / 180);
      exportCtx.scale(scale, scale);

      exportCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      exportCtx.restore();

      const croppedUrl = exportCanvas.toDataURL("image/jpeg", 0.92);
      resizeObserver.disconnect();
      cleanup();
      resolve(croppedUrl);
    };

    modal.querySelectorAll("[data-crop-action='cancel']").forEach((btn) => {
      btn.addEventListener("click", () => {
        resizeObserver.disconnect();
        cleanup();
        resolve(null);
      });
    });

    modal.querySelector("[data-crop-action='apply']")?.addEventListener("click", applyCrop);
  });
};
