import AddSmallIcon from "../icons/AddSmallIcon";
import ChangeTexturesIcon from "../icons/ChangeTexturesIcon";
import ClearIcon from "../icons/ClearIcon";
import Tab from "./Tab";

const getTextInSelectAction = (currentAction: "change" | "remove" | "add") => {
  switch (currentAction) {
    case "change":
      return "Select objects to change their textures using the paint brush tool.";
    case "remove":
      return "Select objects to remove using the paint brush tool.";
    case "add":
      return "Select an area to add new objects to the scene using the paint brush tool.";
  }
};
const EditActionsTabs = ({
  currentAction,
  onChangeAction,
}: {
  currentAction: "change" | "remove" | "add";
  onChangeAction: (action: "change" | "remove" | "add") => void;
}) => {
  return (
    <div className="flex flex-col gap-[10px]">
      <div className="flex gap-[5px]">
        <Tab
          active={currentAction === "change"}
          onClick={() => onChangeAction("change")}
        >
          <ChangeTexturesIcon />
          Change textures
        </Tab>
        <Tab
          active={currentAction === "remove"}
          onClick={() => onChangeAction("remove")}
        >
          <ClearIcon />
          Remove object
        </Tab>
        <Tab
          active={currentAction === "add"}
          onClick={() => onChangeAction("add")}
        >
          <AddSmallIcon />
          Add object
        </Tab>
      </div>
      <p className="text-[14px] text-[rgba(92,92,92,0.8)]">
        {getTextInSelectAction(currentAction)}
      </p>
    </div>
  );
};
export default EditActionsTabs;
