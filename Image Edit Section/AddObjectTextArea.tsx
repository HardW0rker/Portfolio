import { useState } from "react";
import { DropzoneInputProps, DropzoneRootProps } from "react-dropzone";
import TextArea from "../common/TextArea/TextArea";

interface AddObjectTextAreaProps {
  referenceImage: string | null;
  isDragReject: boolean;
  isDragAccept: boolean;
  isDragActive: boolean;
  getInputProps: <T extends DropzoneInputProps>(props?: T) => T;
  getRootProps: <T extends DropzoneRootProps>(props?: T) => T;
  newImage: () => void;
  isDisabled: boolean;
}

const AddObjectTextArea = ({
  referenceImage,
  getRootProps,
  isDragActive,
  getInputProps,
  isDragReject,
  isDragAccept,
  newImage,
  isDisabled,
}: AddObjectTextAreaProps) => {
  const [prompt, setPrompt] = useState<string>("");
  const handleAdd = () => {
    //getting a response from the api
    const resultImage = "./";

    // ToDo add to
  };

  return (
    <div className="flex flex-col gap-[10px] max-w-[700px]">
      <p className="font-medium text-[16px] text-[rgba(0,0,0,0.7)]">
        Describe the objects to add
      </p>
      <TextArea
        isButtonDisabled={isDisabled}
        placeholder="For example: monstera in a ceramic pot"
        value={prompt}
        buttonText="Add"
        onChangeValue={(value: string) => setPrompt(value)}
        onClickButton={handleAdd}
      />
    </div>
  );
};
export default AddObjectTextArea;
