/* import { NextResponse } from "next/server";
import {
	buscarDosesParaLembrete,
	buscarDosesAtrasadas,
	marcarLembrete10MinEnviado,
	marcarLembreteAtrasoEnviado,
} from "@/services/doseService";

import {
	enviarLembreteDose,
	enviarLembreteAtraso,
} from "@/server/telegram/telegramService";
 import { marcarLembreteEnviado } from "@/services/doseService";

export async function GET() {
	try {
		const doses = await buscarDosesParaLembrete();

		let enviados = 0;

		for (const dose of doses) {
			try {
				await enviarLembreteDose(dose.medicamentoNome, dose.horario);

				await marcarLembrete10MinEnviado(dose.id!);

				enviados++;
			} catch (erro) {
				console.error(`Erro ao enviar lembrete da dose ${dose.id}`, erro);
			}
		}

		const dosesAtrasadas = await buscarDosesAtrasadas();

		let atrasosEnviados = 0;

		for (const dose of dosesAtrasadas) {
			try {
				await enviarLembreteAtraso(dose.medicamentoNome, dose.horario);

				await marcarLembreteAtrasoEnviado(dose.id!);

				atrasosEnviados++;
			} catch (erro) {
				console.error(
					`Erro ao enviar aviso de atraso da dose ${dose.id}`,
					erro,
				);
			}
		}

		return NextResponse.json({
			success: true,

			totalLembretes: doses.length,
			lembretesEnviados: enviados,

			totalAtrasadas: dosesAtrasadas.length,
			atrasosEnviados,
		});
	} catch (error) {
		console.error(error);

		return NextResponse.json(
			{
				success: false,
				error: "Erro ao processar lembretes.",
			},
			{ status: 500 },
		);
	}
}
 */


import { NextResponse } from "next/server";

import {
	buscarDosesPendentes,
	marcarNotificacaoDose,
} from "@/services/doseService";

import type { CampoNotificacaoDose } from "@/services/doseService";

import {
	enviarLembreteDose,
	enviarLembreteHorarioDose,
	enviarLembreteAtraso,
} from "@/server/telegram/telegramService";

export async function GET() {
	try {
		const doses = await buscarDosesPendentes();
		let enviados = 0;
		let erros = 0;

		for (const dose of doses) {
			if (!dose.id) continue;

			const previsto = new Date(dose.previstoPara).getTime();

			if (!Number.isFinite(previsto)) continue;

			const agora = Date.now();
			const diferencaMinutos = (previsto - agora) / 60000;
			const atrasoMinutos = (agora - previsto) / 60000;

			const notificacoes = dose.notificacoes || {
				lembrete10min: false,
				horarioDose: false,
				atraso10min: false,
				atraso20min: false,
				atraso30min: false,
			};

			const enviar = async (
				campo: CampoNotificacaoDose,
				mensagem: () => Promise<void>,
			) => {
				try {
					await mensagem();
					await marcarNotificacaoDose(dose.id!, campo);
					enviados++;
				} catch (erro) {
					erros++;
					console.error(
						`Erro ao enviar ${campo} da dose ${dose.id}:`,
						erro,
					);
				}
			};

			// 1. Dez minutos antes
			if (
				diferencaMinutos >= 0 &&
				diferencaMinutos <= 10 &&
				!notificacoes.lembrete10min
			) {
				await enviar("lembrete10min", () =>
					enviarLembreteDose(dose.medicamentoNome, dose.horario),
				);
			}

			// 2. No horário previsto
			if (
				diferencaMinutos <= 0 &&
				!notificacoes.horarioDose
			) {
				await enviar("horarioDose", () =>
					enviarLembreteHorarioDose(
						dose.medicamentoNome,
						dose.horario,
					),
				);
			}

			// 3. Dez minutos de atraso
			if (
				atrasoMinutos >= 10 &&
				!notificacoes.atraso10min
			) {
				await enviar("atraso10min", () =>
					enviarLembreteAtraso(
						dose.medicamentoNome,
						dose.horario,
						10,
					),
				);
			}

			// 4. Vinte minutos de atraso
			if (
				atrasoMinutos >= 20 &&
				!notificacoes.atraso20min
			) {
				await enviar("atraso20min", () =>
					enviarLembreteAtraso(
						dose.medicamentoNome,
						dose.horario,
						20,
					),
				);
			}

			// 5. Trinta minutos de atraso
			if (
				atrasoMinutos >= 30 &&
				!notificacoes.atraso30min
			) {
				await enviar("atraso30min", () =>
					enviarLembreteAtraso(
						dose.medicamentoNome,
						dose.horario,
						30,
					),
				);
			}
		}

		return NextResponse.json({
			success: true,
			dosesEncontradas: doses.length,
			avisosEnviados: enviados,
			erros,
		});
	} catch (error) {
		console.error("Erro ao processar lembretes:", error);

		return NextResponse.json(
			{
				success: false,
				error: "Erro ao processar lembretes.",
			},
			{ status: 500 },
		);
	}
}
