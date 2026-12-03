/**
 * Contas do plano das Missões, puras (o dia e as marcações vêm por parâmetro). As mesmas regras
 * da página das Missões: o dia de hoje, a chave da marcação e o que conta como dia cumprido.
 */
import type { Bloco, Cargo, DiaMissao, ItemBloco, Marcas, PlanoMissoes, TipoBloco } from './tipos';

export type FaseMissoes = 'antes' | 'durante' | 'depois';

export const chaveBloco = (cargo: Cargo, data: string, indice: number): string => `${cargo}~${data}~${indice}`;

/** O dia de hoje no plano: antes do primeiro, durante (com o dia) ou depois do último. */
export function diaDeHoje(plano: PlanoMissoes, hoje: string): { fase: FaseMissoes; dia: DiaMissao | null } {
	const { plan } = plano;
	if (!plan.length || hoje < plan[0].data) return { fase: 'antes', dia: null };
	if (hoje > plan[plan.length - 1].data) return { fase: 'depois', dia: null };
	return { fase: 'durante', dia: plan.find((d) => d.data === hoje) ?? null };
}

export const blocoFeito = (marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number): boolean =>
	!!marcas[chaveBloco(cargo, dia.data, i)];

/** Dia cumprido: todos os blocos marcados (a regra da régua da página). */
export const diaCumprido = (marcas: Marcas, cargo: Cargo, dia: DiaMissao): boolean =>
	dia.blocos.every((b, i) => soPonteiros(b) || blocoCumprido(marcas, cargo, dia, i, b));

export interface ResumoMissoes {
	dias: number;
	blocos: number;
	blocosFeitos: number;
	/** Minutos de todos os blocos e dos blocos marcados. */
	minutos: number;
	minutosFeitos: number;
}

export function resumo(plano: PlanoMissoes, marcas: Marcas, cargo: Cargo): ResumoMissoes {
	const r: ResumoMissoes = { dias: plano.plan.length, blocos: 0, blocosFeitos: 0, minutos: 0, minutosFeitos: 0 };
	for (const dia of plano.plan) {
		dia.blocos.forEach((b, i) => {
			if (soPonteiros(b)) return;
			r.blocos++;
			r.minutos += b.min;
			if (blocoCumprido(marcas, cargo, dia, i, b)) {
				r.blocosFeitos++;
				r.minutosFeitos += b.min;
			}
		});
	}
	return r;
}

/** Blocos do dia: quantos há e quantos estão marcados. */
export function progressoDoDia(marcas: Marcas, cargo: Cargo, dia: DiaMissao): { feitos: number; total: number } {
	let feitos = 0;
	let total = 0;
	dia.blocos.forEach((b, i) => {
		if (soPonteiros(b)) return;
		total++;
		if (blocoCumprido(marcas, cargo, dia, i, b)) feitos++;
	});
	return { feitos, total };
}

/** Bloco que só tem ponteiros (revisão movida ou suspensa): nada a fazer neste dia. */
export const soPonteiros = (b: Bloco): boolean =>
	!!b.itens?.length && b.itens.every((it) => it.movida !== undefined || it.suspensa === true);

/** Item de estudo cumprido: marcado no dia, ou aula feita em outro dia (`feitaEm`). */
export const itemCumprido = (marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number, it: ItemBloco): boolean =>
	it.feitaEm !== undefined || itemFeito(marcas, cargo, dia, i, it.cid);

/** Bloco cumprido para as contas: marcado, ou com todos os subitens visíveis cumpridos (o
 *  estudo novo e também a revisão marcada item a item, como a movida vinda de um ponteiro). */
export const blocoCumprido = (marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number, b: Bloco): boolean =>
	blocoFeito(marcas, cargo, dia, i) ||
	(!!b.itens?.length &&
		b.itens.some((it) => it.movida === undefined && it.suspensa !== true) &&
		b.itens.every((it) => it.movida !== undefined || it.suspensa === true || itemCumprido(marcas, cargo, dia, i, it)));

/** Discursiva do plano na lista de todas (blocos `disc`), na ordem dos dias. */
export interface DiscursivaDoPlano {
	dia: DiaMissao;
	/** Índice do bloco no dia, o mesmo da chave da marcação. */
	indice: number;
	bloco: Bloco;
}

export function discursivasDoPlano(plano: PlanoMissoes): DiscursivaDoPlano[] {
	const lista: DiscursivaDoPlano[] = [];
	for (const dia of plano.plan)
		dia.blocos.forEach((bloco, indice) => {
			if (bloco.tipo === 'disc') lista.push({ dia, indice, bloco });
		});
	return lista;
}

/**
 * Subitem de um bloco com mais de um, marcado à parte: `<cargo>~<data>~<bloco>~<cid>`, na mesma chave
 * `missoes-cgu-2026`. A página das Missões só lê a chave do bloco e mantém as outras como estão.
 */
export const chaveItem = (cargo: Cargo, data: string, indice: number, cid: string): string =>
	`${chaveBloco(cargo, data, indice)}~${cid}`;

/** Bloco marcado vale para todos os subitens dele. */
export const itemFeito = (marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number, cid: string): boolean =>
	blocoFeito(marcas, cargo, dia, i) || !!marcas[chaveItem(cargo, dia.data, i, cid)];

/** O que gravar (`true`) e apagar (`false`) para marcar ou desmarcar uma marcação. */
export type Mudancas = Record<string, boolean>;

/** Bloco: desmarcar apaga também os subitens dele, para que não voltem marcados um a um. */
export function mudancasDoBloco(marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number, feito: boolean): Mudancas {
	const m: Mudancas = { [chaveBloco(cargo, dia.data, i)]: feito };
	if (!feito) for (const it of dia.blocos[i].itens ?? []) {
		if (it.feitaEm !== undefined) continue;
		const k = chaveItem(cargo, dia.data, i, it.cid);
		if (marcas[k]) m[k] = false;
	}
	return m;
}

/**
 * Subitem: com o último marcado, o bloco se marca (é a chave que a página e as contas leem).
 * Desmarcar um subitem de bloco marcado desmarca o bloco e mantém os outros subitens marcados.
 */
export function mudancasDoItem(marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number, cid: string, feito: boolean): Mudancas {
	const itens = dia.blocos[i].itens ?? [];
	const bloco = chaveBloco(cargo, dia.data, i);
	const m: Mudancas = { [chaveItem(cargo, dia.data, i, cid)]: feito };
	if (feito) {
		if (itens.every((it) => it.cid === cid || itemCumprido(marcas, cargo, dia, i, it))) m[bloco] = true;
	} else if (marcas[bloco]) {
		m[bloco] = false;
		for (const it of itens) if (it.cid !== cid) m[chaveItem(cargo, dia.data, i, it.cid)] = true;
	}
	return m;
}

/** Onde a aula aparece no plano (item-aula pelo `cid`), na ordem dos dias. */
export interface OcorrenciaDaAula {
	dia: DiaMissao;
	/** Índice do bloco no dia, o mesmo da chave da marcação. */
	bloco: number;
	tipo: TipoBloco;
	item: ItemBloco;
}

export function ocorrenciasDaAula(plano: PlanoMissoes, cid: string): OcorrenciaDaAula[] {
	const lista: OcorrenciaDaAula[] = [];
	for (const dia of plano.plan)
		dia.blocos.forEach((bloco, i) => {
			for (const item of bloco.itens ?? [])
				if (item.cid === cid) lista.push({ dia, bloco: i, tipo: bloco.tipo, item });
		});
	return lista;
}

/**
 * Aula nova feita fora da missão do dia: conclui a aula onde o plano a traz como estudo novo.
 * As revisões não se marcam aqui: com a extra gravada, `planoAjustado` as leva para a data real.
 * Aula já concluída em outro dia não gera marcação.
 */
export function mudancasDaAulaNova(marcas: Marcas, cargo: Cargo, plano: PlanoMissoes, cid: string): Mudancas {
	const m: Mudancas = {};
	const simuladas = { ...marcas };
	for (const o of ocorrenciasDaAula(plano, cid)) {
		if (o.tipo !== 'novo' || itemFeito(simuladas, cargo, o.dia, o.bloco, cid)) continue;
		const um = mudancasDoItem(simuladas, cargo, o.dia, o.bloco, cid, true);
		Object.assign(m, um);
		for (const [k, feito] of Object.entries(um)) {
			if (feito) simuladas[k] = true;
			else delete simuladas[k];
		}
	}
	return m;
}

/** Onde a revisão movida deste ponteiro está marcável: o dia de destino (`it.movida`) e o
 * índice do bloco de revisação que a recebeu. `null` quando o dia não existe no plano. */
export function alvoDaMovida(
	plano: PlanoMissoes,
	it: ItemBloco
): { dia: DiaMissao; bloco: number } | null {
	if (it.movida === undefined || it.movida === null) return null;
	const dia = plano.plan.find((d) => d.data === it.movida);
	if (!dia) return null;
	const bloco = dia.blocos.findIndex((b) => b.itens?.some((x) => x.cid === it.cid && x.nota));
	return bloco < 0 ? null : { dia, bloco };
}

export { planoAjustado, aulasConcluidas, mudancasDoBlocoAtrasado } from './ajuste';
