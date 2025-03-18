import { useCallback, useEffect, useRef, useState } from "react";
import { useDropzone } from "react-dropzone";
import SmallButton from "../common/buttons/SmallButton";
import InfoBlock from "../common/InfoBlock/InfoBlock";
import { FeedbackDialog, type FeedbackDialogRef } from "../FeedbackModal";
import ArrowLeftIcon from "../icons/ArrowLeftIcon";
import AddObjectTextArea from "./AddObjectTextArea";
import EditActionsTabs from "./EditActionsTabs";
import { ExecuteObjectRemovalButton } from "./ExecuteObjectRemovalButton";
import HistorySection, {
  type HistorySectionRef,
} from "./HistorySection/HistorySection";
import ImageEditor, { type EditorState } from "./ImageBlock/ImageEditor";
import { ImageMaskProvider } from "./ImageMaskProvider";
import TexturePicker from "./TexturePicker";

interface EditSectionProps {
  onClickBack: () => void;
}
const EditSection = ({ onClickBack }: EditSectionProps) => {
  const [selectAction, setSelectAction] = useState<"change" | "remove" | "add">(
    "change",
  );
  const [referenceStyleImage, setReferenceStyleImage] = useState<string | null>(
    null,
  );
  const [referenceStylePreset, setReferenceStylePreset] = useState<
    string | null
  >(null);

  const onDropReference = useCallback((acceptedFiles: File[]) => {
    const acceptedFileTypes = ["image/png", "image/jpeg"];
    for (const file of acceptedFiles) {
      if (file && acceptedFileTypes.includes(file.type)) {
        const reader = new FileReader();
        reader.onload = () => {
          setReferenceStylePreset(null);
          setReferenceStyleImage(reader.result as string);
        };
        if (file) {
          reader.readAsDataURL(file);
        }
      } else {
        alert(
          "We only accept PNG, JPG and JPEG files, please try uploading another image.",
        );
      }
    }
  }, []);
  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragReject,
    isDragAccept,
  } = useDropzone({
    onDrop: onDropReference,
    accept: {
      "image/*": [".jpeg", ".png"],
    },
  });
  useEffect(() => {
    setReferenceStyleImage(null);
    setReferenceStylePreset(null);
  }, [selectAction]);

  const feedbackDialogRef = useRef<FeedbackDialogRef>(null);
  const [editorState, setEditorState] = useState<EditorState>("new");
  const historySectionRef = useRef<HistorySectionRef>(null);

  const handleObjectRemoval = (resultImageBase64: string) => {
    historySectionRef.current?.addHistory({
      date: new Date(),
      image: resultImageBase64,
      type: "removed",
    });
  };

  return (
    <ImageMaskProvider>
      <div className="grid grid-cols-[220px_1fr_350px] gap-5 border-t">
        <div className="pl-10 pt-7">
          <SmallButton onClick={onClickBack}>
            <ArrowLeftIcon />
            <a className="text-[16px] text-[#545454] font-medium">
              Back to rendering
            </a>
          </SmallButton>
        </div>
        <div className="flex justify-center pt-7">
          <div className="flex w-full max-w-5xl flex-col gap-5">
            <InfoBlock status={"warning"}>
              <p>
                This is a beta feature. Help us improve it by{" "}
                <a
                  className="underline cursor-pointer"
                  onClick={() => feedbackDialogRef.current?.show()}
                >
                  sharing your feedback
                </a>
                .
              </p>
              <FeedbackDialog ref={feedbackDialogRef} />
            </InfoBlock>
            <ImageEditor onChangeEditorState={setEditorState} />

            <EditActionsTabs
              currentAction={selectAction}
              onChangeAction={(action: "change" | "remove" | "add") =>
                setSelectAction(action)
              }
            />
            <div className="mt-5 mb-10">
              {selectAction === "change" && (
                <TexturePicker
                  isDisabled={editorState === "new"}
                  referenceStylePreset={referenceStylePreset}
                  referenceStyleImage={referenceStyleImage}
                  getRootProps={getRootProps}
                  isDragActive={isDragActive}
                  getInputProps={getInputProps}
                  isDragReject={isDragReject}
                  isDragAccept={isDragAccept}
                  selectImage={(value: string) => {
                    referenceStylePreset === value
                      ? setReferenceStylePreset(null)
                      : setReferenceStylePreset(value);
                  }}
                  newImage={() => setReferenceStyleImage(null)}
                />
              )}
              {selectAction === "remove" && (
                <ExecuteObjectRemovalButton
                  disabled={editorState === "new"}
                  onSuccess={handleObjectRemoval}
                />
              )}
              {selectAction === "add" && (
                <AddObjectTextArea
                  isDisabled={editorState === "new"}
                  referenceImage={referenceStyleImage}
                  getRootProps={getRootProps}
                  isDragActive={isDragActive}
                  getInputProps={getInputProps}
                  isDragReject={isDragReject}
                  isDragAccept={isDragAccept}
                  newImage={() => setReferenceStyleImage(null)}
                />
              )}
            </div>
          </div>
        </div>
        <HistorySection ref={historySectionRef} />
      </div>
    </ImageMaskProvider>
  );
};
export default EditSection;
