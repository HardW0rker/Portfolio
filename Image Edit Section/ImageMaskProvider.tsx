import { createContext, useState } from "react";

export const ImageMaskContext = createContext<{
  maskBase64: string | null;
  setMaskBase64: (maskBase64: string) => void;
}>({
  maskBase64: null,
  setMaskBase64: () => {},
});

export const ImageMaskProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [maskBase64, setMaskBase64] = useState<string | null>(null);

  return (
    <ImageMaskContext.Provider value={{ maskBase64, setMaskBase64 }}>
      {children}
    </ImageMaskContext.Provider>
  );
};
