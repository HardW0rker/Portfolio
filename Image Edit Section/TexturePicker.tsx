import { clsx } from "clsx";
import { useEffect, useState } from "react";
import { DropzoneInputProps, DropzoneRootProps } from "react-dropzone";
import SmallButton from "../common/buttons/SmallButton";
import TextArea from "../common/TextArea/TextArea";
import StarsIcon from "../icons/StarsIcon";
import PresetsImageBlock from "../ImageReference/presets/PresetsImageBlock";
import { getEditPresetsCategory } from "../ImageReference/presets/PresetsSection.utils";
import { ToggleGroup, ToggleGroupItem } from "../ui/ToggleGroup";
import ScrollingFilters from "./ScrollingFilters";

type TextureSource = "preset" | "reference";

interface TexturePickerProps {
  referenceStylePreset: string | null;
  referenceStyleImage: string | null;
  isDragReject: boolean;
  isDragAccept: boolean;
  isDragActive: boolean;
  getInputProps: <T extends DropzoneInputProps>(props?: T) => T;
  getRootProps: <T extends DropzoneRootProps>(props?: T) => T;
  selectImage: (value: string) => void;
  newImage: () => void;
  isDisabled: boolean;
}

const TexturePicker = ({
  referenceStylePreset,
  referenceStyleImage,
  getRootProps,
  isDragActive,
  getInputProps,
  isDragReject,
  isDragAccept,
  selectImage,
  newImage,
  isDisabled,
}: TexturePickerProps) => {
  const [textureSource, setTextureSource] =
    useState<TextureSource>("reference");
  const optionsLibraryFilter = ["All", ...getEditPresetsCategory()];
  const [selectOptionLibraryFilter, setSelectOptionLibraryFilter] =
    useState<string>("All");
  const [prompt, setPrompt] = useState<string>("");
  const [isSticky, setSticky] = useState<boolean>(false);
  function handleChangeWithPromt() {
    //getting a response from the api
    const resultImage = "./";
    // ToDo add to history
  }
  function handleChangeWithLibrary() {
    //getting a response from the api
    const resultImage = "./";
    // ToDo add to history
  }

  const smallButtonFromLibraryClasses: string = clsx(
    "!text-[#fff] !bg-[#297BFF] hover:!bg-[#176CF6] !p-[7px_25px]",
    {
      "!bg-[#8CB8FF] hover:!bg-[#8CB8FF]":
        isDisabled ||
        (referenceStylePreset === null && referenceStyleImage === null),
    },
  );

  const filtersContainerClasses: string = clsx(
    "sticky top-[-1px] h-fit bg-white pt-[15px] pr-[11px] pb-5 mr-[-11px] pl-5 ml-[-20px]",
    {
      "z-10 animate-[filtersAnimate] duration-300": isSticky,
      "z-1": !isSticky,
    },
  );
  const buttonContainerClasses: string = clsx(
    "sticky top-[-1px] h-fit pt-[15px] bg-white pb-[20px]",
    {
      "z-10 animate-[filtersAnimate] duration-300": isSticky,
      "z-1": !isSticky,
    },
  );
  const onScroll = () => {
    if (window.scrollY > 900) {
      setSticky(true);
    } else {
      setSticky(false);
    }
  };
  useEffect(() => {
    window.addEventListener("scroll", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
    };
  }, []);
  return (
    <div className="flex flex-col gap-[20px] max-w-[700px]">
      <ToggleGroup
        variant="outline"
        type="single"
        value={textureSource}
        className="w-80"
        onValueChange={(newTextureSource) =>
          !!newTextureSource &&
          newTextureSource !== textureSource &&
          setTextureSource(newTextureSource as TextureSource)
        }
      >
        <ToggleGroupItem value="description">From description</ToggleGroupItem>
        <ToggleGroupItem value="reference">From reference</ToggleGroupItem>
      </ToggleGroup>
      {textureSource === "reference" ? (
        <div className={`flex flex-col gap-[20px]`}>
          <p className="font-medium text-[16px] text-[rgba(0,0,0,0.7)]">
            Choose from presets or add texture
          </p>
          <div
            className={
              "relative flex pr-5 pb-[16px] border-[1px] border-[rgba(107,111,120,0.1)] rounded-[5px]"
            }
          >
            <div className="flex flex-col max-w-[526px] pr-[11px] pl-5">
              <div className={filtersContainerClasses}>
                <ScrollingFilters
                  options={optionsLibraryFilter}
                  selectOption={selectOptionLibraryFilter}
                  handleChangeSelectOption={(value: string) =>
                    setSelectOptionLibraryFilter(value)
                  }
                />
              </div>
              <PresetsImageBlock
                newImage={newImage}
                isShowMore={true}
                sceneType={"edit"}
                referenceImage={referenceStyleImage}
                referenceImagePreset={referenceStylePreset}
                isDragReject={isDragReject}
                isDragAccept={isDragAccept}
                isDragActive={isDragActive}
                getInputProps={getInputProps}
                getRootProps={getRootProps}
                selectImage={selectImage}
                category={
                  selectOptionLibraryFilter !== "All"
                    ? selectOptionLibraryFilter
                    : null
                }
              />
            </div>
            <div className={buttonContainerClasses}>
              <SmallButton
                extraClass={smallButtonFromLibraryClasses}
                isDisabled={
                  isDisabled ||
                  (referenceStylePreset === null &&
                    referenceStyleImage === null)
                }
                onClick={handleChangeWithLibrary}
              >
                <StarsIcon />
                Change
              </SmallButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-[10px]">
          <p className="font-medium text-[16px] text-[rgba(0,0,0,0.7)]">
            Describe your desired texture
          </p>
          <TextArea
            placeholder="For example: alaskan yellow cedar cladding"
            value={prompt}
            isButtonDisabled={isDisabled}
            onChangeValue={(value: string) => setPrompt(value)}
            onClickButton={handleChangeWithPromt}
          />
        </div>
      )}
    </div>
  );
};
export default TexturePicker;
