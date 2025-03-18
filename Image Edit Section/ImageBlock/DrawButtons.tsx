import TooltipWithImage from "../../common/Tooltip/TooltipWithImage";
import IconButton from "../../common/buttons/IconButton";
import AddDrawIcon from "../../icons/AddDrawIcon";
import MoveIcon from "../../icons/MoveIcon";
import RemoveDrawIcon from "../../icons/RemoveDrawIcon";

export type DrawTool = "add" | "remove" | "move";

const DrawButtons = ({
  activeTool,
  onChangeActiveTool,
}: {
  activeTool: DrawTool;
  onChangeActiveTool: (value: DrawTool) => void;
}) => {
  return (
    <div className="flex gap-[5px]">
      <TooltipWithImage tooltipDescription='Press "B" to select brush tool'>
        <IconButton
          isPressed={false}
          isActive={activeTool === "add"}
          onClick={() => onChangeActiveTool("add")}
        >
          <AddDrawIcon
            fill={activeTool === "add" ? "#297BFF" : "#747475"}
            stroke={activeTool === "add" ? "#297BFF" : "#747475"}
          />
        </IconButton>
      </TooltipWithImage>
      <TooltipWithImage tooltipDescription='Press "E" to select eraser tool'>
        <IconButton
          isActive={activeTool === "remove"}
          isPressed={false}
          onClick={() => onChangeActiveTool("remove")}
        >
          <RemoveDrawIcon
            fill={activeTool === "remove" ? "#297BFF" : "#747475"}
            stroke={activeTool === "remove" ? "#297BFF" : "#747475"}
          />
        </IconButton>
      </TooltipWithImage>
      <TooltipWithImage tooltipDescription='Press "H" to select move tool'>
        <IconButton
          isActive={activeTool === "move"}
          isPressed={false}
          onClick={() => onChangeActiveTool("move")}
        >
          <MoveIcon fill={activeTool === "move" ? "#297BFF" : "#747475"} />
        </IconButton>
      </TooltipWithImage>
    </div>
  );
};
export default DrawButtons;
