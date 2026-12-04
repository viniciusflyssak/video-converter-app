(() => {
  const { FFmpeg } = window.FFmpegWASM;
  const { fetchFile, toBlobURL } = window.FFmpegUtil;

  const CORE_CDN_BASES = [
    'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/umd',
    'https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd',
  ];

  // DOM elements
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const fileInfo = document.getElementById('file-info');
  const fileExtBadge = document.getElementById('file-ext-badge');
  const fileNameEl = document.getElementById('file-name');
  const fileSizeEl = document.getElementById('file-size');
  const clearFileBtn = document.getElementById('clear-file-btn');
  const keepFormatDesc = document.getElementById('keep-format-desc');

  const controlsSection = document.getElementById('controls-section');
  const formatButtons = document.querySelectorAll('#format-options .option-card');
  const presetButtons = document.querySelectorAll('#preset-options .preset-btn');
  const presetNoneBtn = document.getElementById('preset-none-btn');

  const customOptions = document.getElementById('custom-options');
  const crfRow = document.getElementById('crf-row');
  const crfSlider = document.getElementById('crf-slider');
  const crfValue = document.getElementById('crf-value');
  const resolutionSelect = document.getElementById('resolution-select');
  const fpsSelect = document.getElementById('fps-select');
  const stripAudioRow = document.getElementById('strip-audio-row');
  const stripAudioCheckbox = document.getElementById('strip-audio');

  const convertBtn = document.getElementById('convert-btn');
  const progressSection = document.getElementById('progress-section');
  const progressStatus = document.getElementById('progress-status');
  const progressPercent = document.getElementById('progress-percent');
  const progressFill = document.getElementById('progress-fill');
  const ffmpegLogs = document.getElementById('ffmpeg-logs');

  const errorSection = document.getElementById('error-section');
  const errorMessage = document.getElementById('error-message');

  const resultSection = document.getElementById('result-section');
  const statOriginal = document.getElementById('stat-original');
  const statOutput = document.getElementById('stat-output');
  const statSavings = document.getElementById('stat-savings');
  const previewContainer = document.getElementById('preview-container');
  const downloadBtn = document.getElementById('download-btn');
  const resetBtn = document.getElementById('reset-btn');

  // App state
  let selectedFile = null;
  let selectedFormat = 'mp4';
  let selectedPreset = 'medium';
  let currentBlobUrl = null;
  let ffmpeg = null;
  let isProcessing = false;

  const PRESET_CONFIGS = {
    none: { crf: 18, maxHeight: 'original', fps: 'original', stripAudio: false },
    low: { crf: 20, maxHeight: 'original', fps: 'original', stripAudio: false, gifFps: 15, gifHeight: 720 },
    medium: { crf: 26, maxHeight: '720', fps: 'original', stripAudio: false, gifFps: 12, gifHeight: 480 },
    high: { crf: 32, maxHeight: '480', fps: 'original', stripAudio: false, gifFps: 10, gifHeight: 360 },
  };

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 2)} ${units[i]}`;
  }

  function getFileExtension(filename) {
    const idx = filename.lastIndexOf('.');
    return idx !== -1 ? filename.slice(idx + 1).toLowerCase() : 'mov';
  }

  function getBaseName(filename) {
    const idx = filename.lastIndexOf('.');
    return idx !== -1 ? filename.slice(0, idx) : filename;
  }

  function getTargetExtension() {
    if (selectedFormat === 'keep') {
      return getFileExtension(selectedFile.name);
    }
    return selectedFormat;
  }

  function getMimeType(ext) {
    const map = {
      mp4: 'video/mp4',
      mov: 'video/quicktime',
      gif: 'image/gif',
      webm: 'video/webm',
      mkv: 'video/x-matroska',
      avi: 'video/x-msvideo',
      m4v: 'video/mp4',
    };
    return map[ext] || 'application/octet-stream';
  }

  function showError(msg) {
    errorMessage.textContent = msg;
    errorSection.classList.remove('hidden');
  }

  function hideError() {
    errorSection.classList.add('hidden');
  }

  function revokeOutputUrl() {
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
    }
  }

  function updateUIForSelection() {
    if (!selectedFile) return;
    const targetExt = getTargetExtension();
    const isGifOutput = targetExt === 'gif';
    const isKeepSameFormat = selectedFormat === 'keep';

    // When keeping the exact same format, "Sem compactação" doesn't make sense.
    presetNoneBtn.disabled = isKeepSameFormat;
    if (isKeepSameFormat && selectedPreset === 'none') {
      selectPreset('medium');
    }

    customOptions.classList.toggle('hidden', selectedPreset !== 'custom');
    crfRow.classList.toggle('hidden', isGifOutput);
    stripAudioRow.classList.toggle('hidden', isGifOutput);
  }

  function selectFormat(format) {
    selectedFormat = format;
    formatButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.format === format);
    });
    updateUIForSelection();
  }

  function selectPreset(preset) {
    selectedPreset = preset;
    presetButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === preset);
    });
    updateUIForSelection();
  }

  function handleFile(file) {
    if (!file) return;
    hideError();
    revokeOutputUrl();
    resultSection.classList.add('hidden');
    progressSection.classList.add('hidden');

    selectedFile = file;
    const ext = getFileExtension(file.name);
    fileExtBadge.textContent = ext.toUpperCase();
    fileNameEl.textContent = file.name;
    fileSizeEl.textContent = formatBytes(file.size);
    keepFormatDesc.textContent = `Compactar mantendo .${ext.toUpperCase()}`;

    dropZone.classList.add('hidden');
    fileInfo.classList.remove('hidden');
    controlsSection.classList.remove('hidden');

    updateUIForSelection();
  }

  function resetAll() {
    if (isProcessing) return;
    selectedFile = null;
    fileInput.value = '';
    revokeOutputUrl();
    previewContainer.innerHTML = '';
    fileInfo.classList.add('hidden');
    controlsSection.classList.add('hidden');
    progressSection.classList.add('hidden');
    resultSection.classList.add('hidden');
    hideError();
    dropZone.classList.remove('hidden');
  }

  async function ensureFFmpegLoaded() {
    if (ffmpeg && ffmpeg.loaded) return;

    ffmpeg = new FFmpeg();
    ffmpeg.on('log', ({ message }) => {
      ffmpegLogs.textContent += `${message}\n`;
      ffmpegLogs.scrollTop = ffmpegLogs.scrollHeight;
    });
    ffmpeg.on('progress', ({ progress }) => {
      const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      progressPercent.textContent = `${pct}%`;
      progressFill.style.width = `${pct}%`;
    });

    progressStatus.textContent = 'Baixando motor FFmpeg.wasm (apenas na 1ª vez)...';
    progressPercent.textContent = '0%';
    progressFill.style.width = '0%';

    let lastErr = null;
    for (const baseURL of CORE_CDN_BASES) {
      try {
        const coreURL = await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript');
        const wasmURL = await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm', true, ({ received, total }) => {
          if (total > 0) {
            const pct = Math.min(100, Math.round((received / total) * 100));
            progressPercent.textContent = `${pct}%`;
            progressFill.style.width = `${pct}%`;
          }
        });
        progressStatus.textContent = 'Inicializando FFmpeg...';
        await ffmpeg.load({ coreURL, wasmURL });
        return;
      } catch (err) {
        lastErr = err;
      }
    }
    throw new Error(`Falha ao carregar FFmpeg.wasm: ${lastErr?.message || 'verifique sua conexão'}`);
  }

  function buildVideoScaleFilter(maxHeight) {
    if (!maxHeight || maxHeight === 'original') return null;
    // Scale down only if video height > maxHeight, keeping aspect ratio and even dimensions
    return `scale=-2:'min(${maxHeight},ih)'`;
  }

  function resolveSettings() {
    if (selectedPreset === 'custom') {
      return {
        crf: Number(crfSlider.value),
        maxHeight: resolutionSelect.value,
        fps: fpsSelect.value,
        stripAudio: stripAudioCheckbox.checked,
      };
    }
    const cfg = PRESET_CONFIGS[selectedPreset];
    return { ...cfg };
  }

  function buildFFmpegArgs(inputName, outputName, targetExt) {
    const cfg = resolveSettings();
    const isNoCompression = selectedPreset === 'none';

    if (targetExt === 'gif') {
      const gifFps = selectedPreset === 'custom'
        ? (cfg.fps === 'original' ? 12 : Number(cfg.fps))
        : (cfg.gifFps || 15);
      const gifHeight = selectedPreset === 'custom'
        ? cfg.maxHeight
        : (cfg.gifHeight ? String(cfg.gifHeight) : 'original');

      const filters = [`fps=${gifFps}`];
      if (gifHeight && gifHeight !== 'original') {
        filters.push(`scale=-2:'min(${gifHeight},ih)':flags=lanczos`);
      }
      const filterChain = `${filters.join(',')},split[s0][s1];[s0]palettegen=stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`;

      return ['-i', inputName, '-vf', filterChain, '-loop', '0', '-y', outputName];
    }

    // Video output (mp4, mov, webm, mkv, etc.)
    const args = ['-i', inputName];
    const vf = [];

    if (!isNoCompression) {
      const scaleFilter = buildVideoScaleFilter(cfg.maxHeight);
      if (scaleFilter) vf.push(scaleFilter);
      if (cfg.fps && cfg.fps !== 'original') vf.push(`fps=${cfg.fps}`);
    }

    if (vf.length > 0) {
      args.push('-vf', vf.join(','));
    }

    if (targetExt === 'webm') {
      args.push('-c:v', 'libvpx', '-crf', String(isNoCompression ? 16 : cfg.crf), '-b:v', '0');
      if (cfg.stripAudio) {
        args.push('-an');
      } else {
        args.push('-c:a', 'libvorbis');
      }
    } else {
      // MP4, MOV, MKV, M4V
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p');
      args.push('-crf', String(isNoCompression ? 18 : cfg.crf));

      if (cfg.stripAudio) {
        args.push('-an');
      } else {
        args.push('-c:a', 'aac', '-b:a', isNoCompression ? '192k' : '128k');
      }

      if (targetExt === 'mp4' || targetExt === 'mov' || targetExt === 'm4v') {
        args.push('-movflags', '+faststart');
      }
    }

    args.push('-y', outputName);
    return args;
  }

  async function runConversion() {
    if (!selectedFile || isProcessing) return;

    isProcessing = true;
    convertBtn.disabled = true;
    clearFileBtn.disabled = true;
    hideError();
    resultSection.classList.add('hidden');
    progressSection.classList.remove('hidden');
    ffmpegLogs.textContent = '';

    const inputExt = getFileExtension(selectedFile.name);
    const targetExt = getTargetExtension();
    const inputName = `input.${inputExt}`;
    const outputName = `output.${targetExt}`;

    try {
      await ensureFFmpegLoaded();

      progressStatus.textContent = 'Carregando vídeo na memória...';
      progressPercent.textContent = '0%';
      progressFill.style.width = '0%';

      await ffmpeg.writeFile(inputName, await fetchFile(selectedFile));

      progressStatus.textContent = `Processando (${inputExt.toUpperCase()} → ${targetExt.toUpperCase()})...`;
      const args = buildFFmpegArgs(inputName, outputName, targetExt);
      ffmpegLogs.textContent += `ffmpeg ${args.join(' ')}\n\n`;

      const exitCode = await ffmpeg.exec(args);
      if (exitCode !== 0) {
        throw new Error(`FFmpeg encerrou com código ${exitCode}. Veja os logs técnicos.`);
      }

      const data = await ffmpeg.readFile(outputName);
      const blob = new Blob([data.buffer], { type: getMimeType(targetExt) });

      revokeOutputUrl();
      currentBlobUrl = URL.createObjectURL(blob);

      // Update stats
      statOriginal.textContent = formatBytes(selectedFile.size);
      statOutput.textContent = formatBytes(blob.size);
      const diffPct = Math.round(((selectedFile.size - blob.size) / selectedFile.size) * 100);
      statSavings.textContent = diffPct >= 0 ? `-${diffPct}%` : `+${Math.abs(diffPct)}%`;

      // Render preview
      previewContainer.innerHTML = '';
      if (targetExt === 'gif') {
        const img = document.createElement('img');
        img.src = currentBlobUrl;
        img.alt = 'Pré-visualização do GIF gerado';
        previewContainer.appendChild(img);
      } else {
        const video = document.createElement('video');
        video.src = currentBlobUrl;
        video.controls = true;
        video.playsInline = true;
        previewContainer.appendChild(video);
      }

      const suffix = selectedFormat === 'keep' ? 'compactado' : 'convertido';
      downloadBtn.href = currentBlobUrl;
      downloadBtn.download = `${getBaseName(selectedFile.name)}_${suffix}.${targetExt}`;

      progressFill.style.width = '100%';
      progressPercent.textContent = '100%';
      progressStatus.textContent = 'Concluído!';
      resultSection.classList.remove('hidden');
    } catch (err) {
      showError(err?.message || 'Erro inesperado ao processar o arquivo.');
    } finally {
      // Free virtual FS memory
      try { await ffmpeg?.deleteFile(inputName); } catch (_) {}
      try { await ffmpeg?.deleteFile(outputName); } catch (_) {}
      isProcessing = false;
      convertBtn.disabled = false;
      clearFileBtn.disabled = false;
    }
  }

  // Event listeners
  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput.click();
    }
  });

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', () => {
    if (fileInput.files.length > 0) {
      handleFile(fileInput.files[0]);
    }
  });

  clearFileBtn.addEventListener('click', resetAll);
  resetBtn.addEventListener('click', resetAll);

  formatButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectFormat(btn.dataset.format));
  });

  presetButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!btn.disabled) selectPreset(btn.dataset.preset);
    });
  });

  crfSlider.addEventListener('input', () => {
    crfValue.textContent = crfSlider.value;
  });

  convertBtn.addEventListener('click', runConversion);
})();
