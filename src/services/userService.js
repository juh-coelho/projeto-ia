import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  serverTimestamp
} from "firebase/firestore";

import { updateProfile } from "firebase/auth";

import { auth, db } from "../firebase";
import {
  MAX_AVATAR_LENGTH,
  MAX_BANNER_LENGTH
} from "../utils/imageUtils";

export const MAX_BIO_LENGTH = 240;

// Criar documento privado e perfil público no cadastro
export async function createUserDocument(user) {
  const name = user.displayName || "Membro";

  await setDoc(doc(db, "users", user.uid), {
    name,
    email: user.email,
    createdAt: serverTimestamp()
  });

  await setDoc(doc(db, "publicProfiles", user.uid), {
    name,
    username: null,
    bio: "",
    createdAt: serverTimestamp()
  });
}

// Garantir que usuários antigos também tenham perfil público
export async function ensurePublicProfile(user) {
  const profileRef = doc(db, "publicProfiles", user.uid);
  const profileSnapshot = await getDoc(profileRef);

  if (!profileSnapshot.exists()) {
    await setDoc(profileRef, {
      name: user.displayName || "Membro",
      username: null,
      bio: "",
      createdAt: serverTimestamp()
    });
  }
}

// Buscar perfil público de um usuário
export async function getPublicProfile(userId) {
  const profileSnapshot = await getDoc(
    doc(db, "publicProfiles", userId)
  );

  if (!profileSnapshot.exists()) {
    return null;
  }

  return {
    id: profileSnapshot.id,
    ...profileSnapshot.data()
  };
}

// Buscar documento privado do usuário (e-mail, data de cadastro)
export async function getUserDocument(userId) {
  const userSnapshot = await getDoc(doc(db, "users", userId));

  if (!userSnapshot.exists()) {
    return null;
  }

  return {
    id: userSnapshot.id,
    ...userSnapshot.data()
  };
}

// Atualizar nome e bio do usuário logado
export async function updateUserProfile({
  name: rawName,
  bio: rawBio,
  interests: rawInterests
}) {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Nenhum usuário autenticado.");
  }

  const name = String(rawName ?? "").trim();

  if (!name) {
    throw new Error("O nome não pode ficar vazio.");
  }

  const bio = String(rawBio ?? "").trim();

  if (bio.length > MAX_BIO_LENGTH) {
    throw new Error(`A bio pode ter no máximo ${MAX_BIO_LENGTH} caracteres.`);
  }

  const interests = Array.isArray(rawInterests)
    ? [
        ...new Set(
          rawInterests
            .map((item) => String(item || "").replace(/^#/, "").trim())
            .filter(Boolean)
        )
      ]
    : String(rawInterests || "")
        .split(",")
        .map((item) => item.replace(/^#/, "").trim())
        .filter(Boolean);

  if (currentUser.displayName !== name) {
    await updateProfile(currentUser, { displayName: name });
  }

  await updateDoc(doc(db, "users", currentUser.uid), { name });

  await setDoc(
    doc(db, "publicProfiles", currentUser.uid),
    { name, bio, interests },
    { merge: true }
  );

  return { name, bio, interests };
}
// Atualizar apenas o nome do usuário logado (mantido por compatibilidade)
export async function updateUserName(newName) {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Nenhum usuário autenticado.");
  }

  const name = newName.trim();

  if (!name) {
    throw new Error("O nome não pode ficar vazio.");
  }

  await updateProfile(currentUser, { displayName: name });

  await updateDoc(doc(db, "users", currentUser.uid), { name });

  await setDoc(
    doc(db, "publicProfiles", currentUser.uid),
    { name },
    { merge: true }
  );

  return name;
}

// Nome exibido publicamente: @username, se existir; senão, o nome.
export async function getPublicDisplayName(userId, fallback = "Usuário") {
  if (!userId) return fallback;

  try {
    const profile = await getPublicProfile(userId);

    if (profile?.username) {
      return `@${profile.username.replace(/^@/, "")}`;
    }

    return profile?.name || fallback;
  } catch (error) {
    console.error("Erro ao buscar nome público:", error);
    return fallback;
  }
}

// ----------------------------------------
// IMAGENS DO PERFIL
// ----------------------------------------

function getCurrentUserOrThrow() {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Nenhum usuário autenticado.");
  }

  return currentUser;
}

function assertValidImage(dataUrl, maxLength) {
  if (
    typeof dataUrl !== "string" ||
    !dataUrl.startsWith("data:image/jpeg;base64,")
  ) {
    throw new Error("Imagem inválida.");
  }

  if (dataUrl.length > maxLength) {
    throw new Error("A imagem ficou grande demais.");
  }
}

// Salvar a foto de perfil (pequena) no perfil público.
export async function updateUserAvatar(dataUrl) {
  const currentUser = getCurrentUserOrThrow();

  assertValidImage(dataUrl, MAX_AVATAR_LENGTH);

  await ensurePublicProfile(currentUser);

  await updateDoc(doc(db, "publicProfiles", currentUser.uid), {
    photoURL: dataUrl
  });
}

// Remover a foto de perfil.
export async function removeUserAvatar() {
  const currentUser = getCurrentUserOrThrow();

  await ensurePublicProfile(currentUser);

  await updateDoc(doc(db, "publicProfiles", currentUser.uid), {
    photoURL: null
  });
}

// Buscar o banner do perfil (guardado à parte, por ser uma imagem maior).
export async function getProfileBanner(userId) {
  const snapshot = await getDoc(doc(db, "profileBanners", userId));

  if (!snapshot.exists()) {
    return null;
  }

  return snapshot.data().image || null;
}

// Salvar o banner do perfil.
export async function updateProfileBanner(dataUrl) {
  const currentUser = getCurrentUserOrThrow();

  assertValidImage(dataUrl, MAX_BANNER_LENGTH);

  await setDoc(doc(db, "profileBanners", currentUser.uid), {
    image: dataUrl,
    updatedAt: serverTimestamp()
  });
}

// Remover o banner do perfil.
export async function removeProfileBanner() {
  const currentUser = getCurrentUserOrThrow();

  await deleteDoc(doc(db, "profileBanners", currentUser.uid));
}

// ----------------------------------------
// SISTEMA DE SEGUIDORES (FOLLOWS)
// ----------------------------------------

export async function followUser(targetUserId) {
  const currentUser = getCurrentUserOrThrow();

  if (!targetUserId || targetUserId === currentUser.uid) {
    throw new Error("Não é possível seguir este usuário.");
  }

  const followId = `${currentUser.uid}_${targetUserId}`;

  await setDoc(doc(db, "follows", followId), {
    followerId: currentUser.uid,
    followingId: targetUserId,
    createdAt: serverTimestamp()
  });
}

export async function unfollowUser(targetUserId) {
  const currentUser = getCurrentUserOrThrow();

  if (!targetUserId) return;

  const followId = `${currentUser.uid}_${targetUserId}`;
  await deleteDoc(doc(db, "follows", followId));
}

export async function isFollowingUser(followerId, targetUserId) {
  if (!followerId || !targetUserId || followerId === targetUserId) {
    return false;
  }

  const followId = `${followerId}_${targetUserId}`;
  const snapshot = await getDoc(doc(db, "follows", followId));
  return snapshot.exists();
}

export async function getFollowCounts(userId) {
  const [followersSnap, followingSnap] = await Promise.all([
    getDocs(query(collection(db, "follows"), where("followingId", "==", userId))),
    getDocs(query(collection(db, "follows"), where("followerId", "==", userId)))
  ]);

  return {
    followers: followersSnap.size,
    following: followingSnap.size
  };
}

async function resolveFollowProfiles(userIds) {
  const uniqueIds = [...new Set(userIds.filter(Boolean))];

  const profiles = await Promise.all(
    uniqueIds.map(async (uid) => {
      try {
        const profile = await getPublicProfile(uid);
        return profile || { id: uid, name: "Membro", username: null, photoURL: null };
      } catch {
        return { id: uid, name: "Membro", username: null, photoURL: null };
      }
    })
  );

  return profiles;
}

export async function getFollowersList(userId) {
  if (!userId) return [];

  const snap = await getDocs(
    query(collection(db, "follows"), where("followingId", "==", userId))
  );

  const followerIds = snap.docs
    .sort((a, b) => (b.data().createdAt?.toMillis?.() || 0) - (a.data().createdAt?.toMillis?.() || 0))
    .map((d) => d.data().followerId);

  return resolveFollowProfiles(followerIds);
}

export async function getFollowingList(userId) {
  if (!userId) return [];

  const snap = await getDocs(
    query(collection(db, "follows"), where("followerId", "==", userId))
  );

  const followingIds = snap.docs
    .sort((a, b) => (b.data().createdAt?.toMillis?.() || 0) - (a.data().createdAt?.toMillis?.() || 0))
    .map((d) => d.data().followingId);

  return resolveFollowProfiles(followingIds);
}

