
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";

import { User } from "firebase/auth";
import { observarUsuario } from "@/services/authService";

type AuthContextType = {
  usuario: User | null;
  carregando: boolean;
};

const AuthContext = createContext<AuthContextType>({
  usuario: null,
  carregando: true,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [usuario, setUsuario] = useState<User | null>(null);
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    const unsubscribe = observarUsuario((usuarioAtual) => {
      setUsuario(usuarioAtual);
      setCarregando(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ usuario, carregando }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
