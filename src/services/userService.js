
import {
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from "firebase/firestore";

import { db } from "../firebase";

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
