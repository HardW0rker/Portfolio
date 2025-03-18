import { clsx } from "clsx";
import React from "react";

const Tab = ({
  children,
  active,
  onClick,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}) => {
  const tabContainerClasses: string = clsx(
    "flex pointer items-center gap-[5px] w-fit font-medium text-[16px] text-[#545454] p-[8px_30px] rounded-[10px] transition-all duration-350 bg-[#EFF2F9]",
    {
      "bg-[#D2E3FF]": active,
    },
  );
  return (
    <div className={tabContainerClasses} onClick={onClick}>
      {children}
    </div>
  );
};
export default Tab;
