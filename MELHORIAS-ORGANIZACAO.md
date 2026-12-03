# Melhorias de organização do código

Data: 2026-11-30

## Impacto alto — ✅ resolvidos

### 1. Dependência circular `missoes` ↔ `feed`

`missoes/estado.svelte.ts` importa `foco` de `feed/foco.svelte`, enquanto `feed/foco.svelte` importa `Cargo` de `missoes/tipos`, e `feed/pedidoLogin.svelte` importa 5 coisas de `missoes/`. Tipos compartilhados (`Cargo`, `foco`) deviam morar num módulo neutro (`$lib/tipos-comuns.ts` ou `$lib/foco/`).

### 2. `calculos.ts` com 530 linhas fazendo coisa demais

Contém lookup de dia no plano, predicados de conclusão, resumo do plano, replanejamento e contagem de aulas. A lógica de ajuste (`planoAjustado`, `aulasConcluidas`) pode ser separada dos predicados puros de conclusão.

### 3. `inicializar.ts` duplica a lista de stores

`carregarTudo` e `inicializarApp` enumeram as mesmas stores separadamente, com diferenças sutis (`semearErros`, `garantirFoco` só numa). Store esquecida numa das listas = bug silencioso. Um registry ou lista única ordenada resolveria.

## Impacto médio — parcialmente resolvidos

### 4. `carregar.ts` reimplementa o padrão memo-com-retry — ⏭ adiado (retry com revalidação não cabe no `memo` simples)

`feed/conteudo.ts` já tem um helper genérico `memo` com cache de promise e delete on reject. `carregar.ts` repete a mesma lógica — poderia reusar.

### 5. ✅ `hoje.svelte.ts` dispara side-effects no import

O timer e o listener de `visibilitychange` iniciam no nível de módulo, não em mount. Dificulta teste e acopla ordem de import a comportamento. Envolver num `init()` chamado de `inicializarApp` seria mais limpo.

### 6. ✅ Contexto `'repositorio'` sem tipagem

A string `'repositorio'` é repetida em layout e páginas via `setContext`/`getContext` sem helper tipado. Um `getRepositorio()` em `$lib/feed/conteudo.ts` pegaria descompasso em tempo de compilação.

### 7. `feed/pedidoLogin.svelte.ts` é um orquestrador disfarçado — ⏭ adiado (risco alto de circular deps)

Importa de 4 arquivos diferentes de `missoes/` (marcas, extras, questoes-respostas, calculos, tipos). Funciona como orquestrador cross-módulo — deveria morar em `$lib/acoes/` ou na raiz de `$lib/`.

## Impacto menor — parcialmente resolvidos

### 8. Sem barrel exports em `missoes/` e `feed/` — ⏭ adiado (risco de mascarar circular deps)

Nenhum dos dois tem `index.ts`. Páginas fazem 5–7 imports individuais do mesmo módulo (ex.: `painel/+page.svelte` com 7 imports de missoes/feed). Um barrel simplificaria consumidores e reduziria ruído em refatorações internas.

### 9. ✅ `BASE_CONTEUDO` e `fetchJson` no lugar errado

Estão em `feed/conteudo.ts` mas são usados por `missoes/carregar.ts`. São utilitários HTTP genéricos que deveriam ficar em `$lib/http.ts` ou `$lib/conteudo-base.ts`.

### 10. ✅ Tipo `IdEspecialidade` exportado de arquivo reativo

`foco.svelte.ts` exporta `IdEspecialidade`, que é importado por `feed/tipos.ts` e outros. Tipo compartilhado entre módulos não deveria vir de `.svelte.ts` — pertence a um `.ts` puro de tipos.
