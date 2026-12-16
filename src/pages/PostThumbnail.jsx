import "./PostThumbnail.css";

// Miniatura da imagem de uma publicação, para usar nos cartões do feed.
// Não mostra nada se a publicação não tiver imagem.
function PostThumbnail({ post }) {
  if (!post?.imageThumb) return null;

  return (
    <img
      className="post-thumbnail"
      src={post.imageThumb}
      alt={`Imagem da publicação: ${post.title || "sem título"}`}
      loading="lazy"
    />
  );
}

export default PostThumbnail;
