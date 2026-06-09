const state = {
  topics: [],
  currentTopicId: null,
  skills: [],
  view: 'list',
  network: null,
};

const el = (id) => document.getElementById(id);

// ---------- API helpers ----------

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed: ${res.status}`);
  }
  return data;
}

// ---------- Init ----------

document.addEventListener('DOMContentLoaded', () => {
  loadTopics();
  loadStats();
  bindGlobalEvents();
});

function bindGlobalEvents() {
  el('add-topic-btn').addEventListener('click', () => openTopicModal());
  el('save-topic-btn').addEventListener('click', saveTopic);
  el('add-skill-btn').addEventListener('click', () => openSkillModal());
  el('save-skill-btn').addEventListener('click', saveSkill);
  el('add-prereq-btn').addEventListener('click', addPrerequisite);

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeModals);
  });

  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  let searchTimer = null;
  el('search-input').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    if (!q) {
      el('search-results').classList.add('hidden');
      return;
    }
    searchTimer = setTimeout(() => runSearch(q), 250);
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search-box')) {
      el('search-results').classList.add('hidden');
    }
  });
}

function closeModals() {
  document.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
}

// ---------- Topics ----------

async function loadTopics() {
  state.topics = await api('/topics');
  renderTopicList();
  if (state.currentTopicId === null && state.topics.length) {
    selectTopic(state.topics[0].id);
  } else if (state.currentTopicId !== null) {
    const stillExists = state.topics.find((t) => t.id === state.currentTopicId);
    if (!stillExists) {
      state.currentTopicId = null;
      el('topic-title').textContent = 'Select a topic';
      el('add-skill-btn').disabled = true;
      state.skills = [];
      renderSkillList();
    }
  }
}

function renderTopicList() {
  const list = el('topic-list');
  list.innerHTML = '';

  if (!state.topics.length) {
    const li = document.createElement('li');
    li.className = 'empty-state';
    li.textContent = 'No topics yet';
    list.appendChild(li);
    return;
  }

  for (const topic of state.topics) {
    const li = document.createElement('li');
    li.className = topic.id === state.currentTopicId ? 'active' : '';

    const left = document.createElement('div');
    left.innerHTML = `<div>${escapeHtml(topic.name)}</div>
      <div class="topic-progress-mini">${topic.completed_count}/${topic.skill_count} done</div>`;
    left.style.cursor = 'pointer';
    left.addEventListener('click', () => selectTopic(topic.id));

    const del = document.createElement('button');
    del.className = 'topic-delete';
    del.textContent = '✕';
    del.title = 'Delete topic';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteTopic(topic.id);
    });

    li.appendChild(left);
    li.appendChild(del);
    list.appendChild(li);
  }
}

async function selectTopic(topicId) {
  state.currentTopicId = topicId;
  const topic = state.topics.find((t) => t.id === topicId);
  el('topic-title').textContent = topic ? topic.name : 'Select a topic';
  el('add-skill-btn').disabled = false;
  renderTopicList();
  await loadSkills(topicId);
  if (state.view === 'graph') {
    renderGraph();
  }
}

async function deleteTopic(topicId) {
  if (!confirm('Delete this topic and all its skills?')) return;
  await api(`/topics/${topicId}`, { method: 'DELETE' });
  if (state.currentTopicId === topicId) {
    state.currentTopicId = null;
  }
  await loadTopics();
  await loadStats();
}

function openTopicModal() {
  el('topic-name-input').value = '';
  el('topic-desc-input').value = '';
  el('topic-modal').classList.remove('hidden');
}

async function saveTopic() {
  const name = el('topic-name-input').value.trim();
  const description = el('topic-desc-input').value.trim();
  if (!name) return alert('Name is required');

  try {
    const topic = await api('/topics', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    });
    closeModals();
    await loadTopics();
    selectTopic(topic.id);
  } catch (err) {
    alert(err.message);
  }
}

// ---------- Skills ----------

async function loadSkills(topicId) {
  state.skills = await api(`/skills?topic_id=${topicId}`);
  renderSkillList();
  renderTopicProgress();
}

function renderTopicProgress() {
  const wrap = el('topic-progress');
  if (!state.currentTopicId || !state.skills.length) {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');
  const total = state.skills.length;
  const done = state.skills.filter((s) => s.completed).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  el('topic-progress-fill').style.width = `${pct}%`;
  el('topic-progress-text').textContent = `${done}/${total} skills (${pct}%)`;
}

function renderSkillList() {
  const list = el('skill-list');
  list.innerHTML = '';

  if (!state.currentTopicId) {
    list.innerHTML = '<li class="empty-state">Select or create a topic to get started.</li>';
    return;
  }

  if (!state.skills.length) {
    list.innerHTML = '<li class="empty-state">No skills yet. Click "+ Add Skill" to create one.</li>';
    return;
  }

  const skillsById = Object.fromEntries(state.skills.map((s) => [s.id, s]));

  for (const skill of state.skills) {
    const li = document.createElement('li');
    li.className = 'skill-card';
    if (skill.completed) li.classList.add('completed');
    if (!skill.completed && !skill.prerequisites_met) li.classList.add('locked');

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'skill-checkbox';
    checkbox.checked = skill.completed;
    checkbox.disabled = !skill.completed && !skill.prerequisites_met;
    checkbox.title = checkbox.disabled ? 'Complete prerequisites first' : 'Mark complete';
    checkbox.addEventListener('change', () => toggleSkill(skill.id));

    const body = document.createElement('div');
    body.className = 'skill-body';

    const nameRow = document.createElement('div');
    nameRow.className = 'skill-name-row';
    nameRow.innerHTML = `<span class="skill-name">${escapeHtml(skill.name)}</span>
      <span class="skill-xp">${skill.xp} XP</span>`;

    const desc = document.createElement('div');
    desc.className = 'skill-desc';
    desc.textContent = skill.description || '';

    const prereqs = document.createElement('div');
    prereqs.className = 'skill-prereqs';
    if (skill.prerequisites.length) {
      for (const pid of skill.prerequisites) {
        const p = skillsById[pid];
        const tag = document.createElement('span');
        tag.className = 'prereq-tag ' + (p && p.completed ? 'met' : 'unmet');
        tag.textContent = p ? p.name : `#${pid}`;
        prereqs.appendChild(tag);
      }
    }

    body.appendChild(nameRow);
    if (skill.description) body.appendChild(desc);
    body.appendChild(prereqs);

    const actions = document.createElement('div');
    actions.className = 'skill-actions';

    const prereqBtn = document.createElement('button');
    prereqBtn.textContent = 'Prereqs';
    prereqBtn.addEventListener('click', () => openPrereqModal(skill));

    const editBtn = document.createElement('button');
    editBtn.textContent = 'Edit';
    editBtn.addEventListener('click', () => openSkillModal(skill));

    const delBtn = document.createElement('button');
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => deleteSkill(skill.id));

    actions.appendChild(prereqBtn);
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    li.appendChild(checkbox);
    li.appendChild(body);
    li.appendChild(actions);
    list.appendChild(li);
  }
}

function openSkillModal(skill = null) {
  el('skill-modal-title').textContent = skill ? 'Edit Skill' : 'New Skill';
  el('skill-name-input').value = skill ? skill.name : '';
  el('skill-desc-input').value = skill ? skill.description || '' : '';
  el('skill-xp-input').value = skill ? skill.xp : 10;
  el('skill-modal').dataset.skillId = skill ? skill.id : '';
  el('skill-modal').classList.remove('hidden');
}

async function saveSkill() {
  const name = el('skill-name-input').value.trim();
  const description = el('skill-desc-input').value.trim();
  const xp = parseInt(el('skill-xp-input').value, 10) || 0;
  const skillId = el('skill-modal').dataset.skillId;

  if (!name) return alert('Name is required');

  try {
    if (skillId) {
      await api(`/skills/${skillId}`, {
        method: 'PUT',
        body: JSON.stringify({ name, description, xp }),
      });
    } else {
      await api('/skills', {
        method: 'POST',
        body: JSON.stringify({ name, description, xp, topic_id: state.currentTopicId }),
      });
    }
    closeModals();
    await loadTopics();
    await loadSkills(state.currentTopicId);
    await loadStats();
    if (state.view === 'graph') renderGraph();
  } catch (err) {
    alert(err.message);
  }
}

async function deleteSkill(skillId) {
  if (!confirm('Delete this skill?')) return;
  await api(`/skills/${skillId}`, { method: 'DELETE' });
  await loadTopics();
  await loadSkills(state.currentTopicId);
  await loadStats();
  if (state.view === 'graph') renderGraph();
}

async function toggleSkill(skillId) {
  try {
    await api(`/skills/${skillId}/toggle`, { method: 'POST' });
    await loadTopics();
    await loadSkills(state.currentTopicId);
    await loadStats();
    if (state.view === 'graph') renderGraph();
  } catch (err) {
    alert(err.message);
    renderSkillList();
  }
}

// ---------- Prerequisites ----------

function openPrereqModal(skill) {
  const modal = el('prereq-modal');
  modal.dataset.skillId = skill.id;
  el('prereq-skill-name').textContent = `Prerequisites for "${skill.name}"`;
  renderPrereqList(skill);

  const select = el('prereq-select');
  select.innerHTML = '';
  const candidates = state.skills.filter(
    (s) => s.id !== skill.id && !skill.prerequisites.includes(s.id)
  );
  if (!candidates.length) {
    const opt = document.createElement('option');
    opt.textContent = 'No other skills available';
    opt.disabled = true;
    select.appendChild(opt);
  } else {
    for (const s of candidates) {
      const opt = document.createElement('option');
      opt.value = s.id;
      opt.textContent = s.name;
      select.appendChild(opt);
    }
  }

  modal.classList.remove('hidden');
}

function renderPrereqList(skill) {
  const wrap = el('prereq-current');
  wrap.innerHTML = '';
  const skillsById = Object.fromEntries(state.skills.map((s) => [s.id, s]));

  if (!skill.prerequisites.length) {
    wrap.innerHTML = '<span class="prereq-skill-name">No prerequisites set.</span>';
    return;
  }

  for (const pid of skill.prerequisites) {
    const p = skillsById[pid];
    const chip = document.createElement('div');
    chip.className = 'prereq-chip';
    chip.innerHTML = `<span>${p ? escapeHtml(p.name) : `#${pid}`}</span>`;
    const removeBtn = document.createElement('button');
    removeBtn.textContent = '✕';
    removeBtn.addEventListener('click', () => removePrerequisite(skill.id, pid));
    chip.appendChild(removeBtn);
    wrap.appendChild(chip);
  }
}

async function addPrerequisite() {
  const modal = el('prereq-modal');
  const skillId = parseInt(modal.dataset.skillId, 10);
  const select = el('prereq-select');
  const prereqId = parseInt(select.value, 10);
  if (!prereqId) return;

  try {
    const updated = await api(`/skills/${skillId}/prerequisites`, {
      method: 'POST',
      body: JSON.stringify({ prerequisite_id: prereqId }),
    });
    await loadSkills(state.currentTopicId);
    const refreshed = state.skills.find((s) => s.id === skillId) || updated;
    openPrereqModal(refreshed);
    if (state.view === 'graph') renderGraph();
  } catch (err) {
    alert(err.message);
  }
}

async function removePrerequisite(skillId, prereqId) {
  await api(`/skills/${skillId}/prerequisites/${prereqId}`, { method: 'DELETE' });
  await loadSkills(state.currentTopicId);
  const refreshed = state.skills.find((s) => s.id === skillId);
  if (refreshed) openPrereqModal(refreshed);
  if (state.view === 'graph') renderGraph();
}

// ---------- Stats ----------

async function loadStats() {
  const stats = await api('/stats');
  el('stat-level').textContent = stats.level;
  el('stat-xp').textContent = `${stats.xp_into_level} / ${stats.xp_for_next_level}`;
  el('xp-bar-fill').style.width = `${(stats.xp_into_level / stats.xp_for_next_level) * 100}%`;
  el('stat-skills').textContent = `${stats.completed_skills} / ${stats.total_skills}`;
  el('stat-percent').textContent = `${stats.percent_complete}%`;
}

// ---------- Search ----------

async function runSearch(q) {
  const results = await api(`/search?q=${encodeURIComponent(q)}`);
  const box = el('search-results');
  box.innerHTML = '';

  if (!results.topics.length && !results.skills.length) {
    box.innerHTML = '<div class="search-item">No results</div>';
    box.classList.remove('hidden');
    return;
  }

  if (results.topics.length) {
    const label = document.createElement('div');
    label.className = 'search-group-label';
    label.textContent = 'Topics';
    box.appendChild(label);
    for (const t of results.topics) {
      const item = document.createElement('div');
      item.className = 'search-item';
      item.textContent = t.name;
      item.addEventListener('click', () => {
        selectTopic(t.id);
        box.classList.add('hidden');
        el('search-input').value = '';
      });
      box.appendChild(item);
    }
  }

  if (results.skills.length) {
    const label = document.createElement('div');
    label.className = 'search-group-label';
    label.textContent = 'Skills';
    box.appendChild(label);
    for (const s of results.skills) {
      const topic = state.topics.find((t) => t.id === s.topic_id);
      const item = document.createElement('div');
      item.className = 'search-item';
      item.textContent = `${s.name}${topic ? ' — ' + topic.name : ''}`;
      item.addEventListener('click', () => {
        selectTopic(s.topic_id);
        box.classList.add('hidden');
        el('search-input').value = '';
      });
      box.appendChild(item);
    }
  }

  box.classList.remove('hidden');
}

// ---------- View switching / Graph ----------

function switchView(view) {
  state.view = view;
  document.querySelectorAll('.view-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  el('list-view').classList.toggle('hidden', view !== 'list');
  el('graph-view').classList.toggle('hidden', view !== 'graph');
  if (view === 'graph') renderGraph();
}

async function renderGraph() {
  if (!state.currentTopicId) return;
  const data = await api(`/graph?topic_id=${state.currentTopicId}`);

  const nodes = new vis.DataSet(
    data.nodes.map((n) => ({
      id: n.id,
      label: `${n.label}\n(${n.xp} XP)`,
      color: nodeColor(n),
      shape: 'box',
      margin: 10,
    }))
  );

  const edges = new vis.DataSet(
    data.edges.map((e) => ({
      from: e.from,
      to: e.to,
      arrows: 'to',
    }))
  );

  const container = el('graph-container');
  const options = {
    layout: {
      hierarchical: {
        direction: 'UD',
        sortMethod: 'directed',
        levelSeparation: 80,
        nodeSpacing: 140,
      },
    },
    physics: false,
    edges: {
      color: '#5a6072',
      smooth: { type: 'cubicBezier', forceDirection: 'vertical' },
    },
    nodes: {
      font: { color: '#0f1115' },
    },
    interaction: { dragNodes: true },
  };

  if (state.network) {
    state.network.setData({ nodes, edges });
    state.network.setOptions(options);
  } else {
    state.network = new vis.Network(container, { nodes, edges }, options);
  }
}

function nodeColor(node) {
  if (node.completed) return '#3ddc84';
  if (node.unlocked) return '#4f8cff';
  return '#5a6072';
}

// ---------- Utilities ----------

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str ?? '';
  return div.innerHTML;
}
