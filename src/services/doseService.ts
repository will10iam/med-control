import {
	addDoc,
	collection,
	doc,
	getDocs,
	query,
	updateDoc,
	where,
	orderBy,
	limit,
	onSnapshot,
} from "firebase/firestore";

import { db } from "@/lib/firebase";

import { Dose, OrigemConfirmacao } from "@/types/Dose";
import { Medicamento } from "@/types/Medicamento";

import { formatarDataLocal } from "@/utils/dateUtils";

export async function addDose(data: Dose) {
	try {
		const docRef = await addDoc(collection(db, "doses"), data);

		return docRef.id;
	} catch (error) {
		console.error(error);
	}
}

export async function getDosesByMedicamento(medicamentoId: string) {
	const q = query(
		collection(db, "doses"),
		where("medicamentoId", "==", medicamentoId),
	);

	const snapshot = await getDocs(q);

	return snapshot.docs.map((doc) => ({
		id: doc.id,
		...doc.data(),
	})) as Dose[];
}

export async function confirmarDose(
	id: string,
	origem: OrigemConfirmacao = "app",
) {
	await updateDoc(doc(db, "doses", id), {
		status: "confirmada",
		confirmadoEm: new Date().toISOString(),
		origemConfirmacao: origem,
	});
}

export async function criarPrimeiraDose(
	medicamentoId: string,
	medicamento: Medicamento,
) {
	if (!medicamento.horarios?.length) return;

	const [ano, mes, dia] = medicamento.dataInicio.split("-").map(Number);

	const inicio = new Date(ano, mes - 1, dia);

	const primeiraHora = medicamento.horarios[0];

	const [hora, minuto] = primeiraHora.split(":").map(Number);

	const previsto = new Date(
		inicio.getFullYear(),
		inicio.getMonth(),
		inicio.getDate(),
		hora,
		minuto,
	);

	const dose: Dose = {
		medicamentoId,
		medicamentoNome: medicamento.nome,

		data: formatarDataLocal(previsto),

		horario: primeiraHora,

		previstoPara: previsto.toISOString(),

		status: "pendente",

		notificacoes: {
			lembrete10min: false,
    horarioDose: false,
    atraso10min: false,
    atraso20min: false,
    atraso30min: false,
		},

		createdAt: new Date().toISOString(),
	};

	await addDose(dose);
}

export async function confirmarDoseDoMedicamento(
	medicamentoId: string,
	origem: OrigemConfirmacao = "app",
): Promise<Dose | null> {
	const q = query(
		collection(db, "doses"),
		where("medicamentoId", "==", medicamentoId),
		where("status", "==", "pendente"),
		orderBy("previstoPara"),
		limit(1),
	);

	const snapshot = await getDocs(q);

	if (snapshot.empty) {
		return null;
	}

	const doseDoc = snapshot.docs[0];

	const dose = doseDoc.data() as Dose;

	await confirmarDose(doseDoc.id, origem);

	return dose;
}

export async function criarProximaDose(dose: Dose) {
	const proximaData = new Date(dose.previstoPara);

	proximaData.setDate(proximaData.getDate() + 1);

	await addDoc(collection(db, "doses"), {
		medicamentoId: dose.medicamentoId,
		medicamentoNome: dose.medicamentoNome,

		data: formatarDataLocal(proximaData),

		horario: dose.horario,

		previstoPara: proximaData.toISOString(),

		status: "pendente",

		notificacoes: {
			lembrete10min: false,
    horarioDose: false,
    atraso10min: false,
    atraso20min: false,
    atraso30min: false,
		},

		createdAt: new Date().toISOString(),
	});
}

export async function buscarDosesParaLembrete() {
	const q = query(collection(db, "doses"), where("status", "==", "pendente"));

	const snapshot = await getDocs(q);

	const agora = new Date();

	const doses = snapshot.docs
		.map(
			(doc) =>
				({
					id: doc.id,
					...doc.data(),
				}) as Dose,
		)
		.filter((dose) => {
			if (dose.notificacoes?.lembrete10min) {
				return false;
			}

			const previsto = new Date(dose.previstoPara);

			const diferenca = (previsto.getTime() - agora.getTime()) / 60000;

			return diferenca <= 10 && diferenca >= 0;
		});

	return doses;
}

export async function marcarLembreteEnviado(id: string) {
	await updateDoc(doc(db, "doses", id), {
		lembreteEnviado: true,
	});
}

export async function marcarLembrete10MinEnviado(id: string) {
	await updateDoc(doc(db, "doses", id), {
		"notificacoes.lembrete10min": true,
	});
}

export async function buscarDosesAtrasadas() {
	const q = query(collection(db, "doses"), where("status", "==", "pendente"));

	const snapshot = await getDocs(q);

	const agora = new Date();

	const doses = snapshot.docs
		.map(
			(doc) =>
				({
					id: doc.id,
					...doc.data(),
				}) as Dose,
		)
		.filter((dose) => {
			if (dose.notificacoes?.atraso15min) {
				return false;
			}

			const previsto = new Date(dose.previstoPara);

			const diferenca = (agora.getTime() - previsto.getTime()) / 60000;

			return diferenca >= 15;
		});

	return doses;
}

export async function marcarLembreteAtrasoEnviado(id: string) {
	await updateDoc(doc(db, "doses", id), {
		"notificacoes.atraso15min": true,
	});
}

export async function buscarProximaDose() {
	const q = query(
		collection(db, "doses"),
		where("status", "==", "pendente"),
		orderBy("previstoPara"),
		limit(1),
	);

	const snapshot = await getDocs(q);

	if (snapshot.empty) {
		return null;
	}

	return {
		id: snapshot.docs[0].id,
		...snapshot.docs[0].data(),
	} as Dose;
}

export async function buscarResumoHoje() {
	const hoje = formatarDataLocal(new Date());

	const q = query(collection(db, "doses"), where("data", "==", hoje));

	const snapshot = await getDocs(q);

	const doses = snapshot.docs.map((doc) => ({
		id: doc.id,
		...doc.data(),
	})) as Dose[];

	let tomadas = 0;
	let pendentes = 0;

	for (const dose of doses) {
		if (dose.status === "confirmada") tomadas++;
		else if (dose.status === "pendente") pendentes++;
	}

	return {
		previstas: doses.length,
		tomadas,
		pendentes,
	};
}

export function subscribeResumoHoje(
	callback: (resumo: {
		previstas: number;
		tomadas: number;
		pendentes: number;
	}) => void,
) {
	const hoje = formatarDataLocal(new Date());

	const q = query(collection(db, "doses"), where("data", "==", hoje));

	return onSnapshot(q, (snapshot) => {
		const doses = snapshot.docs.map((doc) => ({
			id: doc.id,
			...doc.data(),
		})) as Dose[];

		const previstas = doses.length;

		const tomadas = doses.filter((dose) => dose.status === "confirmada").length;

		const pendentes = doses.filter((dose) => dose.status === "pendente").length;

		callback({
			previstas,
			tomadas,
			pendentes,
		});
	});
}

export type CampoNotificacaoDose =
    | "lembrete10min"
    | "horarioDose"
    | "atraso10min"
    | "atraso20min"
    | "atraso30min";

export async function buscarDosesPendentes() {
    const q = query(
        collection(db, "doses"),
        where("status", "==", "pendente"),
    );

    const snapshot = await getDocs(q);

    return snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
    })) as Dose[];
}

export async function marcarNotificacaoDose(
    id: string,
    campo: CampoNotificacaoDose,
) {
    await updateDoc(doc(db, "doses", id), {
        [`notificacoes.${campo}`]: true,
    });
}
