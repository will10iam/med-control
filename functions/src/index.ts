/**
 * Import function triggers from their respective submodules:
 *
 * import {onCall} from "firebase-functions/v2/https";
 * import {onDocumentWritten} from "firebase-functions/v2/firestore";
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

import * as functions from "firebase-functions";
import * as admin from "firebase-admin";
import axios from "axios";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { defineSecret } from "firebase-functions/params";

admin.initializeApp();

const TELEGRAM_BOT_TOKEN = defineSecret("TELEGRAM_BOT_TOKEN");
const TELEGRAM_CHAT_ID = defineSecret("TELEGRAM_CHAT_ID");

// Start writing functions
// https://firebase.google.com/docs/functions/typescript

// export const helloWorld = onRequest((request, response) => {
//   logger.info("Hello logs!", {structuredData: true});
//   response.send("Hello from Firebase!");
// });

export const enviarNotificacaoTeste = functions.https.onRequest(
	async (req, res) => {
		const db = admin.firestore();

		const tokensSnapshot = await db.collection("tokens").get();
		const tokens = tokensSnapshot.docs.map((doc) => doc.data().token);

		await admin.messaging().sendEachForMulticast({
			tokens,
			notification: {
				title: "Teste funcionando 🔔",
				body: "Notificação funcionando!",
			},
		});

		res.send("Notificação enviada!");
	},
);

export const verificarEstoque = functions.pubsub
	.schedule("every 15 minutes")
	.onRun(async () => {
		const db = admin.firestore();

		const medsSnapshot = await db.collection("medicamentos").get();
		const tokensSnapshot = await db.collection("tokens").get();

		const tokens = tokensSnapshot.docs.map((doc) => doc.data().token);

		if (tokens.length === 0) {
			console.log("Nenhum token encontrado");
			return null;
		}

		for (const doc of medsSnapshot.docs) {
			const med = doc.data();
			const medRef = doc.ref;

			const hoje = new Date().toISOString().split("T")[0];

			const jaNotificouHoje = med.ultimoAviso === hoje;

			if (med.estoqueAtual <= med.alertaMinimo && !jaNotificouHoje) {
				await admin.messaging().sendEachForMulticast({
					tokens,
					notification: {
						title: "Remédio acabando ⚠️",
						body: `${med.nome} está com estoque baixo`,
					},
				});

				await medRef.update({
					ultimoAviso: hoje,
				});

				console.log(`Notificação enviada para ${med.nome}`);
			}
		}

		return null;
	});

export const verificarHorario = functions.pubsub
	.schedule("every 1 minutes")
	.onRun(async () => {
		const db = admin.firestore();

		const medsSnapshot = await db.collection("medicamentos").get();
		const tokensSnapshot = await db.collection("tokens").get();

		const tokens = tokensSnapshot.docs.map((doc) => doc.data().token);

		const agora = new Date();
		const horaAtual = agora.toTimeString().slice(0, 5); // "HH:MM"

		for (const doc of medsSnapshot.docs) {
			const med = doc.data();

			if (!med.horarios || med.horarios.length === 0) continue;

			const temHorarioAgora = med.horarios.includes(horaAtual);

			if (temHorarioAgora) {
				await admin.messaging().sendEachForMulticast({
					tokens,
					notification: {
						title: "Hora do remédio 💊",
						body: `Tomar ${med.nome}`,
					},
				});

				console.log(`Notificação de horário: ${med.nome}`);
			}
		}

		return null;
	});

	async function enviarMensagemTelegram(mensagem: string) {
    const response = await axios.post(
        `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN.value()}/sendMessage`,
        {
            chat_id: TELEGRAM_CHAT_ID.value(),
            text: mensagem,
            parse_mode: "Markdown",
        },
    );

    if (!response.data?.ok) {
        throw new Error("O Telegram não confirmou o envio da mensagem.");
    }
}

export const verificarLembretesTelegram = onSchedule(
    {
        schedule: "every 1 minutes",
        timeZone: "America/Sao_Paulo",
        secrets: [TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID],
    },
    async () => {
        const db = admin.firestore();

        const snapshot = await db
            .collection("doses")
            .where("status", "==", "pendente")
            .get();

        const agora = Date.now();

        let enviados = 0;

        for (const doc of snapshot.docs) {
            const dose = doc.data();

            const previsto = new Date(dose.previstoPara).getTime();

            if (!Number.isFinite(previsto)) {
                console.error(`Data inválida na dose ${doc.id}`);
                continue;
            }

            const diferencaMinutos = (previsto - agora) / 60000;
            const atrasoMinutos = (agora - previsto) / 60000;

            const notificacoes = dose.notificacoes || {};

            // Função auxiliar para enviar e marcar cada aviso
            async function enviarAviso(
                campo: string,
                mensagem: string,
            ) {
                await enviarMensagemTelegram(mensagem);

                await doc.ref.update({
                    [`notificacoes.${campo}`]: true,
                });

                enviados++;

                console.log(
                    `Aviso ${campo} enviado: ${dose.medicamentoNome}`,
                );
            }

            // 1. Lembrete 10 minutos antes
            if (
                diferencaMinutos <= 10 &&
                diferencaMinutos >= 0 &&
                !notificacoes.lembrete10min
            ) {
                try {
                    await enviarAviso(
                        "lembrete10min",
                        `
💊 Hora do seu medicamento!

Daqui a 10 minutos você deverá tomar:

💊 ${dose.medicamentoNome}

🕒 Horário: ${dose.horario}

Após tomar, confirme a dose no aplicativo.

MedControl
                        `.trim(),
                    );
                } catch (error) {
                    console.error("Erro no lembrete antecipado:", error);
                }
            }

            // 2. Aviso no horário da dose
            if (
                diferencaMinutos <= 0 &&
                !notificacoes.horarioDose
            ) {
                try {
                    await enviarAviso(
                        "horarioDose",
                        `
⏰ Está na hora do seu medicamento!

💊 Medicamento: ${dose.medicamentoNome}

🕒 Horário: ${dose.horario}

Não esqueça de confirmar a dose no MedControl após tomar.

MedControl
                        `.trim(),
                    );
                } catch (error) {
                    console.error("Erro no aviso de horário:", error);
                }
            }

            // 3. Primeiro aviso de atraso: +10 minutos
            if (
                atrasoMinutos >= 10 &&
                !notificacoes.atraso10min
            ) {
                try {
                    await enviarAviso(
                        "atraso10min",
                        `
⚠️ Primeiro aviso de atraso!

Você ainda não confirmou sua dose:

💊 ${dose.medicamentoNome}

🕒 Horário previsto: ${dose.horario}

Abra o MedControl e confirme a dose caso já tenha tomado.

MedControl
                        `.trim(),
                    );
                } catch (error) {
                    console.error("Erro no primeiro aviso de atraso:", error);
                }
            }

            // 4. Segundo aviso de atraso: +20 minutos
            if (
                atrasoMinutos >= 20 &&
                !notificacoes.atraso20min
            ) {
                try {
                    await enviarAviso(
                        "atraso20min",
                        `
⚠️ Segundo aviso de atraso!

Sua dose continua pendente:

💊 ${dose.medicamentoNome}

🕒 Horário previsto: ${dose.horario}

Não esqueça de registrar sua dose no MedControl.

MedControl
                        `.trim(),
                    );
                } catch (error) {
                    console.error("Erro no segundo aviso de atraso:", error);
                }
            }

            // 5. Terceiro aviso de atraso: +30 minutos
            if (
                atrasoMinutos >= 30 &&
                !notificacoes.atraso30min
            ) {
                try {
                    await enviarAviso(
                        "atraso30min",
                        `
🚨 Último aviso!

Sua dose ainda não foi confirmada:

💊 ${dose.medicamentoNome}

🕒 Horário previsto: ${dose.horario}

Não esqueça de verificar e registrar sua dose no MedControl.

MedControl
                        `.trim(),
                    );
                } catch (error) {
                    console.error("Erro no terceiro aviso de atraso:", error);
                }
            }
        }

        console.log("Verificação de lembretes concluída:", {
            dosesEncontradas: snapshot.size,
            avisosEnviados: enviados,
        });
    },
);


/* export const verificarLembretesTelegram = onSchedule(
    {
        schedule: "every 1 minutes",
        timeZone: "America/Sao_Paulo",
        secrets: [TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID],
    },
    async () => {
        const db = admin.firestore();

        const snapshot = await db
            .collection("doses")
            .where("status", "==", "pendente")
            .get();

        const agora = Date.now();

        let lembretesEnviados = 0;
        let atrasosEnviados = 0;

        for (const doc of snapshot.docs) {
            const dose = doc.data();

            const previsto = new Date(dose.previstoPara).getTime();

            if (!Number.isFinite(previsto)) {
                console.error(`Data inválida na dose ${doc.id}`);
                continue;
            }

            const diferencaMinutos =
                (previsto - agora) / 60000;

            // Lembrete 10 minutos antes
            if (
                diferencaMinutos >= 0 &&
                diferencaMinutos <= 10 &&
                !dose.notificacoes?.lembrete10min
            ) {
                try {
                    await enviarMensagemTelegram(`
💊 Hora do seu medicamento!

Daqui a 10 minutos você deverá tomar:

💊 ${dose.medicamentoNome}

🕒 Horário: ${dose.horario}

Após tomar, confirme a dose no aplicativo.

MedControl
                    `.trim());

                    await doc.ref.update({
                        "notificacoes.lembrete10min": true,
                    });

                    lembretesEnviados++;

                    console.log(
                        `Lembrete de 10 minutos enviado: ${dose.medicamentoNome}`,
                    );
                } catch (error) {
                    console.error(
                        `Erro no lembrete da dose ${doc.id}:`,
                        error,
                    );
                }
            }

            // Lembrete de atraso após 15 minutos
            const minutosAtraso = (agora - previsto) / 60000;

            if (
                minutosAtraso >= 15 &&
                !dose.notificacoes?.atraso15min
            ) {
                try {
                    await enviarMensagemTelegram(`
⚠️ Você esqueceu seu medicamento!

Você ainda não confirmou a dose de:

💊 ${dose.medicamentoNome}

Já faz mais de 15 minutos do horário previsto.

🕒 Horário previsto: ${dose.horario}

Caso já tenha tomado o medicamento,
abra o MedControl e confirme a dose.

MedControl
                    `.trim());

                    await doc.ref.update({
                        "notificacoes.atraso15min": true,
                    });

                    atrasosEnviados++;

                    console.log(
                        `Aviso de atraso enviado: ${dose.medicamentoNome}`,
                    );
                } catch (error) {
                    console.error(
                        `Erro no aviso de atraso da dose ${doc.id}:`,
                        error,
                    );
                }
            }
        }

        console.log("Verificação de lembretes concluída:", {
            dosesEncontradas: snapshot.size,
            lembretesEnviados,
            atrasosEnviados,
        });
    },
); */
