# Conversor & Compactador de Vídeo (100% Estático / GitHub Pages)

Aplicativo web **100% client-side** (sem servidor, sem banco de dados e sem instalação externa) que roda diretamente no navegador usando **FFmpeg.wasm**.

## Recursos

- **Conversão**: `.mov` (e outros formatos) para **MP4** (H.264/AAC) ou **GIF** (com paleta otimizada em 2 etapas).
- **Compactação mantendo o formato**: Reduza o tamanho de `.mov`, `.mp4`, `.webm`, `.mkv` ou `.gif` sem precisar mudar a extensão.
- **Níveis de compactação**: Sem compactação, Leve, Média, Forte ou Personalizada (CRF, resolução máxima, FPS e remoção de áudio).
- **Privacidade**: Nenhum vídeo é enviado para servidores; todo o processamento acontece localmente na memória do navegador.

## Como testar localmente

Por segurança dos navegadores (Web Workers), abra via servidor HTTP local (não via `file://`):

```bash
python3 -m http.server 8080
```

Depois acesse `http://localhost:8080`.

## Como publicar no GitHub Pages

1. Copie todos os arquivos desta pasta (`index.html`, `styles.css`, `app.js` e a pasta `vendor/`) para o seu repositório no GitHub (na raiz ou em uma subpasta como `/conversor`).
2. Ative o **GitHub Pages** nas configurações do repositório (`Settings > Pages`).
3. Pronto! Não é necessário `npm install` nem etapa de build.
