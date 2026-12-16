import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "firebase/firestore";

import { db } from "../firebase";

import {
  MAX_POST_IMAGE_LENGTH,
  isValidJpegDataUrl
} from "../utils/imageUtils";

// A imagem de uma publicação fica em postImages/{postId},
// separada do post para não deixar o feed pesado.

// Salvar a imagem de uma publicação já criada.
export async function savePostImage(postId, clubId, dataUrl) {
  if (!postId || !clubId) {
    throw new Error("Publicação inválida.");
  }

  if (!isValidJpegDataUrl(dataUrl, MAX_POST_IMAGE_LENGTH)) {
    throw new Error("Imagem inválida ou grande demais.");
  }

  await setDoc(doc(db, "postImages", postId), {
    clubId,
    image: dataUrl,
    createdAt: serverTimestamp()
  });
}

// Buscar a imagem de uma publicação (null se ela não tiver imagem).
export async function getPostImage(postId) {
  const snapshot = await getDoc(doc(db, "postImages", postId));

  if (!snapshot.exists()) {
    return null;
  }

  return snapshot.data().image || null;
}

// Apagar a imagem de uma publicação, se existir.
export async function deletePostImage(postId) {
  const imageRef = doc(db, "postImages", postId);
  const snapshot = await getDoc(imageRef);

  if (snapshot.exists()) {
    await deleteDoc(imageRef);
  }
}
