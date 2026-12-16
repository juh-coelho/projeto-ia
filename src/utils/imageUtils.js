// Configurações e funções para preparar imagens antes de salvar no Firestore.
// As imagens são recortadas, reduzidas e convertidas em JPEG no navegador.

export const AVATAR_OUTPUT = { width: 128, height: 128, quality: 0.8 };
export const BANNER_OUTPUT = { width: 1000, height: 300, quality: 0.75 };

// Limites de tamanho do texto da imagem (data URL).
export const MAX_AVATAR_LENGTH = 40000;
export const MAX_BANNER_LENGTH = 250000;

// Tamanho máximo do arquivo escolhido pela pessoa.
export const MAX_SOURCE_FILE_SIZE = 5 * 1024 * 1024;

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const ACCEPTED_IMAGE_TYPES = ACCEPTED_TYPES.join(",");

export function validateImageFile(file) {
  if (!file) {
    throw new Error("Nenhum arquivo selecionado.");
  }

  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error("Use uma imagem JPG, PNG ou WebP.");
  }

  if (file.size > MAX_SOURCE_FILE_SIZE) {
    throw new Error("A imagem deve ter no máximo 5 MB.");
  }
}

export function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = () =>
      reject(new Error("Não foi possível ler o arquivo."));

    reader.readAsDataURL(file);
  });
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("Não foi possível abrir a imagem."));

    image.src = source;
  });
}

// Recorta a área escolhida, reduz para o tamanho final e converte em JPEG.
// Se o resultado ficar maior que o limite, reduz a qualidade aos poucos.
export async function cropImageToDataUrl(
  imageSrc,
  pixelCrop,
  output,
  maxLength
) {
  const image = await loadImage(imageSrc);

  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;

  const context = canvas.getContext("2d");

  // JPEG não tem transparência: o fundo branco evita áreas pretas.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, output.width, output.height);

  context.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    output.width,
    output.height
  );

  let quality = output.quality;
  let dataUrl = canvas.toDataURL("image/jpeg", quality);

  while (dataUrl.length > maxLength && quality > 0.4) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }

  if (dataUrl.length > maxLength) {
    throw new Error(
      "A imagem ficou grande demais. Tente uma imagem mais simples."
    );
  }

  return dataUrl;
}

// ----------------------------------------
// IMAGENS DE PUBLICAÇÕES
// ----------------------------------------

// Limite do texto da imagem (data URL) de uma publicação.
export const MAX_POST_IMAGE_LENGTH = 300000;

// Formatos de recorte disponíveis para a imagem de uma publicação.
export const POST_IMAGE_FORMATS = [
  {
    key: "wide",
    label: "Horizontal (16:9)",
    aspect: 16 / 9,
    output: { width: 900, height: 506, quality: 0.75 }
  },
  {
    key: "classic",
    label: "Clássico (4:3)",
    aspect: 4 / 3,
    output: { width: 900, height: 675, quality: 0.75 }
  },
  {
    key: "square",
    label: "Quadrado (1:1)",
    aspect: 1,
    output: { width: 800, height: 800, quality: 0.75 }
  }
];

// Confere se o texto é uma imagem JPEG dentro do limite de tamanho.
export function isValidJpegDataUrl(dataUrl, maxLength) {
  return (
    typeof dataUrl === "string" &&
    dataUrl.startsWith("data:image/jpeg;base64,") &&
    dataUrl.length <= maxLength
  );
}

// ----------------------------------------
// FOTOS DOS CLUBES
// ----------------------------------------

// Recorta o centro em um quadrado, com os mesmos limites da foto de perfil.
export async function prepareClubImage(file) {
  validateImageFile(file);

  const source = await readFileAsDataUrl(file);
  const image = await loadImage(source);
  const side = Math.min(image.width, image.height);

  return cropImageToDataUrl(
    source,
    {
      x: (image.width - side) / 2,
      y: (image.height - side) / 2,
      width: side,
      height: side
    },
    AVATAR_OUTPUT,
    MAX_AVATAR_LENGTH
  );
}
