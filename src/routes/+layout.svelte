<script lang="ts">
	import '../app.css';
	import { type Snippet } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { page, updated } from '$app/state';
	import BarraAbas, { type Aba } from '$lib/componentes/feed/BarraAbas.svelte';
	import PopupEntrar from '$lib/componentes/feed/PopupEntrar.svelte';
	import { criarRepositorio, definirRepositorio } from '$lib/feed/conteudo';
	import { interacoes } from '$lib/feed/interacoes.svelte';
	import { conta } from '$lib/conta/sessao.svelte';
	import { inicializarApp } from '$lib/inicializar';

	let { children }: { children: Snippet } = $props();

	inicializarApp();

	const dentroDeIframe = typeof window !== 'undefined' && window !== window.parent;

	// Saiu versão nova (deploy) com o app aberto: a próxima navegação carrega a página inteira, para
	// não seguir com o código antigo (que, por exemplo, abria as Missões numa aba sem o menu).
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});

	// Um repositório por aba: feed, salvos e painel dividem o cache de índice e lotes
	// (as páginas leem com getContext('repositorio')).
	definirRepositorio(criarRepositorio());

	const aba = $derived.by((): Aba => {
		const caminho = page.url.pathname;
		if (caminho.startsWith('/salvos')) return 'salvos';
		if (caminho.startsWith('/erros')) return 'erros';
		if (
			caminho.startsWith('/painel') ||
			caminho.startsWith('/entrar') ||
			caminho.startsWith('/ferramenta') ||
			caminho.startsWith('/discursivas') ||
			caminho.startsWith('/artefato')
		)
			return 'painel';
		return 'feed';
	});

	// Borda "armazenamento indisponível": avisa uma vez; fechado, não volta nesta aba.
	let avisoFechado = $state(false);
</script>

{#if !interacoes.persistindo && !avisoFechado}
	<div class="aviso" role="status">
		<p>Seu progresso não está sendo salvo neste navegador.</p>
		<button type="button" onclick={() => (avisoFechado = true)}>Entendi</button>
	</div>
{/if}

{#if conta.sincronizando}
	<div class="sincronizando" role="status" aria-label="Sincronizando progresso">
		<div class="barra"></div>
	</div>
{/if}

<!-- Páginas de artefato ocupam a tela toda acima das abas: o iframe tem a própria coluna. -->
<main class="app" class:tela-cheia={page.url.pathname.startsWith('/artefato/')} class:sem-abas={dentroDeIframe}>{@render children()}</main>

{#if !dentroDeIframe}
	<BarraAbas atual={aba} />
	<PopupEntrar />
{/if}

<style>
	.app {
		max-width: 960px;
		margin: 0 auto;
		padding: var(--espaco);
		/* A barra de abas é fixa: o fim da página não pode ficar embaixo dela. */
		padding-bottom: calc(var(--espaco) + var(--altura-abas) + env(safe-area-inset-bottom));
		min-height: 100dvh;
	}

	.app.tela-cheia {
		max-width: none;
		padding: 0;
		min-height: 0;
	}

	.app.sem-abas {
		padding-bottom: var(--espaco);
	}


	.aviso {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 0 12px;
		padding: 0 var(--espaco);
		background: var(--cor-aviso-fundo);
		color: var(--cor-aviso);
		font-size: 0.875rem;
		text-align: center;
	}

	.aviso p {
		margin: 0;
		padding: 8px 0;
	}

	.aviso button {
		min-height: 44px;
		padding: 0 12px;
		border: 0;
		background: none;
		color: inherit;
		font-weight: 700;
		text-decoration: underline;
		cursor: pointer;
	}

	.sincronizando {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		height: 3px;
		z-index: 9999;
		overflow: hidden;
	}

	.barra {
		height: 100%;
		background: var(--cor-primaria);
		animation: progresso 1.2s ease-in-out infinite;
	}

	@keyframes progresso {
		0% { transform: translateX(-100%); width: 40%; }
		50% { transform: translateX(60%); width: 40%; }
		100% { transform: translateX(200%); width: 40%; }
	}
</style>
