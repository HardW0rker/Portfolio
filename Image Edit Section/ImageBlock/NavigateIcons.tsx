import IconButton from "../../common/buttons/IconButton";
import CurvedArrowLeftIcon from "../../icons/CurvedArrowLeftIcon";
import CurvedArrowRightIcon from "../../icons/CurvedArrowRightIcon";

const NavigateIcons = ({
  isUndoActive,
  isRedoActive,
  onClickUndo,
  onClickRedo,
}: {
  isUndoActive: boolean;
  isRedoActive: boolean;
  onClickUndo: () => void;
  onClickRedo: () => void;
}) => {
  return (
    <div
      className={`flex items-center gap-[4px] p-[1px_10px] rounded-[5px] transition-all duration-350 `}
    >
      <IconButton
        padding={2}
        isHover={true}
        isPressed={false}
        onClick={onClickUndo}
        isDisabled={!isUndoActive}
      >
        <CurvedArrowLeftIcon
          className={isUndoActive ? "fill-[#747474] duration-350" : ""}
        />
      </IconButton>
      <IconButton
        padding={2}
        isHover={true}
        isPressed={false}
        onClick={onClickRedo}
        isDisabled={!isRedoActive}
      >
        <CurvedArrowRightIcon
          className={isRedoActive ? "fill-[#747474] duration-350" : ""}
        />
      </IconButton>
    </div>
  );
};
export default NavigateIcons;
