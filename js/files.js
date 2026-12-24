/* ============================================================
   files.js — documents attached to an activity.
   The file goes to private online storage; the notebook keeps only
   its name, so files need an account and an internet connection.
   ============================================================ */
const BUCKET = 'materials', MAX_MB = 25;
const uploading = []; // [{date, key, name}] shown while a file is being sent
const filePath = f => Cloud.user.id + '/' + f.id;
const filesOf = (date, key) => S.files.filter(f => f.day === date && f.key === key);
const fileExt = name => (/\.([A-Za-z0-9]{1,5})$/.exec(name) || [])[1] || '';
const fileSize = n => n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

function filesHtml(date, key) {
  return filesOf(date, key).map(f => `<li><button class="file" data-act="file-open" data-id="${f.id}" title="${t('f_open')}"><span class="ext ${/pdf/i.test(fileExt(f.name)) ? 'pdf' : ''}">${esc(fileExt(f.name).toUpperCase() || '•')}</span><bdi>${esc(f.name)}</bdi><small>${ltr(fileSize(f.size))}</small></button>
      <button class="file-x" data-act="file-del" data-id="${f.id}" aria-label="${t('remove')} ${esc(f.name)}" title="${t('remove')}">×</button></li>`).join('')
    + uploading.filter(u => u.date === date && u.key === key).map(u => `<li class="sending"><span class="spin"></span><bdi>${esc(u.name)}</bdi><small>${t('f_sending')}</small></li>`).join('');
}
function paintFiles(date, key) { if (V.page === 'day' && V.date === date) { const ul = $(`[data-files="${key}"]`); if (ul) ul.innerHTML = filesHtml(date, key); } }

async function addFiles(date, key, list) {
  if (!Cloud.user) return toast(t('f_login'), true);
  for (const file of list) {
    if (file.size > MAX_MB * 1048576) { toast(t('f_big', { x: file.name, n: MAX_MB }), true); continue; }
    const uid = Cloud.user.id, up = { date, key, name: file.name }, id = 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    uploading.push(up); paintFiles(date, key);
    let error; try { ({ error } = await Cloud.db.storage.from(BUCKET).upload(uid + '/' + id, file, { contentType: file.type || 'application/octet-stream' })); } catch (e) { error = e; }
    uploading.splice(uploading.indexOf(up), 1);
    if (error || !Cloud.user || Cloud.user.id !== uid) { console.warn('upload', error); toast(t('f_fail', { x: file.name }), true); }
    else { S.files.push({ id, day: date, key, name: shortName(file.name), type: file.type || '', size: file.size }); commit(); toast(t('f_added')); }
    paintFiles(date, key);
  }
}
/* keep the end of a very long name: it holds the file type */
const shortName = n => n.length <= 200 ? n : n.slice(0, 180) + '…' + n.slice(-15);

/* PDFs and pictures open in a new tab; other files are downloaded under their own name */
async function openFile(id) {
  const f = S.files.find(x => x.id === id); if (!f) return;
  if (!Cloud.user) return toast(t('f_login'), true);
  const view = /^(application\/pdf|image\/(png|jpe?g|gif|webp))$/.test(f.type), w = view ? window.open('', '_blank') : null; // opened at once, or browsers block it
  const { data, error } = await Cloud.db.storage.from(BUCKET).createSignedUrl(filePath(f), 600, view ? {} : { download: f.name }).catch(e => ({ error: e }));
  if (error) { if (w) w.close(); return toast(t('f_noopen'), true); }
  if (w) { w.opener = null; w.location.replace(data.signedUrl); } else location.assign(data.signedUrl);
}
async function deleteFile(id) {
  const f = S.files.find(x => x.id === id); if (!f || !confirm(t('f_del', { x: f.name }))) return;
  if (!Cloud.user) return toast(t('f_login'), true);
  const { error } = await Cloud.db.storage.from(BUCKET).remove([filePath(f)]).catch(e => ({ error: e }));
  if (error) return toast(t('f_nodel'), true);
  S.files = S.files.filter(x => x.id !== id); commit(); paintFiles(f.day, f.key);
}
/* used when she erases everything */
async function deleteAllFiles() {
  if (!Cloud.user || !S.files.length) return true;
  const { error } = await Cloud.db.storage.from(BUCKET).remove(S.files.map(filePath)).catch(e => ({ error: e }));
  return !error;
}
/* for paper: the names of the documents */
const fileNames = (date, key) => filesOf(date, key).map(f => f.name).join('\n');
