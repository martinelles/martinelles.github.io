export const BASE_CONTEUDO = '/conteudo/';

export type Buscar = (url: string) => Promise<unknown>;

export async function fetchJson(url: string): Promise<unknown> {
	const resposta = await fetch(url);
	if (!resposta.ok) throw new Error(`HTTP ${resposta.status} em ${url}`);
	return resposta.json();
}
