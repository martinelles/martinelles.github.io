import { hojeLocal } from '$lib/datas';

let valor = $state(hojeLocal());
let timer: ReturnType<typeof setTimeout> | undefined;
let iniciado = false;

function agendar(): void {
	clearTimeout(timer);
	const agora = new Date();
	const amanha = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
	const ms = amanha.getTime() - agora.getTime() + 500;
	timer = setTimeout(atualizar, ms);
}

function atualizar(): void {
	valor = hojeLocal();
	agendar();
}

export function inicializarHoje(): void {
	if (iniciado || typeof document === 'undefined') return;
	iniciado = true;
	agendar();
	document.addEventListener('visibilitychange', () => {
		if (!document.hidden) atualizar();
	});
}

export const hoje = {
	get valor() { return valor; }
};
