import {
  collection,
  addDoc,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  writeBatch,
  serverTimestamp
} from "firebase/firestore";
import { db } from "../firebase";

export const NOTIFICATION_CATEGORIES = {
  club: "Clubes",
  membership: "Participação",
  post: "Publicações",
  comment: "Comentários",
  share: "Compartilhamentos",
  admin: "Administração",
  account: "Conta",
  message: "Mensagens",
  invite: "Convites"
};

export function isClubInviteNotification(item) {
  if (!item) return false;
  if (item.category === "invite") return true;
  if (item.inviteId) return true;
  return /^convite para o clube/i.test(String(item.title || "").trim());
}

export async function createNotification({
  recipientId,
  actorId = null,
  actorName = "",
  category = "club",
  title,
  message,
  clubId = null,
  clubName = "",
  postId = null,
  postTitle = "",
  commentId = null,
  inviteId = null,
  link = ""
}) {
  if (!recipientId || !title) return null;
  if (actorId && actorId === recipientId) return null;

  const docRef = await addDoc(collection(db, "notifications"), {
    recipientId,
    actorId,
    actorName,
    category,
    title,
    message: message || "",
    clubId,
    clubName,
    postId,
    postTitle,
    commentId,
    inviteId,
    link,
    inviteStatus: category === "invite" ? "pending" : null,
    isRead: false,
    createdAt: serverTimestamp()
  });

  return docRef.id;
}

export function subscribeUserNotifications(userId, callback, onError) {
  if (!userId) {
    callback([]);
    return () => {};
  }

  const q = query(
    collection(db, "notifications"),
    where("recipientId", "==", userId)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data()
      }));
      callback(items);
    },
    (error) => {
      console.error("Erro ao escutar notificações:", error);
      if (onError) onError(error);
    }
  );
}

export async function markNotificationAsRead(notificationId) {
  if (!notificationId) return;
  await updateDoc(doc(db, "notifications", notificationId), {
    isRead: true,
    readAt: serverTimestamp()
  });
}

export async function markNotificationsAsRead(notificationIds = []) {
  const uniqueIds = [...new Set(notificationIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const batch = writeBatch(db);
  uniqueIds.forEach((id) => {
    batch.update(doc(db, "notifications", id), {
      isRead: true,
      readAt: serverTimestamp()
    });
  });
  await batch.commit();
}

export async function deleteNotification(notificationId) {
  if (!notificationId) return;
  await deleteDoc(doc(db, "notifications", notificationId));
}

export async function deleteNotifications(notificationIds = []) {
  const uniqueIds = [...new Set(notificationIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const batch = writeBatch(db);
  uniqueIds.forEach((id) => {
    batch.delete(doc(db, "notifications", id));
  });
  await batch.commit();
}

export async function acceptClubInviteNotification(notification, user) {
  if (!notification || !user?.uid) {
    throw new Error("Você precisa estar logado para aceitar o convite.");
  }

  const clubId = notification.clubId;
  if (!clubId) {
    throw new Error("Clube do convite não encontrado.");
  }

  const memberDocId = `${clubId}_${user.uid}`;
  const memberRef = doc(db, "clubMembers", memberDocId);
  const existingMember = await getDoc(memberRef);

  if (!existingMember.exists()) {
    await setDoc(memberRef, {
      clubId,
      userId: user.uid,
      name:
        user.displayName ||
        (user.email ? user.email.split("@")[0] : "Membro"),
      role: "member",
      joinedAt: serverTimestamp()
    });
  }

  if (notification.inviteId) {
    try {
      await updateDoc(doc(db, "clubInvites", notification.inviteId), {
        status: "accepted",
        respondedAt: serverTimestamp()
      });
    } catch {
      // Ignora se não houver documento separado em clubInvites
    }
  }

  if (notification.id) {
    await updateDoc(doc(db, "notifications", notification.id), {
      inviteStatus: "accepted",
      isRead: true,
      readAt: serverTimestamp()
    });
  }
}

export async function declineClubInviteNotification(notification) {
  if (!notification?.id) return;

  if (notification.inviteId) {
    try {
      await updateDoc(doc(db, "clubInvites", notification.inviteId), {
        status: "declined",
        respondedAt: serverTimestamp()
      });
    } catch {
      // Ignora se não houver documento separado em clubInvites
    }
  }

  await updateDoc(doc(db, "notifications", notification.id), {
    inviteStatus: "declined",
    isRead: true,
    readAt: serverTimestamp()
  });
}