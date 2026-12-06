// Panel administratora eKreatora. Bez frameworka; cała treść przez textContent.
// Mutacje: token CSRF z sesji. 401 → powrót do logowania.

const state = {
  csrf: null,
  expiresAt: null,
  questions: [],
  profiles: [],
  answers: {},
  projects: [],
  stats: null,
  activity: [],
  skills: [],
  audit: null,
  external: null,
  aiStatus: null,
  settings: null,
  currentSlug: null,
  currentProject: null,
  loadingProject: false,
};

const LABELS = {
  storage: {
    none: 'brak (v1 bez trwałości)',
    'json-file': 'plik JSON (atomowy zapis)',
    sqlite: 'SQLite + migracje',
    indexeddb: 'IndexedDB (przeglądarka)',
  },
  auth: {
    none: 'brak logowania',
    pin: 'PIN + sesja',
    basic: 'Basic Auth (proxy)',
    'none-yet': 'jeszcze nie (bez logowania w v1)',
  },
  documents: {
    pdf: 'PDF',
    xml: 'XML (np. FA(3))',
    csv: 'CSV dla Excela',
    none: 'brak dokumentów',
  },
  deploy: {
    local: 'lokalnie',
    'static-host': 'hosting statyczny',
    'vps-docker': 'VPS + Docker',
    'edge-device': 'urządzenie edge',
  },
};

const TYPE_LABELS = {
  'workspace.init': 'start projektu',
  'stage.scaffold': 'szkielet etapu',
  'gate.run': 'bramki',
  'stage.done': 'etap zamknięty',
  'gate.verify': 'weryfikacja',
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'text') node.textContent = value;
    else if (key === 'className') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function slugify(value) {
  const map = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z' };
  return String(value)
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (letter) => map[letter])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'projekt';
}

let toastTimer = null;
function toast(message, type = 'ok') {
  const node = $('#toast');
  node.textContent = message;
  node.className = `toast${type === 'error' ? ' error' : ''}`;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    node.hidden = true;
  }, 4500);
}

async function api(path, options = {}) {
  const { method = 'GET', body } = options;
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (method !== 'GET' && state.csrf) headers['x-csrf-token'] = state.csrf;
  const response = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) {
    window.location.replace('/login');
    throw new Error('Sesja wygasła.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data?.error?.message ?? `Błąd HTTP ${response.status}.`);
    error.status = response.status;
    error.data = data;
    throw error;
  }
  return data;
}

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('pl-PL', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function badgeFor(project) {
  return el('span', { className: `badge${project.maturity === 'beta' ? ' beta' : ''}`, text: project.profileLabel });
}

/* ——— nawigacja ——— */

function showView(name, options = {}) {
  const { updateHash = true } = options;
  const target = document.querySelector(`#view-${name}`);
  if (!target) return;
  for (const view of $$('.view')) view.hidden = view !== target;
  for (const button of $$('.side-nav [data-view]')) {
    if (button.dataset.view === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  if (updateHash) history.replaceState(null, '', `#${name}`);
  if (name === 'dashboard') renderDashboard();
  if (name === 'projects') renderProjects();
  if (name === 'activity') renderActivity();
  if (name === 'skills') renderSkills();
  if (name === 'settings') renderSettings();
  if (name === 'new' && !$('#project-fields').dataset.ready) renderQuestions();
  const heading = target.querySelector('h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}

function route() {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash.startsWith('project/')) {
    const slug = hash.slice('project/'.length);
    if (slug) {
      openProject(slug, { updateHash: false });
      return;
    }
  }
  showView(hash || 'dashboard', { updateHash: false });
}

/* ——— pulpit ——— */

function progressBar(done, total) {
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;
  const bar = el('span');
  bar.style.width = `${percent}%`;
  return el('div', { className: 'progress', role: 'progressbar', 'aria-label': 'Postęp etapów', 'aria-valuemin': '0', 'aria-valuemax': String(Math.max(total, 1)), 'aria-valuenow': String(done) }, [bar]);
}

function projectRow(project) {
  const open = el('button', { className: 'btn btn-ghost btn-sm', type: 'button', text: 'Otwórz', onclick: () => openProject(project.slug) });
  const exportLink = el('a', {
    className: 'btn btn-ghost btn-sm',
    href: `/api/projects/${project.slug}/export`,
    text: 'ZIP',
    download: '',
  });
  return el('div', { className: 'project-row' }, [
    el('div', {}, [
      el('div', { className: 'name' }, [el('a', { href: `#project/${project.slug}`, text: project.name })]),
      el('div', { className: 'meta' }, [
        badgeFor(project),
        ` · ${project.stages} etapów · ${project.progress.done}/${project.progress.total} zamkniętych · ${formatDate(project.updatedAt)}`,
      ]),
    ]),
    el('div', {}, [progressBar(project.progress.done, project.progress.total), el('div', { className: 'progress-label', text: `${project.progress.done} z ${project.progress.total} etapów` })]),
    el('div', { className: 'actions' }, [open, exportLink]),
  ]);
}

function renderDashboard() {
  if (!state.stats) return;
  $('#stat-projects').textContent = String(state.stats.projects);
  $('#stat-stages').textContent = state.stats.stages ? `${state.stats.doneStages}/${state.stats.stages}` : '0';
  $('#nav-projects').textContent = String(state.stats.projects);

  const recent = $('#dashboard-projects');
  recent.replaceChildren();
  if (!state.projects.length) {
    recent.append(
      el('div', { className: 'empty' }, [
        el('p', { text: 'Nie ma jeszcze projektów.' }),
        el('button', { className: 'btn btn-primary btn-sm', type: 'button', text: 'Utwórz pierwszy', onclick: () => showView('new') }),
      ]),
    );
  } else {
    for (const project of state.projects.slice(0, 4)) recent.append(projectRow(project));
  }
}

function renderActivity() {
  const list = $('#activity');
  list.replaceChildren();
  if (!state.activity.length) {
    list.append(el('li', { className: 'empty', text: 'Brak wpisów. Uruchom bramki w projekcie.' }));
    return;
  }
  for (const item of state.activity.slice(0, 12)) {
    const label = TYPE_LABELS[item.type] ?? item.type;
    let detail = '';
    if (item.type === 'gate.run' && item.data?.summary) {
      detail = `${item.data.summary.passed} pass / ${item.data.summary.failed} fail`;
    } else if (item.data?.stage) {
      detail = `etap ${item.data.stage}`;
    }
    list.append(
      el('li', {}, [
        el('time', { datetime: item.at, text: formatDate(item.at) }),
        el('span', {}, [
          el('span', { className: 'type', text: label }),
          ` · ${item.project}`,
          detail ? ` · ${detail}` : '',
          ' ',
          el('a', { href: `#project/${item.project}`, text: 'otwórz' }),
        ]),
      ]),
    );
  }
}

function renderProjects() {
  const list = $('#project-list');
  list.replaceChildren();
  if (!state.projects.length) {
    list.append(
      el('div', { className: 'empty' }, [
        el('p', { text: 'Brak projektów. Zacznij od briefu.' }),
        el('button', { className: 'btn btn-primary btn-sm', type: 'button', text: 'Nowy projekt', onclick: () => showView('new') }),
      ]),
    );
    return;
  }
  for (const project of state.projects) list.append(projectRow(project));
}

/* ——— formularz nowego projektu ——— */

function defaults() {
  const answers = {};
  for (const question of state.questions) {
    answers[question.id] = question.default ?? (question.type === 'bool' ? false : '');
  }
  return answers;
}

function renderQuestions() {
  const container = $('#project-fields');
  container.dataset.ready = 'true';
  container.replaceChildren();
  if (!state.questions.length) {
    container.append(el('p', { className: 'loading', text: 'Brak pytań z serwera.' }));
    return;
  }
  if (!Object.keys(state.answers).length) state.answers = defaults();

  let section = null;
  let fieldset = null;
  for (const question of state.questions) {
    if (question.section !== section) {
      section = question.section;
      fieldset = el('fieldset', {}, [el('legend', { text: section })]);
      container.append(fieldset);
    }
    fieldset.append(renderField(question));
  }
  updateSlugPreview();
}

function renderField(question) {
  const help = question.help ? el('p', { className: 'help', id: `help-${question.id}`, text: question.help }) : null;
  const describedBy = help ? `help-${question.id}` : null;

  if (question.type === 'bool') {
    const input = el('input', {
      type: 'checkbox',
      id: `q-${question.id}`,
      checked: Boolean(state.answers[question.id]),
      'aria-describedby': describedBy,
      onchange: (event) => update(question.id, event.target.checked),
    });
    return el('div', { className: 'field' }, [
      el('label', { className: 'check', for: `q-${question.id}` }, [input, el('span', { text: question.label })]),
      help,
    ]);
  }

  if (question.type === 'multi') {
    const selected = new Set(Array.isArray(state.answers[question.id]) ? state.answers[question.id] : ['none']);
    const group = el('div', { className: 'checks', role: 'group', 'aria-describedby': describedBy });
    for (const option of question.options) {
      const input = el('input', {
        type: 'checkbox',
        id: `q-${question.id}-${option}`,
        value: option,
        checked: selected.has(option),
        onchange: (event) => {
          const values = new Set(Array.isArray(state.answers[question.id]) ? state.answers[question.id] : []);
          if (event.target.checked) {
            if (option === 'none') values.clear();
            else values.delete('none');
            values.add(option);
          } else {
            values.delete(option);
          }
          if (!values.size) values.add('none');
          state.answers[question.id] = [...values];
          for (const box of group.querySelectorAll('input[type="checkbox"]')) box.checked = values.has(box.value);
        },
      });
      group.append(
        el('label', { className: 'check', for: `q-${question.id}-${option}` }, [
          input,
          el('span', { text: LABELS[question.id]?.[option] ?? option }),
        ]),
      );
    }
    return el('div', { className: 'field' }, [el('span', { className: 'label', text: question.label }), help, group]);
  }

  const field = el('div', { className: 'field' }, [el('label', { for: `q-${question.id}`, text: question.label })]);
  if (help) field.append(help);

  if (question.type === 'textarea') {
    const area = el('textarea', {
      id: `q-${question.id}`,
      rows: 3,
      'aria-describedby': describedBy,
      oninput: (event) => update(question.id, event.target.value),
    });
    area.value = state.answers[question.id] ?? '';
    field.append(area);
    return field;
  }

  if (question.type === 'select') {
    const select = el('select', {
      id: `q-${question.id}`,
      'aria-describedby': describedBy,
      onchange: (event) => update(question.id, event.target.value),
    });
    for (const option of question.options) {
      let label = LABELS[question.id]?.[option] ?? option;
      if (question.id === 'profile') {
        const profile = state.profiles.find((item) => item.id === option);
        if (profile) label = `${profile.label} — ${profile.maturity}`;
      }
      select.append(el('option', { value: option, text: label, selected: state.answers[question.id] === option }));
    }
    field.append(select);
    return field;
  }

  if (question.type === 'number') {
    const input = el('input', {
      type: 'number',
      id: `q-${question.id}`,
      min: question.min ?? 0,
      max: question.max ?? 999,
      step: 1,
      'aria-describedby': describedBy,
      oninput: (event) => update(question.id, event.target.value),
    });
    input.value = state.answers[question.id] ?? '';
    field.append(input);
    return field;
  }

  const input = el('input', {
    type: 'text',
    id: `q-${question.id}`,
    maxlength: question.maxLength ?? 200,
    'aria-describedby': describedBy,
    oninput: (event) => update(question.id, event.target.value),
  });
  input.value = state.answers[question.id] ?? '';
  field.append(input);
  return field;
}

function update(id, value) {
  state.answers[id] = value;
  if (id === 'name') updateSlugPreview();
}

function updateSlugPreview() {
  const name = state.answers.name || 'projekt';
  const node = $('#slug-preview');
  if (node) node.textContent = `data/projects/${slugify(name)}`;
}

async function searchExternalSkills(event) {
  event.preventDefault();
  const query = $('#skill-query').value.trim();
  if (query.length < 2) {
    toast('Wpisz co najmniej 2 znaki.', 'error');
    return;
  }
  const results = $('#external-results');
  results.replaceChildren(el('p', { className: 'loading', text: 'Szukam…' }));
  try {
    const data = await api(`/api/skills/search?q=${encodeURIComponent(query)}`);
    results.replaceChildren();
    if (!data.results.length) {
      results.append(el('p', { className: 'empty', text: 'Brak trafień w Skill-Master.' }));
      return;
    }
    for (const skill of data.results) {
      results.append(
        el('article', { className: 'skill' }, [
          el('span', { className: 'grade', text: skill.source }),
          el('h3', { text: skill.name }),
          el('p', { className: 'mono', text: skill.id }),
          el('p', { text: skill.description }),
          el('p', { className: 'hint', text: (skill.tags ?? []).join(' · ') }),
        ]),
      );
    }
  } catch (error) {
    results.replaceChildren(el('p', { className: 'empty', text: error.message }));
  }
}

function renderExternalSummary() {
  const external = state.external;
  const count = $('#external-count');
  const status = $('#external-status');
  if (!count || !status) return;
  if (external?.available) {
    count.textContent = `${external.count} skilli`;
    status.textContent = `Połączono z Skill-Master. Źródła: ${external.sources.map((source) => `${source.name} (${source.count})`).slice(0, 4).join(', ')}.`;
  } else {
    count.textContent = 'niedostępne';
    status.textContent = 'Brak katalogu. Ustaw SKILL_MASTER_DIR na lokalny klon Skill-Master i zrestartuj serwer.';
  }
}

function showErrors(errors) {
  const summary = $('#project-errors');
  const list = $('#project-error-list');
  list.replaceChildren();
  for (const error of errors) {
    list.append(el('li', {}, [el('a', { href: `#q-${error.field}`, text: `${error.field}: ${error.message}` })]));
    const field = document.getElementById(`q-${error.field}`);
    if (field) field.setAttribute('aria-invalid', 'true');
  }
  summary.hidden = false;
  summary.focus();
}

function clearErrors() {
  $('#project-errors').hidden = true;
  $('#project-error-list').replaceChildren();
  for (const field of $$('[aria-invalid="true"]')) field.removeAttribute('aria-invalid');
}

function renderSimpleFiles() {
  const input = $('#simple-files');
  const list = $('#simple-file-list');
  if (!input || !list) return;
  list.replaceChildren();
  for (const file of [...input.files]) {
    list.append(el('li', { text: `${file.name} · ${Math.round(file.size / 1024)} KB` }));
  }
}

function showSimpleErrors(errors) {
  const box = $('#simple-errors');
  const list = $('#simple-error-list');
  const fields = {
    name: 'simple-name',
    problem: 'simple-problem',
    audience: 'simple-audience',
    offer: 'simple-offer',
    differences: 'simple-differences',
    tone: 'simple-tone',
    contact: 'simple-contact',
    files: 'simple-files',
  };
  list.replaceChildren();
  for (const error of errors) {
    const id = fields[error.field];
    list.append(el('li', {}, [el('a', { href: `#${id ?? 'simple-name'}`, text: error.message })]));
    if (id) document.getElementById(id)?.setAttribute('aria-invalid', 'true');
  }
  box.hidden = false;
  box.focus();
}

function clearSimpleErrors() {
  $('#simple-errors').hidden = true;
  $('#simple-error-list').replaceChildren();
  for (const field of ['simple-name', 'simple-problem', 'simple-audience', 'simple-offer', 'simple-differences', 'simple-tone', 'simple-contact', 'simple-files']) {
    document.getElementById(field)?.removeAttribute('aria-invalid');
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error(`Nie mogę odczytać ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

async function readFilesForUpload() {
  const input = $('#simple-files');
  const files = input ? [...input.files] : [];
  if (files.length > 5) throw new Error('Maksymalnie 5 plików.');
  const allowed = /\.(png|jpe?g|webp|pdf|txt|md|csv|json)$/i;
  const payload = [];
  for (const file of files) {
    if (!allowed.test(file.name)) throw new Error(`Niedozwolony typ: ${file.name}`);
    if (file.size > 2 * 1024 * 1024) throw new Error(`Plik ${file.name} przekracza 2 MB.`);
    payload.push({ name: file.name, data: await fileToBase64(file) });
  }
  return payload;
}

async function createSimpleProject(event) {
  event.preventDefault();
  const button = $('#simple-create');
  if (button.disabled) return;
  clearSimpleErrors();

  const name = $('#simple-name').value.trim();
  const problem = $('#simple-problem').value.trim();
  const audience = $('#simple-audience').value.trim();
  const offer = $('#simple-offer').value.trim();
  const differences = $('#simple-differences').value.trim();
  const tone = $('#simple-tone').value;
  const contact = $('#simple-contact').value.trim();

  const errors = [];
  if (name.length < 2) errors.push({ field: 'name', message: 'Nazwa musi mieć co najmniej 2 znaki.' });
  if (problem.length < 20) errors.push({ field: 'problem', message: 'Opis problemu min. 20 znaków.' });
  if (audience.length < 3) errors.push({ field: 'audience', message: 'Podaj odbiorcę.' });
  if (offer.length < 10) errors.push({ field: 'offer', message: 'Opisz ofertę min. 10 znaków.' });
  if (differences.length < 10) errors.push({ field: 'differences', message: 'Podaj wyróżniki min. 10 znaków.' });
  const contactOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact) || /^https:\/\/[^\s]+$/i.test(contact) || /^\+?[\d\s()-]{9,}$/.test(contact);
  if (!contactOk || /twojadomena|example\.(com|org)|test@/i.test(contact)) {
    errors.push({ field: 'contact', message: 'Podaj prawdziwy e-mail, telefon albo https URL.' });
  }
  if (errors.length) {
    showSimpleErrors(errors);
    return;
  }

  button.disabled = true;
  button.textContent = 'Badam i buduję…';
  try {
    const files = await readFilesForUpload();
    const data = await api('/api/projects/quality', {
      method: 'POST',
      body: { name, problem, audience, offer, differences, tone, contact, files },
    });
    const quality = data.quality;
    toast(
      `Gotowe: ${data.name}. Jakość ${quality.score}/100 (${quality.passed ? 'zaliczona' : 'do poprawy'}) · research ${data.research.results.length} · skille ${data.skills.length}.`,
      quality.passed ? 'ok' : 'error',
    );
    $('#simple-form').reset();
    renderSimpleFiles();
    await refreshProjects();
    openProject(data.slug);
  } catch (error) {
    if (error.status === 422 && error.data?.error?.errors) {
      showSimpleErrors(error.data.error.errors);
      toast('Popraw brief lub pliki.', 'error');
    } else {
      toast(error.message, 'error');
    }
  } finally {
    button.disabled = false;
    button.textContent = 'Zbadaj i zbuduj';
  }
}

async function createProject(event) {
  event.preventDefault();
  const button = $('#create-project');
  if (button.disabled) return;
  clearErrors();
  button.disabled = true;
  button.textContent = 'Tworzę…';
  try {
    const data = await api('/api/projects', { method: 'POST', body: { answers: state.answers } });
    toast(`Projekt „${data.name}” gotowy: ${data.stages} etapów, ${data.written} plików.`);
    state.answers = defaults();
    renderQuestions();
    await refreshProjects();
    openProject(data.slug);
  } catch (error) {
    if (error.status === 422 && error.data?.error?.errors) {
      showErrors(error.data.error.errors);
      toast('Popraw odpowiedzi w formularzu.', 'error');
    } else {
      toast(error.message, 'error');
    }
  } finally {
    button.disabled = false;
    button.textContent = 'Utwórz projekt';
  }
}

/* ——— szczegóły projektu ——— */

async function refreshProjects() {
  const data = await api('/api/projects');
  state.projects = data.projects;
  state.stats = data.stats;
  $('#nav-projects').textContent = String(state.stats.projects);
  if ($('#view-dashboard').hidden === false) renderDashboard();
  if ($('#view-projects').hidden === false) renderProjects();
}

async function openProject(slug, options = {}) {
  if (state.loadingProject) return;
  state.loadingProject = true;
  try {
    const data = await api(`/api/projects/${slug}`);
    state.currentSlug = slug;
    state.currentProject = data.project;
    showView('project', { updateHash: false });
    if (options.updateHash !== false) history.replaceState(null, '', `#project/${slug}`);
    renderProject(data.project);
  } catch (error) {
    const missing = error.status === 400 && /Nie ma projektu/i.test(error.message);
    toast(
      missing ? `Nie ma projektu „${slug}”. Wybierz projekt z listy albo uruchom seed demo.` : error.message,
      'error',
    );
    showView('projects');
  } finally {
    state.loadingProject = false;
  }
}

function renderProject(project) {
  const container = $('#project-detail');
  container.replaceChildren();

  const header = el('div', { className: 'detail-head' }, [
    el('div', {}, [
      el('h1', { id: 'project-title', tabindex: '-1', text: project.name }),
      el('p', { className: 'detail-meta' }, [
        badgeFor(project),
        ` · ${project.profile} · ${project.files} plików · utworzony ${formatDate(project.createdAt)}`,
      ]),
      el('p', { className: 'hint', text: project.problem }),
    ]),
    el('div', { className: 'detail-actions' }, [
      exportAction(project),
      el('button', { className: 'btn btn-ghost btn-sm', type: 'button', text: 'Wróć', onclick: () => showView('projects') }),
    ]),
  ]);
  container.append(header);

  const started = project.status.done > 0;
  const summary = el('div', { className: 'card simple-summary' }, [
    el('div', { className: 'card-head' }, [
      el('h2', { text: project.quality ? (project.quality.approved ? 'Projekt zatwierdzony' : `Jakość ${project.quality.score}/100`) : (started ? 'Projekt gotowy' : 'Projekt utworzony') }),
      el('span', { className: 'badge done', text: `${project.status.done}/${project.status.total} etapów` }),
    ]),
    el('p', {
      className: 'muted',
      text: started
        ? 'Szkielet, testy i dokumentacja są gotowe. Pobierz ZIP albo rozwiń szczegóły techniczne.'
        : 'Szkielet jest zapisany. Rozwiń szczegóły techniczne, żeby uruchomić bramki.',
    }),
    progressBar(project.status.done, project.status.total),
    el('p', { className: 'hint', text: `${project.files} plików · ${project.profileLabel} · utworzony ${formatDate(project.createdAt)}` }),
  ]);
  container.append(summary);
  const qualityCard = renderQualityCard(project);
  if (qualityCard) container.append(qualityCard);

  const list = el('div', { className: 'stage-list' });
  for (const stage of project.stages) list.append(renderStage(project.slug, stage));

  const tech = el('details', { className: 'advanced-box' }, [
    el('summary', { text: 'Szczegóły techniczne: etapy, bramki, ledger' }),
    el('p', { className: 'hint', text: project.ledger.ok ? `Ledger ciągły: ${project.ledger.count} wpisów.` : 'Ledger przerwany — sprawdź integralność.' }),
    el('div', { className: 'detail-actions' }, [
      el('button', { className: 'btn btn-ghost btn-sm', type: 'button', text: 'Weryfikuj ledger', onclick: () => verifyLedger(project.slug) }),
      el('button', { className: 'btn btn-danger btn-sm', type: 'button', text: 'Archiwizuj', onclick: () => archiveProject(project.slug) }),
    ]),
    list,
  ]);
  container.append(tech);

  const heading = container.querySelector('#project-title');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
}

function exportAction(project) {
  if (project.quality && !project.quality.approved) {
    return el('span', { className: 'btn btn-ghost btn-sm disabled', 'aria-disabled': 'true', text: 'Eksport po zatwierdzeniu' });
  }
  return el('a', { className: 'btn btn-primary btn-sm', href: `/api/projects/${project.slug}/export`, text: 'Eksport ZIP', download: '' });
}

function renderQualityCard(project) {
  const quality = project.quality;
  if (!quality) return null;
  const checks = el('ul', { className: 'quality-checks' });
  for (const check of quality.checks ?? []) {
    checks.append(
      el('li', {}, [
        el('span', { className: check.ok ? 'quality-ok' : 'quality-bad', text: check.ok ? 'OK' : 'BŁĄD' }),
        el('strong', { text: check.label }),
        el('span', { className: 'hint', text: check.detail }),
      ]),
    );
  }

  const card = el('div', { className: 'card quality-card' }, [
    el('div', { className: 'card-head' }, [
      el('h2', { text: `Jakość: ${quality.score}/100` }),
      el('span', { className: quality.passed ? 'badge done' : 'badge beta', text: quality.passed ? 'zaliczona' : 'do poprawy' }),
    ]),
    checks,
  ]);

  if (quality.issues?.length) {
    const issues = el('ul', { className: 'risk-list' });
    for (const issue of quality.issues) issues.append(el('li', { text: issue }));
    card.append(el('h3', { text: 'Do poprawy' }), issues);
  }

  if (quality.research) {
    const research = quality.research;
    const sources = el('ul', { className: 'source-list' });
    for (const source of research.results ?? []) {
      sources.append(
        el('li', {}, [
          el('a', { href: source.url, target: '_blank', rel: 'noopener', text: source.title }),
          el('p', { className: 'hint', text: source.snippet }),
        ]),
      );
    }
    const details = el('details', { className: 'advanced-box' }, [
      el('summary', { text: `Research: ${research.results?.length ?? 0} źródeł, ${quality.comparison?.patterns?.length ?? 0} wzorców` }),
      sources,
      el('h3', { text: 'Rekomendacje' }),
      el('ul', {}, (quality.comparison?.recommendations ?? []).map((item) => el('li', { text: item }))),
      el('h3', { text: 'Skille' }),
      el('p', { className: 'hint', text: (quality.skills ?? []).map((skill) => skill.id).join(', ') }),
    ]);
    card.append(details);
  }

  if (quality.approved) {
    card.append(el('p', { className: 'reviewer', text: `Zatwierdzone przez ${quality.reviewer} · ${formatDate(quality.approvedAt)}` }));
  } else if (quality.passed) {
    const input = el('input', { type: 'text', placeholder: 'Recenzent: Imię Nazwisko', 'aria-label': 'Recenzent jakości', maxlength: 120 });
    const button = el('button', { className: 'btn btn-primary btn-sm', type: 'button', text: 'Zatwierdź jakość', onclick: () => approveQuality(project.slug, input, button) });
    card.append(el('div', { className: 'stage-actions' }, [input, button]));
  } else {
    card.append(el('p', { className: 'hint', text: 'Eksport jest zablokowany do czasu poprawy jakości.' }));
  }

  return card;
}

async function approveQuality(slug, input, button) {
  const reviewer = input.value.trim();
  if (reviewer.length < 3) {
    toast('Podaj imię i nazwisko recenzenta.', 'error');
    input.focus();
    return;
  }
  button.disabled = true;
  button.textContent = 'Zatwierdzam…';
  try {
    await api(`/api/projects/${slug}/approve`, { method: 'POST', body: { reviewer } });
    toast('Jakość zatwierdzona. Eksport odblokowany.');
    await refreshProjects();
    await openProject(slug, { updateHash: false });
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
    button.textContent = 'Zatwierdź jakość';
  }
}

function renderStage(slug, stage) {
  const completed = stage.status === 'completed';
  const manual = stage.gates.some((gate) => gate.kind === 'manual');
  const actions = el('div', { className: 'stage-actions' });

  const runButton = el('button', {
    className: 'btn btn-ghost btn-sm',
    type: 'button',
    text: 'Uruchom bramki',
    onclick: () => runStage(slug, stage.id, runButton),
  });
  actions.append(runButton);

  let reviewerInput = null;
  if (manual && !completed) {
    reviewerInput = el('input', {
      type: 'text',
      placeholder: 'Recenzent: Imię Nazwisko',
      'aria-label': `Recenzent etapu ${stage.id}: ${stage.title}`,
      maxlength: 120,
    });
    reviewerInput.style.maxWidth = '260px';
    actions.append(reviewerInput);
  }

  const doneButton = el('button', {
    className: 'btn btn-primary btn-sm',
    type: 'button',
    text: completed ? 'Etap zamknięty' : 'Zamknij etap',
    disabled: completed,
    onclick: () => doneStage(slug, stage, reviewerInput, doneButton),
  });
  actions.append(doneButton);

  if (stage.run?.summary) {
    const summary = stage.run.summary;
    actions.append(
      el('span', {
        className: 'reviewer',
        text: `Ostatni przebieg: ${summary.passed} pass, ${summary.failed} fail, ${summary.skipped} skip${summary.manual ? `, ${summary.manual} manual` : ''}`,
      }),
    );
  }

  const children = [
    el('div', { className: 'stage-head' }, [
      el('h3', {}, [el('span', { className: 'num', text: String(stage.id).padStart(2, '0') }), stage.title]),
      el('span', { className: `badge${completed ? ' done' : ''}`, text: completed ? 'zamknięty' : 'otwarty' }),
    ]),
    el('p', { className: 'goal', text: stage.goal }),
    stage.note ? el('p', { className: 'note', text: stage.note }) : null,
    el('div', { className: 'gate-chips' }, stage.gates.map((gate) => el('span', { className: 'gate-chip', text: `${gate.kind} · ${gate.id}` }))),
    actions,
  ];
  if (stage.reviewer) children.push(el('p', { className: 'reviewer', text: `Recenzent: ${stage.reviewer} · ${formatDate(stage.completedAt)}` }));

  return el('article', { className: 'stage', dataset: { status: stage.status } }, children);
}

async function runStage(slug, stageId, button) {
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = 'Uruchamiam…';
  try {
    const data = await api(`/api/projects/${slug}/gate`, { method: 'POST', body: { stage: stageId } });
    toast(
      data.ok
        ? `Bramki zielone: ${data.summary.passed} pass, ${data.summary.failed} fail. Dowód zapisany.`
        : `Bramki czerwone: ${data.summary.failed} fail. Popraw błędy i uruchom ponownie.`,
      data.ok ? 'ok' : 'error',
    );
    await refreshProjects();
    await openProject(slug, { updateHash: false });
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
    button.textContent = 'Uruchom bramki';
  }
}

async function doneStage(slug, stage, reviewerInput, button) {
  if (button.disabled) return;
  const manual = stage.gates.some((gate) => gate.kind === 'manual');
  const reviewer = reviewerInput ? reviewerInput.value.trim() : '';
  if (manual && !reviewer) {
    toast('Ten etap wymaga recenzenta (Imię Nazwisko).', 'error');
    reviewerInput?.focus();
    return;
  }
  button.disabled = true;
  button.textContent = 'Zamykam…';
  try {
    await api(`/api/projects/${slug}/done`, {
      method: 'POST',
      body: { stage: stage.id, reviewer, note: '' },
    });
    toast(`Etap ${stage.id} zamknięty.`);
    await refreshProjects();
    await openProject(slug, { updateHash: false });
  } catch (error) {
    toast(error.message, 'error');
    button.disabled = false;
    button.textContent = 'Zamknij etap';
  }
}

async function verifyLedger(slug) {
  try {
    const result = await api(`/api/projects/${slug}/verify`, { method: 'POST', body: {} });
    toast(result.ok ? `Ledger ciągły: ${result.count} wpisów.` : `Ledger przerwany na wpisie ${result.brokenAt}.`, result.ok ? 'ok' : 'error');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function archiveProject(slug) {
  const project = state.projects.find((item) => item.slug === slug);
  if (!window.confirm(`Zarchiwizować „${project?.name ?? slug}”? Katalog zniknie z listy, ale zostanie w data/archive.`)) return;
  try {
    await api(`/api/projects/${slug}/archive`, { method: 'POST', body: {} });
    toast('Projekt zarchiwizowany.');
    await refreshProjects();
    showView('projects');
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* ——— skille i ustawienia ——— */

function renderSkills() {
  renderExternalSummary();
  const grid = $('#skills-grid');
  grid.replaceChildren();
  if (!state.skills.length) {
    grid.append(el('p', { className: 'empty', text: 'Brak skilli.' }));
    return;
  }
  const grades = new Map((state.audit?.results ?? []).map((item) => [item.id, item.grade]));
  for (const skill of state.skills) {
    grid.append(
      el('article', { className: 'skill' }, [
        el('span', { className: 'grade', text: grades.get(skill.id) ?? '' }),
        el('h3', { text: skill.title }),
        el('p', { className: 'mono', text: skill.id }),
        el('p', { text: skill.summary }),
      ]),
    );
  }
  $('#skills-audit').textContent = state.audit
    ? `A=${state.audit.counts.A} · ${state.audit.total} skilli · duplikaty ${state.audit.duplicates}`
    : `${state.skills.length} skilli`;
}

function renderSettings() {
  const box = $('#settings-info');
  if (!state.settings) {
    box.replaceChildren(el('p', { className: 'loading', text: 'Brak danych ustawień.' }));
    return;
  }
  box.replaceChildren(
    el('h2', { text: 'Serwer' }),
    el('p', { text: `eKreator ${state.settings.version} · format workspace v${state.settings.workspaceVersion}` }),
    el('p', { className: 'mono', text: state.settings.dataDir }),
    el('p', { className: 'hint', text: `Sesja: ${state.settings.sessionHours} h · cookie Secure: ${state.settings.secureCookie ? 'tak' : 'nie'} · skilli: ${state.settings.skills}` }),
    el('p', { className: 'hint', text: `AI: ${state.aiStatus?.configured ? 'skonfigurowane' : 'brak klucza NVIDIA_API_KEY'} · Skill-Master: ${state.external?.available ? `${state.external.count} skilli` : 'niedostępny'}` }),
  );
}

/* ——— start ——— */

function bindNavigation() {
  for (const button of $$('[data-view]')) {
    button.addEventListener('click', () => showView(button.dataset.view));
  }
  $('#simple-form').addEventListener('submit', createSimpleProject);
  $('#simple-files').addEventListener('change', renderSimpleFiles);
  $('#project-form').addEventListener('submit', createProject);
  $('#skill-search').addEventListener('submit', searchExternalSkills);
  $('#reset-form').addEventListener('click', () => {
    state.answers = defaults();
    renderQuestions();
    clearErrors();
    toast('Formularz wyczyszczony.');
  });
  for (const button of [$('#logout'), $('#logout-bottom')]) {
    if (button) button.addEventListener('click', logout);
  }
}

async function logout() {
  try {
    await fetch('/api/logout', {
      method: 'POST',
      headers: { 'x-csrf-token': state.csrf ?? '' },
    });
  } catch {
    // i tak wracamy do logowania; sesja w pamięci serwera wygaśnie
  }
  window.location.replace('/login');
}

async function init() {
  bindNavigation();
  try {
    const sessionResponse = await fetch('/api/session', { headers: { accept: 'application/json' } });
    const session = await sessionResponse.json();
    if (!session.authenticated) {
      window.location.replace('/login');
      return;
    }
    state.csrf = session.csrf;
    state.expiresAt = session.expiresAt;
    $('#session-info').textContent = `Sesja do ${new Date(session.expiresAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}`;

    const [questionsData, projectsData, activityData, skillsData, settings, aiStatus] = await Promise.all([
      api('/api/questions'),
      api('/api/projects'),
      api('/api/activity'),
      api('/api/skills'),
      api('/api/settings'),
      api('/api/ai/status'),
    ]);
    state.questions = questionsData.questions;
    state.profiles = questionsData.profiles;
    state.projects = projectsData.projects;
    state.stats = projectsData.stats;
    state.activity = activityData.activity;
    state.skills = skillsData.skills;
    state.audit = skillsData.audit;
    state.external = skillsData.external;
    state.settings = settings;
    state.aiStatus = aiStatus;
    state.answers = defaults();
    $('#skills-audit').textContent = `A=${state.audit.counts.A} · ${state.audit.total} skilli`;
    renderQuestions();
    route();
  } catch (error) {
    toast(`Nie udało się wczytać panelu: ${error.message}`, 'error');
  }
}

window.addEventListener('hashchange', route);
init();
