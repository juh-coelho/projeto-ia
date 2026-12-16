// Recorta a imagem em um quadrado e reduz até caber no limite das regras.
const MAX_LENGTH = 40000;
const SIZE = 200;

export async function prepareClubImage(file) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Escolha um arquivo de imagem.");
  }

  const url = URL.createObjectURL(file);

  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error("Não foi possível abrir essa imagem.");
    });

    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;

    const context = canvas.getContext("2d");
    context.fillStyle = "#fff"; // evita fundo preto em PNG transparente
    context.fillRect(0, 0, SIZE, SIZE);

    const side = Math.min(image.width, image.height);
    context.drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      SIZE,
      SIZE
    );

    for (let quality = 0.85; quality >= 0.35; quality -= 0.1) {
      const result = canvas.toDataURL("image/jpeg", quality);
      if (result.length <= MAX_LENGTH) return result;
    }

    throw new Error("A imagem ficou grande demais. Escolha outra.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
