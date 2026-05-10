const STORAGE_KEY = "beat-ledger-data-v4";
let currentView = "presets";

const state = loadState();

const elements = {
  gameForm: document.getElementById("gameForm"),
  gameName: document.getElementById("gameName"),
  gameNote: document.getElementById("gameNote"),
  gameList: document.getElementById("gameList"),
  activeGameTitle: document.getElementById("activeGameTitle"),
  summary: document.getElementById("summary"),
  emptyState: document.getElementById("emptyState"),
  workspace: document.getElementById("workspace"),
  presetsTabButton: document.getElementById("presetsTabButton"),
  songsTabButton: document.getElementById("songsTabButton"),
  scoresTabButton: document.getElementById("scoresTabButton"),
  presetsView: document.getElementById("presetsView"),
  songsView: document.getElementById("songsView"),
  scoresView: document.getElementById("scoresView"),
  presetCreateForm: document.getElementById("presetCreateForm"),
  presetName: document.getElementById("presetName"),
  presetSourceMode: document.getElementById("presetSourceMode"),
  presetList: document.getElementById("presetList"),
  presetEditorTitle: document.getElementById("presetEditorTitle"),
  presetMetaForm: document.getElementById("presetMetaForm"),
  presetEditName: document.getElementById("presetEditName"),
  presetEditSourceMode: document.getElementById("presetEditSourceMode"),
  rankRuleForm: document.getElementById("rankRuleForm"),
  rankLabel: document.getElementById("rankLabel"),
  rankThreshold: document.getElementById("rankThreshold"),
  rankRuleList: document.getElementById("rankRuleList"),
  scoringConfigForm: document.getElementById("scoringConfigForm"),
  scoringMethod: document.getElementById("scoringMethod"),
  scoringMaxScore: document.getElementById("scoringMaxScore"),
  scoringPrecision: document.getElementById("scoringPrecision"),
  scoringMethodHint: document.getElementById("scoringMethodHint"),
  judgmentForm: document.getElementById("judgmentForm"),
  judgmentLabel: document.getElementById("judgmentLabel"),
  judgmentWeight: document.getElementById("judgmentWeight"),
  judgmentList: document.getElementById("judgmentList"),
  songForm: document.getElementById("songForm"),
  songTitle: document.getElementById("songTitle"),
  songArtist: document.getElementById("songArtist"),
  songDifficulty: document.getElementById("songDifficulty"),
  songLevel: document.getElementById("songLevel"),
  songNotes: document.getElementById("songNotes"),
  playForm: document.getElementById("playForm"),
  playSongId: document.getElementById("playSongId"),
  playOriginalScore: document.getElementById("playOriginalScore"),
  presetApplyList: document.getElementById("presetApplyList"),
  resultPresetInputs: document.getElementById("resultPresetInputs"),
  playDate: document.getElementById("playDate"),
  useCurrentDate: document.getElementById("useCurrentDate"),
  playMemo: document.getElementById("playMemo"),
  songSearch: document.getElementById("songSearch"),
  songTableBody: document.getElementById("songTableBody"),
  playTableHead: document.querySelector(".play-history-table thead"),
  playTableBody: document.getElementById("playTableBody"),
  playListMeta: document.getElementById("playListMeta"),
  playDisplayPresetControl: document.getElementById("playDisplayPresetControl"),
  exportButton: document.getElementById("exportButton"),
  importInput: document.getElementById("importInput"),
  gameCardTemplate: document.getElementById("gameCardTemplate"),
};

elements.gameForm.addEventListener("submit", handleGameSubmit);
elements.presetCreateForm.addEventListener("submit", handlePresetCreate);
elements.presetMetaForm.addEventListener("submit", handlePresetMetaSave);
elements.rankRuleForm.addEventListener("submit", handleRankRuleSubmit);
elements.scoringConfigForm.addEventListener("submit", handleScoringConfigSubmit);
elements.scoringMethod.addEventListener("change", updateScoringMethodHint);
elements.judgmentForm.addEventListener("submit", handleJudgmentSubmit);
elements.songForm.addEventListener("submit", handleSongSubmit);
elements.playForm.addEventListener("submit", handlePlaySubmit);
elements.presetsTabButton.addEventListener("click", () => setCurrentView("presets"));
elements.songsTabButton.addEventListener("click", () => setCurrentView("songs"));
elements.scoresTabButton.addEventListener("click", () => setCurrentView("scores"));
elements.playSongId.addEventListener("change", renderResultPresetInputs);
elements.presetApplyList.addEventListener("change", renderResultPresetInputs);
elements.resultPresetInputs.addEventListener("input", updateResultPreviews);
elements.resultPresetInputs.addEventListener("change", updateResultPreviews);
elements.useCurrentDate.addEventListener("change", syncPlayDateInput);
elements.songSearch.addEventListener("input", renderActiveGame);
elements.exportButton.addEventListener("click", exportData);
elements.importInput.addEventListener("change", importData);

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

render();

function loadState() {
  const fallback = {
    games: [],
    activeGameId: "",
  };

  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem("beat-ledger-data-v3") ||
      localStorage.getItem("beat-ledger-data-v2") ||
      localStorage.getItem("beat-ledger-data-v1");

    if (!raw) {
      return fallback;
    }

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.games)) {
      return fallback;
    }

    const games = parsed.games.map(normalizeGame);
    const requestedActiveId = typeof parsed.activeGameId === "string" ? parsed.activeGameId : "";
    const activeGameId = games.some((game) => game.id === requestedActiveId)
      ? requestedActiveId
      : games[0]?.id || "";

    return {
      games,
      activeGameId,
    };
  } catch {
    return fallback;
  }
}

function normalizeGame(game) {
  const rawPresets = buildPresetsFromGame(game);
  const judgmentPattern = normalizeJudgmentPattern(game.judgmentPattern, rawPresets);
  const presets = rawPresets.map((preset) => syncPresetToJudgmentPattern(preset, judgmentPattern));
  const defaultPresetId = presets[0]?.id || crypto.randomUUID();
  const songs = Array.isArray(game.songs) ? game.songs.map((song) => normalizeSong(song, defaultPresetId)) : [];

  return {
    id: safeString(game.id) || crypto.randomUUID(),
    name: safeString(game.name) || "名称未設定",
    note: safeString(game.note),
    judgmentPattern,
    activePresetId: presets.some((preset) => preset.id === safeString(game.activePresetId))
      ? safeString(game.activePresetId)
      : defaultPresetId,
    displayPresetId: presets.some((preset) => preset.id === safeString(game.displayPresetId))
      ? safeString(game.displayPresetId)
      : defaultPresetId,
    showBestOnly: game.showBestOnly !== false,
    warnOnNotesMismatch: Boolean(game.warnOnNotesMismatch),
    presets,
    songs,
  };
}

function buildPresetsFromGame(game) {
  if (Array.isArray(game.presets) && game.presets.length) {
    return game.presets.map(normalizePreset);
  }

  const legacySourceMode = inferLegacySourceMode(game);
  return [
    normalizePreset({
      id: crypto.randomUUID(),
      name: "既定プリセット",
      sourceMode: legacySourceMode,
      rankRules: Array.isArray(game.rankRules) ? game.rankRules : Array.isArray(game.ranks) ? game.ranks : [],
      scoringConfig: game.scoringConfig ?? {
        method: "ex",
        maxScore: 1000000,
        precision: 2,
        judgmentRules: Array.isArray(game.judgmentRules) ? game.judgmentRules : defaultJudgmentRules(),
      },
    }),
  ];
}

function inferLegacySourceMode(game) {
  for (const song of Array.isArray(game.songs) ? game.songs : []) {
    for (const score of Array.isArray(song.scores) ? song.scores : []) {
      if (safeString(score.entryMode) === "result") {
        return "result";
      }
    }
  }
  return "manual";
}

function normalizePreset(preset) {
  return {
    id: safeString(preset.id) || crypto.randomUUID(),
    name: safeString(preset.name) || "新しいプリセット",
    sourceMode: normalizeSourceMode(preset.sourceMode),
    rankRules: normalizeRankRules(preset.rankRules),
    scoringConfig: normalizeScoringConfig(preset.scoringConfig),
  };
}

function normalizeScoringConfig(config) {
  const source = config ?? {};
  const judgmentRules = Array.isArray(source.judgmentRules) && source.judgmentRules.length
    ? source.judgmentRules.map(normalizeJudgmentRule).filter((rule) => rule.label && Number.isFinite(rule.weight))
    : defaultJudgmentRules();

  return {
    method: source.method === "normalized" ? "normalized" : "ex",
    maxScore: normalizeFiniteNumber(source.maxScore, 1000000),
    precision: normalizePrecision(source.precision, 2),
    judgmentRules,
  };
}

function normalizeSong(song, defaultPresetId) {
  const legacyScores = Array.isArray(song.scores) ? song.scores : [];
  const plays = Array.isArray(song.plays)
    ? song.plays.map(normalizePlay)
    : legacyScores.map((score) => normalizeLegacyScoreAsPlay(score, defaultPresetId));

  return {
    id: safeString(song.id) || crypto.randomUUID(),
    title: safeString(song.title) || "曲名未設定",
    artist: safeString(song.artist),
    difficulty: safeString(song.difficulty),
    level: safeString(song.level),
    notes: normalizeFiniteNumber(song.notes, NaN),
    createdAt: safeString(song.createdAt) || new Date().toISOString(),
    plays,
  };
}

function normalizePlay(play) {
  const appliedPresetIds = Array.isArray(play.appliedPresetIds) ? play.appliedPresetIds.map(safeString).filter(Boolean) : [];
  const displayPresetId = safeString(play.displayPresetId) || appliedPresetIds[0] || "";
  return {
    id: safeString(play.id) || crypto.randomUUID(),
    originalScoreValue: safeString(play.originalScoreValue),
    originalScoreNumeric: readNumericScore(play.originalScoreNumeric ?? play.originalScoreValue),
    presetInputs: normalizePresetInputs(play.presetInputs),
    appliedPresetIds,
    displayPresetId,
    playedAt: safeString(play.playedAt),
    memo: safeString(play.memo),
    createdAt: safeString(play.createdAt) || new Date().toISOString(),
  };
}

function normalizeLegacyScoreAsPlay(score, presetId) {
  const mode = safeString(score.entryMode) === "result" ? "result" : "manual";
  const presetInputs = {};

  if (mode === "result") {
    presetInputs[presetId] = {
      resultBreakdown: normalizeBreakdown(score.resultBreakdown),
      snapshotScoreValue: safeString(score.value),
      snapshotNumericValue: readNumericScore(score.numericValue ?? score.value),
    };
  }

  return {
    id: safeString(score.id) || crypto.randomUUID(),
    originalScoreValue: mode === "manual" ? safeString(score.value) : "",
    originalScoreNumeric: mode === "manual" ? readNumericScore(score.numericValue ?? score.value) : NaN,
    presetInputs,
    appliedPresetIds: [presetId],
    displayPresetId: presetId,
    playedAt: safeString(score.playedAt),
    memo: safeString(score.memo),
    createdAt: safeString(score.createdAt) || new Date().toISOString(),
  };
}

function normalizePresetInputs(value) {
  if (!value || typeof value !== "object") {
    return {};
  }

  const normalized = {};
  for (const [presetId, presetInput] of Object.entries(value)) {
    const key = safeString(presetId);
    if (!key || !presetInput || typeof presetInput !== "object") {
      continue;
    }
    normalized[key] = {
      resultBreakdown: normalizeBreakdown(presetInput.resultBreakdown),
      snapshotScoreValue: safeString(presetInput.snapshotScoreValue),
      snapshotNumericValue: readNumericScore(presetInput.snapshotNumericValue ?? presetInput.snapshotScoreValue),
    };
  }
  return normalized;
}

function normalizeRankRules(rules) {
  if (!Array.isArray(rules)) {
    return [];
  }

  return rules
    .map((rule) => ({
      id: safeString(rule.id) || crypto.randomUUID(),
      label: safeString(rule.label ?? rule.rank),
      minScore: readNumericScore(rule.minScore ?? rule.threshold),
    }))
    .filter((rule) => rule.label && Number.isFinite(rule.minScore))
    .sort((a, b) => b.minScore - a.minScore);
}

function normalizeJudgmentRule(rule) {
  return {
    id: safeString(rule.id) || crypto.randomUUID(),
    label: safeString(rule.label),
    weight: readNumericScore(rule.weight),
  };
}

function normalizeBreakdown(value) {
  if (!value || typeof value !== "object") {
    return {};
  }

  const normalized = {};
  for (const [key, count] of Object.entries(value)) {
    const safeKey = safeString(key);
    const numeric = Number(count);
    if (safeKey && Number.isFinite(numeric) && numeric >= 0) {
      normalized[safeKey] = numeric;
    }
  }
  return normalized;
}

function defaultJudgmentRules() {
  return [
    { id: crypto.randomUUID(), label: "Perfect", weight: 1 },
    { id: crypto.randomUUID(), label: "Great", weight: 0.8 },
    { id: crypto.randomUUID(), label: "Good", weight: 0.5 },
    { id: crypto.randomUUID(), label: "Miss", weight: 0 },
  ];
}

function normalizeJudgmentPattern(pattern, presets) {
  if (Array.isArray(pattern) && pattern.length) {
    return pattern
      .map((item) => {
        if (typeof item === "string") {
          return { id: crypto.randomUUID(), label: item };
        }
        return {
          id: safeString(item?.id) || crypto.randomUUID(),
          label: safeString(item?.label),
        };
      })
      .filter((item) => item.label);
  }

  const firstPreset = presets[0];
  if (firstPreset?.scoringConfig?.judgmentRules?.length) {
    return firstPreset.scoringConfig.judgmentRules.map((rule) => ({
      id: crypto.randomUUID(),
      label: rule.label,
    }));
  }

  return defaultJudgmentRules().map((rule) => ({
    id: crypto.randomUUID(),
    label: rule.label,
  }));
}

function syncPresetToJudgmentPattern(preset, judgmentPattern) {
  const map = new Map(preset.scoringConfig.judgmentRules.map((rule) => [rule.label, rule]));
  preset.scoringConfig.judgmentRules = judgmentPattern.map((item) => {
    const existing = map.get(item.label);
    return {
      id: existing?.id || crypto.randomUUID(),
      label: item.label,
      weight: Number.isFinite(existing?.weight) ? existing.weight : 0,
    };
  });
  return preset;
}

function createDefaultPreset(name, sourceMode) {
  return normalizePreset({
    id: crypto.randomUUID(),
    name,
    sourceMode,
    rankRules: [],
    scoringConfig: {
      method: "ex",
      maxScore: 1000000,
      precision: 2,
      judgmentRules: defaultJudgmentRules(),
    },
  });
}

function normalizeSourceMode(value) {
  return value === "result" ? "result" : "manual";
}

function normalizeFiniteNumber(value, fallback) {
  const numeric = typeof value === "number" ? value : readNumericScore(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function normalizePrecision(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return Math.max(0, Math.min(6, Math.floor(numeric)));
}

function safeString(value) {
  return typeof value === "string" ? value : "";
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function handleGameSubmit(event) {
  event.preventDefault();
  const name = elements.gameName.value.trim();
  if (!name) {
    return;
  }

  const manualPreset = createDefaultPreset("オリジナルスコア", "manual");
  const resultPreset = createDefaultPreset("ゲーム独自スコア", "result");

  const game = {
    id: crypto.randomUUID(),
    name,
    note: elements.gameNote.value.trim(),
    judgmentPattern: defaultJudgmentRules().map((rule) => ({ id: crypto.randomUUID(), label: rule.label })),
    activePresetId: manualPreset.id,
    presets: [manualPreset, resultPreset],
    songs: [],
  };

  state.games.unshift(game);
  state.activeGameId = game.id;
  saveState();
  elements.gameForm.reset();
  render();
}

function handlePresetCreate(event) {
  event.preventDefault();
  const game = getActiveGame();
  if (!game) {
    return;
  }

  const name = elements.presetName.value.trim();
  if (!name) {
    return;
  }

  const preset = createDefaultPreset(name, normalizeSourceMode(elements.presetSourceMode.value));
  preset.scoringConfig.judgmentRules = game.judgmentPattern.map((item) => ({
    id: crypto.randomUUID(),
    label: item.label,
    weight: 0,
  }));
  game.presets.push(preset);
  game.activePresetId = preset.id;
  saveState();
  elements.presetCreateForm.reset();
  elements.presetSourceMode.value = "manual";
  renderActiveGame();
}

function handlePresetMetaSave(event) {
  event.preventDefault();
  const preset = getActivePreset();
  if (!preset) {
    return;
  }

  const name = elements.presetEditName.value.trim();
  if (!name) {
    window.alert("プリセット名を入力してください。");
    return;
  }

  preset.name = name;
  preset.sourceMode = normalizeSourceMode(elements.presetEditSourceMode.value);
  saveState();
  renderActiveGame();
}

function handleRankRuleSubmit(event) {
  event.preventDefault();
  const preset = getActivePreset();
  if (!preset) {
    return;
  }

  const label = elements.rankLabel.value.trim();
  const minScore = readNumericScore(elements.rankThreshold.value);
  if (!label || !Number.isFinite(minScore)) {
    window.alert("ランク名としきい値を入力してください。");
    return;
  }

  preset.rankRules.push({
    id: crypto.randomUUID(),
    label,
    minScore,
  });
  preset.rankRules.sort((a, b) => b.minScore - a.minScore);
  saveState();
  elements.rankRuleForm.reset();
  renderActiveGame();
}

function handleScoringConfigSubmit(event) {
  event.preventDefault();
  const preset = getActivePreset();
  if (!preset) {
    return;
  }

  const maxScore = normalizeFiniteNumber(elements.scoringMaxScore.value, NaN);
  const precision = normalizePrecision(elements.scoringPrecision.value, NaN);
  if (!Number.isFinite(maxScore) || maxScore <= 0) {
    window.alert("満点スコアには 0 より大きい数値を入力してください。");
    return;
  }
  if (!Number.isFinite(precision)) {
    window.alert("小数点以下の有効桁数を入力してください。");
    return;
  }

  preset.scoringConfig.method = elements.scoringMethod.value === "normalized" ? "normalized" : "ex";
  preset.scoringConfig.maxScore = maxScore;
  preset.scoringConfig.precision = precision;
  saveState();
  renderActiveGame();
}

function handleJudgmentSubmit(event) {
  event.preventDefault();
  const game = getActiveGame();
  const preset = getActivePreset();
  if (!preset || !game) {
    return;
  }

  const label = elements.judgmentLabel.value.trim();
  const weight = readNumericScore(elements.judgmentWeight.value);
  if (!label || !Number.isFinite(weight)) {
    window.alert("判定名と係数を入力してください。");
    return;
  }

  const existingPattern = game.judgmentPattern.find((item) => item.label === label);
  if (existingPattern) {
    const activeRule = preset.scoringConfig.judgmentRules.find((rule) => rule.label === label);
    if (activeRule) {
      activeRule.weight = weight;
    }
  } else {
    game.judgmentPattern.push({
      id: crypto.randomUUID(),
      label,
    });
    for (const item of game.presets) {
      item.scoringConfig.judgmentRules.push({
        id: crypto.randomUUID(),
        label,
        weight: item.id === preset.id ? weight : 0,
      });
    }
  }
  saveState();
  elements.judgmentForm.reset();
  renderActiveGame();
}

function handleSongSubmit(event) {
  event.preventDefault();
  const game = getActiveGame();
  if (!game) {
    return;
  }

  const title = elements.songTitle.value.trim();
  if (!title) {
    return;
  }

  game.songs.unshift({
    id: crypto.randomUUID(),
    title,
    artist: elements.songArtist.value.trim(),
    difficulty: elements.songDifficulty.value.trim(),
    level: elements.songLevel.value.trim(),
    notes: normalizeFiniteNumber(elements.songNotes.value, NaN),
    createdAt: new Date().toISOString(),
    plays: [],
  });

  saveState();
  elements.songForm.reset();
  renderActiveGame();
}

function handlePlaySubmit(event) {
  event.preventDefault();
  const game = getActiveGame();
  const song = getSelectedSong();
  if (!game || !song) {
    return;
  }

  const selectedPresetIds = getSelectedPresetIdsFromForm();
  if (!selectedPresetIds.length) {
    window.alert("適用するプリセットを1つ以上選んでください。");
    return;
  }

  const originalScoreValue = elements.playOriginalScore.value.trim();
  const originalScoreNumeric = readNumericScore(originalScoreValue);
  const presetInputs = {};
  const resultBreakdown = readSharedResultBreakdownFromForm(game);
  const resultTotal = getResultBreakdownTotal(resultBreakdown);
  const hasResultPreset = selectedPresetIds.some((presetId) => {
    const preset = game.presets.find((item) => item.id === presetId);
    return preset?.sourceMode === "result";
  });

  if ((!Number.isFinite(song.notes) || song.notes <= 0) && hasResultPreset && resultTotal > 0) {
    song.notes = resultTotal;
  }

  for (const presetId of selectedPresetIds) {
    const preset = game.presets.find((item) => item.id === presetId);
    if (!preset) {
      continue;
    }

    if (preset.sourceMode === "manual") {
      if (!originalScoreValue) {
        window.alert(`「${preset.name}」はオリジナルスコア入力を使うため、スコアを入力してください。`);
        return;
      }
      continue;
    }

    const conversion = calculateConvertedScoreFromBreakdown(preset, song, resultBreakdown, {
      warnOnNotesMismatch: game.warnOnNotesMismatch,
    });
    if (!conversion.ok) {
      window.alert(`「${preset.name}」: ${conversion.message}`);
      return;
    }
    presetInputs[preset.id] = {
      resultBreakdown,
      snapshotScoreValue: formatConvertedScore(conversion.value, preset.scoringConfig.precision),
      snapshotNumericValue: conversion.value,
    };
  }

  if (!originalScoreValue && !Object.keys(presetInputs).length) {
    window.alert("オリジナルスコアか、少なくとも1つのリザルト入力を入れてください。");
    return;
  }

  song.plays.unshift({
    id: crypto.randomUUID(),
    originalScoreValue,
    originalScoreNumeric,
    presetInputs,
    appliedPresetIds: selectedPresetIds,
    displayPresetId: selectedPresetIds[0],
    playedAt: elements.useCurrentDate.checked ? getLocalTodayString() : elements.playDate.value,
    memo: elements.playMemo.value.trim(),
    createdAt: new Date().toISOString(),
  });

  saveState();
  elements.playForm.reset();
  elements.useCurrentDate.checked = true;
  syncPlayDateInput();
  renderActiveGame();
}

function render() {
  renderGameList();
  renderActiveGame();
  updateViewVisibility();
  syncPlayDateInput();
}

function renderGameList() {
  elements.gameList.innerHTML = "";

  if (!state.games.length) {
    elements.gameList.innerHTML = '<p class="muted">まだゲームDBがありません。</p>';
    return;
  }

  for (const game of state.games) {
    const fragment = elements.gameCardTemplate.content.cloneNode(true);
    const card = fragment.querySelector(".game-card");
    const selectButton = fragment.querySelector(".game-select");
    const deleteButton = fragment.querySelector(".icon-button");
    selectButton.innerHTML = `<strong>${escapeHtml(game.name)}</strong><span>${escapeHtml(game.note || `${game.songs.length}曲 / プリセット${game.presets.length}件`)}</span>`;

    if (game.id === state.activeGameId) {
      card.classList.add("active");
    }

    selectButton.addEventListener("click", () => {
      state.activeGameId = game.id;
      saveState();
      render();
    });

    deleteButton.addEventListener("click", () => {
      const confirmed = window.confirm(`「${game.name}」を削除しますか？`);
      if (!confirmed) {
        return;
      }
      state.games = state.games.filter((item) => item.id !== game.id);
      if (state.activeGameId === game.id) {
        state.activeGameId = state.games[0]?.id || "";
      }
      saveState();
      render();
    });

    elements.gameList.appendChild(fragment);
  }
}

function renderActiveGame() {
  const game = getActiveGame();
  clearWorkspace();

  if (!game) {
    elements.activeGameTitle.textContent = "ゲームを選択してください";
    elements.summary.textContent = "";
    elements.emptyState.classList.remove("hidden");
    elements.workspace.classList.add("hidden");
    updateViewVisibility();
    return;
  }

  state.activeGameId = game.id;
  ensureActivePreset(game);
  elements.activeGameTitle.textContent = game.name;
  elements.summary.textContent = `${game.songs.length}曲 / 総プレイ ${countPlays(game)}件 / プリセット ${game.presets.length}件`;
  elements.emptyState.classList.add("hidden");
  elements.workspace.classList.remove("hidden");

  renderPresetList(game);
  renderPresetEditor(game);
  renderSongOptions(game);
  renderSongCatalog(game);
  renderPlayHistory(game);
  updateViewVisibility();
}

function clearWorkspace() {
  elements.presetList.innerHTML = "";
  elements.rankRuleList.innerHTML = "";
  elements.judgmentList.innerHTML = "";
  elements.playSongId.innerHTML = "";
  elements.presetApplyList.innerHTML = "";
  elements.resultPresetInputs.innerHTML = "";
  elements.songTableBody.innerHTML = "";
  elements.playTableBody.innerHTML = "";
  elements.playListMeta.textContent = "";
  elements.playDisplayPresetControl.innerHTML = "";
}

function renderPresetList(game) {
  for (const preset of game.presets) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td class="score-cell">${escapeHtml(preset.name)}</td>
      <td><span class="source-badge ${escapeHtml(preset.sourceMode)}">${escapeHtml(sourceModeLabel(preset.sourceMode))}</span></td>
      <td>${escapeHtml(String(preset.rankRules.length))}</td>
      <td>${escapeHtml(String(preset.scoringConfig.judgmentRules.length))}</td>
      <td></td>
    `;

    const actionCell = row.lastElementChild;

    const selectButton = document.createElement("button");
    selectButton.className = "button secondary";
    selectButton.type = "button";
    selectButton.textContent = preset.id === game.activePresetId ? "編集中" : "編集";
    selectButton.addEventListener("click", () => {
      game.activePresetId = preset.id;
      saveState();
      renderActiveGame();
    });
    actionCell.appendChild(selectButton);

    const deleteButton = document.createElement("button");
    deleteButton.className = "icon-button danger";
    deleteButton.type = "button";
    deleteButton.title = "削除";
    deleteButton.textContent = "×";
    deleteButton.addEventListener("click", () => {
      if (game.presets.length <= 1) {
        window.alert("最後のプリセットは削除できません。");
        return;
      }

      const confirmed = window.confirm(`「${preset.name}」を削除しますか？`);
      if (!confirmed) {
        return;
      }

      game.presets = game.presets.filter((item) => item.id !== preset.id);
      if (game.displayPresetId === preset.id) {
        game.displayPresetId = game.presets[0]?.id || "";
      }
      for (const song of game.songs) {
        for (const play of song.plays) {
          play.appliedPresetIds = play.appliedPresetIds.filter((id) => id !== preset.id);
          delete play.presetInputs[preset.id];
        }
      }

      ensureActivePreset(game);
      saveState();
      renderActiveGame();
    });
    actionCell.appendChild(deleteButton);
    elements.presetList.appendChild(row);
  }
}

function renderPresetEditor(game) {
  const preset = getActivePreset();
  if (!preset) {
    return;
  }

  elements.presetEditorTitle.textContent = `プリセット設定: ${preset.name}`;
  elements.presetEditName.value = preset.name;
  elements.presetEditSourceMode.value = preset.sourceMode;
  elements.scoringMethod.value = preset.scoringConfig.method;
  elements.scoringMaxScore.value = String(preset.scoringConfig.maxScore);
  elements.scoringPrecision.value = String(preset.scoringConfig.precision);
  updateScoringMethodHint();

  if (!preset.rankRules.length) {
    elements.rankRuleList.innerHTML = '<tr><td colspan="3" class="muted">まだしきい値がありません。</td></tr>';
  } else {
    for (const rule of preset.rankRules) {
      const row = document.createElement("tr");
      row.innerHTML = `
        <td><span class="rank-badge">${escapeHtml(rule.label)}</span></td>
        <td>${escapeHtml(formatThreshold(rule.minScore))}</td>
        <td><button class="icon-button danger" type="button" title="削除">×</button></td>
      `;
      row.querySelector("button").addEventListener("click", () => {
        preset.rankRules = preset.rankRules.filter((item) => item.id !== rule.id);
        saveState();
        renderActiveGame();
      });
      elements.rankRuleList.appendChild(row);
    }
  }

    if (!preset.scoringConfig.judgmentRules.length) {
      elements.judgmentList.innerHTML = '<tr><td colspan="3" class="muted">まだ判定係数がありません。</td></tr>';
    } else {
      for (const rule of preset.scoringConfig.judgmentRules) {
        const row = document.createElement("tr");
        row.innerHTML = `
          <td>${escapeHtml(rule.label)}</td>
          <td><input inputmode="decimal" value="${escapeHtml(String(rule.weight))}"></td>
          <td><button class="icon-button danger" type="button" title="削除">×</button></td>
        `;
        row.querySelector("input").addEventListener("change", (event) => {
          const numeric = readNumericScore(event.target.value);
          if (!Number.isFinite(numeric)) {
            event.target.value = String(rule.weight);
            window.alert("係数には数値を入力してください。");
            return;
          }
          rule.weight = numeric;
          saveState();
          renderResultPresetInputs();
        });
        row.querySelector("button").addEventListener("click", () => {
          removeJudgmentPattern(game, rule.label);
          saveState();
          renderActiveGame();
        });
        elements.judgmentList.appendChild(row);
    }
  }
}

function renderSongOptions(game) {
  if (!game.songs.length) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "先に楽曲を追加してください";
    elements.playSongId.appendChild(option);
  } else {
    for (const song of game.songs) {
      const option = document.createElement("option");
      option.value = song.id;
      option.textContent = buildSongSelectLabel(song);
      elements.playSongId.appendChild(option);
    }
  }

  renderPresetApplyList(game);
  renderResultPresetInputs();
}

function renderPresetApplyList(game) {
  if (!game.presets.length) {
    elements.presetApplyList.innerHTML = '<p class="muted">プリセットがありません。</p>';
    return;
  }

  for (const preset of game.presets) {
    const label = document.createElement("label");
    label.className = "choice-chip";
    label.innerHTML = `
      <input type="checkbox" data-apply-preset="${escapeHtml(preset.id)}" checked>
      <span>${escapeHtml(preset.name)}</span>
      <span class="source-badge ${escapeHtml(preset.sourceMode)}">${escapeHtml(sourceModeLabel(preset.sourceMode))}</span>
    `;
    elements.presetApplyList.appendChild(label);
  }
}

function renderResultPresetInputs() {
  const game = getActiveGame();
  const song = getSelectedSong();
  elements.resultPresetInputs.innerHTML = "";

  if (!game) {
    return;
  }

  const resultPresets = getSelectedResultPresets(game);
  if (!resultPresets.length) {
    return;
  }

  const block = document.createElement("section");
  block.className = "result-block";

  const header = document.createElement("div");
  header.className = "result-block-header";
  header.innerHTML = `
    <div>
      <h4>リザルト入力</h4>
      <p class="preset-hint">判定入力はゲーム共通で1回だけ行い、選択中の換算プリセットすべてに適用します。</p>
    </div>
  `;
  block.appendChild(header);

  const noteCard = document.createElement("div");
  noteCard.className = "preset-summary-card";
  const previewNotes = resolveEffectiveSongNotes(song, readSharedResultBreakdownFromForm(game));
  noteCard.innerHTML = `
    <span class="muted">参照ノーツ数</span>
    <strong data-preview-notes>${escapeHtml(formatSongNotes(previewNotes))}</strong>
    <span class="muted" data-preview-notes-hint>${escapeHtml(song ? buildSongNotesHint(song, previewNotes) : "楽曲を選択してください。")}</span>
  `;
  block.appendChild(noteCard);

  const warningLabel = document.createElement("label");
  warningLabel.className = "checkbox-row";
  warningLabel.innerHTML = `
    <span>ノーツ数チェック</span>
    <span><input type="checkbox" data-notes-warning-toggle ${game.warnOnNotesMismatch ? "checked" : ""}> ノーツ数に矛盾があるときに注意する</span>
  `;
  warningLabel.querySelector("input").addEventListener("change", (event) => {
    game.warnOnNotesMismatch = event.target.checked;
    saveState();
    updateResultPreviews();
  });
  block.appendChild(warningLabel);

  const fields = document.createElement("div");
  fields.className = "grid-form";
  for (const rule of game.judgmentPattern) {
    const label = document.createElement("label");
    label.innerHTML = `
      <span>${escapeHtml(rule.label)}</span>
      <input
        inputmode="numeric"
        placeholder="0"
        value="0"
        data-shared-judgment-label="${escapeHtml(rule.label)}"
      >
    `;
    fields.appendChild(label);
  }
  block.appendChild(fields);

  const previewList = document.createElement("div");
  previewList.className = "stack-form";
  for (const preset of resultPresets) {
    const preview = document.createElement("div");
    preview.className = "result-block-header";
    preview.innerHTML = `
      <div>
        <h4>${escapeHtml(preset.name)}</h4>
        <p class="preset-hint">${escapeHtml(resultMethodLabel(preset.scoringConfig.method))}</p>
      </div>
      <div class="result-preview">
        <span class="muted">換算スコア</span>
        <strong data-preview-score="${escapeHtml(preset.id)}">-</strong>
        <span class="muted" data-preview-detail="${escapeHtml(preset.id)}"></span>
      </div>
    `;
    previewList.appendChild(preview);
  }
  block.appendChild(previewList);

  elements.resultPresetInputs.appendChild(block);
  updateResultPreviews();
}
function renderSongCatalog(game) {
  const filteredSongs = filterSongs(game.songs, elements.songSearch.value.trim());

  if (!game.songs.length) {
    elements.songTableBody.innerHTML = '<tr><td colspan="7" class="muted">まだ楽曲がありません。上のフォームから追加できます。</td></tr>';
    return;
  }

  if (!filteredSongs.length) {
    elements.songTableBody.innerHTML = '<tr><td colspan="7" class="muted">検索条件に合う楽曲がありません。</td></tr>';
    return;
  }

  for (const song of filteredSongs) {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td class="score-cell">${escapeHtml(song.title)}</td>
      <td>${escapeHtml(song.artist || "-")}</td>
      <td>${escapeHtml(song.difficulty || "-")}</td>
      <td>${escapeHtml(song.level || "-")}</td>
      <td>${escapeHtml(formatSongNotes(song.notes))}</td>
      <td>${escapeHtml(String(song.plays.length))}</td>
      <td><button class="icon-button danger" type="button" title="削除">×</button></td>
    `;
    row.querySelector("button").addEventListener("click", () => {
      const confirmed = window.confirm(`「${song.title}」を削除しますか？`);
      if (!confirmed) {
        return;
      }
      game.songs = game.songs.filter((item) => item.id !== song.id);
      saveState();
      renderActiveGame();
    });
    elements.songTableBody.appendChild(row);
  }
}

function renderPlayHistory(game) {
  const query = elements.songSearch.value.trim();
  const rows = [];
  const displayPresetId = resolveGameDisplayPresetId(game);
  const displayPreset = displayPresetId ? game.presets.find((item) => item.id === displayPresetId) : null;

  for (const song of game.songs) {
    if (query && !matchesSong(song, query)) {
      continue;
    }

    if (game.showBestOnly) {
      const bestPlay = selectBestPlayForSong(song, displayPreset);
      if (bestPlay) {
        rows.push({ song, play: bestPlay });
      }
    } else {
      for (const play of song.plays) {
        rows.push({ song, play });
      }
    }
  }

  rows.sort((a, b) => b.play.createdAt.localeCompare(a.play.createdAt));
  elements.playListMeta.textContent = `${rows.length}件表示`;
  renderPlayDisplayPresetControl(game);
  renderPlayTableHeader(game);

  if (!rows.length) {
    elements.playTableBody.innerHTML = `<tr><td colspan="${7 + game.judgmentPattern.length}" class="muted">まだプレイ記録がありません。</td></tr>`;
    return;
  }

  for (const { song, play } of rows) {
    const row = document.createElement("tr");
    const cells = [
      `<td class="score-cell col-song">${escapeHtml(song.title)}</td>`,
      `<td class="col-chart">${escapeHtml(joinSongMeta(song) || "-")}</td>`,
      `<td class="col-score">${escapeHtml(play.originalScoreValue || "-")}</td>`,
      ...game.judgmentPattern.map((rule) => `<td class="col-judgment">${escapeHtml(formatPlayResultCount(play, rule.label))}</td>`),
      `<td class="col-result">${buildPresetOutcomeMarkup(game, song, play)}</td>`,
      `<td class="col-date">${escapeHtml(play.playedAt || "-")}</td>`,
      `<td class="col-memo">${escapeHtml(play.memo || "-")}</td>`,
      '<td class="action-col"><button class="icon-button danger" type="button" title="削除">×</button></td>',
    ];
    row.innerHTML = cells.join("");

    row.querySelector("button").addEventListener("click", () => {
      song.plays = song.plays.filter((item) => item.id !== play.id);
      saveState();
      renderActiveGame();
    });
    elements.playTableBody.appendChild(row);
  }
}

function renderPlayTableHeader(game) {
  const presetId = resolveGameDisplayPresetId(game);
  const preset = presetId ? game.presets.find((item) => item.id === presetId) : null;
  const topRow = [
    '<tr>',
    '<th class="col-song" rowspan="2">曲名</th>',
    '<th class="col-chart" rowspan="2">譜面</th>',
    '<th class="col-score" rowspan="2">元スコア</th>',
  ];

  if (game.judgmentPattern.length) {
    topRow.push(`<th class="col-judgment-group" colspan="${game.judgmentPattern.length}">判定</th>`);
  }

  topRow.push(
    `<th class="col-result" rowspan="2">${escapeHtml(preset ? `結果 (${preset.name})` : "結果")}</th>`,
    '<th class="col-date" rowspan="2">達成日</th>',
    '<th class="col-memo" rowspan="2">メモ</th>',
    '<th class="action-col" rowspan="2">操作</th>',
    '</tr>',
  );

  const judgmentRow = game.judgmentPattern.length
    ? `<tr>${game.judgmentPattern
        .map((rule) => `<th class="col-judgment">${escapeHtml(rule.label)}</th>`)
        .join("")}</tr>`
    : "";

  elements.playTableHead.innerHTML = `${topRow.join("")}${judgmentRow}`;
}

function buildPresetOutcomeMarkup(game, song, play) {
  const presetId = resolveGameDisplayPresetId(game);
  const preset = presetId ? game.presets.find((item) => item.id === presetId) : null;

  if (!preset) {
    return '<span class="muted">-</span>';
  }

  const outcome = computePresetOutcome(preset, song, play);
  return escapeHtml(outcome.text);
}

function renderPlayDisplayPresetControl(game) {
  elements.playDisplayPresetControl.innerHTML = "";

  const bestOnlyLabel = document.createElement("label");
  bestOnlyLabel.className = "checkbox-row compact-check";
  bestOnlyLabel.innerHTML = `
    <span><input type="checkbox" data-best-only-toggle ${game.showBestOnly ? "checked" : ""}> 楽曲ごとにベスト1件のみ表示</span>
  `;
  bestOnlyLabel.querySelector("input").addEventListener("change", (event) => {
    game.showBestOnly = event.target.checked;
    saveState();
    renderActiveGame();
  });
  elements.playDisplayPresetControl.appendChild(bestOnlyLabel);

  const details = document.createElement("details");
  details.className = "preset-edit-details";
  const summary = document.createElement("summary");
  summary.textContent = "表示プリセット変更";
  details.appendChild(summary);

  const list = document.createElement("div");
  list.className = "preset-toggle-list";
  const currentPresetId = resolveGameDisplayPresetId(game);

  for (const preset of game.presets) {
    const label = document.createElement("label");
    label.className = "preset-toggle-row";
    const checked = currentPresetId === preset.id ? "checked" : "";
    label.innerHTML = `
      <input type="radio" name="game-display-preset-${escapeHtml(game.id)}" data-display-preset="${escapeHtml(preset.id)}" ${checked}>
      <span>${escapeHtml(preset.name)}</span>
      <span class="source-badge ${escapeHtml(preset.sourceMode)}">${escapeHtml(sourceModeLabel(preset.sourceMode))}</span>
    `;
    label.querySelector("input").addEventListener("change", () => {
      game.displayPresetId = preset.id;
      saveState();
      renderActiveGame();
    });
    list.appendChild(label);
  }

  details.appendChild(list);
  elements.playDisplayPresetControl.appendChild(details);
}

function resolveGameDisplayPresetId(game) {
  if (game.displayPresetId && game.presets.some((preset) => preset.id === game.displayPresetId)) {
    return game.displayPresetId;
  }
  const fallback = game.presets[0]?.id || "";
  game.displayPresetId = fallback;
  return fallback;
}

function selectBestPlayForSong(song, preset) {
  if (!song.plays.length) {
    return null;
  }
  if (!preset) {
    return [...song.plays].sort((a, b) => comparePlayAgeAsc(a, b))[0] || null;
  }

  return song.plays.reduce((best, current) => {
    if (!best) {
      return current;
    }
    const currentValue = getComparablePresetValue(preset, song, current);
    const bestValue = getComparablePresetValue(preset, song, best);

    if (Number.isFinite(currentValue) && !Number.isFinite(bestValue)) {
      return current;
    }
    if (!Number.isFinite(currentValue) && Number.isFinite(bestValue)) {
      return best;
    }
    if (Number.isFinite(currentValue) && Number.isFinite(bestValue)) {
      if (currentValue > bestValue) {
        return current;
      }
      if (currentValue < bestValue) {
        return best;
      }
    }

    return comparePlayAgeAsc(current, best) < 0 ? current : best;
  }, null);
}

function getComparablePresetValue(preset, song, play) {
  if (preset.sourceMode === "manual") {
    return play.originalScoreNumeric;
  }

  const presetInput = play.presetInputs[preset.id];
  if (!presetInput) {
    return NaN;
  }

  const conversion = calculateConvertedScoreFromBreakdown(preset, song, presetInput.resultBreakdown);
  if (conversion.ok) {
    return conversion.value;
  }
  return presetInput.snapshotNumericValue;
}

function comparePlayAgeAsc(a, b) {
  return getPlaySortKey(a).localeCompare(getPlaySortKey(b));
}

function getPlaySortKey(play) {
  return safeString(play.playedAt) || safeString(play.createdAt) || safeString(play.id);
}

function updateResultPreviews() {
  const game = getActiveGame();
  const song = getSelectedSong();
  if (!game) {
    return;
  }

  const breakdown = readSharedResultBreakdownFromForm(game);
  const previewNotes = resolveEffectiveSongNotes(song, breakdown);
  const previewNotesTarget = elements.resultPresetInputs.querySelector("[data-preview-notes]");
  const previewNotesHintTarget = elements.resultPresetInputs.querySelector("[data-preview-notes-hint]");
  if (previewNotesTarget) {
    previewNotesTarget.textContent = formatSongNotes(previewNotes);
  }
  if (previewNotesHintTarget) {
    previewNotesHintTarget.textContent = song ? buildSongNotesHint(song, previewNotes) : "楽曲を選択してください。";
  }

  for (const preset of getSelectedResultPresets(game)) {
    const scoreTarget = elements.resultPresetInputs.querySelector(`[data-preview-score="${cssEscape(preset.id)}"]`);
    const detailTarget = elements.resultPresetInputs.querySelector(`[data-preview-detail="${cssEscape(preset.id)}"]`);
    if (!scoreTarget || !detailTarget) {
      continue;
    }

    const conversion = calculateConvertedScoreFromBreakdown(preset, song, breakdown, {
      warnOnNotesMismatch: game.warnOnNotesMismatch,
    });
    if (!conversion.ok) {
      scoreTarget.textContent = "-";
      detailTarget.textContent = conversion.message;
    } else {
      scoreTarget.textContent = formatConvertedScore(conversion.value, preset.scoringConfig.precision);
      detailTarget.textContent = conversion.detail;
    }
  }
}

function readSharedResultBreakdownFromForm(game) {
  const breakdown = {};
  for (const rule of game.judgmentPattern) {
    const selector = `[data-shared-judgment-label="${cssEscape(rule.label)}"]`;
    const input = elements.resultPresetInputs.querySelector(selector);
    const numeric = input ? Number(input.value || 0) : 0;
    breakdown[rule.label] = Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
  }
  return breakdown;
}

function getSelectedResultPresets(game) {
  return getSelectedPresetIdsFromForm()
    .map((presetId) => game.presets.find((item) => item.id === presetId))
    .filter((preset) => preset && preset.sourceMode === "result");
}
function calculateConvertedScoreFromBreakdown(preset, song, resultBreakdown, options = {}) {
  if (!song) {
    return { ok: false, message: "対象楽曲を選択してください。" };
  }

  const weightedTotal = preset.scoringConfig.judgmentRules.reduce((total, rule) => {
    return total + (resultBreakdown[rule.label] || 0) * rule.weight;
  }, 0);
  const effectiveNotes = resolveEffectiveSongNotes(song, resultBreakdown);
  const mismatchWarning = buildNotesMismatchWarning(song, resultBreakdown, options.warnOnNotesMismatch);

  if (preset.scoringConfig.method === "ex") {
    return {
      ok: true,
      value: weightedTotal,
      detail: ["判定数 × 係数の合計です。", mismatchWarning].filter(Boolean).join(" "),
    };
  }

  if (!Number.isFinite(effectiveNotes) || effectiveNotes <= 0) {
    return {
      ok: false,
      message: "ノーツ割り満点方式では、楽曲のノーツ数が必要です。",
    };
  }

  const converted = (weightedTotal / effectiveNotes) * preset.scoringConfig.maxScore;
  return {
    ok: true,
    value: roundToPrecision(converted, preset.scoringConfig.precision),
    detail: [
      `(${formatThreshold(weightedTotal)} / ${formatThreshold(effectiveNotes)}) × ${formatThreshold(preset.scoringConfig.maxScore)}`,
      mismatchWarning,
    ].filter(Boolean).join(" "),
  };
}

function computePresetOutcome(preset, song, play) {
  if (preset.sourceMode === "manual") {
    if (!play.originalScoreValue) {
      return {
        text: "元スコア未入力",
      };
    }
    const rank = convertNumericToRank(preset, play.originalScoreNumeric);
    return {
      text: `${play.originalScoreValue}${rank ? ` / ${rank}` : ""}`,
    };
  }

  const presetInput = play.presetInputs[preset.id];
  if (!presetInput) {
    return {
      text: "リザルト未入力",
    };
  }

  const conversion = calculateConvertedScoreFromBreakdown(preset, song, presetInput.resultBreakdown);
  if (!conversion.ok && presetInput.snapshotScoreValue) {
    const rank = convertNumericToRank(preset, presetInput.snapshotNumericValue);
    return {
      text: `${presetInput.snapshotScoreValue}${rank ? ` / ${rank}` : ""}`,
    };
  }

  if (!conversion.ok) {
    return {
      text: "換算不可",
    };
  }

  const scoreText = formatConvertedScore(conversion.value, preset.scoringConfig.precision);
  const rank = convertNumericToRank(preset, conversion.value);
  return {
    text: `${scoreText}${rank ? ` / ${rank}` : ""}`,
  };
}

function getSelectedPresetIdsFromForm() {
  return [...elements.presetApplyList.querySelectorAll("[data-apply-preset]:checked")]
    .map((input) => safeString(input.dataset.applyPreset))
    .filter(Boolean);
}

function getSelectedSong() {
  const game = getActiveGame();
  if (!game) {
    return null;
  }
  return game.songs.find((song) => song.id === elements.playSongId.value) || game.songs[0] || null;
}

function getActiveGame() {
  if (state.activeGameId) {
    const game = state.games.find((item) => item.id === state.activeGameId);
    if (game) {
      return game;
    }
  }
  return state.games[0] || null;
}

function getActivePreset() {
  const game = getActiveGame();
  if (!game) {
    return null;
  }
  ensureActivePreset(game);
  return game.presets.find((preset) => preset.id === game.activePresetId) || game.presets[0] || null;
}

function setCurrentView(viewName) {
  currentView = ["presets", "songs", "scores"].includes(viewName) ? viewName : "presets";
  updateViewVisibility();
}

function updateViewVisibility() {
  const hasGame = Boolean(getActiveGame());
  elements.presetsTabButton.classList.toggle("active", currentView === "presets");
  elements.songsTabButton.classList.toggle("active", currentView === "songs");
  elements.scoresTabButton.classList.toggle("active", currentView === "scores");

  if (!hasGame) {
    elements.presetsView.classList.add("hidden");
    elements.songsView.classList.add("hidden");
    elements.scoresView.classList.add("hidden");
    return;
  }

  elements.presetsView.classList.toggle("hidden", currentView !== "presets");
  elements.songsView.classList.toggle("hidden", currentView !== "songs");
  elements.scoresView.classList.toggle("hidden", currentView !== "scores");
}

function ensureActivePreset(game) {
  if (!game.presets.length) {
    const fallback = createDefaultPreset("既定プリセット", "manual");
    fallback.scoringConfig.judgmentRules = (game.judgmentPattern || defaultJudgmentRules()).map((item) => ({
      id: crypto.randomUUID(),
      label: item.label || item,
      weight: 0,
    }));
    game.presets.push(fallback);
    game.activePresetId = fallback.id;
    return;
  }

  if (!game.presets.some((preset) => preset.id === game.activePresetId)) {
    game.activePresetId = game.presets[0].id;
  }
}

function removeJudgmentPattern(game, label) {
  game.judgmentPattern = game.judgmentPattern.filter((item) => item.label !== label);
  for (const preset of game.presets) {
    preset.scoringConfig.judgmentRules = preset.scoringConfig.judgmentRules.filter((rule) => rule.label !== label);
  }
}

function sourceModeLabel(mode) {
  return mode === "result" ? "リザルト換算" : "入力スコア";
}

function resultMethodLabel(method) {
  return method === "normalized" ? "ノーツ割り満点方式" : "EX score方式";
}

function buildSongSelectLabel(song) {
  const pieces = [song.difficulty, song.level, Number.isFinite(song.notes) ? `${formatSongNotes(song.notes)} notes` : ""].filter(Boolean);
  return pieces.length ? `${song.title} (${pieces.join(" / ")})` : song.title;
}

function joinSongMeta(song) {
  return [song.difficulty, song.level].filter(Boolean).join(" / ");
}

function convertNumericToRank(preset, numericValue) {
  if (!Number.isFinite(numericValue)) {
    return "";
  }
  const matched = preset.rankRules.find((rule) => numericValue >= rule.minScore);
  return matched?.label || "";
}

function formatPlayResults(play) {
  const entries = Object.entries(play.presetInputs)
    .map(([presetId, presetInput]) => {
      const counts = formatResultBreakdown(presetInput.resultBreakdown);
      return counts === "-" ? "" : counts;
    })
    .filter(Boolean);
  return entries.join(" | ") || "-";
}

function formatPlayResultCount(play, label) {
  const breakdown = getPlayResultBreakdown(play);
  const count = breakdown[label];
  return Number.isFinite(count) ? formatThreshold(count) : "-";
}

function getPlayResultBreakdown(play) {
  for (const presetInput of Object.values(play.presetInputs || {})) {
    if (presetInput?.resultBreakdown && Object.keys(presetInput.resultBreakdown).length) {
      return presetInput.resultBreakdown;
    }
  }
  return {};
}

function formatResultBreakdown(resultBreakdown) {
  const entries = Object.entries(resultBreakdown || {}).filter(([, count]) => Number(count) > 0);
  if (!entries.length) {
    return "-";
  }
  return entries.map(([label, count]) => `${label} ${count}`).join(" / ");
}

function formatConvertedScore(value, precision) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  return value.toLocaleString("ja-JP", {
    minimumFractionDigits: Math.max(0, precision),
    maximumFractionDigits: Math.max(0, precision),
  });
}

function formatSongNotes(notes) {
  return Number.isFinite(notes) ? formatThreshold(notes) : "-";
}

function getResultBreakdownTotal(resultBreakdown) {
  return Object.values(resultBreakdown || {}).reduce((total, count) => {
    return total + (Number.isFinite(Number(count)) ? Number(count) : 0);
  }, 0);
}

function resolveEffectiveSongNotes(song, resultBreakdown) {
  if (song && Number.isFinite(song.notes) && song.notes > 0) {
    return song.notes;
  }
  const total = getResultBreakdownTotal(resultBreakdown);
  return total > 0 ? total : NaN;
}

function buildNotesMismatchWarning(song, resultBreakdown, shouldWarn) {
  if (!shouldWarn || !song || !Number.isFinite(song.notes) || song.notes <= 0) {
    return "";
  }
  const total = getResultBreakdownTotal(resultBreakdown);
  if (total <= 0 || total === song.notes) {
    return "";
  }
  return `注意: 判定合計 ${formatThreshold(total)} と登録ノーツ数 ${formatThreshold(song.notes)} が一致していません。`;
}

function buildSongNotesHint(song, previewNotes) {
  if (!song) {
    return "楽曲を選択してください。";
  }
  if (Number.isFinite(song.notes) && song.notes > 0) {
    return "選択中の楽曲のノーツ数を使います。";
  }
  if (Number.isFinite(previewNotes) && previewNotes > 0) {
    return "楽曲のノーツ数が未登録のため、入力した判定合計を使います。保存時にノーツ数へ登録されます。";
  }
  return "楽曲のノーツ数が未登録です。判定を入力すると、その合計を参照できます。";
}

function getLocalTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function syncPlayDateInput() {
  if (!elements.useCurrentDate || !elements.playDate) {
    return;
  }
  if (elements.useCurrentDate.checked) {
    elements.playDate.value = getLocalTodayString();
    elements.playDate.disabled = true;
  } else {
    elements.playDate.disabled = false;
  }
}

function formatThreshold(value) {
  if (!Number.isFinite(value)) {
    return "-";
  }

  return Number.isInteger(value)
    ? value.toLocaleString("ja-JP")
    : value.toLocaleString("ja-JP", { maximumFractionDigits: 6 });
}

function roundToPrecision(value, precision) {
  const factor = 10 ** precision;
  return Math.round(value * factor) / factor;
}

function readNumericScore(value) {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : NaN;
  }

  if (typeof value !== "string") {
    return NaN;
  }

  const normalized = value.replaceAll(",", "").replaceAll("%", "").trim();
  if (!normalized) {
    return NaN;
  }

  const numeric = Number(normalized);
  return Number.isFinite(numeric) ? numeric : NaN;
}

function filterSongs(songs, query) {
  if (!query) {
    return songs;
  }
  return songs.filter((song) => matchesSong(song, query));
}

function matchesSong(song, query) {
  const keyword = query.toLowerCase();
  return [song.title, song.artist, song.difficulty, song.level]
    .join(" ")
    .toLowerCase()
    .includes(keyword);
}

function countPlays(game) {
  return game.songs.reduce((total, song) => total + song.plays.length, 0);
}

function updateScoringMethodHint() {
  if (elements.scoringMethod.value === "normalized") {
    elements.scoringMethodHint.textContent = "ノーツ割り満点方式: 判定数×係数の合計をノーツ数で割り、指定した満点スコアへ換算します。";
  } else {
    elements.scoringMethodHint.textContent = "EX score方式: 判定数に係数をかけて、そのまま合計値をスコアにします。";
  }
}

function exportData() {
  const payload = {
    exportedAt: new Date().toISOString(),
    app: "Beat Ledger",
    version: 4,
    data: state,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `beat-ledger-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function importData(event) {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const incoming = parsed.data ?? parsed;
    if (!Array.isArray(incoming.games)) {
      throw new Error("invalid");
    }

    state.games = incoming.games.map(normalizeGame);
    state.activeGameId = safeString(incoming.activeGameId) || state.games[0]?.id || "";
    saveState();
    render();
    window.alert("データを読み込みました。");
  } catch {
    window.alert("読み込みに失敗しました。JSON形式を確認してください。");
  } finally {
    event.target.value = "";
  }
}

function cssEscape(value) {
  if (window.CSS?.escape) {
    return window.CSS.escape(value);
  }
  return String(value).replaceAll('"', '\\"');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

