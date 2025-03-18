import { clsx } from "clsx";
import { useCallback, useEffect, useRef, useState } from "react";
import IconButton from "../common/buttons/IconButton";
import AllIcon from "../icons/AllIcon";
import ArrowIcon from "../icons/ArrowIcon";

const ScrollingFilters = ({
  options,
  selectOption,
  handleChangeSelectOption,
}: {
  options: string[];
  selectOption: string;
  handleChangeSelectOption: (value: string) => void;
}) => {
  const [isLeftArrowVisible, setLeftArrowVisible] = useState<boolean>(false);
  const [isRightArrowVisible, setRighArrowVisible] = useState<boolean>(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const dragnDropStart = useRef<boolean>(false);
  const pageX = useRef<number>(0);

  const onClickArrow = (side: "right" | "left") => {
    if (scrollContainerRef.current) {
      const scroll: number =
        side === "right"
          ? scrollContainerRef.current.scrollLeft +
            scrollContainerRef.current.clientWidth
          : scrollContainerRef.current.scrollLeft -
            scrollContainerRef.current.clientWidth;
      scrollContainerRef.current.scrollTo({
        left: scroll,
        behavior: "smooth",
      });
      handleCheckingArrows(scroll);
    }
  };

  const handleCheckingArrows = (scrollLeft?: number) => {
    const container: HTMLDivElement | null = scrollContainerRef.current;
    const containerScrollLeft: number | undefined =
      scrollLeft || container?.scrollLeft;
    if (container && containerScrollLeft !== undefined) {
      if (
        containerScrollLeft + container.clientWidth < container.scrollWidth &&
        container.scrollWidth > container.clientWidth
      ) {
        setRighArrowVisible(true);
      } else {
        setRighArrowVisible(false);
      }
      if (
        containerScrollLeft > 0 &&
        container.scrollWidth > container.clientWidth
      ) {
        setLeftArrowVisible(true);
      } else {
        setLeftArrowVisible(false);
      }
    }
  };
  const scrollFunction = useCallback((event: WheelEvent) => {
    if (event.deltaY != 0 && scrollContainerRef.current) {
      scrollContainerRef.current.scrollLeft += 0.3 * event.deltaY;
      handleCheckingArrows();
    }
  }, []);
  const handleMouseMove = useCallback((event: MouseEvent) => {
    if (dragnDropStart.current && scrollContainerRef?.current) {
      scrollContainerRef.current.scrollLeft =
        scrollContainerRef.current.scrollLeft + (pageX.current - event.pageX);
      handleCheckingArrows();
    }
    pageX.current = event.pageX;
  }, []);
  const handleMouseUp = () => {
    dragnDropStart.current = false;
    pageX.current = 0;
  };
  useEffect(() => {
    handleCheckingArrows();
    const scrollContainer: HTMLDivElement | null = scrollContainerRef?.current;
    window.addEventListener("mousemove", handleMouseMove);
    if (scrollContainer) {
      scrollContainer.addEventListener("wheel", scrollFunction, {
        passive: true,
      });
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (scrollContainer) {
        scrollContainer.removeEventListener("wheel", scrollFunction);
      }
    };
  }, [handleMouseMove, scrollFunction]);

  const optionClasses = (option: string) => {
    return clsx(
      "flex gap-[5px] h-[32px] mt-[1px] min-w-fit items-center p-[7.5px_10px] text-[14px] leading-[17px] font-medium rounded-[5px] pointer transition-all duration-350 select-none",
      {
        "text-[#297BFF] bg-[#F3F6FA] hover:bg-[#f3f6fab3]":
          option === selectOption,
        "text-[#707070] shadow-[0_0px_0px_1px_rgba(70,79,96,0.16)] bg-[#fff] hover:text-[#3F3D3D]  hover:shadow-[0_0px_0px_1px_rgba(70,79,96,0.32)] active:shadow-[0_0px_0px_1px_rgba(186,212,255,1)]":
          option !== selectOption,
      },
    );
  };

  return (
    <div className="relative flex items-center">
      {isLeftArrowVisible && (
        <div className="absolute left-0 bg-[#fff] w-[34px] h-[34px] z-3 mt-[2px]">
          <IconButton
            onClick={() => onClickArrow("left")}
            extraClasses="!w-[34px] !h-[34px]"
          >
            <ArrowIcon className="w-6 h-6 rotate-90" />
          </IconButton>
        </div>
      )}
      <div
        ref={scrollContainerRef}
        onMouseDown={() => (dragnDropStart.current = true)}
        onMouseUp={() => handleMouseUp()}
        onMouseLeave={() => handleMouseUp()}
        className="flex gap-[5px] overflow-auto no-scrollbar h-[38px] p-[2px] items-center"
      >
        {options.map((option: string) => (
          <div
            key={option}
            className={optionClasses(option)}
            onClick={() => handleChangeSelectOption(option)}
          >
            {option === "All" && (
              <AllIcon
                className={
                  option === selectOption
                    ? "stroke-[#297BFF]"
                    : "stroke-[#707070]"
                }
              />
            )}
            <p className="text-nowrap">{option}</p>
          </div>
        ))}
      </div>
      {isRightArrowVisible && (
        <div className="absolute right-0 bg-[#fff] w-[34px] h-[34px]  mt-[2px]">
          <IconButton
            onClick={() => onClickArrow("right")}
            extraClasses="!w-[34px] !h-[34px]"
          >
            <ArrowIcon className="w-6 h-6 -rotate-90" />
          </IconButton>
        </div>
      )}
    </div>
  );
};
export default ScrollingFilters;
