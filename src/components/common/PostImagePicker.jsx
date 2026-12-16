import { useRef, useState } from "react";

import ImageCropper from "./ImageCropper";

import {
  ACCEPTED_IMAGE_TYPES,
  MAX_POST_IMAGE_LENGTH,
  POST_IMAGE_FORMATS,
  readFileAsDataUrl,
  validateImageFile
} from "../../utils/imageUtils";

import "./PostImagePicker.css";

// Escolher e recortar a imagem de uma publicação.
// value: imagem atual (data URL) ou null. onChange recebe a nova imagem ou null.
function PostImagePicker({ value, onChange, disabled = false }) {
  const inputRef = useRef(null);

  const [formatKey, setFormatKey] = useState(POST_IMAGE_FORMATS[0].key);
  const [cropSource, setCropSource] = useState(null);
  const [error, setError] = useState("");

  const format = POST_IMAGE_FORMATS.find((item) => item.key === formatKey);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];

    // Permite escolher o mesmo arquivo novamente depois.
    event.target.value = "";

    if (!file) return;

    setError("");

    try {
      validateImageFile(file);
      setCropSource(await readFileAsDataUrl(file));
    } catch (fileError) {
      setError(fileError.message);
    }
  }

  function handleCropConfirm(dataUrl) {
    onChange(dataUrl);
    setCropSource(null);
  }

  return (
    <div className="post-image-picker">
      {value && (
        <img
          className="post-image-picker-preview"
          src={value}
          alt="Prévia da imagem da publicação"
        />
      )}

      <div className="post-image-picker-controls">
        <label className="post-image-picker-format">
          Formato do recorte
          <select
            value={formatKey}
            onChange={(event) => setFormatKey(event.target.value)}
            disabled={disabled}
          >
            {POST_IMAGE_FORMATS.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
        >
          {value ? "Trocar imagem" : "Adicionar imagem"}
        </button>

        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={disabled}
          >
            Remover imagem
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_IMAGE_TYPES}
          onChange={handleFileChange}
          hidden
        />
      </div>

      {error && (
        <p className="post-image-picker-error" role="alert">
          {error}
        </p>
      )}

      {cropSource && (
        <ImageCropper
          imageSrc={cropSource}
          aspect={format.aspect}
          output={format.output}
          maxLength={MAX_POST_IMAGE_LENGTH}
          title="Recortar imagem da publicação"
          onConfirm={handleCropConfirm}
          onCancel={() => setCropSource(null)}
        />
      )}
    </div>
  );
}

export default PostImagePicker;
