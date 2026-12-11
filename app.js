(() => {
  'use strict';

  const STORAGE_KEY = 'the-city-personnel-archive-v1';
  const SETTINGS_KEY = 'the-city-personnel-settings-v1';
  const TRAITS = [
    { key: 'jin', label: '仁', full: '仁義' },
    { key: 'gi', label: '義', full: '義理' },
    { key: 'rei', label: '礼', full: '礼儀' },
    { key: 'chi', label: '智', full: '智恵' },
    { key: 'shin', label: '信', full: '信仰' },
  ];
  const ROLE_TEMPLATES = [
    { id: 'fixer', label: 'フィクサー', ranks: ['9級', '8級', '7級', '6級', '5級', '4級', '3級', '2級', '1級', '特色'], defaultRank: '9級', origin: '9級フィクサーのサンプル技', skill: '斬り掛かる', type: '斬撃' },
    { id: 'thumb', label: '親指', ranks: ['ソルダートI', 'ソルダートII', 'ソルダートIII', 'ソルダートIIII', 'カポI', 'カポII', 'カポIII', 'カポIIII', 'アンダーボス', 'ゴットファーザー'], defaultRank: 'ソルダートI', origin: '親指の銃剣を用いた基本技（仮）', skill: '銃剣の一閃', type: '斬撃' },
    { id: 'index', label: '人差し指', ranks: ['階級1・遂行者', '階級2・代行者／伝令', '階級3・神託代行者'], defaultRank: '階級1・遂行者', origin: '人差し指の剣を用いた基本技', skill: '指令遂行', type: '斬撃' },
    { id: 'middle', label: '中指', ranks: ['末弟・末妹', '長弟・長妹', '末兄・末姉', '長兄・長姉'], defaultRank: '末弟・末妹', origin: '中指の拳・義理の鎖を用いた基本技', skill: '義理の鎖', type: '打撃' },
    { id: 'ring', label: '薬指', ranks: ['スチューデント', 'ドーセント', 'マエストロ'], defaultRank: 'スチューデント', origin: '薬指の派閥・作品に基づく基本技（仮）', skill: '作品の断面', type: '貫通' },
    { id: 'pinky', label: '小指', ranks: ['構成員'], defaultRank: '構成員', origin: '小指の基礎技（仮・詳細未提供）', skill: '小指の基本技', type: '斬撃' },
    { id: 'wing', label: '翼の所属員', ranks: ['職員', '現場担当', '管理職', 'その他'], defaultRank: '職員', origin: '翼の所属員の汎用基礎技（仮）', skill: '現場の一撃', type: '打撃' },
    { id: 'citizen', label: '一般市民', ranks: ['市民'], defaultRank: '市民', origin: '一般市民の護身技（汎用）', skill: '身を守る一撃', type: '打撃' },
    { id: 'other', label: 'その他', ranks: ['個人設定'], defaultRank: '個人設定', origin: '汎用職の基礎技（職業設定に合わせて調整）', skill: '基本の一撃', type: '斬撃' },
  ];

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const form = $('#character-form');
  const roleSelect = $('#occupation');
  const rankSelect = $('#rank');
  const affiliation = $('#affiliation');
  const traitGrid = $('#trait-grid');
  let records = readRecords();
  let settings = readSettings();
  let currentView = 'create';
  let editingId = null;
  let currentId = null;
  let cleanSnapshot = '';
  let toastTimer = null;

  function safeParse(text, fallback) {
    try { return JSON.parse(text); } catch { return fallback; }
  }

  function readRecords() {
    try {
      const parsed = safeParse(localStorage.getItem(STORAGE_KEY) || '[]', []);
      return Array.isArray(parsed) ? parsed.map(normalizeRecord).filter(Boolean) : [];
    } catch { return []; }
  }

  function readSettings() {
    let stored = {};
    try { stored = safeParse(localStorage.getItem(SETTINGS_KEY) || '{}', {}); } catch { stored = {}; }
    return {
      displayLimit: safeInteger(stored.displayLimit, 999, 0),
      traitBudget: safeInteger(stored.traitBudget, 100, 0),
    };
  }

  function safeInteger(value, fallback = 0, min = -Number.MAX_SAFE_INTEGER) {
    const number = Number(value);
    if (!Number.isSafeInteger(number)) return fallback;
    return Math.max(min, number);
  }

  function clampInt(value, min, max) {
    const number = Number(value);
    if (!Number.isFinite(number)) return min;
    return Math.min(max, Math.max(min, Math.floor(number)));
  }

  function textValue(value, max) { return String(value ?? '').slice(0, max); }
  function makeId() { return crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  function roleById(id) { return ROLE_TEMPLATES.find((role) => role.id === id); }
  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }
  function formatValue(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '—';
    if (number > settings.displayLimit) {
      return '<span class="overflow-marker" title="実際の値：' + number.toLocaleString('ja-JP') + '">—</span>';
    }
    return number.toLocaleString('ja-JP');
  }
  function signedValue(value) {
    const number = Number(value) || 0;
    if (number > settings.displayLimit) return formatValue(number);
    return (number > 0 ? '+' : '') + formatValue(number);
  }
  function plainValue(value) {
    const number = Number(value);
    return Number.isFinite(number) && number <= settings.displayLimit ? number.toLocaleString('ja-JP') : '—';
  }
  function plainSignedValue(value) {
    const number = Number(value) || 0;
    return number > settings.displayLimit ? '—' : (number > 0 ? '+' : '') + plainValue(number);
  }

  function defaultSkill(role) {
    return { id: makeId(), name: role.skill, type: role.type, coins: 2, basePower: 2, matchPower: 1, battleStart: '', useEffect: '', onHitType: 'なし', onHitMemo: '', origin: role.origin, fixed: true };
  }

  function normalizeSkill(input, role, index) {
    const source = input && typeof input === 'object' ? input : {};
    return {
      id: textValue(source.id || makeId(), 80),
      name: textValue(source.name || role.skill, 60),
      type: ['斬撃', '貫通', '打撃'].includes(source.type) ? source.type : role.type,
      coins: clampInt(source.coins, 0, Number.MAX_SAFE_INTEGER),
      basePower: safeInteger(source.basePower, 2),
      matchPower: safeInteger(source.matchPower, 1),
      battleStart: textValue(source.battleStart || source.startEffect, 1200),
      useEffect: textValue(source.useEffect || source.effect, 1200),
      onHitType: ['なし', 'ダメージ', '状態異常', '強化', '弱体化', '回復', 'その他'].includes(source.onHitType) ? source.onHitType : 'なし',
      onHitMemo: textValue(source.onHitMemo, 1200),
      origin: textValue(source.origin || role.origin, 120),
      fixed: index === 0,
    };
  }

  function normalizePassive(input) {
    const source = input && typeof input === 'object' ? input : {};
    return { id: textValue(source.id || makeId(), 80), name: textValue(source.name, 60), effect: textValue(source.effect, 1600) };
  }

  function normalizeRecord(input) {
    if (!input || typeof input !== 'object') return null;
    const role = roleById(input.roleId) || ROLE_TEMPLATES[0];
    const sourceTraits = input.traits && typeof input.traits === 'object' ? input.traits : {};
    const traits = Object.fromEntries(TRAITS.map(({ key }) => [key, clampInt(sourceTraits[key], 0, Number.MAX_SAFE_INTEGER)]));
    const sourceSkills = Array.isArray(input.skills) ? input.skills : (input.skill ? [input.skill] : []);
    const skills = sourceSkills.map((skill, index) => normalizeSkill(skill, role, index));
    if (!skills.length) skills.push(defaultSkill(role));
    const passives = Array.isArray(input.passives) ? input.passives.map(normalizePassive) : [];
    return {
      id: textValue(input.id || makeId(), 80),
      name: textValue(input.name, 40),
      roleId: role.id,
      roleLabel: textValue(input.roleLabel || role.label, 40),
      rank: textValue(input.rank || role.defaultRank, 40),
      affiliation: textValue(input.affiliation, 50),
      birthplace: textValue(input.birthplace, 40),
      age: clampInt(input.age, 0, Number.MAX_SAFE_INTEGER),
      level: clampInt(input.level, 1, Number.MAX_SAFE_INTEGER),
      hp: clampInt(input.hp ?? 100, 0, Number.MAX_SAFE_INTEGER),
      sanity: clampInt(input.sanity ?? 100, 0, Number.MAX_SAFE_INTEGER),
      wealth: clampInt(input.wealth, 0, Number.MAX_SAFE_INTEGER),
      courage: clampInt(input.courage, 0, Number.MAX_SAFE_INTEGER),
      traits,
      skills,
      passives,
      memo: textValue(input.memo, 4000),
      createdAt: typeof input.createdAt === 'string' ? input.createdAt : new Date().toISOString(),
      updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : new Date().toISOString(),
    };
  }

  function saveRecords() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
      updateArchiveCount();
      return true;
    } catch {
      showToast('端末の保存領域を使えませんでした。ブラウザーの設定を確認してください。', true);
      return false;
    }
  }

  function showToast(message, isError = false) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.style.borderLeftColor = isError ? '#b3332d' : '#739a75';
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 3000);
  }

  function updateArchiveCount() { $('#archive-count').textContent = String(records.length).padStart(2, '0'); }
  function getTraitValues() {
    return Object.fromEntries(TRAITS.map(({ key }) => [key, clampInt($('#trait-' + key)?.value, 0, Number.MAX_SAFE_INTEGER)]));
  }
  function spentPoints() { return Object.values(getTraitValues()).reduce((sum, value) => sum + value, 0); }

  function renderTraitControls(values = {}) {
    traitGrid.innerHTML = TRAITS.map(({ key, label, full }) =>
      '<div class="trait-control"><label for="trait-' + key + '" title="' + full + '">' + label + '</label>' +
      '<input id="trait-' + key + '" type="number" min="0" step="1" inputmode="numeric" value="' + clampInt(values[key], 0, Number.MAX_SAFE_INTEGER) + '" aria-label="' + full + 'の割り振りポイント">' +
      '<small>POINT</small></div>').join('');
    updatePointSummary();
  }

  function updatePointSummary() {
    const spent = spentPoints();
    const remaining = settings.traitBudget - spent;
    $('#points-remaining').textContent = remaining < 0 ? '-' + Math.abs(remaining).toLocaleString('ja-JP') : remaining.toLocaleString('ja-JP');
    $('#points-remaining').style.color = remaining < 0 ? '#b3332d' : '';
    const meter = $('#point-meter-fill').parentElement;
    $('#point-meter-fill').style.width = settings.traitBudget === 0 ? (spent ? '100%' : '0%') : Math.min(100, Math.max(0, spent / settings.traitBudget * 100)) + '%';
    meter.setAttribute('role', 'progressbar');
    meter.setAttribute('aria-valuemin', '0');
    meter.setAttribute('aria-valuemax', String(settings.traitBudget));
    meter.setAttribute('aria-valuenow', String(spent));
    $('.points-counter small').textContent = ' / ' + settings.traitBudget.toLocaleString('ja-JP') + ' 点';
  }

  function makeSkillEditor(skill, index) {
    const fixed = index === 0;
    const typeOptions = ['斬撃', '貫通', '打撃'].map((type) => '<option value="' + type + '"' + (type === skill.type ? ' selected' : '') + '>' + type + '</option>').join('');
    const values = '<div class="skill-numeric-grid">' +
      numericField('コイン枚数', 'coins', skill.coins, index, false) +
      numericField('基礎威力', 'basePower', skill.basePower, index, true) +
      numericField('マッチ威力', 'matchPower', skill.matchPower, index, true) + '</div>';
    const hitTypes = ['なし', 'ダメージ', '状態異常', '強化', '弱体化', '回復', 'その他'];
    const hitOptions = hitTypes.map((type) => '<option value="' + type + '"' + (type === skill.onHitType ? ' selected' : '') + '>' + type + '</option>').join('');
    return '<article class="skill-editor-card" data-skill-index="' + index + '" data-skill-id="' + escapeHtml(skill.id) + '">' +
      '<div class="dynamic-card-head"><span><b>SKILL / ' + String(index + 1).padStart(2, '0') + '</b>' + (fixed ? '<em>職業の基礎スキル</em>' : '<em>追加スキル</em>') + '</span>' +
      (fixed ? '<span class="fixed-tag">職業参照・編集可</span>' : '<button class="remove-row-button" data-remove-skill="' + index + '" type="button" aria-label="スキルを削除">削除</button>') + '</div>' +
      '<div class="skill-edit-grid"><label class="field"><span class="field-label">スキル名</span><input data-skill-field="name" maxlength="60" value="' + escapeHtml(skill.name) + '" placeholder="例：切り込む"></label>' +
      '<label class="field"><span class="field-label">攻撃属性</span><select data-skill-field="type">' + typeOptions + '</select></label></div>' +
      values +
      '<div class="effect-grid"><label class="field"><span class="field-label">戦闘開始時効果</span><textarea data-skill-field="battleStart" rows="2" maxlength="1200" placeholder="効果がなければ空欄">' + escapeHtml(skill.battleStart) + '</textarea></label>' +
      '<label class="field"><span class="field-label">使用時効果</span><textarea data-skill-field="useEffect" rows="2" maxlength="1200" placeholder="効果がなければ空欄">' + escapeHtml(skill.useEffect) + '</textarea></label></div>' +
      '<div class="hit-effect-grid"><label class="field"><span class="field-label">的中時効果</span><select data-skill-field="onHitType">' + hitOptions + '</select></label>' +
      '<label class="field"><span class="field-label">的中時効果メモ</span><textarea data-skill-field="onHitMemo" rows="2" maxlength="1200" placeholder="対象や発動条件など">' + escapeHtml(skill.onHitMemo) + '</textarea></label></div></article>';
  }

  function numericField(label, field, value, index, allowNegative) {
    return '<label class="field"><span class="field-label">' + label + '</span><input type="number" step="1" inputmode="numeric" data-skill-field="' + field + '"' + (allowNegative ? '' : ' min="0"') + ' value="' + value + '"></label>';
  }

  function renderSkillEditors(skills) {
    $('#skill-list').innerHTML = skills.map(makeSkillEditor).join('');
  }

  function renderPassiveEditors(passives) {
    $('#passive-list').innerHTML = passives.length ? passives.map((passive, index) =>
      '<article class="passive-editor-card" data-passive-index="' + index + '" data-passive-id="' + escapeHtml(passive.id) + '">' +
      '<div class="dynamic-card-head"><span><b>PASSIVE / ' + String(index + 1).padStart(2, '0') + '</b><em>パッシブ</em></span>' +
      '<button class="remove-row-button" data-remove-passive="' + index + '" type="button" aria-label="パッシブを削除">削除</button></div>' +
      '<label class="field"><span class="field-label">名前</span><input data-passive-field="name" maxlength="60" value="' + escapeHtml(passive.name) + '" placeholder="例：生存本能"></label>' +
      '<label class="field passive-effect-field"><span class="field-label">効果</span><textarea data-passive-field="effect" rows="3" maxlength="1600" placeholder="発動条件や効果を書く">' + escapeHtml(passive.effect) + '</textarea></label></article>').join('') :
      '<p class="list-empty">パッシブはまだありません。</p>';
  }

  function syncRoleFields(resetSkill = false) {
    const role = roleById(roleSelect.value) || ROLE_TEMPLATES[0];
    $('#rank-label').textContent = role.id === 'citizen' ? '立場' : '階級・立場';
    rankSelect.innerHTML = role.ranks.map((rank) => '<option value="' + escapeHtml(rank) + '">' + escapeHtml(rank) + '</option>').join('');
    rankSelect.value = role.defaultRank;
    const hint = role.id === 'fixer' ? '協会・事務所名（任意）'
      : ['thumb', 'index', 'middle', 'ring', 'pinky'].includes(role.id) ? '傘下・派閥など（任意）'
        : role.id === 'wing' ? '所属する翼名（任意）' : '所属先（任意）';
    affiliation.placeholder = hint;
    $('#skill-help').title = role.origin + 'を参照して初期スキルを作成します。初期・追加スキルとも数値と効果を編集できます。';
    if (resetSkill) {
      renderSkillEditors([defaultSkill(role)]);
    }
    updatePreview();
    markDirty();
  }

  function readSkillsFromForm() {
    return $$('.skill-editor-card', $('#skill-list')).map((card, index) => {
      const get = (field) => $('[data-skill-field="' + field + '"]', card)?.value ?? '';
      const original = initialSkillForIndex(index);
      return normalizeSkill({
        id: card.dataset.skillId || original.id,
        name: get('name'),
        type: get('type'),
        coins: get('coins'),
        basePower: get('basePower'),
        matchPower: get('matchPower'),
        battleStart: get('battleStart'),
        useEffect: get('useEffect'),
        onHitType: get('onHitType'),
        onHitMemo: get('onHitMemo'),
        origin: original.origin,
      }, roleById(roleSelect.value) || ROLE_TEMPLATES[0], index);
    });
  }

  function initialSkillForIndex(index) {
    const role = roleById(roleSelect.value) || ROLE_TEMPLATES[0];
    return index === 0 ? defaultSkill(role) : { id: makeId(), origin: '追加スキル' };
  }

  function readPassivesFromForm() {
    return $$('.passive-editor-card', $('#passive-list')).map((card) => ({
      id: card.dataset.passiveId || makeId(),
      name: $('[data-passive-field="name"]', card).value,
      effect: $('[data-passive-field="effect"]', card).value,
    }));
  }

  function readFormCharacter() {
    const role = roleById(roleSelect.value) || ROLE_TEMPLATES[0];
    const traits = getTraitValues();
    return normalizeRecord({
      id: editingId || 'draft',
      name: $('#name').value,
      roleId: role.id,
      roleLabel: role.label,
      rank: rankSelect.value || role.defaultRank,
      affiliation: affiliation.value,
      birthplace: $('#birthplace').value,
      age: $('#age').value,
      level: $('#level').value,
      hp: $('#hp').value,
      sanity: $('#sanity').value,
      wealth: $('#wealth').value,
      courage: $('#courage').value,
      traits,
      skills: readSkillsFromForm(),
      passives: readPassivesFromForm(),
      memo: $('#memo').value,
    });
  }

  function formSnapshot() {
    const rawTraits = Object.fromEntries(TRAITS.map(({ key }) => [key, $('#trait-' + key).value]));
    const rawSkills = $$('.skill-editor-card', $('#skill-list')).map((card) => {
      const values = Object.fromEntries(['name', 'type', 'coins', 'basePower', 'matchPower', 'battleStart', 'useEffect', 'onHitType', 'onHitMemo'].map((field) => [field, $('[data-skill-field="' + field + '"]', card)?.value ?? '']));
      values.id = card.dataset.skillId;
      return values;
    });
    return JSON.stringify({
      name: $('#name').value, role: roleSelect.value, rank: rankSelect.value, affiliation: affiliation.value,
      birthplace: $('#birthplace').value, age: $('#age').value, level: $('#level').value, hp: $('#hp').value, sanity: $('#sanity').value,
      wealth: $('#wealth').value, courage: $('#courage').value, traits: rawTraits,
      skills: rawSkills, passives: readPassivesFromForm(), memo: $('#memo').value,
    });
  }

  function isDirty() { return !!cleanSnapshot && formSnapshot() !== cleanSnapshot; }

  function markDirty() {
    const dirty = isDirty();
    const badge = $('#unsaved-indicator');
    if (badge) badge.hidden = !dirty;
  }

  function renderSheet(character, expanded = false) {
    const traits = TRAITS.map(({ key, label }) => '<div class="sheet-trait"><span>' + label + '</span><b>' + formatValue(character.traits[key]) + '</b></div>').join('');
    const skills = character.skills.map((skill, index) =>
      '<div class="sheet-skill"><div class="sheet-skill-title"><strong>' + escapeHtml(skill.name || '名称未設定') + '</strong><span>' + escapeHtml(skill.type) + '</span></div>' +
      '<div class="sheet-skill-values"><span>コイン ' + formatValue(skill.coins) + '</span><span>基礎威力 ' + formatValue(skill.basePower) + '</span><span>マッチ威力 ' + signedValue(skill.matchPower) + '</span></div>' +
      (skill.battleStart ? '<p><b>戦闘開始時</b> ' + escapeHtml(skill.battleStart) + '</p>' : '') +
      (skill.useEffect ? '<p><b>使用時</b> ' + escapeHtml(skill.useEffect) + '</p>' : '') +
      (skill.onHitMemo || skill.onHitType !== 'なし' ? '<p><b>的中時効果：' + escapeHtml(skill.onHitType) + '</b> ' + escapeHtml(skill.onHitMemo || '—') + '</p>' : '') + '</div>').join('');
    const passives = character.passives.length ? character.passives.map((passive) =>
      '<div class="sheet-passive"><strong>' + escapeHtml(passive.name || '名称未設定') + '</strong><p>' + escapeHtml(passive.effect || '—') + '</p></div>').join('') :
      '<div class="sheet-passive sheet-passive-empty">なし</div>';
    const date = character.createdAt ? new Date(character.createdAt) : new Date();
    const recordCode = String(character.id || 'record').slice(-6).toUpperCase();
    const memo = character.memo ? escapeHtml(character.memo).replace(/\n/g, '<br>') : '—';
    return '<article class="sheet-document"><div class="sheet-hero">' +
      '<div class="sheet-kicker"><span>THE CITY / PERSONAL RECORD</span><span>NO. ' + escapeHtml(recordCode) + '</span></div>' +
      '<h2 class="sheet-title">' + escapeHtml(character.name || '名前未設定') + '</h2>' +
      '<div class="sheet-role"><strong>' + escapeHtml(roleCaption(character)) + '</strong><span>／</span><span>Lv. ' + formatValue(character.level) + '</span></div>' +
      (character.affiliation ? '<div class="sheet-affiliation">' + escapeHtml(character.affiliation) + '</div>' : '') +
      '<div class="sheet-stats-mini"><div><span>体力</span><b>' + formatValue(character.hp) + '</b></div><div><span>精神力</span><b>' + formatValue(character.sanity) + '</b></div><div><span>年齢</span><b>' + formatValue(character.age) + ' 歳</b></div></div></div>' +
      '<h3 class="sheet-section-title">ステータス</h3><div class="sheet-traits">' + traits + '</div>' +
      '<div class="sheet-resources"><span>財産　<b>' + formatValue(character.wealth) + '眼</b></span><span>勇気　<b>' + formatValue(character.courage) + '</b></span></div>' +
      (expanded ? '<h3 class="sheet-section-title">耐性 <span class="help-tip" title="初期サンプルシートの参考値です。">?</span></h3><div class="sheet-resources"><span>斬撃　<b>1.0</b></span><span>貫通　<b>1.5</b></span><span>打撃　<b>2.0</b></span></div>' : '') +
      '<h3 class="sheet-section-title">スキル <small>' + String(character.skills.length).padStart(2, '0') + '</small></h3><div class="sheet-skill-list">' + skills + '</div>' +
      '<h3 class="sheet-section-title">パッシブ <small>' + String(character.passives.length).padStart(2, '0') + '</small></h3><div class="sheet-passive-list">' + passives + '</div>' +
      '<h3 class="sheet-section-title">メモ</h3><div class="sheet-memo">出身地：' + escapeHtml(character.birthplace || '未設定') + '<br>年齢：' + formatValue(character.age) + '歳' + (character.memo ? '<br><br>' + memo : '') + '</div>' +
      '<div class="sheet-origin">登録 ' + date.toLocaleDateString('ja-JP') + '　·　都市人物記録</div></article>';
  }

  function roleCaption(character) {
    const job = character.roleLabel || roleById(character.roleId)?.label || 'その他';
    return (character.rank ? character.rank + ' ' : '') + job;
  }

  function updatePreview() {
    const character = readFormCharacter();
    $('#sheet-preview').innerHTML = renderSheet(character, false);
    const summary = $('#preview-character-name');
    if (summary) summary.textContent = character.name || '未入力のシート';
  }

  function setFormData(character = null) {
    editingId = character?.id || null;
    form.reset();
    roleSelect.value = character?.roleId || 'fixer';
    syncRoleFields(false);
    const role = roleById(roleSelect.value) || ROLE_TEMPLATES[0];
    rankSelect.innerHTML = role.ranks.map((rank) => '<option value="' + escapeHtml(rank) + '">' + escapeHtml(rank) + '</option>').join('');
    rankSelect.value = character?.rank || role.defaultRank;
    $('#name').value = character?.name || '';
    affiliation.value = character?.affiliation || '';
    $('#birthplace').value = character?.birthplace || '';
    $('#age').value = character?.age ?? '';
    $('#level').value = character?.level ?? 1;
    $('#hp').value = character?.hp ?? 100;
    $('#sanity').value = character?.sanity ?? 100;
    $('#wealth').value = character?.wealth ?? 30000;
    $('#courage').value = character?.courage ?? 50;
    $('#memo').value = character?.memo || '';
    renderTraitControls(character?.traits || {});
    renderSkillEditors(character?.skills?.length ? character.skills : [defaultSkill(role)]);
    renderPassiveEditors(character?.passives || []);
    $('#form-message').textContent = '';
    $('#page-title').innerHTML = editingId ? '人物を編集する<span class="heading-period">.</span>' : '人物を記録する<span class="heading-period">.</span>';
    cleanSnapshot = formSnapshot();
    markDirty();
    updatePreview();
  }

  function resetForm() {
    if (isDirty() && !window.confirm('未保存の変更を破棄して、新しいシートを開きますか？')) return;
    setFormData();
    showToast('新しい人物の入力欄を開きました。');
  }

  function validateForm(character) {
    const problems = [];
    if (!character.name.trim()) problems.push('名前を入力してください。');
    if (!character.birthplace.trim()) problems.push('出身地を入力してください。');
    const numberFields = [
      ['年齢', $('#age').value, 0], ['レベル', $('#level').value, 1], ['体力', $('#hp').value, 0], ['精神力', $('#sanity').value, 0],
      ['財産', $('#wealth').value, 0], ['勇気', $('#courage').value, 0],
      ...TRAITS.map((trait) => [trait.full, $('#trait-' + trait.key).value, 0]),
    ];
    for (const card of $$('.skill-editor-card', $('#skill-list'))) {
      const number = (field) => $('[data-skill-field="' + field + '"]', card);
      numberFields.push(['コイン枚数', number('coins').value, 0]);
      numberFields.push(['基礎威力', number('basePower').value, null]);
      numberFields.push(['マッチ威力', number('matchPower').value, null]);
    }
    for (const [label, raw, min] of numberFields) {
      if (raw === '' || !Number.isSafeInteger(Number(raw)) || (min !== null && Number(raw) < min)) {
        problems.push(label + 'は' + (min === 1 ? '1' : '0') + '以上の整数で入力してください。');
      }
    }
    if (spentPoints() > settings.traitBudget) problems.push('仁・義・礼・智・信の合計が、割り振り上限を超えています。設定を調整してください。');
    for (const card of $$('.skill-editor-card', $('#skill-list'))) {
      if (!$('[data-skill-field="name"]', card).value.trim()) problems.push('スキル名を入力してください。');
    }
    for (const card of $$('.passive-editor-card', $('#passive-list'))) {
      if (!$('[data-passive-field="name"]', card).value.trim()) problems.push('パッシブ名を入力してください。');
    }
    if (problems.length) {
      $('#form-message').textContent = problems[0];
      return false;
    }
    return true;
  }

  function onSaveForm(event) {
    event.preventDefault();
    const character = readFormCharacter();
    if (!validateForm(character)) { $('#form-message').focus(); return; }
    const now = new Date().toISOString();
    const previous = editingId ? records.find((item) => item.id === editingId) : null;
    character.id = previous?.id || makeId();
    character.createdAt = previous?.createdAt || now;
    character.updatedAt = now;
    if (previous) records = records.map((item) => item.id === previous.id ? character : item);
    else records.unshift(character);
    if (saveRecords()) {
      currentId = character.id;
      editingId = null;
      cleanSnapshot = formSnapshot();
      renderArchive();
      renderDetail(character.id);
      showView('detail');
      showToast(previous ? '人物記録を更新しました。' : '人物記録を保存しました。');
    }
  }

  function showView(name) {
    if (name !== currentView && currentView === 'create' && isDirty()) {
      showToast('未保存の入力があります。保存してから画面を切り替えてください。', true);
      return false;
    }
    $$('.view').forEach((view) => {
      const active = view.id === 'view-' + name;
      view.hidden = !active;
      view.classList.toggle('active', active);
    });
    $$('.nav-item').forEach((button) => button.classList.toggle('active', button.dataset.view === name || (name === 'detail' && button.dataset.view === 'archive')));
    const labels = { create: 'PERSONNEL FORM', archive: 'PERSONNEL INDEX', detail: 'PERSONNEL RECORD', rules: 'CREATION GUIDELINES' };
    $('#breadcrumb-current').textContent = labels[name] || labels.create;
    currentView = name;
    if (name === 'archive') renderArchive();
    if (name === 'create') updatePreview();
    if (name === 'rules') showSettings();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }

  function renderArchive() {
    const query = ($('#archive-search')?.value || '').trim().toLocaleLowerCase('ja-JP');
    const filtered = records.filter((item) => (item.name + ' ' + item.roleLabel + ' ' + item.rank + ' ' + item.affiliation).toLocaleLowerCase('ja-JP').includes(query));
    $('#archive-total').textContent = String(filtered.length);
    $('#archive-grid').innerHTML = filtered.map((character) => {
      const firstSkill = character.skills[0]?.name || '—';
      const shownHp = formatValue(character.hp);
      return '<article class="person-card">' +
        '<div class="person-card-top"><span>NO. ' + escapeHtml(character.id.slice(-6).toUpperCase()) + '</span><span class="status-pill">Lv. ' + formatValue(character.level) + ' / 保存済</span></div>' +
        '<h2>' + escapeHtml(character.name) + '</h2><div class="card-role"><b>' + escapeHtml(roleCaption(character)) + '</b>' + (character.affiliation ? ' · ' + escapeHtml(character.affiliation) : '') + '</div>' +
        '<div class="person-card-stats"><span>体力 <b>' + shownHp + '</b></span><span>精神力 <b>' + formatValue(character.sanity) + '</b></span><span>財産 <b>' + formatValue(character.wealth) + '</b></span></div>' +
        '<div class="mini-sheet-preview"><span>SKILL</span><strong>' + escapeHtml(firstSkill) + '</strong><span>パッシブ ' + character.passives.length + '</span></div>' +
        '<div class="person-card-actions"><button type="button" data-action="edit" data-id="' + escapeHtml(character.id) + '">編集</button><button type="button" data-action="duplicate" data-id="' + escapeHtml(character.id) + '">複製</button><button type="button" class="open-card" data-action="open" data-id="' + escapeHtml(character.id) + '">シートを見る ↗</button></div></article>';
    }).join('');
    $('#archive-empty').hidden = filtered.length !== 0;
  }

  function renderDetail(id) {
    const character = records.find((item) => item.id === id);
    if (!character) { showView('archive'); return; }
    currentId = id;
    $('#detail-sheet').innerHTML = renderSheet(character, true);
    $('#detail-edit').onclick = () => {
      setFormData(character);
      showView('create');
      $('#name').focus();
    };
    $('#detail-save-file').onclick = () => $('#save-format-dialog').showModal();
    $('#detail-delete').onclick = () => {
      if (!window.confirm('「' + character.name + '」の記録をこの端末から削除しますか？')) return;
      records = records.filter((item) => item.id !== character.id);
      if (saveRecords()) {
        renderArchive();
        showView('archive');
        showToast('人物記録を削除しました。');
      }
    };
  }

  function showSettings() {
    $('#display-limit').value = settings.displayLimit;
    $('#trait-budget').value = settings.traitBudget;
  }

  function saveSettings() {
    const displayLimit = Number($('#display-limit').value);
    const traitBudget = Number($('#trait-budget').value);
    if (!Number.isSafeInteger(displayLimit) || displayLimit < 0 || !Number.isSafeInteger(traitBudget) || traitBudget < 0) {
      showToast('上限は0以上の整数で入力してください。', true);
      return;
    }
    settings = { displayLimit, traitBudget };
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
    catch { showToast('設定を端末に保存できませんでした。', true); return; }
    $('#settings-dialog').close();
    updatePointSummary();
    if (currentView === 'detail' && currentId) renderDetail(currentId);
    if (currentView === 'archive') renderArchive();
    if (currentView === 'create') updatePreview();
    showToast('表示上限と割り振り上限を保存しました。');
  }

  function onArchiveAction(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const item = records.find((record) => record.id === button.dataset.id);
    if (!item) return;
    if (button.dataset.action === 'open') { renderDetail(item.id); showView('detail'); }
    if (button.dataset.action === 'edit') { setFormData(item); showView('create'); $('#name').focus(); }
    if (button.dataset.action === 'duplicate') {
      const copy = normalizeRecord({ ...item, id: makeId(), name: item.name + '（写し）', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
      records.unshift(copy);
      if (saveRecords()) { renderArchive(); showToast('人物記録を複製しました。'); }
    }
  }

  function bindNavigation() {
    $$('.nav-item').forEach((button) => button.addEventListener('click', () => {
      if (button.dataset.view === 'create') {
        if (currentView !== 'create') setFormData();
        else if (isDirty()) {
          showToast('未保存の入力があります。保存するか、入力をリセットしてください。', true);
          return;
        }
      }
      showView(button.dataset.view);
    }));
    $$('[data-go-create]').forEach((button) => button.addEventListener('click', () => { setFormData(); showView('create'); }));
    $$('[data-view="archive"].back-button').forEach((button) => button.addEventListener('click', () => showView('archive')));
    $('#archive-grid').addEventListener('click', onArchiveAction);
    $('#archive-search').addEventListener('input', renderArchive);
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const lines = [];
    const paragraphs = String(text || '—').split(/\r?\n/);
    for (const paragraph of paragraphs) {
      let line = '';
      for (const char of paragraph) {
        if (line && ctx.measureText(line + char).width > maxWidth) {
          lines.push(line);
          line = char;
        } else line += char;
      }
      lines.push(line || ' ');
    }
    return lines;
  }

  function drawExportCanvas(character) {
    const width = 1240;
    const pad = 86;
    const maxWidth = width - pad * 2;
    const measure = document.createElement('canvas').getContext('2d');
    const skillExtra = character.skills.reduce((sum, skill) => {
      measure.font = '24px sans-serif';
      const lines = (skill.battleStart ? wrapCanvasText(measure, skill.battleStart, maxWidth - 50).length : 0) +
        (skill.useEffect ? wrapCanvasText(measure, skill.useEffect, maxWidth - 50).length : 0) +
        (skill.onHitMemo ? wrapCanvasText(measure, skill.onHitMemo, maxWidth - 50).length : 0);
      return sum + lines * 28;
    }, 0);
    const passiveExtra = character.passives.reduce((sum, item) => {
      measure.font = '24px sans-serif';
      return sum + Math.max(0, wrapCanvasText(measure, item.effect, maxWidth - 48).length - 2) * 34;
    }, 0);
    measure.font = '25px sans-serif';
    const memoLines = wrapCanvasText(measure, '出身地：' + character.birthplace + '\n年齢：' + character.age + '歳\n' + character.memo, maxWidth).length;
    const height = 1780 + Math.max(0, character.skills.length - 1) * 190 + character.passives.length * 160 + skillExtra + passiveExtra + memoLines * 30;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fffefa';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#dedbd3';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, width - 52, height - 52);
    const text = (value, x, y, size, color = '#202124', weight = 400) => {
      ctx.fillStyle = color;
      ctx.font = weight + ' ' + size + 'px "Yu Gothic UI", "Meiryo", sans-serif';
      ctx.fillText(String(value), x, y);
    };
    const line = (y, color = '#dedbd3') => { ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(pad, y); ctx.lineTo(width - pad, y); ctx.stroke(); };
    const wrapped = (value, x, y, size, max, lineHeight, color = '#55534e') => {
      ctx.font = '400 ' + size + 'px "Yu Gothic UI", "Meiryo", sans-serif';
      const lines = wrapCanvasText(ctx, value, max);
      ctx.fillStyle = color;
      lines.forEach((part, index) => ctx.fillText(part, x, y + index * lineHeight));
      return y + lines.length * lineHeight;
    };
    const section = (label, y, count = '') => {
      text(label, pad, y, 28, '#202124', 600);
      if (count) text(count, pad + 160, y, 18, '#8b887f', 400);
      line(y + 15);
      return y + 55;
    };
    let y = 92;
    text('THE CITY / PERSONAL RECORD', pad, y, 17, '#77746d', 500);
    text('NO. ' + String(character.id).slice(-6).toUpperCase(), width - pad - 165, y, 17, '#77746d', 400);
    y += 86;
    text(character.name || '名前未設定', pad, y, 54, '#202124', 700);
    y += 48;
    text(roleCaption(character) + '  /  Lv. ' + plainValue(character.level), pad, y, 25, '#b3332d', 600);
    y += 38;
    if (character.affiliation) { text(character.affiliation, pad, y, 20, '#77746d', 400); y += 30; }
    line(y + 12, '#202124');
    y += 73;
    y = section('ステータス', y);
    const boxY = y - 3;
    const boxWidth = (maxWidth - 24) / 3;
    [['レベル', character.level], ['体力', character.hp], ['精神力', character.sanity]].forEach((entry, index) => {
      const x = pad + index * (boxWidth + 12);
      ctx.fillStyle = '#f5f3ee'; ctx.fillRect(x, boxY, boxWidth, 94);
      text(entry[0], x + 18, boxY + 29, 18, '#77746d');
      text(plainValue(entry[1]), x + 18, boxY + 72, 30, '#202124', 600);
    });
    y += 125;
    y = section('仁・義・礼・智・信', y);
    const traitBox = (maxWidth - 32) / 5;
    TRAITS.forEach((trait, index) => {
      const x = pad + index * (traitBox + 8);
      ctx.fillStyle = '#f5f3ee'; ctx.fillRect(x, y - 4, traitBox, 78);
      text(trait.label, x + 18, y + 26, 18, '#77746d');
      text(plainValue(character.traits[trait.key]), x + 18, y + 59, 24, '#202124', 600);
    });
    y += 106;
    text('財産  ' + plainValue(character.wealth) + '眼', pad, y, 21, '#33322e', 500);
    text('勇気  ' + plainValue(character.courage), pad + 380, y, 21, '#33322e', 500);
    y += 62;
    y = section('耐性', y);
    text('斬撃  1.0', pad, y, 20, '#55534e');
    text('貫通  1.5', pad + 260, y, 20, '#55534e');
    text('打撃  2.0', pad + 520, y, 20, '#55534e');
    y += 66;
    y = section('スキル', y, String(character.skills.length).padStart(2, '0'));
    character.skills.forEach((skill) => {
      const cardY = y - 7;
      measure.font = '15px "Yu Gothic UI", "Meiryo", sans-serif';
      const startLines = skill.battleStart ? wrapCanvasText(measure, '戦闘開始時：' + skill.battleStart, maxWidth - 48).length : 0;
      const useLines = skill.useEffect ? wrapCanvasText(measure, '使用時：' + skill.useEffect, maxWidth - 48).length : 0;
      const hitText = skill.onHitMemo || skill.onHitType !== 'なし' ? '的中時効果（' + skill.onHitType + '）：' + (skill.onHitMemo || '—') : '';
      const hitLines = hitText ? wrapCanvasText(measure, hitText, maxWidth - 48).length : 0;
      const cardHeight = 93 + (startLines + useLines + hitLines) * 22 + (startLines && useLines ? 3 : 0);
      ctx.fillStyle = '#f6f5f0'; ctx.fillRect(pad, cardY, maxWidth, cardHeight);
      ctx.fillStyle = '#b3332d'; ctx.fillRect(pad, cardY, 5, cardHeight);
      text(skill.name || '名称未設定', pad + 24, cardY + 34, 23, '#202124', 600);
      text(skill.type, width - pad - 130, cardY + 34, 18, '#b3332d', 500);
      text('コイン ' + plainValue(skill.coins) + '    基礎威力 ' + plainValue(skill.basePower) + '    マッチ威力 ' + plainSignedValue(skill.matchPower), pad + 24, cardY + 67, 17, '#77746d');
      let effectY = cardY + 96;
      if (skill.battleStart) effectY = wrapped('戦闘開始時：' + skill.battleStart, pad + 24, effectY, 15, maxWidth - 48, 21);
      if (skill.useEffect) effectY = wrapped('使用時：' + skill.useEffect, pad + 24, effectY + (skill.battleStart ? 4 : 0), 15, maxWidth - 48, 21);
      if (hitText) wrapped(hitText, pad + 24, effectY + ((skill.battleStart || skill.useEffect) ? 4 : 0), 15, maxWidth - 48, 21);
      y = cardY + cardHeight + 12;
    });
    y += 15;
    y = section('パッシブ', y, String(character.passives.length).padStart(2, '0'));
    if (!character.passives.length) {
      text('なし', pad, y + 10, 19, '#88857d');
      y += 65;
    } else {
      character.passives.forEach((passive) => {
        const cardY = y - 7;
        measure.font = '16px "Yu Gothic UI", "Meiryo", sans-serif';
        const effectLineCount = wrapCanvasText(measure, passive.effect || '—', maxWidth - 40).length;
        const cardHeight = 54 + effectLineCount * 23;
        ctx.fillStyle = '#f6f5f0'; ctx.fillRect(pad, cardY, maxWidth, cardHeight);
        text(passive.name || '名称未設定', pad + 20, cardY + 31, 21, '#202124', 600);
        const endY = wrapped(passive.effect || '—', pad + 20, cardY + 65, 16, maxWidth - 40, 23);
        y = Math.max(cardY + cardHeight + 12, endY + 20);
      });
    }
    y += 10;
    y = section('メモ', y);
    y = wrapped('出身地：' + character.birthplace + '\n年齢：' + character.age + '歳\n' + (character.memo || '—'), pad, y, 20, maxWidth, 32);
    text('都市人物記録  ·  ' + new Date().toLocaleDateString('ja-JP'), pad, Math.max(y + 60, height - 80), 16, '#99958d');
    return canvas;
  }

  function buildPdf(jpegBytes, imageWidth, imageHeight) {
    const encoder = new TextEncoder();
    const chunks = [];
    let byteLength = 0;
    const offsets = [0];
    const push = (bytes) => { chunks.push(bytes); byteLength += bytes.length; };
    const ascii = (value) => encoder.encode(value);
    const object = (number, body) => {
      offsets[number] = byteLength;
      push(ascii(number + ' 0 obj\n' + body + '\nendobj\n'));
    };
    const pageWidth = 595.28;
    const pageHeight = pageWidth * imageHeight / imageWidth;
    const stream = 'q\n' + pageWidth.toFixed(2) + ' 0 0 ' + pageHeight.toFixed(2) + ' 0 0 cm\n/Im0 Do\nQ\n';
    push(ascii('%PDF-1.4\n%PDF\n'));
    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    object(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + pageWidth.toFixed(2) + ' ' + pageHeight.toFixed(2) + '] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');
    offsets[4] = byteLength;
    push(ascii('4 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + imageWidth + ' /Height ' + imageHeight + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpegBytes.length + ' >>\nstream\n'));
    push(jpegBytes);
    push(ascii('\nendstream\nendobj\n'));
    object(5, '<< /Length ' + encoder.encode(stream).length + ' >>\nstream\n' + stream + 'endstream');
    const xrefOffset = byteLength;
    let xref = 'xref\n0 6\n0000000000 65535 f \n';
    for (let i = 1; i <= 5; i++) xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
    xref += 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefOffset + '\n%%EOF';
    push(ascii(xref));
    return new Blob(chunks, { type: 'application/pdf' });
  }

  async function exportSheet() {
    const character = records.find((item) => item.id === currentId);
    if (!character) return;
    const format = $('#save-format').value;
    const canvas = drawExportCanvas(character);
    const name = filenamePart(character.name || 'character');
    if (format === 'png') {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('PNG');
      downloadBlob(blob, name + '.png');
    } else {
      const jpeg = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
      if (!jpeg) throw new Error('JPEG');
      downloadBlob(buildPdf(new Uint8Array(await jpeg.arrayBuffer()), canvas.width, canvas.height), name + '.pdf');
    }
    $('#save-format-dialog').close();
    showToast(format === 'png' ? 'PNG画像を保存しました。' : 'PDFを保存しました。');
  }

  function filenamePart(name) { return String(name || 'character').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40); }

  function updateDirtyAndPreview() {
    updatePointSummary();
    updatePreview();
    markDirty();
  }

  function bindForm() {
    form.addEventListener('input', updateDirtyAndPreview);
    form.addEventListener('change', (event) => {
      if (event.target === roleSelect) {
        syncRoleFields(true);
        cleanSnapshot = cleanSnapshot || '';
      } else updateDirtyAndPreview();
    });
    form.addEventListener('submit', onSaveForm);
    form.addEventListener('click', (event) => {
      const removeSkill = event.target.closest('[data-remove-skill]');
      const removePassive = event.target.closest('[data-remove-passive]');
      if (removeSkill) {
        const skills = readSkillsFromForm();
        skills.splice(Number(removeSkill.dataset.removeSkill), 1);
        renderSkillEditors(skills);
        updateDirtyAndPreview();
      }
      if (removePassive) {
        const passives = readPassivesFromForm();
        passives.splice(Number(removePassive.dataset.removePassive), 1);
        renderPassiveEditors(passives);
        updateDirtyAndPreview();
      }
    });
    $('#add-skill').addEventListener('click', () => {
      const skills = readSkillsFromForm();
      skills.push({ id: makeId(), name: '', type: '斬撃', coins: 1, basePower: 1, matchPower: 0, battleStart: '', useEffect: '', onHitType: 'なし', onHitMemo: '', origin: '追加スキル', fixed: false });
      renderSkillEditors(skills);
      updateDirtyAndPreview();
    });
    $('#add-passive').addEventListener('click', () => {
      const passives = readPassivesFromForm();
      passives.push({ id: makeId(), name: '', effect: '' });
      renderPassiveEditors(passives);
      updateDirtyAndPreview();
    });
    $('#reset-form').addEventListener('click', resetForm);
  }

  function bindFileSave() {
    $('#detail-save-file').addEventListener('click', () => $('#save-format-dialog').showModal());
    $('#save-sheet-confirm').addEventListener('click', async () => {
      try { await exportSheet(); }
      catch { showToast('ファイルを作成できませんでした。もう一度お試しください。', true); }
    });
    $('#save-format-dialog').addEventListener('click', (event) => {
      if (event.target === $('#save-format-dialog')) $('#save-format-dialog').close();
    });
    $$('[data-open-settings]').forEach((button) => button.addEventListener('click', () => {
      showSettings();
      $('#settings-dialog').showModal();
    }));
    $('#settings-dialog').addEventListener('click', (event) => {
      if (event.target === $('#settings-dialog')) $('#settings-dialog').close();
    });
  }

  $('#save-settings').addEventListener('click', saveSettings);
  bindForm();
  bindNavigation();
  bindFileSave();
  roleSelect.innerHTML = ROLE_TEMPLATES.map((role) => '<option value="' + role.id + '">' + escapeHtml(role.label) + '</option>').join('');
  roleSelect.value = 'fixer';
  const initialRole = roleById('fixer');
  rankSelect.innerHTML = initialRole.ranks.map((rank) => '<option value="' + escapeHtml(rank) + '">' + escapeHtml(rank) + '</option>').join('');
  rankSelect.value = initialRole.defaultRank;
  renderTraitControls();
  renderSkillEditors([defaultSkill(initialRole)]);
  renderPassiveEditors([]);
  renderArchive();
  updateArchiveCount();
  showSettings();
  setFormData();
  window.addEventListener('beforeunload', (event) => {
    if (currentView === 'create' && isDirty()) {
      event.preventDefault();
      event.returnValue = '';
    }
  });
})();
