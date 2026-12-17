import {
  addDoc,
  collection,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../firebase"; // ajuste para o caminho do seu db

export function buildPostRoute(clubId, postId) {
  if (!clubId || !postId) return "/";
  return `/clube/${clubId}/post/${postId}`;
}

/**
 * Compartilha uma publicação com outro usuário e envia notificação com link para o post.
 */
export async function sharePostWithUser({
  post,
  clubId,
  clubName,
  sender,
  recipientId,
  recipientName = "",
  note = "",
}) {
  if (!sender?.uid) {
    throw new Error("Você precisa estar logado para compartilhar.");
  }
  if (!post?.id || !clubId) {
    throw new Error("Publicação ou clube inválido.");
  }
  if (!recipientId) {
    throw new Error("Selecione um destinatário para compartilhar.");
  }
  if (recipientId === sender.uid) {
    throw new Error("Você não pode compartilhar uma publicação consigo mesmo.");
  }

  const postPath = buildPostRoute(clubId, post.id);
  const senderName = sender.displayName || sender.name || "Um membro";
  const postTitle = (post.title || "uma publicação").trim();
  const cleanNote = (note || "").trim();

let shareDoc;
try {
  shareDoc = await addDoc(collection(db, "sharedPosts"), {
    senderId: sender.uid,
    senderName,
    recipientId,
    recipientName: (recipientName || "").trim(),
    postId: post.id,
    postTitle,
    clubId,
    clubName: (clubName || "").trim(),
    note: cleanNote,
    createdAt: serverTimestamp(),
  });
} catch (err) {
  console.error("Falhou em sharedPosts:", err.code, err.message);
  throw err;
}

let notificationRef;
try {
  notificationRef = await addDoc(collection(db, "notifications"), {
    recipientId,
    senderId: sender.uid,
    senderName,
    type: "shared_post",
    title: `${senderName} compartilhou uma publicação com você`,
    message: cleanNote
      ? `“${postTitle}” — ${cleanNote}`
      : `“${postTitle}”${clubName ? ` em ${clubName}` : ""}`,
    postId: post.id,
    clubId,
    shareId: shareDoc.id,
    link: postPath,
    actionLabel: "Ir para o post",
    isRead: false,
    createdAt: serverTimestamp(),
  });
} catch (err) {
  console.error("Falhou em notifications:", err.code, err.message);
  throw err;
}

  return {
    shareId: shareDoc.id,
    notificationId: notificationRef.id,
    link: postPath,
  };
}