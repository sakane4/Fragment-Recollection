// notes.js — 開発タブのメモ帳。プレイ中に気づいた修正点のメモや小説の下書きなど、
// 自由なテキストを複数保存できる。ゲームのセーブデータ(SAVE_KEY)とは独立したキーに保存され、
// 「セーブデータをすべて削除」でも消えない(index.html側のリセット処理が本キーを退避・復元する)。
const NOTES_KEY = 'fr_notes_v1';

let notes = [];
let openNoteId = null;
let saveTimer = null;
let root = null;

function loadNotes() {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTES_KEY) || 'null');
    notes = Array.isArray(raw?.notes) ? raw.notes : [];
  } catch {
    notes = [];
  }
}

function persistNotes() {
  try { localStorage.setItem(NOTES_KEY, JSON.stringify({ notes })); } catch {}
}

// 入力のたびに即書き込むと重いので少し待ってまとめて保存する。
// タブを閉じる・リロード等ではflushPendingSaveが即時保存する。
function schedulePersist() {
  clearTimeout(saveTimer);
  setSaveStatus('保存中…');
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistNotes();
    setSaveStatus('保存済み');
  }, 500);
}

function flushPendingSave() {
  if (saveTimer === null) return;
  clearTimeout(saveTimer);
  saveTimer = null;
  persistNotes();
  setSaveStatus('保存済み');
}

function setSaveStatus(text) {
  const el = root?.querySelector('.dev-note-save-status');
  if (el) el.textContent = text;
}

function getNote(id) {
  return notes.find(note => note.id === id) ?? null;
}

function formatTimestamp(ms) {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// 文字数は改行を除いた本文の長さ(執筆用の目安)
function charCount(body) {
  return body.replace(/\n/g, '').length;
}

function createNote() {
  const now = Date.now();
  const note = { id: `n_${now}_${Math.random().toString(36).slice(2, 7)}`, title: '', body: '', createdAt: now, updatedAt: now };
  notes.push(note);
  persistNotes();
  openNoteId = note.id;
  render();
  root.querySelector('.dev-note-body')?.focus();
}

function deleteNote(id) {
  notes = notes.filter(note => note.id !== id);
  persistNotes();
  openNoteId = null;
  render();
}

function renderList() {
  const wrap = document.createElement('div');
  wrap.className = 'dev-notes-list';
  const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
  if (sorted.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'dev-notes-empty';
    empty.textContent = 'まだメモはありません';
    wrap.appendChild(empty);
  }
  for (const note of sorted) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'dev-note-item';
    const firstLine = (note.body.split('\n').find(line => line.trim()) ?? '').slice(0, 40);
    item.innerHTML = `
      <span class="dev-note-item-title"></span>
      <span class="dev-note-item-preview"></span>
      <span class="dev-note-item-meta"></span>`;
    item.querySelector('.dev-note-item-title').textContent = note.title || '無題';
    item.querySelector('.dev-note-item-preview').textContent = firstLine || '(本文なし)';
    item.querySelector('.dev-note-item-meta').textContent = `${formatTimestamp(note.updatedAt)} — ${charCount(note.body)}字`;
    item.addEventListener('click', () => {
      openNoteId = note.id;
      render();
    });
    wrap.appendChild(item);
  }
  return wrap;
}

function renderEditor(note) {
  const wrap = document.createElement('div');
  wrap.className = 'dev-note-editor';

  const bar = document.createElement('div');
  bar.className = 'dev-note-editor-bar';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'dev-btn';
  backBtn.textContent = '← 一覧';
  backBtn.addEventListener('click', () => {
    flushPendingSave();
    openNoteId = null;
    render();
  });
  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'dev-btn';
  copyBtn.textContent = 'コピー';
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(note.body);
      copyBtn.textContent = 'コピーしました';
    } catch {
      copyBtn.textContent = 'コピー失敗';
    }
    setTimeout(() => { copyBtn.textContent = 'コピー'; }, 1200);
  });
  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'dev-btn dev-btn--danger';
  deleteBtn.textContent = '削除';
  deleteBtn.addEventListener('click', () => {
    if (!confirm(`メモ「${note.title || '無題'}」を削除しますか？`)) return;
    deleteNote(note.id);
  });
  bar.append(backBtn, copyBtn, deleteBtn);

  const titleInput = document.createElement('input');
  titleInput.type = 'text';
  titleInput.className = 'dev-note-title-input';
  titleInput.placeholder = '無題';
  titleInput.value = note.title;
  titleInput.addEventListener('input', () => {
    note.title = titleInput.value;
    note.updatedAt = Date.now();
    schedulePersist();
  });

  const body = document.createElement('textarea');
  body.className = 'dev-note-body';
  body.placeholder = 'ここに自由に書けます';
  body.value = note.body;
  body.addEventListener('input', () => {
    note.body = body.value;
    note.updatedAt = Date.now();
    footerCount.textContent = `${charCount(note.body)}字`;
    schedulePersist();
  });

  const footer = document.createElement('div');
  footer.className = 'dev-note-editor-footer';
  const footerCount = document.createElement('span');
  footerCount.textContent = `${charCount(note.body)}字`;
  const saveStatus = document.createElement('span');
  saveStatus.className = 'dev-note-save-status';
  saveStatus.textContent = '保存済み';
  footer.append(footerCount, saveStatus);

  wrap.append(bar, titleInput, body, footer);
  return wrap;
}

function render() {
  if (!root) return;
  root.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'dev-notes-header';
  const label = document.createElement('span');
  label.className = 'dev-label';
  label.textContent = 'メモ帳';
  header.appendChild(label);
  if (openNoteId === null) {
    const newBtn = document.createElement('button');
    newBtn.type = 'button';
    newBtn.className = 'dev-btn';
    newBtn.textContent = '＋ 新規';
    newBtn.addEventListener('click', createNote);
    header.appendChild(newBtn);
  }
  root.appendChild(header);

  const note = openNoteId !== null ? getNote(openNoteId) : null;
  root.appendChild(note ? renderEditor(note) : renderList());
}

export function initNotes() {
  root = document.getElementById('dev-notes-root');
  if (!root) return;
  loadNotes();
  render();
  // リロード・タブを閉じる時に未保存分を書き切る
  window.addEventListener('beforeunload', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushPendingSave();
  });
}
