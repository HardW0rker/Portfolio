import IconButton from "../../common/buttons/IconButton";
import PlusIcon from "../../icons/PlusIcon";
import MinusIcon from "../../icons/MinusIcon";

interface ChangeZoomButtonsProps {
  onPlusClick: () => void;
  onMinusClick: () => void;
}

const ChangeZoomButtons = ({
  onPlusClick,
  onMinusClick,
}: ChangeZoomButtonsProps) => {
  return (
    <div className=" rounded-[5px] bg-[rgba(0,0,0,0.5)] shadow-[0_0_10px_0_rgba(16,33,46,0.7)]">
      <IconButton
        onClick={onPlusClick}
        isHover={false}
        extraClasses="bg-[rgba(0,0,0,0.0)] hover:bg-[rgba(0,0,0,0.1)]"
      >
        <PlusIcon />
      </IconButton>
      <IconButton
        onClick={onMinusClick}
        isHover={false}
        extraClasses="bg-[rgba(0,0,0,0.0)] hover:bg-[rgba(0,0,0,0.1)]"
      >
        <MinusIcon />
      </IconButton>
    </div>
  );
};
export default ChangeZoomButtons;
