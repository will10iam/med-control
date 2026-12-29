
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  User,
} from "firebase/auth";

import { auth } from "@/lib/firebase";

// Cadastro de usuário
export async function cadastrarUsuario(
  nome: string,
  email: string,
  senha: string,
) {
  const credencial = await createUserWithEmailAndPassword(
    auth,
    email,
    senha,
  );

  await updateProfile(credencial.user, {
    displayName: nome,
  });

  return credencial.user;
}

// Login
export async function entrarUsuario(
  email: string,
  senha: string,
) {
  const credencial = await signInWithEmailAndPassword(
    auth,
    email,
    senha,
  );

  return credencial.user;
}

// Logout
export async function sairUsuario() {
  await signOut(auth);
}

// Recuperação de senha
export async function enviarEmailRecuperacao(email: string) {
  await sendPasswordResetEmail(auth, email);
}

// Monitorar usuário autenticado
export function observarUsuario(
  callback: (usuario: User | null) => void,
) {
  return onAuthStateChanged(auth, callback);
}
