import { useEffect, useState } from "react";

import { getPostImage } from "../../services/postImageService";

import "./PostImage.css";

// Mostra a imagem de uma publicação, se ela tiver uma.
function PostImage({ postId, alt }) {
  const [image, setImage] = useState(null);

  useEffect(() => {
    let active = true;

    setImage(null);

    getPostImage(postId)
      .then((loadedImage) => {
        if (active) setImage(loadedImage);
      })
      .catch((error) => {
        console.error("Erro ao carregar imagem da publicação:", error);
      });

    return () => {
      active = false;
    };
  }, [postId]);

  if (!image) return null;

  return (
    <img
      className="post-image"
      src={image}
      alt={alt || "Imagem da publicação"}
      loading="lazy"
    />
  );
}

export default PostImage;
