const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const URL = require('url').URL;

// ==========================================
// Configuração
// ==========================================
const config = {
    urlBase: 'http://localhost:64544/app',
    limitePaginas: 25,
    // Tempo (ms) após carregar a página antes de tirar o print
    // (dá tempo de animações e conteúdo dinâmico terminarem)
    delayAntesDoPrintMs: 2000,
    login: {
        ativo: true,
        url: 'http://localhost:64544/login',
        email: 'admin@postai.local', // coloque seu e-mail aqui
        senha: 'Admin123!ChangeMe', // coloque sua senha aqui
    },
};

function esperar(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fazerLogin(page, { url, email, senha }) {
    if (!email || !senha) {
        console.log('⚠️ Login ativo, mas e-mail ou senha estão vazios. Pulando autenticação.');
        return false;
    }

    console.log(`\n🔐 Fazendo login em: ${url}`);
    await page.goto(url, { waitUntil: 'networkidle2' });
    await esperar(500);

    const emailSelector = [
        'input[type="email"]',
        'input[name="email"]',
        'input[id*="email" i]',
        'input[placeholder*="mail" i]',
        'input[autocomplete="email"]',
    ].join(', ');

    const senhaSelector = [
        'input[type="password"]',
        'input[name="password"]',
        'input[name="senha"]',
        'input[id*="password" i]',
        'input[id*="senha" i]',
    ].join(', ');

    await page.waitForSelector(emailSelector, { timeout: 10000 });
    await page.waitForSelector(senhaSelector, { timeout: 10000 });

    await page.click(emailSelector, { clickCount: 3 });
    await page.type(emailSelector, email, { delay: 20 });

    await page.click(senhaSelector, { clickCount: 3 });
    await page.type(senhaSelector, senha, { delay: 20 });

    // Tenta submit pelo botão "Entrar" / "Login" ou pelo form
    const clicouBotao = await page.evaluate(() => {
        const botoes = Array.from(document.querySelectorAll('button, input[type="submit"], a[role="button"]'));
        const botao = botoes.find((el) => {
            const texto = (el.innerText || el.value || '').trim().toLowerCase();
            return ['entrar', 'login', 'sign in', 'acessar'].includes(texto);
        });
        if (botao) {
            botao.click();
            return true;
        }
        const form = document.querySelector('form');
        if (form) {
            form.requestSubmit ? form.requestSubmit() : form.submit();
            return true;
        }
        return false;
    });

    if (!clicouBotao) {
        await page.keyboard.press('Enter');
    }

    try {
        await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 15000 });
    } catch (_) {
        // Algumas apps fazem login sem reload completo (SPA)
    }

    await esperar(1000);
    console.log('✅ Login concluído (sessão autenticada para os próximos prints).');
    return true;
}

async function tirarPrintsDoSite({
    urlBase,
    limitePaginas = 20,
    delayAntesDoPrintMs = 2000,
    login = { ativo: false },
} = {}) {
    const pastaDestino = './telas_site';
    if (!fs.existsSync(pastaDestino)) {
        fs.mkdirSync(pastaDestino);
    }

    console.log(`\n🚀 Iniciando o robô no site: ${urlBase}`);

    const browser = await puppeteer.launch({ headless: true });
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    if (login.ativo) {
        await fazerLogin(page, login);
    }

    const urlsVisitadas = new Set();
    const urlsParaVisitar = [urlBase];
    const hostBase = new URL(urlBase).hostname;

    while (urlsParaVisitar.length > 0 && urlsVisitadas.size < limitePaginas) {
        const urlAtual = urlsParaVisitar.shift();

        if (urlsVisitadas.has(urlAtual)) continue;

        console.log(`\nAcessando: ${urlAtual}`);
        urlsVisitadas.add(urlAtual);

        try {
            await page.goto(urlAtual, { waitUntil: 'networkidle2' });

            // Espera a seção carregar e as animações terminarem
            console.log(`⏳ Aguardando ${delayAntesDoPrintMs}ms antes do print...`);
            await esperar(delayAntesDoPrintMs);

            let nomeArquivo = urlAtual.replace(/https?:\/\//, '').replace(/[^a-zA-Z0-9]/g, '_');
            if (nomeArquivo.endsWith('_')) nomeArquivo += 'home';

            const caminhoArquivo = path.join(pastaDestino, `${nomeArquivo}.png`);

            await page.screenshot({
                path: caminhoArquivo,
                fullPage: true,
            });
            console.log(`📸 Print salvo: ${nomeArquivo}.png`);

            const linksNaPagina = await page.$$eval('a', (as) => as.map((a) => a.href));

            for (let link of linksNaPagina) {
                try {
                    const urlObj = new URL(link);
                    if (urlObj.hostname === hostBase && !link.includes('#')) {
                        const linkLimpo = urlObj.origin + urlObj.pathname;
                        if (!urlsVisitadas.has(linkLimpo) && !urlsParaVisitar.includes(linkLimpo)) {
                            urlsParaVisitar.push(linkLimpo);
                        }
                    }
                } catch (_) {
                    // Ignora links mal formatados
                }
            }
        } catch (erro) {
            console.log(`⚠️ Erro ao acessar ${urlAtual}: ${erro.message}`);
        }
    }

    await browser.close();
    console.log(`\n✅ Finalizado! Todos os prints foram salvos na pasta '${pastaDestino}'.`);
}

tirarPrintsDoSite(config);
