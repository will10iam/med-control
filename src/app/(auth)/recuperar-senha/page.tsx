"use client";

import { useState } from "react";
import { enviarEmailRecuperacao } from "@/services/authService";
import Link from "next/link";

export default function RecuperarSenhaPage() {
  const [email, setEmail] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [carregando, setCarregando] = useState(false);

  async function handleRecuperacao(e: React.FormEvent) {
    e.preventDefault();

    setErro("");
    setSucesso("");
    setCarregando(true);

    try {
      await enviarEmailRecuperacao(email);
      setSucesso("Se o e-mail estiver cadastrado, você receberá as instruções para redefinir sua senha.");
    } catch {
      setErro("Não foi possível enviar o e-mail. Verifique o endereço informado.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-100 px-4">
      <div className="w-full max-w-md rounded-xl bg-white p-8 shadow-md">
        <h1 className="mb-2 text-center text-2xl font-bold text-gray-800">
          Recuperar senha
        </h1>

        <p className="mb-8 text-center text-sm text-gray-500">
          Informe seu e-mail para receber as instruções de recuperação.
        </p>

        <form onSubmit={handleRecuperacao} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              E-mail
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
              placeholder="seu@email.com"
            />
          </div>

          {erro && (
            <p className="text-sm text-red-600">{erro}</p>
          )}

          {sucesso && (
            <p className="text-sm text-green-600">{sucesso}</p>
          )}

          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-lg bg-blue-600 py-2 font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {carregando ? "Enviando..." : "Enviar instruções"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-gray-600">
          Lembrou sua senha?{" "}
          <Link
            href="/login"
            className="font-medium text-blue-600 hover:underline"
          >
            Voltar ao login
          </Link>
        </p>
      </div>
    </main>
  );
}