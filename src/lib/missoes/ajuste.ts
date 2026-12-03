/**
 * Ajuste do plano das Missões: revisões na data real das aulas, aulas atrasadas que deslizam
 * para o dia seguinte, e contagem de aulas concluídas. Separado dos predicados puros de
 * `calculos.ts` porque é o trecho mais pesado e muda com mais frequência.
 */
// Caminho relativo (e não `$lib/datas`): o Worker importa calculos.ts que importa datas.
import { formatarData } from '../datas';
import type { AulaDoCatalogo } from './catalogo';
import { blocoFeito, itemFeito, mudancasDoBloco, mudancasDoItem, type Mudancas } from './calculos';
import type { Cargo, DiaMissao, Extras, ItemBloco, Marcas, PlanoMissoes } from './tipos';

/** 'AAAA-MM-DD' + n dias, em data de calendário (meia-noite UTC, sem relógio nem fuso). */
function somarDias(iso: string, n: number): string {
	const [a, m, d] = iso.split('-').map(Number);
	const t = new Date(Date.UTC(a, m - 1, d) + n * 86_400_000);
	const dois = (x: number) => String(x).padStart(2, '0');
	return `${t.getUTCFullYear()}-${dois(t.getUTCMonth() + 1)}-${dois(t.getUTCDate())}`;
}

/** Intervalo do `lab` da revisão (`D+1`, `D+7`, `D+30`) em dias. */
const diasDoLab = (lab: string | undefined): number | undefined => (lab?.startsWith('D+') ? +lab.slice(2) : undefined);

/**
 * Plano com as revisões na data que a repetição espaçada pede e as aulas que ficaram para trás.
 *
 * Sem extras e sem aula atrasada, o plano volta igual. Só a vista muda: os blocos previstos
 * mantêm os índices, as marcações do plano original continuam valendo.
 */
export function planoAjustado(
	plano: PlanoMissoes,
	extras: Extras,
	cargo: Cargo,
	marcas: Marcas,
	hoje: string,
	catalogo?: Map<string, AulaDoCatalogo>
): PlanoMissoes {
	const real = new Map<string, string>();
	for (const [chave, tarefas] of Object.entries(extras)) {
		if (!chave.startsWith(`${cargo}~`)) continue;
		const dia = chave.slice(cargo.length + 1);
		for (const t of tarefas)
			if (t.tipo === 'novo' && (!real.has(t.cid) || dia > real.get(t.cid)!)) real.set(t.cid, dia);
	}
	const previstos = plano.plan.map((d) => d.blocos.length);
	const abertas = new Set<string>();
	const minAberto = new Map<string, number>();
	const fimDe = new Map<string, string>();
	const codDe = new Map<string, string>();
	const aulasNoPlano = new Set<string>();
	const aulaDoTopico = new Map<string, string>();
	const topicosDaAula = new Map<string, { cid: string; cod: string }[]>();
	plano.plan.forEach((dia) =>
		dia.blocos.forEach((b, i) => {
			for (const it of b.itens ?? []) {
				if (b.tipo !== 'novo') continue;
				codDe.set(it.cid, it.cod);
				if (!fimDe.has(it.cid) || dia.data > fimDe.get(it.cid)!) fimDe.set(it.cid, dia.data);
				if (!itemFeito(marcas, cargo, dia, i, it.cid)) {
					abertas.add(it.cid);
					minAberto.set(it.cid, (minAberto.get(it.cid) ?? 0) + (it.min ?? 0));
				}
				if (it.subitens?.length) {
					aulasNoPlano.add(it.cid);
					topicosDaAula.set(it.cid, it.subitens);
					for (const s of it.subitens) aulaDoTopico.set(s.cid, it.cid);
				}
			}
		})
	);
	const concluidas = new Set(real.keys());
	for (const [chave, valor] of Object.entries(marcas)) {
		if (!valor) continue;
		const partes = chave.split('~');
		if (partes.length < 4 || partes[0] !== cargo) continue;
		const d = plano.plan.findIndex((x) => x.data === partes[1]);
		if (d < 0 || +partes[partes.length - 2] < previstos[d]) continue;
		const cid = partes.slice(3).join('~');
		if (!real.has(cid) || partes[1] > real.get(cid)!) real.set(cid, partes[1]);
		concluidas.add(cid);
	}
	const aulaConcluida = (cid: string): boolean => concluidas.has(cid) || (aulasNoPlano.has(cid) && !abertas.has(cid));
	const sintetizadas: ItemBloco[] = [];
	if (catalogo) {
		const grupos = new Map<string, { cid: string; cod: string; min: number }[]>();
		for (const cid of abertas) {
			if ((fimDe.get(cid) ?? '') >= hoje || aulaDoTopico.has(cid)) continue;
			const aula = catalogo.get(codDe.get(cid) ?? '');
			if (!aula || aulasNoPlano.has(aula.id)) continue;
			const g = grupos.get(aula.id) ?? [];
			g.push({ cid, cod: codDe.get(cid)!, min: minAberto.get(cid) ?? 0 });
			grupos.set(aula.id, g);
		}
		for (const [id, topicos] of grupos) {
			const aula = catalogo.get(topicos[0].cod)!;
			topicosDaAula.set(id, topicos);
			for (const t of topicos) aulaDoTopico.set(t.cid, id);
			if (aulaConcluida(id)) continue;
			sintetizadas.push({
				cid: id,
				cod: aula.cod,
				texto: aula.titulo,
				min: topicos.reduce((s, t) => s + t.min, 0),
				subitens: topicos.map(({ cid, cod }) => ({ cid, cod })),
				nota: 'conteúdo que passou em aberto'
			});
		}
	}
	for (const [aula, topicos] of topicosDaAula) {
		const data = real.get(aula);
		if (data) for (const t of topicos) if (!real.has(t.cid)) real.set(t.cid, data);
	}
	const feita = (cid: string): boolean =>
		concluidas.has(cid) || !abertas.has(cid) || (aulaDoTopico.has(cid) && aulaConcluida(aulaDoTopico.get(cid)!));
	const fim = plano.plan[plano.plan.length - 1].data;
	const atrasou = plano.plan.some(
		(d) => d.data < hoje && d.blocos.some((b) => b.tipo === 'novo' && b.itens?.some((it) => it.subitens && !feita(it.cid)))
	);
	const suspendeu = plano.plan.some((d) =>
		d.blocos.some((b) =>
			b.tipo === 'rev' &&
			b.itens?.some(
				(it) => diasDoLab(it.lab) !== undefined && !feita(it.cid) && (fimDe.get(it.cid) ?? '') < hoje
			)
		)
	);
	if (!real.size && !atrasou && !suspendeu && !sintetizadas.length) return plano;
	const chegou = hoje >= plano.plan[0].data && hoje <= fim;
	const aulaNova = new Map<string, ItemBloco>();
	for (const dia of plano.plan)
		for (const b of dia.blocos) {
			if (b.tipo !== 'novo') continue;
			for (const it of b.itens ?? []) if (!aulaNova.has(it.cid)) aulaNova.set(it.cid, it);
		}
	for (const s of sintetizadas) aulaNova.set(s.cid, s);
	const entram = new Map<string, ItemBloco[]>();
	const atrasadas: ItemBloco[] = [];
	const encabeça = new Set<string>();
	const labs = new Map<string, Set<string>>();
	const plan = plano.plan.map((dia) => ({
		...dia,
		blocos: dia.blocos.map((b, i) => {
			if (b.tipo === 'rev' && b.itens) {
				let mudou = false;
				const itens = b.itens.map((it) => {
					const n = diasDoLab(it.lab);
					if (n === undefined) return it;
					if (!feita(it.cid) && (fimDe.get(it.cid) ?? '') < hoje) {
						mudou = true;
						return { ...it, suspensa: true };
					}
					const diaReal = real.get(it.cid);
					if (!diaReal) return it;
					const doPlano = labs.get(it.cid) ?? new Set();
					doPlano.add(it.lab!);
					labs.set(it.cid, doPlano);
					const alvo = somarDias(diaReal, n);
					if (alvo === dia.data) return it;
					mudou = true;
					const fica = alvo <= fim;
					if (fica) {
						const lista = entram.get(alvo) ?? [];
						lista.push({ ...it, nota: `aula feita em ${formatarData(diaReal)}` });
						entram.set(alvo, lista);
					}
					return { ...it, movida: fica ? alvo : null };
				});
				return mudou ? { ...b, itens } : b;
			}
			if (b.tipo === 'novo' && b.itens && dia.data < hoje) {
				let mudou = false;
				const itens = b.itens.map((it) => {
					if (itemFeito(marcas, cargo, dia, i, it.cid)) return it;
					let diaReal = real.get(it.cid);
					const aula = aulaDoTopico.get(it.cid);
					if (!diaReal && aula && aulaConcluida(aula)) diaReal = fimDe.get(aula) ?? dia.data;
					if (diaReal) {
						mudou = true;
						return { ...it, feitaEm: diaReal };
					}
					if (!it.subitens) return it;
					mudou = true;
					if (!encabeça.has(it.cid)) {
						encabeça.add(it.cid);
						atrasadas.push(it);
					}
					return { ...it, movida: chegou ? hoje : null };
				});
				return mudou ? { ...b, itens } : b;
			}
			return b;
		})
	}));
	for (const [cid, diaReal] of real) {
		const it = aulaNova.get(cid);
		if (!it) continue;
		for (const n of [1, 7, 30]) {
			const lab = `D+${n}`;
			if (labs.get(cid)?.has(lab)) continue;
			const alvo = somarDias(diaReal, n);
			if (alvo > fim) continue;
			const lista = entram.get(alvo) ?? [];
			lista.push({ cid, cod: it.cod, texto: it.texto, lab, nota: `aula feita em ${formatarData(diaReal)}` });
			entram.set(alvo, lista);
		}
	}
	const concluidasHoje: ItemBloco[] = [];
	for (const [cid, data] of real) {
		if (data !== hoje) continue;
		const item = aulaNova.get(cid);
		if (!item || (fimDe.get(cid) ?? '') >= hoje) continue;
		concluidasHoje.push({ ...item, feitaEm: data });
	}
	return {
		...plano,
		plan: plan.map((dia) => {
			const novos = entram.get(dia.data);
			let blocos = dia.blocos;
			if (novos?.length) {
				const rev = blocos.findIndex((b) => b.tipo === 'rev');
				blocos =
					rev < 0
						? [
								...blocos,
								{ tipo: 'rev', titulo: 'Revisão remarcada', min: 15, itens: novos, det: 'Aula feita em outro dia; a revisão segue a data real.' }
							]
						: blocos.map((b, i) => (i === rev ? { ...b, itens: [...(b.itens ?? []), ...novos] } : b));
			}
			const atraso = [...atrasadas, ...concluidasHoje, ...sintetizadas];
			if (atraso.length && dia.data === hoje)
				blocos = [
					...blocos,
					{
						tipo: 'novo',
						titulo: 'Aulas atrasadas',
						min: atraso.reduce((s, it) => s + (it.min ?? 0), 0),
						itens: atraso,
						det: 'Aula que passou do dia, ou conteúdo em aberto cuja aula o plano não trouxe; fica até ser feita.',
						atrasado: true
					}
				];
			return blocos === dia.blocos ? dia : { ...dia, blocos };
		})
	};
}

/** Aulas do catálogo concluídas, para o cabeçalho. Recebe o plano BRUTO (o arquivo carregado). */
export function aulasConcluidas(
	plano: PlanoMissoes,
	extras: Extras,
	cargo: Cargo,
	marcas: Marcas,
	catalogo?: Map<string, AulaDoCatalogo>
): { feitas: number; total: number } | null {
	if (!catalogo) return null;
	const ids = new Set([...catalogo.values()].map((a) => a.id));
	const feitas = new Set<string>();
	for (const [chave, tarefas] of Object.entries(extras)) {
		if (!chave.startsWith(`${cargo}~`)) continue;
		for (const t of tarefas) if (t.tipo === 'novo' && ids.has(t.cid)) feitas.add(t.cid);
	}
	const previstos = plano.plan.map((d) => d.blocos.length);
	for (const [chave, valor] of Object.entries(marcas)) {
		if (!valor) continue;
		const partes = chave.split('~');
		if (partes.length < 4 || partes[0] !== cargo) continue;
		const d = plano.plan.findIndex((x) => x.data === partes[1]);
		if (d < 0 || +partes[partes.length - 2] < previstos[d]) continue;
		const cid = partes.slice(3).join('~');
		if (ids.has(cid)) feitas.add(cid);
	}
	const abertas = new Set<string>();
	const noPlano = new Set<string>();
	plano.plan.forEach((dia) =>
		dia.blocos.forEach((b, i) => {
			if (b.tipo !== 'novo') return;
			for (const it of b.itens ?? []) {
				if (!ids.has(it.cid)) continue;
				noPlano.add(it.cid);
				if (!itemFeito(marcas, cargo, dia, i, it.cid)) abertas.add(it.cid);
			}
		})
	);
	for (const id of noPlano) if (!abertas.has(id)) feitas.add(id);
	return { feitas: feitas.size, total: ids.size };
}

/** Marcar o bloco de aulas adiadas: cada aula na chave dela (e o bloco com a última). */
export function mudancasDoBlocoAtrasado(marcas: Marcas, cargo: Cargo, dia: DiaMissao, i: number, feito: boolean): Mudancas {
	if (!feito) return mudancasDoBloco(marcas, cargo, dia, i, false);
	const m: Mudancas = {};
	const simuladas = { ...marcas };
	for (const it of dia.blocos[i].itens ?? []) {
		const um = mudancasDoItem(simuladas, cargo, dia, i, it.cid, true);
		Object.assign(m, um);
		for (const [k, f] of Object.entries(um)) {
			if (f) simuladas[k] = true;
			else delete simuladas[k];
		}
	}
	return m;
}
