import { useImageMask } from "@/hooks/use-image-mask";
import {
  forwardRef,
  Ref,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import type { DrawTool } from "./DrawButtons";
import { DrawStep } from "./ImageEditor";

type DrawingSectionProps = {
  size: number;
  activeTool: DrawTool;
  drawSteps: DrawStep[][];
  onStopDrawing: (steps: DrawStep[][]) => void;
  onStartDrawing: () => void;
  undoStep: number;
  onMoveWheel: boolean;
  scale: number;
};

export type DrawingCanvasRef = {
  clearCanvas: () => void;
};

const DrawingCanvas = (
  {
    size,
    activeTool,
    drawSteps,
    onStopDrawing,
    onStartDrawing,
    undoStep,
    onMoveWheel,
    scale,
  }: DrawingSectionProps,
  ref: Ref<DrawingCanvasRef>,
) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const touchAreaRef = useRef<HTMLDivElement>(null);
  const canvasContextRef = useRef<CanvasRenderingContext2D | null>(null);
  const isDrawing = useRef<boolean>(false);
  const currentStep = useRef<DrawStep[]>([]);
  const { setMaskBase64 } = useImageMask();

  const clearCanvas = useCallback(() => {
    if (canvasContextRef.current && touchAreaRef.current) {
      canvasContextRef.current.clearRect(
        0,
        0,
        touchAreaRef.current?.clientWidth,
        touchAreaRef.current?.clientHeight,
      );
    }
  }, []);

  useImperativeHandle(ref, () => ({
    //clearing the editing area
    clearCanvas,
  }));

  const startDrawing = useCallback(() => {
    if (canvasContextRef.current) {
      isDrawing.current = true;
      canvasContextRef.current.strokeStyle = "rgb(0, 0, 255)"; // Pure blue for easier detection
      canvasContextRef.current.lineWidth = size;
      canvasContextRef.current.beginPath();
      currentStep.current = [];
      onStartDrawing();
    }
  }, [size, onStartDrawing]);

  //the function of redrawing the history depending on the selected step
  const redraw = useCallback(() => {
    if (canvasContextRef.current && touchAreaRef.current) {
      //clearing the editing area
      canvasContextRef.current.clearRect(
        0,
        0,
        touchAreaRef.current?.clientWidth,
        touchAreaRef.current?.clientHeight,
      );
      //reproducing user changes
      drawSteps
        .slice(0, drawSteps.length - undoStep)
        .map((step: DrawStep[]) => {
          if (canvasContextRef.current) {
            canvasContextRef.current.beginPath();
            canvasContextRef.current.strokeStyle = "rgb(0, 0, 255)"; // Pure blue for easier detection

            step.map((point: DrawStep) => {
              if (point.mode === "add" && canvasContextRef.current) {
                canvasContextRef.current.lineCap = "round";
                canvasContextRef.current.lineJoin = "round";
                canvasContextRef.current.lineWidth = point.size;
                canvasContextRef.current.lineTo(point.x, point.y);
                canvasContextRef.current.stroke();
              }
              if (point.mode === "remove" && canvasContextRef.current) {
                circleClear(
                  canvasContextRef.current,
                  point.x,
                  point.y,
                  point.size,
                );
              }
            });
            canvasContextRef.current.closePath();
          }
        });
    }
  }, [undoStep, drawSteps]);

  const stopDrawing = useCallback(() => {
    if (canvasContextRef.current) {
      isDrawing.current = false;
      canvasContextRef.current.closePath();

      const getCanvasBase64 = () => {
        if (canvasRef.current) {
          if (canvasContextRef.current) {
            // The mask we need to send to the API needs to be black and white
            // where the white area is the area that we want to modify
            const imageData = canvasContextRef.current.getImageData(
              0,
              0,
              canvasRef.current.width,
              canvasRef.current.height,
            );
            const data = imageData.data;

            for (let i = 0; i < data.length; i += 4) {
              if (data[i + 2] > 0) {
                data[i] = data[i + 1] = data[i + 2] = 255;
              } else {
                data[i] = data[i + 1] = data[i + 2] = 0;
              }
              data[i + 3] = 255;
            }

            canvasContextRef.current.putImageData(imageData, 0, 0);
            const base64 = canvasRef.current?.toDataURL("image/png");
            redraw();
            return base64;
          }
        }
        return "";
      };

      const newSteps: DrawStep[][] = [...drawSteps];
      newSteps.splice(newSteps.length - undoStep, 0, currentStep.current);
      onStopDrawing(newSteps.filter((step: DrawStep[]) => step.length));

      const base64Image = getCanvasBase64();
      setMaskBase64(base64Image);
    }
  }, [drawSteps, onStopDrawing, undoStep, setMaskBase64, redraw]);

  const drawBrush = useCallback(
    (event: MouseEvent) => {
      if (canvasContextRef.current) {
        canvasContextRef.current.lineCap = "round";
        canvasContextRef.current.lineJoin = "round";
        canvasContextRef.current.lineTo(event.offsetX, event.offsetY);
        canvasContextRef.current.stroke();
        //writing to the revision history
        currentStep.current.push({
          x: event.offsetX,
          y: event.offsetY,
          size: size,
          mode: "add",
        });
      }
    },
    [size],
  );

  //erasing the circular area
  const circleClear = (
    canvasContext: CanvasRenderingContext2D,
    offsetX: number,
    offsetY: number,
    size: number,
  ) => {
    canvasContext.save();
    canvasContext.beginPath();
    canvasContext.arc(offsetX, offsetY, size / 2, 0, Math.PI * 2);
    canvasContext.clip();
    canvasContext.clearRect(offsetX - size / 2, offsetY - size / 2, size, size);
    canvasContext.restore();
  };

  const clearDrawing = useCallback(
    (event: MouseEvent) => {
      if (canvasContextRef.current) {
        circleClear(
          canvasContextRef.current,
          event.offsetX,
          event.offsetY,
          size,
        );
        //writing to the revision history
        currentStep.current.push({
          x: event.offsetX,
          y: event.offsetY,
          size: size,
          mode: "remove",
        });
      }
    },
    [size],
  );

  const draw = useCallback(
    (event: MouseEvent) => {
      if (isDrawing.current && !onMoveWheel) {
        if (activeTool === "add") {
          drawBrush(event);
        }
        if (activeTool === "remove") {
          clearDrawing(event);
        }
      }
      if (cursorRef.current) {
        if (onMoveWheel) {
          cursorRef.current.style.display = "none";
        } else {
          cursorRef.current.style.display = "block";
        }
      }
    },
    [activeTool, onMoveWheel, drawBrush, clearDrawing],
  );

  //changing the size of the custom cursor
  const handleChangeSizeCursor = useCallback(() => {
    if (cursorRef.current) {
      if (activeTool === "move") {
        cursorRef.current.style.display = "none";
      } else {
        cursorRef.current.style.width = size * scale + "px";
        cursorRef.current.style.height = size * scale + "px";
        cursorRef.current.style.borderRadius = size * scale + "px";
      }
    }
  }, [activeTool, size, scale]);

  //moving a custom cursor
  const mouseMove = useCallback(
    (event: MouseEvent) => {
      if (cursorRef.current) {
        handleChangeSizeCursor();
        cursorRef.current.style.transform = `translate3d(${event.offsetX - (size * scale) / 2}px, ${event.offsetY - (size * scale) / 2}px, 0) scale(${1 / scale})`;
      }
    },
    [handleChangeSizeCursor, size, scale],
  );

  useEffect(() => {
    const touchArea: HTMLDivElement | null = touchAreaRef.current;
    if (canvasRef.current && touchArea) {
      canvasContextRef.current = canvasRef?.current?.getContext("2d", {
        willReadFrequently: true,
      });
      touchArea.addEventListener("mousedown", startDrawing);
      touchArea.addEventListener("mouseup", stopDrawing);
      touchArea.addEventListener("mousemove", draw);
    }
    return () => {
      if (touchArea) {
        touchArea.removeEventListener("mousemove", draw);
        touchArea.removeEventListener("mousedown", startDrawing);
        touchArea.removeEventListener("mouseup", stopDrawing);
      }
    };
  }, [
    startDrawing,
    stopDrawing,
    draw,
    handleChangeSizeCursor,
    activeTool,
    onMoveWheel,
  ]);

  //redrawing the editing area when switching the revision history
  useEffect(() => {
    redraw();
  }, [undoStep, redraw]);

  // changing the size of the custom cursor and the mouse movement event
  useEffect(() => {
    handleChangeSizeCursor();
    window.addEventListener("mousemove", mouseMove);
    window.addEventListener("wheel", mouseMove, { passive: true });
    return () => {
      window.removeEventListener("mousemove", mouseMove);
      window.removeEventListener("wheel", mouseMove);
    };
  }, [size, activeTool, scale, mouseMove, handleChangeSizeCursor]);

  // hiding a custom cursor
  const handleMouseLeave = () => {
    if (cursorRef.current) {
      cursorRef.current.style.display = "none";
    }
  };

  // installing a custom cursor
  const handleMouseEnter = () => {
    if (cursorRef.current) {
      cursorRef.current.style.display = "block";
    }
  };

  // Setting the size of the editing area
  const updateCanvasSize = useCallback(() => {
    if (touchAreaRef.current && canvasRef.current) {
      const width = touchAreaRef.current.clientWidth;
      const height = touchAreaRef.current.clientHeight;

      if (width > 0 && height > 0) {
        canvasRef.current.width = width;
        canvasRef.current.height = height;
        redraw(); // Redraw content after resize
      }
    }
  }, [redraw]);

  useEffect(() => {
    updateCanvasSize();

    // Add resize observer to handle parent size changes
    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
    });

    if (touchAreaRef.current) {
      resizeObserver.observe(touchAreaRef.current);
    }

    return () => {
      resizeObserver.disconnect();
    };
  }, [updateCanvasSize]);

  return (
    <div
      className={`absolute w-full max-h-[50vh] h-[50vh] opacity-70 ${activeTool !== "move" && !onMoveWheel ? "cursor-none" : "cursor-grab active:cursor-grabbing"}`}
    >
      <canvas
        ref={canvasRef}
        className="absolute z-1"
        id="drawing-canvas"
        width={0}
        height={0}
      />
      <div
        ref={cursorRef}
        id="cursor"
        className={`absolute z-2 border-[0.5px] border-default-500 cursor-none hidden`}
      >
        <div
          className={`border-[2px] border-content-5 w-full h-full rounded-full cursor-none`}
        >
          <div
            className={`border-[0.5px] border-default-500 w-full h-full rounded-full cursor-none`}
          />
        </div>
      </div>
      <div
        ref={touchAreaRef}
        id="touchArea"
        className="absolute z-3 w-full h-full"
        onMouseLeave={handleMouseLeave}
        onMouseEnter={handleMouseEnter}
      />
    </div>
  );
};

export default forwardRef(DrawingCanvas);
