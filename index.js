const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const URL = require('url').URL;

async function tirarPrintsDoSite(urlBase, limitePaginas = 20) {
    // 1. Cria a pasta para salvar as imagens
    const pastaDestino = './telas_site';
    if (!fs.existsSync(pastaDestino)){
        fs.mkdirSync(pastaDestino);
    }

    console.log(`\n🚀 Iniciando o robô no site: ${urlBase}`);
    
    // 2. Abre o navegador invisível
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    
    // Configura o tamanho da tela (Full HD)
    await page.setViewport({ width: 1920, height: 1080 });

    const urlsVisitadas = new Set();
    const urlsParaVisitar = [urlBase];
    const hostBase = new URL(urlBase).hostname;

    // 3. Loop de navegação
    while (urlsParaVisitar.length > 0 && urlsVisitadas.size < limitePaginas) {
        const urlAtual = urlsParaVisitar.shift(); // Pega a primeira URL da fila

        if (urlsVisitadas.has(urlAtual)) continue;
        
        console.log(`\nAcessando: ${urlAtual}`);
        urlsVisitadas.add(urlAtual);

        try {
            // Entra na página e espera ela carregar
            await page.goto(urlAtual, { waitUntil: 'networkidle2' });
            
            // Cria um nome de arquivo limpo baseado na URL
            let nomeArquivo = urlAtual.replace(/https?:\/\//, '').replace(/[^a-zA-Z0-9]/g, '_');
            if (nomeArquivo.endsWith('_')) nomeArquivo += 'home'; 
            
            const caminhoArquivo = path.join(pastaDestino, `${nomeArquivo}.png`);

            // Tira o print da página inteira!
            await page.screenshot({ 
                path: caminhoArquivo, 
                fullPage: true 
            });
            console.log(`📸 Print salvo: ${nomeArquivo}.png`);

            // 4. Procura novos links internos na página para continuar navegando
            const linksNaPagina = await page.$$eval('a', as => as.map(a => a.href));
            
            for (let link of linksNaPagina) {
                try {
                    const urlObj = new URL(link);
                    // Pega apenas links do mesmo site e ignora âncoras (#)
                    if (urlObj.hostname === hostBase && !link.includes('#')) {
                        const linkLimpo = urlObj.origin + urlObj.pathname;
                        if (!urlsVisitadas.has(linkLimpo) && !urlsParaVisitar.includes(linkLimpo)) {
                            urlsParaVisitar.push(linkLimpo);
                        }
                    }
                } catch (e) {
                    // Ignora links mal formatados
                }
            }
        } catch (erro) {
            console.log(`⚠️ Erro ao acessar ${urlAtual}: ${erro.message}`);
        }
    }

    // 5. Fecha o navegador
    await browser.close();
    console.log(`\n✅ Finalizado! Todos os prints foram salvos na pasta '${pastaDestino}'.`);
}

// ==========================================
// Mude o link aqui e a quantidade máxima de páginas que quer vasculhar
// ==========================================
tirarPrintsDoSite('https://exatascontabilidade.com.br', 25);