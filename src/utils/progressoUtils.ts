export function calcularProgresso(tomadas: number, previstas: number): number {
	if (previstas <= 0) {
		return 0;
	}

	return Math.min(Math.round((tomadas / previstas) * 100), 100);
}

export function obterEstadoProgresso(progresso: number, previstas: number) {
	if (previstas <= 0) {
		return "sem doses";
	}

	if (progresso >= 100) {
		return "concluido";
	}

	if (progresso >= 50) {
		return "quase";
	}

	return "andamento";
}
