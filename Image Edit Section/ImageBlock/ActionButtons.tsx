import CloseIcon from "../../icons/CloseIcon";
import NavigateIcons from "./NavigateIcons";
import IconButton from "../../common/buttons/IconButton";
import { clsx } from "clsx";

const ActionButtons = ({
  onClickUndo,
  onClickRedo,
  onClickClose,
  isUndoActive,
  isRedoActive,
}: {
  isUndoActive: boolean;
  isRedoActive: boolean;
  onClickClose: () => void;
  onClickUndo: () => void;
  onClickRedo: () => void;
}) => {
  const closeIconClasses: string = clsx(
    "w-[24px] h-[24px] fill-[#D4D5DD] duration-100",
    {
      "fill-[#747474] group-hover:fill-[#747474] group-active:fill-[#fff]":
        isUndoActive || isRedoActive,
    },
  );
  return (
    <div className="flex items-center gap-[15px]">
      <NavigateIcons
        isUndoActive={isUndoActive}
        isRedoActive={isRedoActive}
        onClickUndo={onClickUndo}
        onClickRedo={onClickRedo}
      />
      <IconButton
        onClick={onClickClose}
        isDisabled={!isUndoActive && !isRedoActive}
      >
        <div className="relative flex gap-[5px] items-center">
          <CloseIcon className={closeIconClasses} />
          {(isUndoActive || isRedoActive) && (
            <p className="absolute text-[#5C5C5C] duration-350 opacity-0 left-[16px] group-hover:opacity-100 group-hover:left-[37px]">
              Clear
            </p>
          )}
        </div>
      </IconButton>
    </div>
  );
};
export default ActionButtons;
