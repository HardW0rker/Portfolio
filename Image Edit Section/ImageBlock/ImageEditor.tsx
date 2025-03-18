import InfoIcon from "@/components/icons/InfoIcon";
import { useBilling } from "@/hooks/use-billing";
import { useResultImage } from "@/hooks/use-result-image";
import { Image } from "antd";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useUserContext } from "../../../app/providers/UserProvider";
import IconButton from "../../common/buttons/IconButton";
import DownloadIcon from "../../icons/DownloadIcon";
import FitIcon from "../../icons/FitIcon";
import UpgradeIcon from "../../icons/UpgradeIcon";
import ActionButtons from "./ActionButtons";
import ChangeZoomButtons from "./ChangeZoomButtons";
import DrawButtons, { type DrawTool } from "./DrawButtons";
import DrawingCanvas, { DrawingCanvasRef } from "./DrawingCanvas";
import SizeRangeInput from "./SizeRangeInput";

export type EditorState = "edited" | "new";

interface ImageEditorProps {
  onChangeEditorState: (state: EditorState) => void;
}

export interface DrawStep {
  x: number;
  y: number;
  size: number;
  mode: "add" | "remove";
}
const ZOOM = { MIN: 0.3, MAX: 3, STEP: 0.1, WHEEL_FACTOR: 1000 } as const;

const ImageEditor = ({ onChangeEditorState }: ImageEditorProps) => {
  const { currentUserProfile } = useUserContext();
  const packageType = currentUserProfile?.subscriptionState.effectivePackage;
  const { upgradePath } = useBilling();
  const [activeTool, setActiveTool] = useState<DrawTool>("add");
  const [onMoveWheel, setMoveWheel] = useState<boolean>(false);
  const [size, setSize] = useState<number>(30);
  const [onVisibleFit, setVisibleFit] = useState<boolean>(false);
  const drawingCanvasRef = useRef<DrawingCanvasRef>(null);
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const movingBlockRef = useRef<HTMLDivElement>(null);
  const startPosition = useRef<{ x: number; y: number } | null>(null);
  const [scale, setScale] = useState<number>(1);
  const [isDrawing, setDrawing] = useState<boolean>(false);
  const { resultImageBase64 } = useResultImage();
  const isImageEditedRef = useRef<boolean>(false);
  const [drawSteps, setDrawSteps] = useState<DrawStep[][]>([]);
  const [undoStep, setUndoStep] = useState<number>(0);

  const handleChangeActiveTool = (value: DrawTool) => {
    setActiveTool(value);
  };

  const handleClearSteps = useCallback(() => {
    setDrawSteps([]);
    setUndoStep(0);
    if (drawingCanvasRef.current) {
      drawingCanvasRef.current.clearCanvas();
    }
    onChangeEditorState("new");
  }, [onChangeEditorState]);

  useEffect(() => {
    // Whenever the image is changed, we need to clear everything
    if (resultImageBase64 && isImageEditedRef.current) {
      handleClearSteps();
    }
  }, [resultImageBase64, handleClearSteps]);

  const handleStopDrawing = useCallback(
    (drawSteps: DrawStep[][]) => {
      setDrawing(false);
      setDrawSteps(drawSteps);
      isImageEditedRef.current = true;
      onChangeEditorState("edited");
    },
    [onChangeEditorState],
  );

  const handleStartDrawing = useCallback(() => {
    setDrawing(true);
  }, []);

  //keyboard shortcuts
  const handleKeyupPress = useCallback(
    (event: KeyboardEvent) => {
      //+ changing the image size
      if (event.code === "Equal" || event.code === "NumpadAdd") {
        handleChangeZoom(ZOOM.STEP);
      }
      //- changing the image size
      if (event.code === "Minus" || event.code === "NumpadSubtract") {
        handleChangeZoom(-ZOOM.STEP);
      }
      //b changing the mode
      if (event.code === "KeyB") {
        handleChangeActiveTool("add");
      }
      //e changing the mode
      if (event.code === "KeyE") {
        handleChangeActiveTool("remove");
      }
      //h and whitespace changing the mode
      if (event.code === "KeyH" /* || event.code === "Space" */) {
        // ToDo: space interrupts the feedback dialog
        // We need to find a way to prevent this
        handleChangeActiveTool("move");
        // Disabling scrolling when pressing the space bar
        event.preventDefault();
      }
      // [ changing the cursor size
      if (event.code === "BracketLeft") {
        setSize((size: number) => size - 1);
      }
      // ] changing the cursor size
      if (event.code === "BracketRight") {
        setSize((size: number) => size + 1);
      }
      // Ctrl + Z undo step
      if (
        event.code === "KeyZ" &&
        event.ctrlKey &&
        drawSteps.length - undoStep > 0
      ) {
        setUndoStep(undoStep + 1);
      }
      // Ctrl + Y redo step
      if (event.code === "KeyY" && event.ctrlKey && undoStep > 0) {
        setUndoStep(undoStep - 1);
      }
    },
    [undoStep, drawSteps.length],
  );

  //image movement function
  const handleMoveImage = useCallback(
    (event: MouseEvent) => {
      const eventTarget: HTMLDivElement = event.target as HTMLDivElement;
      if (
        movingBlockRef.current &&
        startPosition.current &&
        (activeTool === "move" || onMoveWheel) &&
        eventTarget.id === "touchArea"
      ) {
        setVisibleFit(true);
        const left: number = Number(
          movingBlockRef.current.style.left.split("px")[0],
        );
        const top: number = Number(
          movingBlockRef.current.style.top.split("px")[0],
        );
        movingBlockRef.current.style.left =
          left + event.offsetX - startPosition.current.x + "px";
        movingBlockRef.current.style.top =
          top + event.offsetY - startPosition.current.y + "px";
      } else {
        handleChangeEndMove();
      }
    },
    [activeTool, onMoveWheel],
  );

  //setting the current cursor position
  const handleChangeStartMove = (event: MouseEvent) => {
    startPosition.current = { x: event.offsetX, y: event.offsetY };
    if (event.button === 1) {
      event.preventDefault();
      setMoveWheel(true);
    }
  };
  const handleChangeEndMove = () => {
    startPosition.current = null;
    setMoveWheel(false);
  };

  //return the user to the starting position
  const handleFitContainer = () => {
    if (movingBlockRef.current) {
      setVisibleFit(false);
      movingBlockRef.current.style.transform = `scale(1)`;
      setScale(1);
      movingBlockRef.current.style.left = "";
      movingBlockRef.current.style.top = "";
    }
  };

  const handleChangeZoom = (value: number) => {
    if (movingBlockRef.current) {
      setVisibleFit(true);
      const scale: number =
        Number(
          movingBlockRef.current.style.transform
            ?.split("scale(")[1]
            ?.split(")")[0],
        ) || 1;

      if (scale + value > ZOOM.MIN && scale + value < ZOOM.MAX) {
        movingBlockRef.current.style.transform = `scale(${scale + value})`;
        setScale(scale + value);
      }
    }
  };

  //changing the scale with the mouse wheel
  const handleWheelChangeZoom = useCallback((event: WheelEvent) => {
    if (movingBlockRef.current) {
      handleChangeZoom(-event.deltaY / ZOOM.WHEEL_FACTOR);
    }
  }, []);

  useEffect(() => {
    window.addEventListener("mousemove", handleMoveImage);
    const movingBlock: HTMLDivElement | null = movingBlockRef.current;
    if (movingBlock) {
      movingBlock.addEventListener("wheel", handleWheelChangeZoom, {
        passive: true,
      });
    }
    return () => {
      window.removeEventListener("mousemove", handleMoveImage);
      if (movingBlock) {
        movingBlock.removeEventListener("wheel", handleWheelChangeZoom);
      }
    };
  }, [activeTool, handleMoveImage, handleWheelChangeZoom]);

  useEffect(() => {
    const movingBlock: HTMLDivElement | null = movingBlockRef.current;
    window.addEventListener("keydown", handleKeyupPress);
    if (movingBlock) {
      movingBlock.addEventListener("mousedown", handleChangeStartMove);
      movingBlock.addEventListener("mouseup", handleChangeEndMove);
    }
    return () => {
      window.removeEventListener("keydown", handleKeyupPress);
      if (movingBlock) {
        movingBlock.removeEventListener("mousedown", handleChangeStartMove);
        movingBlock.removeEventListener("mouseup", handleChangeEndMove);
      }
    };
  }, [handleKeyupPress]);

  return (
    <div>
      <div className=" relative flex w-full flex-col gap-0 bg-[#F1F1F1] rounded-md items-center">
        <div
          ref={imageContainerRef}
          onMouseLeave={handleChangeEndMove}
          className="relative w-full flex flex-col gap-0 items-center overflow-hidden justify-center"
        >
          {/*the button to return the user to the starting position*/}
          {onVisibleFit && (
            <div className="absolute z-[3] top-[20px] rounded-[5px] shadow-[0_0_10px_0_rgba(16,33,46,0.7)]">
              <IconButton
                onClick={handleFitContainer}
                isHover={false}
                extraClasses="bg-[rgba(0,0,0,0.5)] hover:bg-[rgba(0,0,0,0.6)]"
              >
                <div className="flex items-center gap-[5px]">
                  <FitIcon />
                  <p className="text-[12px] text-[#fff]">Fit screen</p>
                </div>
              </IconButton>
            </div>
          )}
          {/*resize buttons*/}
          <div className="absolute z-[3] right-[20px] ">
            <ChangeZoomButtons
              onMinusClick={() => handleChangeZoom(-ZOOM.STEP)}
              onPlusClick={() => handleChangeZoom(ZOOM.STEP)}
            />
          </div>
          <div
            ref={movingBlockRef}
            className="relative flex flex-col select-none"
          >
            {resultImageBase64 && (
              <Image
                alt="restored photo"
                src={resultImageBase64}
                preview={false}
                className="object-contain max-h-[50vh]"
              />
            )}
            {/*the editing area*/}
            <DrawingCanvas
              ref={drawingCanvasRef}
              size={size}
              activeTool={activeTool}
              drawSteps={drawSteps}
              onStopDrawing={handleStopDrawing}
              onStartDrawing={handleStartDrawing}
              onMoveWheel={onMoveWheel}
              undoStep={undoStep}
              scale={scale}
            />
          </div>
          {/*<div className="absolute right-[30px] bottom-[20px] rounded-[5px] shadow-[0_0_10px_0_rgba(16,33,46,0.7)]">*/}
          {/*  <IconButton*/}
          {/*    onClick={() => setIsEditVisible(!isEditVisible)}*/}
          {/*    extraClasses="bg-[rgba(0,0,0,0.5)] hover:bg-[rgba(0,0,0,0.6)]"*/}
          {/*  >*/}
          {/*    {isEditVisible ? <VisibleIcon /> : <UnVisibleIcon />}*/}
          {/*  </IconButton>*/}
          {/*</div>*/}
        </div>
        {/*The control panel*/}
        <div className="flex w-full items-center justify-between gap-[32px] p-[10px_30px] bg-[#F6F7FB] rounded-b-[10px] border-[1px] border-[#EEF0F4]">
          <div className="grid grid-cols-[135px_1px_236px_1px_147px] items-center gap-[32px] ">
            <DrawButtons
              activeTool={activeTool}
              onChangeActiveTool={handleChangeActiveTool}
            />
            <div className="h-[32px] w-[1px] bg-[rgba(129,135,149,0.2)]"></div>
            <SizeRangeInput
              size={size}
              onChangeSize={(size: number) => setSize(size)}
            />
            <div className="h-[32px] w-[1px] bg-[rgba(129,135,149,0.2)]"></div>
            <ActionButtons
              isUndoActive={drawSteps.length - undoStep > 0}
              isRedoActive={undoStep > 0}
              onClickUndo={() =>
                drawSteps.length - undoStep > 0 && setUndoStep(undoStep + 1)
              }
              onClickRedo={() => undoStep > 0 && setUndoStep(undoStep - 1)}
              onClickClose={() => handleClearSteps()}
            />
          </div>
          <div className="flex gap-[5px]">
            <IconButton onClick={() => {}}>
              <DownloadIcon className="w-[24px] h-[24px] stroke-[#D4D5DD] duration-100 group-hover:stroke-[#747474] group-active:stroke-[#fff]" />
            </IconButton>
            {packageType === "free" ? (
              <IconButton padding={0} onClick={() => {}}>
                <Link
                  href={upgradePath || ""}
                  target={"_blank"}
                  rel="noopener noreferrer"
                  className="flex p-[4px_11px] gap-[10px] items-center bg-[#EAEEF5] transition-all duration-350 rounded-[5px] hover:bg-[#E0E7F3] active:bg-[#297BFF]"
                >
                  <UpgradeIcon />
                  <p className="text-[#545454] text-[16px] font-medium group-active:text-[#fff]">
                    4K
                  </p>
                </Link>
              </IconButton>
            ) : (
              <IconButton padding={0} onClick={() => {}}>
                <div className="flex p-[4px_11px] gap-[10px] items-center bg-[#EAEEF5] transition-all duration-350 rounded-[5px] hover:bg-[#E0E7F3] active:bg-[#297BFF]">
                  <p className="text-[#545454] text-[16px] font-medium group-active:text-[#fff]">
                    4K
                  </p>
                </div>
              </IconButton>
            )}
          </div>
        </div>
      </div>
      <div className="h-10 py-2 text-sm text-neutral-500">
        {activeTool === "add" && drawSteps.length > 0 && (
          <p className="flex items-center gap-2">
            <InfoIcon />
            The mask doesn't have to be pixel-perfect; it can approximately
            cover the area of interest.
          </p>
        )}
      </div>
    </div>
  );
};
export default ImageEditor;
