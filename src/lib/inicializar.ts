import { carregarErros, semearErros } from '$lib/feed/erros.svelte';
import { inicializarHoje } from '$lib/hoje.svelte';
import { carregarFoco } from '$lib/feed/foco.svelte';
import { carregarInteracoes } from '$lib/feed/interacoes.svelte';
import { carregarMarcas } from '$lib/missoes/marcas.svelte';
import { carregarExtras } from '$lib/missoes/extras.svelte';
import { carregarTema } from '$lib/tema.svelte';
import { armazenamentoAtual, sincronizarAoAbrir } from '$lib/conta/sessao.svelte';
import { aplicar, tomarPendente } from '$lib/feed/pedidoLogin.svelte';

function carregarTudo(arm: Storage | null): void {
	carregarInteracoes(arm);
	carregarErros(arm);
	carregarFoco(arm);
	carregarTema(arm);
	carregarMarcas(arm);
	carregarExtras(arm);
}

export function inicializarApp(): void {
	const arm = armazenamentoAtual();
	carregarTudo(arm);
	semearErros(arm);
	inicializarHoje();

	void sincronizarAoAbrir(() => carregarTudo(armazenamentoAtual())).then(() => {
		const p = tomarPendente();
		if (p) aplicar(p);
	});
}
