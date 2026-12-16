import { useCallback, useEffect, useState } from "react";
import Cropper from "react-easy-crop";

import { cropImageToDataUrl } from "../../utils/imageUtils";

import "./ImageCropper.css";

// Janela para recortar uma imagem.
// onConfirm recebe a imagem final (data URL) e pode lançar um erro,
// que será exibido na própria janela.
function ImageCropper({
  imageSrc,
  aspect,
  output,
  maxLength,
  title,
  cropShape = "rect",
  onConfirm,
  onCancel
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedPixels, setCroppedPixels] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  const handleCropComplete = useCallback((_area, areaPixels) => {
    setCroppedPixels(areaPixels);
  }, []);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape" && !processing) {
        onCancel();
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel, processing]);

  async function handleConfirm() {
    if (!croppedPixels) return;

    setError("");
    setProcessing(true);

    try {
      const dataUrl = await cropImageToDataUrl(
        imageSrc,
        croppedPixels,
        output,
        maxLength
      );

      await onConfirm(dataUrl);
    } catch (confirmError) {
      console.error("Erro ao processar imagem:", confirmError);

      setError(
        confirmError.message ||
          "Não foi possível processar a imagem."
      );
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="cropper-overlay">
      <div
        className="cropper-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>{title}</h2>

        <div className="cropper-area">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            cropShape={cropShape}
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={handleCropComplete}
          />
        </div>

        <label className="cropper-zoom">
          Zoom
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            onChange={(event) => setZoom(Number(event.target.value))}
          />
        </label>

        {error && (
          <p className="cropper-error" role="alert">
            {error}
          </p>
        )}

        <div className="cropper-actions">
          <button
            type="button"
            onClick={onCancel}
            disabled={processing}
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={processing || !croppedPixels}
          >
            {processing ? "Salvando..." : "Salvar imagem"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ImageCropper;
