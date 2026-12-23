<p align="center"><img src="docs/icone.png" width="120" alt=""></p>
<h1 align="center">Cartógrafo Arcano</h1>
<p align="center">Editor de mapas de RPG no estilo Dungeondraft, com IA integrada. Para Windows.</p>

![Vila criada no Cartógrafo Arcano](docs/vila.jpg)

## Baixar

**[Página de download da última versão](https://github.com/guilhermelive000-sketch/cartografo-arcano/releases/latest)**

- **Instalador** (recomendado): `Cartografo-Arcano-Setup-<versão>.exe`. Não precisa de administrador, cria atalhos, abre os arquivos `.cartografo` e se atualiza sozinho.
- **Portátil**: `Cartografo-Arcano-Portatil-<versão>.exe`. Roda sem instalar (dá para levar no pendrive).

Se aparecer "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**. O aviso aparece porque o app não tem assinatura digital paga.

## O que ele faz

- **Funciona como o Dungeondraft**, com as mesmas ferramentas e atalhos: construção de salas (que se juntam sozinhas), paredes, portas e janelas, cavernas, terreno com 4 texturas, água, caminhos, telhados, objetos, espalhar objetos, luzes, textos, notas do mestre, andares e imagem de referência.
- **IA para criar mapas**:
  - **Gerar mapa com IA**: descreva o lugar ("cripta de um culto com 6 salas e um altar profano") e a IA monta salas, portas, móveis, luzes, textos e notas do mestre.
  - **Assistente** (Ctrl+K): peça mudanças no mapa aberto, em português.
  - Tudo que a IA faz pode ser desfeito com Ctrl+Z.
- **Geradores prontos** de calabouço, caverna, floresta e vila (sem precisar de IA).
- **Exportação** em PNG, JPG, WebP e `.dd2vtt` para o Foundry VTT. Com o módulo *Universal Battlemap Importer*, a imagem, as paredes, as portas e as luzes já entram prontas.

| Calabouço | Caverna |
|---|---|
| ![Calabouço](docs/masmorra.jpg) | ![Caverna](docs/caverna.jpg) |

## Configurar a IA

Menu **IA → Configurar IA**:

- **Claude** (recomendado): chave em [console.anthropic.com](https://console.anthropic.com/settings/keys).
- **Gemini** (tem cota grátis): chave em [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
- **OpenAI** ou **Ollama** (local, grátis e offline).

A chave fica guardada criptografada só no seu PC.

## Atualizações

O app procura versão nova ao abrir (no máximo a cada 4 horas) e em **Ajuda → Verificar atualizações**. Quando tem, ele baixa, confere o arquivo, instala e abre de novo sozinho. Seus mapas e configurações continuam onde estão.

## Para desenvolvedores

```
npm install
npm start          # roda o app
npm run dist       # gera instalador e versão portátil em release/
```

**Para publicar uma versão nova:** mude `version` no `package.json`, anote as novidades no `CHANGELOG.md` e envie para o `main`. O GitHub Actions gera o instalador e a versão portátil e publica a release, e os apps instalados recebem a atualização.

### Estrutura

- `src/core`: documento, máscaras, desfazer e geometria
- `src/texgen`: texturas procedurais
- `src/render`: desenho do mapa
- `src/tools`: ferramentas
- `src/assets`: objetos desenhados por código
- `src/ai`: executor e geradores da IA
- `src/export`: imagem e `.dd2vtt`
- `electron`: processo principal (arquivos, chave da IA, atualização)
- `build`: ícones e instalador (NSIS)
- `test`: testes no navegador e no Electron

---

© 2026 Guilherme. As fontes em `app/fonts` usam a SIL Open Font License (`app/fonts/OFL.txt`).
