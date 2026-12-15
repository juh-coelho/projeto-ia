import {
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "firebase/auth";

import { auth } from "../firebase";

// Cadastrar usuário
export async function registerUser(name, email, password) {
  const userCredential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );

  await updateProfile(userCredential.user, {
    displayName: name
  });

  return userCredential.user;
}

// Fazer login
export async function loginUser(email, password) {
  const userCredential = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  return userCredential.user;
}

// Fazer logout
export async function logoutUser() {
  await signOut(auth);
}

// Acompanhar o estado da autenticação
export function observeAuthState(callback) {
  return onAuthStateChanged(auth, callback);
}