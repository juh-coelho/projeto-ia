// Foto do clube; sem foto, mostra a inicial do nome.
function ClubAvatar({ name, photoURL, size = 64 }) {
  const style = {
    width: size,
    height: size,
    flexShrink: 0,
    borderRadius: 12,
    objectFit: "cover"
  };

  if (photoURL) {
    return <img src={photoURL} alt={`Foto do clube ${name}`} style={style} />;
  }

  return (
    <div
      aria-hidden="true"
      style={{
        ...style,
        display: "grid",
        placeItems: "center",
        border: "1px solid currentColor",
        fontSize: size / 2
      }}
    >
      {name?.trim().charAt(0).toUpperCase() || "?"}
    </div>
  );
}

export default ClubAvatar;
