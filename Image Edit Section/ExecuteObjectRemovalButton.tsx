import { useImageMask } from "@/hooks/use-image-mask";
import { useResultImage } from "@/hooks/use-result-image";
import { removeObjectFromImage } from "@/server-functions/image-editing";
import { logError } from "@/utils/logger";
import { StarsIcon } from "lucide-react";
import { useState } from "react";
import SmallButton from "../common/buttons/SmallButton";
import Spinner from "../Spinner";

export const ExecuteObjectRemovalButton = ({
  disabled,
  onSuccess,
}: {
  disabled: boolean;
  onSuccess?: (resultImageBase64: string) => void;
}) => {
  const [isLoading, setLoading] = useState(false);
  const [isError, setError] = useState(false);
  const { maskBase64 } = useImageMask();
  const { getResultImageUrl, setResultImageBase64 } = useResultImage();

  const handleRemove = async () => {
    try {
      setLoading(true);
      setError(false);
      const resultImageUrl = await getResultImageUrl();
      if (!resultImageUrl || !maskBase64) {
        throw new Error("No result image URL or mask found");
      }
      const response = await removeObjectFromImage({
        imageUrl: resultImageUrl,
        maskBase64,
      });
      if (response.generatedImageBase64) {
        setResultImageBase64(response.generatedImageBase64);
        onSuccess?.(response.generatedImageBase64);
      }
    } catch (error: unknown) {
      setError(true);
      logError("Error removing object from image", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <SmallButton
        isDisabled={disabled || isLoading}
        extraClass={`!text-[#fff] !bg-[#297BFF] hover:!bg-[#176CF6] !p-[7px_25px] !w-[182px] ${disabled || isLoading ? "!bg-[#8CB8FF] hover:!bg-[#8CB8FF]" : ""}`}
        onClick={handleRemove}
      >
        {isLoading ? <Spinner /> : <StarsIcon />}
        Remove
      </SmallButton>
      {isError && (
        <p className="text-danger-200 text-sm">
          There was an error removing the object from the image. Please try
          again.
        </p>
      )}
    </div>
  );
};
