// Magazyn projektów eKreatora. Każdy projekt to workspace silnika (forge.json,
// .forge/ledger.jsonl, docs, src, tests). Katalogi są ograniczone do DATA_DIR.

import { existsSync, mkdirSync, readdirSync, renameSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { slugify } from './interview.mjs';
import {
  initWorkspace,
  loadWorkspace,
  loadState,
  saveState,
  scaffoldStage,
  gateStage,
  markDone,
  resolveStage,
  statusText,
  workspaceSummary,
  WorkspaceError,
} from './workspace.mjs';
import { readLedger, verifyLedger } from './ledger.mjs';
import { zipDirectory } from './zip.mjs';
import { writeFiles } from './writer.mjs';
import { saveUploads } from './uploads.mjs';

export function isValidSlug(value) {
  return typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
}

export class ProjectStore {
  constructor(dataDir) {
    this.dataDir = resolve(dataDir);
    this.projectsDir = join(this.dataDir, 'projects');
    this.archiveDir = join(this.dataDir, 'archive');
    mkdirSync(this.projectsDir, { recursive: true });
    mkdirSync(this.archiveDir, { recursive: true });
  }

  pathFor(slug) {
    if (!isValidSlug(slug)) throw new WorkspaceError('Niepoprawny identyfikator projektu.');
    const dir = join(this.projectsDir, slug);
    if (!existsSync(join(dir, 'forge.json'))) throw new WorkspaceError(`Nie ma projektu ${slug}.`);
    return dir;
  }

  uniqueSlug(name) {
    const base = slugify(name) || 'projekt';
    let slug = base;
    let index = 2;
    while (existsSync(join(this.projectsDir, slug)) || existsSync(join(this.archiveDir, slug))) {
      slug = `${base}-${index}`;
      index += 1;
    }
    return slug;
  }

  list() {
    const items = [];
    for (const entry of readdirSync(this.projectsDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = join(this.projectsDir, entry.name);
      if (!existsSync(join(dir, 'forge.json'))) continue;
      try {
        const forge = loadWorkspace(dir);
        const state = loadState(dir);
        const status = statusText(forge.plan, state);
        const stats = statSync(join(dir, 'forge.json'));
        items.push({
          slug: entry.name,
          name: forge.plan.name,
          profile: forge.plan.profile,
          profileLabel: forge.plan.profileLabel,
          maturity: forge.plan.maturity,
          createdAt: forge.createdAt ?? null,
          updatedAt: stats.mtime.toISOString(),
          progress: { done: status.done, total: status.total },
          stages: forge.plan.summary.stageCount,
          gates: forge.plan.summary.gateCount,
        });
      } catch {
        // Uszkodzony projekt nie wywraca listy; pokazujemy go jako wymagający naprawy.
        items.push({
          slug: entry.name,
          name: entry.name,
          profile: 'unknown',
          profileLabel: 'uszkodzony',
          maturity: 'unknown',
          createdAt: null,
          updatedAt: null,
          progress: { done: 0, total: 0 },
          stages: 0,
          gates: 0,
          broken: true,
        });
      }
    }
    return items.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  }

  create(rawAnswers) {
    const slug = this.uniqueSlug(rawAnswers?.name ?? 'projekt');
    const dir = join(this.projectsDir, slug);
    const { plan, answers, write } = initWorkspace(dir, rawAnswers);
    let scaffolded = 0;
    for (const stage of plan.stages) {
      const result = scaffoldStage(dir, plan, stage, answers);
      if (result.write) scaffolded += result.write.written;
    }
    return { slug, plan, written: write.written + scaffolded };
  }

  detail(slug) {
    const dir = this.pathFor(slug);
    const forge = loadWorkspace(dir);
    const state = loadState(dir);
    const status = statusText(forge.plan, state);
    const summary = workspaceSummary(dir);
    return {
      slug,
      name: forge.plan.name,
      problem: forge.plan.problem,
      profile: forge.plan.profile,
      profileLabel: forge.plan.profileLabel,
      maturity: forge.plan.maturity,
      createdAt: forge.createdAt ?? null,
      status: { done: status.done, total: status.total, rows: status.rows },
      tree: summary.tree.slice(0, 200),
      files: summary.files,
      ledger: { ok: summary.ledger.ok, count: summary.ledger.count },
      quality: state.quality ?? null,
      uploads: forge.answers?.uploads ?? [],
      stages: forge.plan.stages.map((stage) => {
        const run = state.gateRuns[stage.key] ?? null;
        const record = state.stages[stage.key] ?? { status: 'pending' };
        return {
          id: stage.id,
          key: stage.key,
          title: stage.title,
          goal: stage.goal,
          note: stage.note ?? '',
          status: record.status,
          completedAt: record.completedAt ?? null,
          reviewer: record.reviewer ?? null,
          gates: stage.gateIds.map((id) => {
            const gate = forge.plan.gates[id];
            return {
              id,
              label: gate.label,
              kind: gate.kind,
              command: gate.cmd ?? null,
              optional: Boolean(gate.optional),
              behavioral: Boolean(gate.behavioral),
            };
          }),
          run,
        };
      }),
    };
  }

  async gate(slug, stageId) {
    const dir = this.pathFor(slug);
    const forge = loadWorkspace(dir);
    const stage = stageId === 'all' ? 'all' : resolveStage(forge.plan, stageId);
    if (!stage) throw new WorkspaceError('Podaj numer etapu.');
    return gateStage(dir, forge.plan, stage, {});
  }

  done(slug, stageId, options = {}) {
    const dir = this.pathFor(slug);
    const forge = loadWorkspace(dir);
    const stage = resolveStage(forge.plan, stageId);
    if (!stage) throw new WorkspaceError('Podaj numer etapu.');
    return markDone(dir, forge.plan, stage, options);
  }

  archive(slug) {
    const dir = this.pathFor(slug);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = join(this.archiveDir, `${slug}-${stamp}`);
    renameSync(dir, target);
    return { slug, target };
  }

  writeDocs(slug, files) {
    const dir = this.pathFor(slug);
    return writeFiles(dir, files, { force: true });
  }

  addUploads(slug, files) {
    const dir = this.pathFor(slug);
    return saveUploads(dir, files);
  }

  setQuality(slug, quality) {
    const dir = this.pathFor(slug);
    const state = loadState(dir);
    state.quality = quality;
    saveState(dir, state);
    return quality;
  }

  approveQuality(slug, reviewer) {
    const dir = this.pathFor(slug);
    const state = loadState(dir);
    if (!state.quality) throw new WorkspaceError('Projekt nie ma raportu jakości.');
    if (!state.quality.passed) throw new WorkspaceError('Jakość nie jest zaliczona — popraw treść przed zatwierdzeniem.');
    state.quality.approved = true;
    state.quality.reviewer = reviewer;
    state.quality.approvedAt = new Date().toISOString();
    saveState(dir, state);
    return state.quality;
  }

  exportZip(slug) {
    const dir = this.pathFor(slug);
    const state = loadState(dir);
    if (state.quality && !state.quality.approved) {
      throw new WorkspaceError('Eksport zablokowany: najpierw zatwierdź jakość projektu.');
    }
    return { filename: `${slug}.zip`, buffer: zipDirectory(dir) };
  }

  stats() {
    const projects = this.list();
    const totalProjects = projects.length;
    const totalStages = projects.reduce((sum, item) => sum + item.stages, 0);
    const doneStages = projects.reduce((sum, item) => sum + item.progress.done, 0);
    return {
      projects: totalProjects,
      stages: totalStages,
      doneStages,
      ledgerEntries: projects.reduce((sum, item) => {
        try {
          return sum + readLedger(join(this.projectsDir, item.slug, '.forge', 'ledger.jsonl')).length;
        } catch {
          return sum;
        }
      }, 0),
      skills: 26,
    };
  }

  activity(limit = 20) {
    const entries = [];
    for (const project of this.list()) {
      try {
        const ledger = readLedger(join(this.projectsDir, project.slug, '.forge', 'ledger.jsonl'));
        for (const entry of ledger.slice(-10)) {
          entries.push({
            project: project.slug,
            seq: entry.seq,
            at: entry.at,
            type: entry.type,
            data: entry.data,
          });
        }
      } catch {
        // brak ledgera nie blokuje pulpitu
      }
    }
    return entries.sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, limit);
  }

  verifyLedger(slug) {
    return verifyLedger(join(this.pathFor(slug), '.forge', 'ledger.jsonl'));
  }
}
