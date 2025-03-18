import RangeInput from "../../common/rangeInput/rangeInput";
import TooltipWithImage from "../../common/Tooltip/TooltipWithImage";

const SizeRangeInput = ({
  size,
  onChangeSize,
}: {
  size: number;
  onChangeSize: (size: number) => void;
}) => {
  return (
    <div className="flex flex-row gap-[10px] items-center">
      <TooltipWithImage
        tooltipDescription={`Press the "[" and "]" keys to change the brush size.`}
      >
        <p className="flex items-center font-medium text-[12px] text-[#545454] w-[46px] h-[40px]">
          Size {size}
        </p>
      </TooltipWithImage>
      <div className="relative w-[100%]">
        <RangeInput
          value={size}
          handleChangeValue={onChangeSize}
          maxValue={100}
          minValue={5}
        />
      </div>
    </div>
  );
};
export default SizeRangeInput;
