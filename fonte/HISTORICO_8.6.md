# Mosaico Studio 8.6 — Sentinel

Execute `fonte/Mosaico_Studio_8.6_Windows_x64.exe` no Windows 64 bits, depois de fechar a versão anterior.

- Sentinel é executado automaticamente antes da exportação de arquivos textuais, não antes de autorizar a tradução. O fluxo de PDF, imagens e leitor não foi alterado.
- Detecta unidades ausentes, respostas com caracteres de controle ou marcadores técnicos divergentes e indícios de texto ainda no idioma original. Não é um avaliador semântico.
- Protege siglas comuns (HP, NPC, API, etc.) no planejamento, sem bloquear frases inteiras em maiúsculas. O cadastro de termos protegidos continua disponível.
- Faz uma nova tentativa sem consultar a memória do cliente, com o motor local primeiro e serviços online como alternativa quando o modo selecionado permite. Até 256 unidades suspeitas ou inválidas por auditoria; outras ficam sinalizadas. O motor existente continua gerenciando pendências de respostas ausentes.
- Resultados inválidos não são exportados como traduções; o original é preservado na exportação parcial. Suspeitas linguísticas podem ser exportadas, com alerta.
- Abra **Detalhes** ou **Relatório** para ver a contagem e os motivos. **Revisar pendências** permite tentar novamente as suspeitas de um arquivo concluído mantendo as demais unidades. O relatório conta unidades únicas, não mede precisão.
- Não há verificação semântica por LLM, padronização contextual de nomes, nem revisão gramatical completa nesta versão. Siglas incomuns podem precisar ser cadastradas. O filtro de idioma é heurístico e pode sinalizar nomes próprios ou deixar erros passar.
- Testes: 55 casos Node aprovados, teste TXT estrutural adicional com fixture neutra, navegador com tradução e worker simulados para o fluxo Sentinel. Os formatos de texto mantêm suas validações de reconstrução anteriores. Não foi executado diretamente no Windows.

---

# Mosaico Studio 8.5 — Controle individual da fila

Execute `fonte/Mosaico_Studio_8.5_Windows_x64.exe` no Windows 64 bits, após fechar a versão anterior.

- **Pausar**: disponível em arquivos na fila, em tradução ou em recuperação. O trabalho ativo termina a etapa já enviada ao motor e então salva seu checkpoint. Isso pode levar o tempo de um lote, OCR ou exportação já iniciados; não interrompe processos compartilhados.
- **Retomar tradução**: reinicia apenas o arquivo pausado, com os parâmetros originais e os trechos salvos. O início geral não retoma arquivos pausados.
- **Excluir**: pede confirmação e retira apenas aquele arquivo, seu resultado e o progresso da fila. Não apaga o arquivo original, resultados já baixados ou a memória compartilhada de tradução. Se estiver ativo, aguarda a etapa em curso antes de concluir a exclusão.
- **Refazer do zero**: continua permitindo mudar os parâmetros antes de iniciar e ignorar o cache antigo.

Validação: 20 suítes JavaScript (incluindo fixture TXT), testes Go, teste de retomada e exclusão individual no Chromium com motor simulado, compilação Windows x64. A tradução de documentos e imagens usa pontos de parada seguros, mas não foi testada de ponta a ponta nesta atualização. O EXE não foi executado no Windows. O código-fonte acompanha o pacote; `python build.py --assets` recria bundle.zip para testar o código Go, e `python build.py` recria o executável. 

---

# Mosaico Studio 8.4 — Acentuação determinística

Execute `fonte/Mosaico_Studio_8.4_Windows_x64.exe` no Windows 64 bits. Feche o aplicativo anterior primeiro.

## Remover acentos
Em Texto de saída > Acentuação:
- **Traduzir e remover acentos**: traduz normalmente; converte os caracteres latinos acentuados durante a reconstrução e faz uma segunda conferência estrutural da saída textual, mesmo se o filtro de idioma tiver excluído alguns trechos.
- **Somente remover acentos (sem traduzir)**: usa o arquivo importado como entrada e não chama o motor de tradução. Para limpar uma tradução já baixada, importe esse resultado. Para refazer uma tradução do original, use Refazer do zero, selecione Traduzir e remover acentos e inicie manualmente.

Conversão explícita de vogais maiúsculas e minúsculas, cedilha e marcas diacríticas Unicode combinadas. Chaves JSON, comandos, identificadores, caminhos e termos protegidos continuam intactos. Assim, esses campos podem ainda conter acentos. Arquivos parcialmente traduzidos preservam os trechos pendentes. PAK e RVDATA2 normalizam os trechos selecionados, sem varredura binária bruta.

## Validação
Testes do worker real com TXT, JSON (inclusive escapes Unicode), INI e JS; teste de reinício individual e seleção de parâmetros no Chromium com tradução simulada; teste de modo sem motor de tradução; testes Go e testes JavaScript (incluindo teste de estrutura TXT com fixture sintética). PDF e imagens possuem integração do modo sem tradução, mas não foram testados de ponta a ponta nesta atualização. Executável compilado para Windows x64, não executado em Windows neste ambiente.

---

# Mosaico Studio 8.3 — Controle de tradução

Execute `fonte/Mosaico_Studio_8.3_Windows_x64.exe` no Windows 64 bits.

## Tradução sob autorização
1. Importe até 100 arquivos. Eles ficam em **Aguardando início**; nenhum novo trabalho começa automaticamente.
2. Escolha idioma, motor, proteção de comandos, OCR e acentuação.
3. Clique em **Iniciar tradução** para todos os arquivos aguardando, ou no botão do próprio arquivo.
4. Para uma tradução anterior, clique em **Refazer do zero**, confirme, ajuste os parâmetros e inicie manualmente. O cache antigo é ignorado nesse trabalho.
5. Ao reabrir o aplicativo, trabalhos interrompidos aguardam retomada manual. Retomar conserva os parâmetros do checkpoint; para mudá-los, use Refazer do zero. Tentativas automáticas após falhas de uma tradução já autorizada continuam funcionando.

## Acentuação
O modo Remover acentos é aplicado na saída aos trechos elegíveis resolvidos, inclusive quando o tradutor devolve o texto original, e após a revisão ortográfica de documentos. Comandos, chaves, termos protegidos e trechos pendentes permanecem intactos. Não modifica os arquivos originais.

## Verificação
Testes de navegador com traduções simuladas: início manual, reinício individual, captura dos parâmetros no início, fila de 100 arquivos e ZIP. Teste do worker real TXT/JSON: remoção de acentos em resultados novos ou iguais ao original, preservação de termos protegidos e exportação parcial. A integração com documentos e imagens foi alterada no código, mas não foi testada de ponta a ponta. Executável compilado para Windows x64, não executado diretamente no Windows neste ambiente.

---

# Mosaico Studio 8.2 — Comic Vision

## Leitura revisada de quadrinhos
1. Abra um PDF, CBZ ou imagens na aba Leitor e selecione HQ ou mangá.
2. Por padrão, o modo automático compara leituras do OCR e só envia falas concordantes e validadas à voz. Regiões incertas ficam sinalizadas.
3. Ative **Exigir aprovação visual antes de narrar cada página** para revisão obrigatória. Clique em **Revisar página · Comic Vision**, compare os textos com a página, marque as falas corretas, corrija, reordene ou exclua. Arraste na imagem para adicionar uma região que o detector perdeu. Salve e pressione Ler. Nesse modo, revise cada página antes de avançar.
4. A revisão fica em memória durante a sessão. Não é necessário revisar manualmente no modo automático.

## Detector neural local opcional
O reconhecimento por contornos e o OCR LSTM já estão disponíveis sem o módulo adicional. Para experimentar o detector treinado para quadrinhos RT-DETR-v2 (`ogkalu/comic-text-and-bubble-detector`), instale Python 3.11 ou 3.12, execute `fonte/native/Iniciar_Comic_Vision.bat`, aguarde a mensagem de servidor pronto e marque **Detector neural local** no leitor. O primeiro uso baixa dependências e pesos; pode exigir bastante espaço e memória. Não há chave de API. O processamento das imagens ocorre localmente. Se o servidor não responder, o leitor usa o detector por contornos. O modelo neural opcional não pôde ser instalado nem executado neste ambiente; a integração foi compilada, mas não foi validada com os pesos reais no Windows.

Modelo: https://huggingface.co/ogkalu/comic-text-and-bubble-detector (Apache-2.0).
O OCR não é infalível; concordância entre passagens não garante que uma palavra esteja correta. A ordem dos quadros é estimada e editável. A aprovação visual é a forma de conferir o resultado efetivamente antes da leitura. O executável foi compilado para Windows x64, mas não executado no Windows. 


# Mosaico Studio 8.1 — Refazer do zero

Na fila, clique em **Refazer do zero** no arquivo concluído ou pendente. Confirme para reiniciar a partir do arquivo original, usando as configurações atuais. O cache de traduções é ignorado apenas neste trabalho, que mantém seu próprio progresso de recuperação. Os demais arquivos e downloads anteriores são preservados. Não é possível reiniciar um arquivo enquanto está em processamento.

# Mosaico Studio 8.0 — Três ferramentas, um fluxo

**Novo nome e identidade visual.** O antigo NexoLingua passa a se chamar **Mosaico Studio**: um espaço único com três áreas — Tradutor, Leitor e Save Lab.

## O que mudou na versão 8.0

- Nova identidade visual com navegação em três cartões, cores próprias para cada área, fundos em camadas, microanimações, brilho discreto, transições de entrada e estados de foco mais visíveis.
- Animações respeitam `prefers-reduced-motion`; em dispositivos ou configurações que pedem movimento reduzido, os efeitos são praticamente desativados.
- Atalhos de navegação: `Alt+1` Tradutor, `Alt+2` Leitor, `Alt+3` Save Lab. Os atalhos não interceptam digitação em campos de formulário.
- Painéis de recursos rápidos em cada área: lote e fila do tradutor; PDF/CBZ, quadros e voz no leitor; personagens, inventário e comparação no Save Lab.
- Novo painel de arrastar e soltar um ou dois saves (`.rpgsave`, `.rmmzsave`, `.sav`, `.save`) para abrir o save principal e, opcionalmente, o save de comparação. Os campos de seleção tradicionais continuam disponíveis.
- Nome dos ZIPs traduzidos alterado para `Mosaico_Studio_traduzidos.zip`.
- Mantida a fila de 100 arquivos, os formatos e motores já existentes, a biblioteca de OCR e os recursos do editor de saves.
- Mantidos os nomes internos do IndexedDB e o diretório de cache antigo para preservar filas, preferências e traduções em cache de instalações anteriores. O identificador de instância do aplicativo mudou para evitar confundir uma janela antiga com a nova.
- Nenhuma dependência externa nova para a interface; o estilo usa CSS local e respeita telas pequenas.
- Código-fonte incluído em `Fonte/`. Para recompilar, execute `python build.py` nessa pasta com Python 3 e Go 1.22+ instalados; o script recria `bundle.zip` e compila o executável Windows x64. O `bundle.zip` gerado não é duplicado dentro deste pacote para reduzir o tamanho do download.

## Verificação da versão 8.0

- `node --check` nos scripts alterados.
- 17 suítes de teste Node executadas; a suíte de estrutura TXT foi executada com `tests/fixture.txt` como argumento. Todas passaram.
- Seis testes de browser em Chromium executados para Save Lab, CBZ, OCR de HQ, leitor de PDF, lote de 100 arquivos e navegação/atalhos/arrastar saves. O teste novo de workspace também confirma importação de um ou dois saves e largura móvel sem overflow.
- Testes Go executados.
- Executável `Mosaico_Studio_8.0_Windows_x64.exe` compilado para Windows x64. A compilação cruzada não substitui um teste de execução no Windows real.
- A importação por arrastar salva o arquivo localmente e usa o mesmo decodificador do botão de seleção; não altera o save original. A cópia só é gravada ao exportar.

## Próximas melhorias sugeridas

1. **Painel de revisão do OCR:** mostrar miniaturas dos balões detectados e permitir corrigir a ordem antes de narrar.
2. **Detector de quadrinhos treinado:** avaliar um modelo especializado em balões e quadros para reduzir omissões e falsos positivos; ainda precisará de validação em HQs variadas.
3. **Prévia de tradução lado a lado:** comparar original e traduzido por segmento antes de exportar.
4. **Perfis por jogo:** guardar regras de proteção e formatos para RPG Maker, Ren'Py, Twine e WOLF quando o suporte binário estiver disponível.
5. **Laboratório de saves com histórico:** linha do tempo de alterações, filtros por categoria e desfazer individual.
6. **Teste de compatibilidade no jogo:** criar cópias de teste e validar a abertura dos saves no próprio jogo, sem sobrescrever o original.

---

# NexoLingua 7.7 — Aurora Comics Precision

## Novidades 7.7

- Modo HQ/mangá exclusivo: removida a opção de narrar OCR da página inteira. A leitura global serve apenas para localizar linhas que estejam geometricamente dentro de uma região detectada. Sem região válida, a página fica silenciosa. O modo livro normal não foi alterado.
- Remoção de algarismos, inclusive dentro de diálogos, tokens alfanuméricos, consoantes isoladas ou grupos sem vogais, e descarte de parágrafos contendo copyright reconhecido. Palavras com letras separadas são reunidas quando o vocabulário local permite. O vocabulário não é perfeito e pode conter nomes, siglas ou palavras incomuns.
- Detecção de caixas de narração retangulares, além de balões elípticos e coloridos. Ordenação por separadores claros e escuros e recursão de quadros. A geometria e a ordem continuam estimadas.
- OCR local Tesseract: até 2800 pixels, contraste revisado, localização de linhas, alternativa com limiar de contraste diferente, ampliação de regiões pequenas e PSM 11 para regiões incertas. Até 24 releituras por página, priorizando candidatos com contorno e linhas detectadas. Exigências de confiança e vocabulário mais rígidas. Regiões incertas são sinalizadas e omitidas; isso pode reduzir a cobertura das falas. Não é uma nova rede neural e não garante leitura sem erros.
- Testes: 46 testes Node aprovados, teste separado de estrutura TXT com fixture aprovado, testes Go aprovados. PDF sintético com OCR nativo e voz/HTTP simulados: quatro balões na ordem esperada e página sem balão silenciosa. Testes de caixas retangulares, supressão de dígitos, consoantes e copyright aprovados. Na HQ da Mônica, páginas 3 e 7, 7 e 9 regiões aceitas, em 8,53 e 9,91 s com OCR nativo; não são medidas de precisão, nem tempos do executável Windows. Não foi feita leitura integral dos volumes. A filtragem mais rígida pode omitir falas que versões anteriores aceitavam. EXE compilado para Windows x64, não executado no Windows.

## Histórico anterior (as opções de recuperação externa e números em falas descritas abaixo foram substituídas no modo HQ pela versão 7.7)

# NexoLingua 7.6 — Aurora Comics Archive

**Novo padrão:** narração exclusiva de balões detectados; recuperação externa desativada. Consulte a seção 7.5 ao final deste documento.

## Novidades 7.6

- Abra ou arraste um CBZ diretamente na Biblioteca. Imagens são extraídas sob demanda, em ordem natural de nomes, com opção de ordem inversa. Índice ZIP, limites de tamanho e CRC são verificados. Não extrai caminhos no disco. ZIP64, arquivos protegidos e métodos diferentes de Store/Deflate não são suportados. Limite de 2.000 páginas, 64 MiB por imagem e 2 GiB descompactados.
- Detecção de balões brancos e coloridos claros, separadores escuros, normalização do contraste e filtro de confiança do OCR. O filtro é heurístico: pode omitir falas legítimas ou aceitar falsos positivos. Não garante a ordem ou a transcrição integral.
- Painel Revisar páginas sem fala ou com OCR incerto: selecione uma página e use Repetir OCR. Falhas em páginas posteriores não encerram toda a leitura.
- Arquivos enviados: os dois PDFs foram indexados (20 e 23 páginas); as 51 imagens do CBZ foram descompactadas e verificadas. OCR real em seis páginas da HQ da Mônica: 8, 3, 11, 5, 13 e 11 regiões aceitas nas páginas 3 a 8, respectivamente. Contagens não comprovam precisão ou completude. Não foi realizada narração integral dos três volumes. Os testes de voz e a integração CBZ no navegador usam simulação de fala/OCR quando indicado.

## Histórico 7.3 — Aurora Comics Flow

## Novidade 7.3 — leitura fluida de balões

- Cada balão é um parágrafo lógico: quebras internas são convertidas em espaços, e palavras hifenizadas no fim da linha são recompostas inclusive em MAIÚSCULAS. Hífens no meio de palavras e travessões são mantidos. Hífens legítimos exatamente na quebra de linha podem precisar de revisão.
- Balões consecutivos são agrupados em trechos de áudio de até 550 caracteres, com pontuação natural e sem temporizadores de pausa entre linhas. A fila prepara o áudio seguinte antecipadamente. A voz e a conexão podem ainda introduzir pausas entre trechos.
- O OCR de recuperação agrupa linhas próximas por geometria; como não detecta os limites reais dos balões, pode unir ou separar regiões incorretamente.
- Testado com 22 testes de leitura e um PDF sintético com OCR Tesseract nativo e voz simulada no Chromium. O EXE Windows não foi executado neste ambiente.


## Leitor PDF e HQ
- Arraste um PDF para qualquer área da Biblioteca, inclusive o visualizador. Para imagens, solte uma sequência de PNG/JPG/WEBP/BMP/AVIF.
- Selecione HQ (esquerda para direita) ou mangá (direita para esquerda) e o idioma dos balões; use **Abrir HQ / mangá em PDF** ou arraste o PDF. A ordem das páginas é independente da direção dos balões.
- A página original é exibida enquanto o OCR prepara os balões. A detecção usa uma resolução maior e aceita balões claros retangulares.
- Se nenhum balão for reconhecido, a recuperação opcional (desativada por padrão desde 7.5) tenta ler a página inteira e indica isso no visualizador. Desative a opção para restringir aos balões detectados. A recuperação pode incluir textos fora dos balões. Use **Repetir OCR da página atual** para nova tentativa.
- O primeiro uso do leitor de PDF pode exigir instalação gratuita dos componentes locais Python/PyMuPDF/lxml; modelos OCR de idiomas não incluídos podem exigir download. Vozes dependem do navegador.
- Testes: PDF sintético de duas páginas renderizado pelo adaptador real; OCR Tesseract nativo; eventos de arrastar e soltar no Chromium isolado; voz e transporte HTTP simulados. Quatro balões na ordem correta e recuperação de página sem balão. Teste de servidor no navegador bloqueado pelo ambiente. EXE Windows compilado, não executado no Windows.
- Não é um detector treinado de quadrinhos: a ordem de layouts complexos e a exclusão de textos externos não são garantidas.

---

## Histórico 7.1 e versões anteriores

# NexoLingua 7.1 — Aurora Game Formats (prévia parcial)

## Compatibilidade nova
- HTML/HTM: textos visíveis; scripts, estilos, código e atributos preservados.
- Twine 2: passagens comuns, rótulo de links explícitos; destinos, nomes, IDs, tags e macros reconhecidas preservados. Macros complexas e passagens técnicas são ignoradas.
- Ren'Py `.rpy`: diálogos de uma linha, opções simples e entradas `new`. Não executa Python. Não suporta todos os scripts, telas, expressões nem strings multilinha.
- RPG Maker VX Ace `.rvdata2`: parser inerte Ruby Marshal 4.8, campos de texto selecionados de objetos RPG e eventos de mensagem/escolha, somente strings com marcação UTF-8. Preserva referências, campos técnicos e payloads opacos. Scripts.rvdata2 e tipos desconhecidos são rejeitados.
- `.wolf`, `.dat`, `.mps`, `.rpa`, `.rpyc`: SOMENTE diagnóstico, sem tradução/reconstrução direta. A leitura se limita ao cabeçalho para arquivos grandes; um diagnóstico aparece como pendência e não como conclusão. Não remove proteção de arquivos.
- O Data.wolf enviado: 381.326.073 bytes, assinatura DX, versão 8. Não foi descompactado nem modificado.
- MV/MZ JSON, JS, PAK, OCR, leitor HQ/mangá e editor de saves continuam disponíveis.
- Fila de 100 arquivos mantida. Os novos formatos traduzíveis têm limite de 64 MB; os formatos de diagnóstico, 1 GB.

## Testes
`node tests/game-support.test.cjs` (HTML, Twine, RPY, diagnóstico).
Para testar Ruby Marshal com um exemplo criado localmente:
`ruby tests/game-fixture.rb fixture.rvdata2`
`node tests/game-support.test.cjs fixture.rvdata2`
O arquivo original foi reconstruído byte a byte sem tradução, e a versão com substituições simuladas foi reaberta com Ruby.
Oito suítes existentes passaram: nexo, JSON, JS, PAK, save, comic, reader-flow, tail-finalization.
Executável Windows compilado, não executado diretamente no Windows. Nenhum teste em jogo real para os novos formatos.

## Referências técnicas
- https://github.com/iftechfoundation/twine-specs/blob/master/twine-2-htmloutput-spec.md
- https://www.renpy.org/doc/html/translation.html
- https://www.renpy.org/doc/html/text.html
- https://docs.ruby-lang.org/en/master/marshal_rdoc.html
- https://github.com/elizagamedev/wolftrans (referência conceitual de formatos; não integrado)
- https://github.com/Sinflower/WolfTL (referência conceitual de formatos; não integrado)

## Limites
Não há garantia de suportar todas as variáveis personalizadas ou todos os formatos binários de jogos. Faça backup do projeto autorizado e valide em seu motor antes de substituir arquivos. Não confunda reconhecimento de extensão com suporte de tradução.
O modo Turbo híbrido envia trechos aos serviços online, enquanto o modo local mantém a tradução no dispositivo.

---

# NexoLíngua 7.0 — Aurora Comics


## Novo modo HQ e mangá
1. Feche a versão anterior, extraia o ZIP e abra `NexoLingua_7.0_Windows_x64.exe`.
2. Na Biblioteca, selecione HQ (esquerda para direita) ou Mangá (direita para esquerda), o idioma dos balões e, independentemente, a ordem das páginas.
3. Abra um PDF ou selecione várias imagens PNG/JPEG/WebP/BMP/AVIF. As imagens são ordenadas pelo nome de forma numérica (001, 002, 010). Selecione ordem inversa apenas se o arquivo estiver organizado ao contrário.
4. A imagem original aparece no visualizador. O texto reconhecido fica oculto, e cada balão é uma unidade de narração. As páginas seguintes são preparadas em segundo plano conforme o buffer; “Preparar todas as páginas” analisa o volume inteiro e reutiliza os resultados em memória durante a sessão. O botão também interrompe a preparação depois da página atual.
5. O OCR usa Tesseract local e reúne regiões candidatas numa imagem única por lote. Português, inglês, japonês horizontal/vertical e chinês já incluem modelos. Espanhol pode precisar de download inicial. PDF mantém o limite anterior de 2.000 páginas e 512 MiB; o visualizador de imagens não tem limite de 60 páginas, mas depende de memória e tamanho dos arquivos.
6. A detecção é heurística: busca regiões claras fechadas, filtra áreas sem texto e usa os espaços entre quadros e a direção selecionada. Balões coloridos, abertos, sobrepostos, retangulares, fontes estilizadas, páginas duplas e layouts incomuns podem ser ignorados ou sair de ordem. Não garante capturar todos os balões nem excluir absolutamente todas as legendas/onomatopeias. Páginas sem candidatos legíveis mostram aviso. A mudança de idioma/direção limpa o cache. O OCR não traduz automaticamente e as vozes disponíveis continuam em português. Vozes online podem enviar o texto ao serviço de síntese.
7. Testes: ordenação nos dois sentidos; reconhecimento real com Tesseract nativo em duas páginas sintéticas (~0,39 s primeira página, ~0,70 s total neste ambiente), 60 imagens com OCR simulado, PDF de 60 páginas com renderização de exemplo e HTTP/OCR simulados, regressão do leitor normal. O OCR WebAssembly embarcado e o EXE no Windows não foram executados neste ambiente; o desempenho real pode diferir significativamente. Nenhum mangá real foi fornecido para teste.

## Biblioteca: páginas originais e narração contínua
- PDF: a página original é renderizada em imagem, inclusive ilustrações e tipografia. O texto extraído permanece separado, utilizado somente pela voz. A página acompanha a narração; se o navegador não fornece eventos de palavra, a mudança ocorre ao terminar o trecho.
- O fluxo de fala remove quebras artificiais, reúne linhas e páginas, tenta recompor palavras hifenizadas e evita narrar números isolados nas margens. A reconstrução é heurística; colunas complexas e OCR podem exigir revisão. A síntese é dividida em trechos de até 550 caracteres por compatibilidade do navegador, preferindo finais de frases.
- Pré-carrega as próximas páginas e mantém até três trechos de voz na fila. PDF digitalizado usa OCR (português e inglês por padrão; escolha outro idioma no painel de tradução). O primeiro uso pode baixar componentes gratuitos.
- TXT e documentos Office não possuem necessariamente páginas físicas acessíveis pelo motor atual; exibem texto original em páginas virtuais. Exporte para PDF para preservar o layout exato na biblioteca.
- As opções externas de leitura nativa do navegador são alternativas e podem mostrar texto em outra aba. A voz escolhida pode enviar texto ao serviço de síntese do navegador.
- Tradutor de 100 arquivos, PAK, JS e Save Lab continuam na versão.

# NexoLingua 6.7 — Aurora


## Novidades 6.7 — Aurora

- Fila de até 100 arquivos, inclusive seleção e arrastar/soltar em lotes mistos. O limite de tamanho por arquivo continua igual.
- Até três arquivos de texto em processamento simultâneo (conforme capacidade), com uma fila independente de documentos e imagens. Os demais aguardam para controlar memória e CPU.
- Busca por nome, filtros por formato e status, contagem de arquivos visíveis, lista rolável e avisos de arquivos recusados.
- Novo tema escuro colorido: azul para tradução, violeta para biblioteca, verde para saves; indicadores e categorias destacados por cor.
- ZIP calcula CRC em blocos de 2 MiB, sem copiar todos os resultados integralmente em arrays na memória; o formato ZIP32 continua limitado a menos de 4 GiB.
- Testes: 101 arquivos fornecidos (100 aceitos), 100/100 concluídos com motor simulado, ZIP verificado com 100 entradas, busca e largura de 480 px; editor de saves e regressões Go/JS testados. Não mede velocidade do motor real, nem substitui teste no Windows.

Feche a versão anterior, extraia o ZIP e execute `NexoLingua_6.7_Windows_x64.exe`.

A aba Editor de saves ganhou um menu lateral com Visão geral, Dinheiro, Personagens, Itens, Armas do jogo, Equipamentos, Habilidades, Comparação, Variáveis, Interruptores e Dados avançados. Abra o save principal no topo. Os cartões da visão geral abrem cada seção. O segundo save e o banco de dados são opcionais.

- Dinheiro: novo saldo, incrementos rápidos e restauração do saldo original.
- Personagens: seletor de ator, identidade (nome, apelido, descrição), nível, HP/MP/TP atuais, experiência por classe e bônus de atributos quando existentes. Os bônus não são atributos totais; o jogo pode recalcular valores. Não cria campos inexistentes nem altera a classe automaticamente.
- Inventário: seções próprias para itens, armas e armaduras, busca por ID/nome e quantidade editável, adicionar ID existente ou remover usando zero. Habilidades: edição dos IDs existentes, sem criar novos slots. O banco de dados associa IDs a nomes; use somente os arquivos do mesmo jogo. Sem banco, a existência de novos IDs não é confirmada.
- Comparação: contadores de adições, remoções e alterações, busca, filtro e relatório JSON. Dados avançados mantêm caminhos e valores simples. Variáveis e interruptores têm controles próprios.
- As alterações ficam em memória até exportar. Backup original e desfazer tudo continuam disponíveis. Não altera o arquivo original. Mudanças de página descartam valores digitados ainda não aplicados.
- Interface responsiva, processamento local, mesmos codecs MV/MZ/JSON. Os quatro saves anteriores passaram nos testes de reconstrução e edição numérica. Testes isolados da interface em Chromium com save fictício passaram, incluindo exportação, comparação, edição e largura móvel. O acesso ao servidor HTTP de teste foi bloqueado neste ambiente; o aplicativo completo não foi testado em execução Windows. A compatibilidade no jogo precisa ser verificada usando uma cópia.

## Recursos anteriores

# NexoLingua 6.5 — Save Lab

Nova aba **Editor de saves**. Abra um save A; opcionalmente abra B para comparação A → B. Use os filtros de categoria e ID ou a visualização dos campos simples. Edite valores mantendo seu tipo, exporte a cópia e guarde o backup original. A comparação apresenta mudanças estruturais, inclusive referências internas; não presume que dois saves são do mesmo jogo. Para nomes de IDs importe os JSON do banco de dados do mesmo jogo. O editor usa processamento local no navegador, sem enviar saves a serviços externos. Não execute arquivos do jogo.

Formatos testados: RPG Maker MV (LZ-String/Base64 e objetos JsonEx), MZ (zlib convertido para UTF-8), JSON e zlib bruto em testes sintéticos. Limite de 64 MB de entrada/descompactação. Formatos proprietários, criptografados e outros motores não são garantidos. Não altera arquivos originais. Validação de roundtrip não garante compatibilidade em execução do jogo; teste uma cópia. A comparação por caminho/index não detecta movimentação semântica de objetos, e IDs de referência JsonEx podem aparecer como diferenças. Os quatro saves enviados passaram em leitura, reconstrução e edição numérica com reabertura; testes de interface no Windows não foram executados.

## Recursos da versão anterior

# NexoLíngua 6.4 — PAK Chromium/NW.js

Feche a versão anterior, extraia o ZIP e execute `NexoLingua_6.4_Windows_x64.exe`.

## PAK de idiomas

- Selecione juntos `en-US.pak` e `en-US.pak.info` na mesma operação. Escolha Inglês como origem para esse exemplo. O índice auxiliar é validado e empregado na proteção dos nomes de recursos; ele próprio sai idêntico ao original. O PAK também pode ser aberto sozinho, com heurísticas de proteção menos precisas.
- Suporte a DataPack GRIT v4/v5 com UTF-8 ou UTF-16LE, índices, aliases e offsets binários. Não é um descompactador universal de PAK (Unreal Engine, Quake e outros formatos não são suportados).
- Recursos comprimidos ou binários, configurações técnicas reconhecidas e mensagens ICU complexas são preservados. Mensagens ICU plurais/select simples têm somente os textos internos traduzidos. Marcadores $1, $2 e outros são protegidos. A classificação de recursos técnicos é heurística e não garante compatibilidade funcional.
- Mantém os nomes originais, com ZIP do lote; guarde os originais e teste uma cópia no aplicativo de destino. O PAK parcial contém os trechos não resolvidos em seu idioma original. Consulte o relatório de pendências; não substitua arquivos originais sem testar.
- Testes no arquivo fornecido: 5.416 recursos canônicos, 884 aliases, 6.300 IDs correspondentes ao índice; 5.915 fragmentos, 5.451 únicos antes da divisão por tamanho, 5.103 recursos modificados em simulação, dois binários e 22 mensagens ICU complexas preservados. Reconstrução sem alterações idêntica byte a byte. Validação de estrutura, não tradução completa nem execução no NW.js ou no Windows.
- Formato consultado: https://chromium.googlesource.com/chromium/src/tools/grit/+/master/grit/format/data_pack.py

## Recursos anteriores mantidos

# NexoLíngua 6.3 — Tradução JavaScript segura

Feche a versão anterior, extraia o ZIP e execute `NexoLingua_6.4_Windows_x64.exe`. A interface abre no navegador padrão.

## Novidades 6.3 — JavaScript e plugins de RPG Maker

- Suporte a `.js`, `.mjs` e `.cjs` pelo mesmo fluxo Turbo, com seleção múltipla (até 100 arquivos), memória de tradução, cronômetros, retomada e ZIP com nomes originais.
- Analisa JavaScript com Acorn 8.15.0 (licença MIT), inteiramente no worker local. Nunca executa o código recebido. Analisa scripts e módulos ECMAScript; Java (.java), JSX/TypeScript não compilado e sintaxes proprietárias não são suportados.
- **Seguro** (padrão): textos reconhecidos em APIs de interface, mensagens e metadados RPG Maker como `@text`, `@desc`, `@plugindesc`, ajuda e opções com `@value` explícito. Chaves `@param`, `@arg`, `@command`, `@value`, `@default`, opções sem valor explícito e referências técnicas detectadas ficam intactas.
- **Ampliado**: inclui mais strings naturais em atribuições, retornos, objetos, arrays, templates e comentários explicativos. Pode atingir strings de uso técnico indireto; teste uma cópia no jogo antes de substituir o original. Ambos os modos são heurísticos, não garantem identificar todo texto visível ou todo uso dinâmico de strings. Não traduz código embutido identificado, expressões de templates, nomes de funções, caminhos reconhecidos, regex, chaves de objeto ou comandos detectados. Comentários de licença e atribuição ficam preservados quando reconhecidos.
- A exportação reanalisa a sintaxe e compara tokens de código (exceto conteúdo de strings/templates), mantendo a estrutura e os escapes protegidos. Validação sintática não garante funcionamento de todos os plugins. Arquivos sem textos elegíveis retornam intactos. Arquivos com sintaxe não suportada geram erro em vez de sofrer tradução bruta.
- Para os plugins em inglês e japonês, escolha **Qualquer idioma** antes de adicionar os arquivos. Turbo pode enviar os textos elegíveis para serviços online; Somente motor local evita esse envio, sujeito à disponibilidade de modelos.
- Testes: 19 arquivos fornecidos, ambos os modos, substituições simuladas, reanálise sintática, preservação de chaves, escapes, interpolação, CRLF, Unicode escapado, exportação parcial e integração com o worker. Os arquivos não foram executados dentro do RPG Maker; o EXE foi compilado para Windows x64, não executado no Windows. Não é um teste de qualidade de tradução real.

## Correções 6.2 — fim do bloqueio em 99%

- O detector automático pode deixar fragmentos curtos em idioma desconhecido. Quando o documento possui predominância de inglês identificável, o motor local inglês-português recupera fragmentos latinos indefinidos que não foram resolvidos online, inclusive no modo offline. Trata-se de uma heurística; para arquivos de idiomas mistos, selecione o idioma específico quando possível.
- Respostas com quebras de linha acrescentadas pelo motor são reunidas em uma linha quando o trecho original era de uma única linha. A validação de comandos permanece ativa. Separadores Unicode presentes no original ficam protegidos.
- Uma resposta online já completa não fica esperando o encerramento da conexão. A recuperação online tem limite de 25 segundos por chamada e a inferência local de recuperação tem limite de 45 segundos por chamada, além dos tempos de espera da fila e de carregamento dos modelos.
- TXT/JSON executam a tentativa inicial e uma retomada automática. Se ainda faltarem trechos, a tarefa termina em **Revisão**, sem recomeçar eternamente nem inventar 100%. O botão Baixar parcial exporta o que foi traduzido e conserva o original somente nos fragmentos não resolvidos. O botão Relatório informa cada trecho pendente e os motivos conhecidos. Tentar agora reaproveita o checkpoint e tenta apenas os trechos ausentes. Os demais arquivos continuam na fila.
- A interface mostra Exportando quando todas as unidades conhecidas foram resolvidas e a reconstrução está em curso. O cronômetro encerra quando o trabalho termina ou exige revisão. Arquivos incompletos não entram no ZIP de arquivos concluídos.
- Testes simulados: 1.000/1.000 unidades com frase inglesa não detectada e quebra de linha acrescentada; falha permanente com relatório e exportação parcial real pelo plan-worker, para TXT e JSON; resposta online completa com conexão mantida aberta. Os testes de estrutura e comandos, cache, paralelismo e servidor Go passaram. A compilação Windows x64 foi realizada, mas o EXE não foi executado no Windows. Não tivemos o arquivo TXT/JSON específico que travou no computador do usuário, portanto a causa exata daquele caso não foi confirmada. Os testes simulados não garantem disponibilidade dos provedores nem velocidade de 1.000×.

## Novidades 6.1 — velocidade e cronômetro

- O modo Turbo híbrido, padrão para arquivos de texto, tenta uma tradução em lote online com até 48 trechos e tempo limitado a 4 segundos no servidor. Os trechos bem-sucedidos não são processados novamente pelo modelo neural. Falhas passam ao motor local; o circuito rápido entra em pausa por 30 segundos se não houver resposta válida. O limite de requisições e a pausa por HTTP 429 continuam respeitados.
- O modo Somente motor local impede o envio de textos TXT/JSON a provedores online; idiomas além do inglês podem precisar de download inicial de modelo e os não suportados ficam pendentes.
- Cronômetro de tempo decorrido e estimativa de tempo restante no painel e por arquivo. Atualização a cada segundo, estimativa baseada na taxa recente de trechos concluídos. Quando a fila ainda não foi analisada ou não avança, a previsão fica indisponível em vez de inventar um número. O tempo decorrido inclui esperas e retomadas.
- Teste de integração simulado: 1.000 trechos traduzidos em 21 chamadas de lote, sem inferência local quando o provedor devolve todas as respostas. Com falha simulada do serviço, 160/160 trechos foram recuperados pelo motor local simulado. Teste do motor real inglês-português (Linux/Node): 40 frases inéditas em 1,73 s após carregar o modelo e repetição em 0,008 s pelo cache interno. Não é um teste de velocidade do serviço online nem do EXE no Windows; não comprova ganho de 1.000 vezes.
- A velocidade depende do hardware, do idioma, da rede e da disponibilidade gratuita. O Turbo híbrido envia os trechos elegíveis aos provedores de tradução online. Use Somente motor local para material confidencial. A opção é aplicada aos próximos arquivos carregados.

## Vozes online

O leitor utiliza a Web Speech API. O catálogo inclui Antônio, Francisca e Thalita da Microsoft (Edge), Google português do Brasil e Google português de Portugal (Chrome), quando expostas ao site pelo navegador. A detecção automática acrescenta outras vozes online em português, evitando duplicatas e vozes locais comuns; vozes locais marcadas Natural, Neural, Premium ou Enhanced também podem aparecer, se expostas pelo navegador. O seletor informa a disponibilidade real; uma opção indisponível não é substituída por outra. A voz escolhida é lembrada no navegador.

1. Abra Biblioteca e narração, importe um PDF, DOCX, XLSX ou TXT ou clique em Ler na fila.
2. Escolha uma voz disponível e clique em Ouvir amostra. Para usar vozes Google, copie o endereço do aplicativo pelo botão Copiar endereço e abra-o no Chrome; para Microsoft, use Edge. Atualizar vozes consulta novamente o catálogo. Pode ser necessário abrir o livro novamente ao trocar de navegador.
3. Clique em Ler em voz alta. A fila nativa recebe até três trechos e o programa prepara a página seguinte. Trocar a voz durante a leitura reinicia o trecho atual. A velocidade é ajustável até 2×.
4. Se a voz Microsoft não estiver exposta ao site, use Abrir leitura no Edge, pressione Ctrl+Shift+U e escolha uma voz natural nas opções do Edge. Esse recurso é controlado manualmente pelo navegador.

O Nexo não instala modelos de voz, não exige assinatura nem chave de API e não possui cota de narração. O Chrome pode baixar suas próprias vozes naturais ao utilizar o modo de leitura. Isso não é garantia de acesso ilimitado ao serviço externo. A voz Google do Chrome não é a API comercial Google Cloud Text-to-Speech, que tem cotas e preços. Não foram integradas APIs pagas. Nas vozes online, o texto narrado é enviado pelo navegador ao provedor de voz. Não envie documentos confidenciais se não desejar esse compartilhamento. A disponibilidade, naturalidade, latência e continuidade dependem do navegador, serviço e rede. Os arquivos e modelos anteriores não são removidos automaticamente.

## Alternativas de leitura nativa

Esta versão retira toda a integração OpenAI paga da versão 5.8. Não há chave, endpoint de voz comercial ou opção de cobrança.

- Edge: mantenha o Nexo aberto no Edge, abra um livro e clique em Abrir leitura nativa · Edge. Use Ctrl+Shift+U. PDF abre completo; TXT abre o texto restante; outros documentos abrem a página atual.
- Chrome: abra o Nexo no Chrome, abra um livro, clique em Abrir modo de leitura · Chrome. Na página limpa, clique com o botão direito e escolha Abrir no modo de leitura. No painel lateral, use reproduzir e selecione a voz natural. O próprio Chrome pode instalar as vozes. TXT abre o texto restante; PDF, DOCX e XLSX abrem a página atual. A leitura nativa é controlada pelo navegador, não pelo seletor do Nexo.
- Windows: vozes naturais instaladas e expostas pelo navegador podem ser selecionadas; vozes locais comuns são excluídas. A classificação usa o nome reportado pelo navegador e não é garantia de qualidade.

Referências adicionais: https://support.google.com/chrome/answer/14218344?hl=pt-BR ; https://support.microsoft.com/pt-br/accessibility/windows/narrator/appendix-a-supported-languages-and-voices

## Tradução
Mantém o motor de tradução, proteção de variáveis e códigos, importação de até 100 arquivos, formatos TXT, JSON, PDF, DOCX, XLSX, imagens e demais recursos de tradução da versão 5.4.1. O motor local de tradução continua disponível independentemente da mudança da narração. PDF suporta até 2.000 páginas, com limitações de layout e OCR; revise documentos complexos. O processamento de documentos pode instalar Python privado, PyMuPDF e lxml no primeiro uso. Essa instalação não é de voz. Se utilizar Python próprio, configure NEXO_PYTHON e instale pymupdf==1.26.5 e lxml==5.4.0.

## Correções do tradutor 6.0

- TXT/JSON: a versão 6.0 tinha tentativas automáticas sem limite. A versão 6.2 substitui esse comportamento pela recuperação limitada e revisão explícita, descritas acima.
- Lotes locais menores, recuperação de resultados vazios em pequenos grupos, fallback online concorrente e continuação dos lotes posteriores quando um falha. Na retomada, somente as traduções ausentes são enviadas e o cache online anterior pode ser ignorado.
- Gravação de cache em segundo plano, com fila limitada; a exportação não espera pela gravação de cada lote. Resultados em memória e parciais são preservados durante novas tentativas.
- Exportação tem uma fase explícita de conferência; 100% significa que o arquivo foi reconstruído. Se faltarem trechos, baixe a versão parcial disponível na fila, sem confundi-la com tradução completa. Arquivos inválidos ou falhas de estrutura continuam exigindo revisão.
- Nomes originais, chaves JSON, comandos e quebras de linha continuam protegidos. O motor inglês-português já vem incluído; outros modelos podem exigir download. Idiomas sem modelo local dependem de serviços gratuitos externos, que podem limitar ou interromper o acesso.

## Validação 6.0

Compilação cruzada Windows x64 concluída. Testes Go e testes JavaScript de estrutura TXT/JSON, recuperação, paralelismo, cache, imagens e leitor passaram. Novo teste simulado: 1.000 trechos, último com falha inicial, recuperado sem acesso online; falha de lote online não interrompe lotes seguintes. Teste do modelo inglês-português real (Node/WASM, Linux): 40 frases de 13 palavras em 4,22 s com modelo carregado; repetição das mesmas frases em 0,018 s com cache interno. Não é uma comparação de velocidade com a versão 5.9. O desempenho varia com equipamento, idioma e texto. Não foi possível executar o EXE no Windows nem testar serviços online reais neste ambiente. A velocidade mil vezes maior e a disponibilidade ilimitada dos serviços externos não são garantidas.

Referências: https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesis/getVoices ; https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService ; https://cloud.google.com/text-to-speech/pricing ; https://www.microsoft.com/en-us/edge/features/read-aloud

Código-fonte incluído em fonte/. Para compilar, use Python 3 e Go 1.23 com `python build.py` na pasta fonte. Os recursos de tradução e OCR mantêm suas licenças em fonte/public/licenses/.

## 6.9 — Aurora Reader Plus
- Visualizador PDF maior, com tela cheia (F), zoom, ajuste à largura, arraste, barra de navegação e atalhos de teclado.
- Narração separada da página: quebras de linha de impressão viram espaços, parágrafos reais viram unidades de leitura. Títulos detectados pela tipografia são separados.
- Folios isolados nas margens (arábicos e romanos) são ignorados na narração. Números que fazem parte do conteúdo são mantidos. Algarismos romanos reconhecidos são convertidos para decimais (século XVIII → século 18). Correção heurística de letras espaçadas em extração/OCR.
- Layouts complexos, cabeçalhos atípicos, siglas ambíguas e OCR imperfeito podem exigir revisão. As vozes do navegador determinam a prosódia efetiva; o modo nativo externo usa o leitor do próprio navegador e não necessariamente aplica essas regras.

## 7.4 — Aurora Voz Clara
- HQ/mangá: vocabulário local de 78.981 entradas derivado do modelo português Tesseract já incluído (licença Apache 2.0, ver public/licenses/traineddata.txt e Apache-2.0.txt). Junta fragmentos reconhecíveis e normaliza caixa alta. Letras sem contexto e palavras não reconhecidas podem ser omitidas; nomes, neologismos e gírias podem ser afetados. Não modifica a imagem original.
- Idioma original dos balões: português não requer tradução. Outros idiomas acionam o motor de tradução existente para PT; respostas ausentes ou iguais à origem são omitidas, não narradas em outro idioma. O motor pode usar serviços online gratuitos e tem suas limitações. Não é um detector de idiomas perfeito; a voz integrada sempre usa catálogo português.
- Até oito releituras localizadas por página para candidatos de OCR incertos. Melhor agrupamento de linhas e ordenação geométrica. A ordem de páginas e sentido dos quadros continuam configuráveis. Balões de composição difícil ainda podem ser omitidos ou lidos fora de ordem.
- Teste real de PDF artificial de duas páginas com Tesseract nativo e interface Chromium isolada; voz e transporte HTTP simulados. 26 testes automatizados do leitor aprovados. Não foi executado em Windows.

## 7.5 — Aurora Só Balões

- Modo exclusivo de balões por padrão. OCR de página inteira só com autorização pela opção “Permitir OCR fora dos balões (opcional)”. Páginas sem balões legíveis ficam silenciosas.
- Filtro de créditos, copyright, URLs e números de página antes da tradução e da reconstrução das palavras. Na recuperação opcional, também se excluem regiões marginais. Números dentro de frases comuns são mantidos.
- O filtro heurístico pode omitir falas legítimas e não garante identificação perfeita de todos os balões. Créditos sem marcadores reconhecíveis dentro de regiões similares a balões ainda podem ser lidos.
- 29 testes de leitor aprovados; PDF sintético com OCR nativo e voz/HTTP simulados em Chromium: quatro balões ordenados, página sem balões silenciosa, recuperação filtrada. Compilação Windows x64 realizada; não executada no Windows.
