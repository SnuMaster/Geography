'use strict';
(() => {
 const storageKey = 'kiseki-day-one-shopping-v1';
 const openerSelector = '[data-shopping-memo-open]';
 const dialog = document.getElementById('shoppingMemo');
 const form = dialog.querySelector('form');
 const input = form.elements.namedItem('item');
 const submit = form.querySelector('[type="submit"]');
 const cancel = form.querySelector('[data-shopping-memo-cancel]');
 const closeButton = dialog.querySelector('[data-shopping-memo-close]');
 const list = dialog.querySelector('ul');
 const paper = list.parentElement;
 const empty = dialog.querySelector('[data-shopping-memo-empty]');
 const count = dialog.querySelector('[data-shopping-memo-count]');
 const status = dialog.querySelector('[data-shopping-memo-status]');
 let items = [];
 let editingId = null;

 function parseItems(raw) {
  const value = JSON.parse(raw || '[]');
  return Array.isArray(value) ? value.filter(item =>
   typeof item?.id === 'string' && typeof item.text === 'string' && typeof item.checked === 'boolean'
  ) : [];
 }

 function resetForm() {
  form.reset();
  editingId = null;
  submit.textContent = '추가';
  cancel.hidden = true;
 }

 function close() {
  dialog.close();
  RouteUI.release(dialog);
 }

 function action(label, item, run) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', `${item.text} ${label}`);
  button.addEventListener('click', run);
  return button;
 }

 function render() {
  list.replaceChildren(...items.map(item => {
   const row = document.createElement('li');
   const label = document.createElement('label');
   const check = document.createElement('input');
   const name = document.createElement('span');
   check.type = 'checkbox';
   check.checked = item.checked;
   check.addEventListener('change', () => {
    const checked = check.checked;
    if (save(current => current.map(entry => entry.id === item.id ? { ...entry, checked } : entry))) {
     const index = items.findIndex(entry => entry.id === item.id);
     (list.children[index]?.querySelector('input') || input).focus({ preventScroll: true });
    } else {
     check.checked = item.checked;
    }
   });
   name.textContent = item.text;
   label.append(check, name);
   row.append(label, action('수정', item, () => {
    editingId = item.id;
    input.value = item.text;
    submit.textContent = '저장';
    cancel.hidden = false;
    input.focus();
    input.select();
   }), action('삭제', item, () => {
    if (!save(current => current.filter(entry => entry.id !== item.id))) return;
    if (editingId === item.id) resetForm();
    input.focus();
   }));
   return row;
  }));
  empty.hidden = items.length > 0;
  count.textContent = `${items.filter(item => item.checked).length} / ${items.length} 구매 완료`;
 }

 function save(update) {
  try {
   const updated = update(parseItems(localStorage.getItem(storageKey)));
   localStorage.setItem(storageKey, JSON.stringify(updated));
   items = updated;
  } catch {
   status.textContent = '이 브라우저에 목록을 저장할 수 없어요.';
   return false;
  }
  status.textContent = '';
  render();
  return true;
 }

 form.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) {
   input.focus();
   return;
  }
  if (editingId) {
   if (!save(current => current.map(item => item.id === editingId ? { ...item, text } : item))) return;
  } else {
   if (!save(current => [...current, { id: crypto.randomUUID(), text, checked: false }])) return;
   paper.scrollTop = paper.scrollHeight;
  }
  resetForm();
  input.focus({ preventScroll: true });
 });

 cancel.addEventListener('click', () => {
  resetForm();
  input.focus();
 });
 closeButton.addEventListener('click', close);
 document.addEventListener('click', event => {
  const opener = event.target.closest(openerSelector);
  if (!opener || dialog.open) return;
  resetForm();
  status.textContent = '';
  try {
   items = parseItems(localStorage.getItem(storageKey));
  } catch {
   items = [];
   status.textContent = '저장한 목록을 불러올 수 없어요.';
  }
  render();
  RouteUI.userExplore();
  RouteUI.open(dialog, { opener, close, fallback: () => document.querySelector(openerSelector) });
 });
 window.addEventListener('storage', event => {
  if (event.key !== storageKey || !dialog.open) return;
  try {
   items = parseItems(event.newValue);
  } catch {
   status.textContent = '저장한 목록을 불러올 수 없어요.';
   return;
  }
  if (editingId && !items.some(item => item.id === editingId)) resetForm();
  render();
 });
})();
